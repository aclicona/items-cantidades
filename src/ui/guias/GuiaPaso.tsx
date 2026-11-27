import { X } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GUIAS, type IdGuia, type Indicacion } from './contenido';

const MARGEN = 8;
const ANCHO_TARJETA = 380;
const ALTO_ESTIMADO = 230;

interface Rect {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

const elementoDe = (i: Indicacion) => document.querySelector<HTMLElement>(`[data-guia="${i.objetivo}"]`);
const reducirMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface Props {
  readonly id: IdGuia | null;
  readonly onCerrar: () => void;
}

/** Ayuda de primer uso: recorre los elementos clave del paso resaltándolos uno a uno. */
export function GuiaPaso({ id, onCerrar }: Props) {
  const [indice, setIndice] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const principal = useRef<HTMLButtonElement>(null);
  const tarjeta = useRef<HTMLElement>(null);
  const focoPrevio = useRef<HTMLElement | null>(null);
  const idTitulo = useId();

  // Guarda el foco al abrir y lo devuelve al cerrar.
  useEffect(() => {
    if (id) {
      focoPrevio.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      return;
    }
    focoPrevio.current?.focus({ preventScroll: true });
    focoPrevio.current = null;
  }, [id]);

  // Solo las indicaciones cuyo elemento está en pantalla al abrir la guía.
  const indicaciones = useMemo(() => (id ? GUIAS[id].filter((i) => elementoDe(i) !== null) : []), [id]);
  const actual = indicaciones[indice];

  useEffect(() => setIndice(0), [id]);

  const medir = useCallback(() => {
    const el = actual ? elementoDe(actual) : null;
    if (!el) return setRect(null);
    const r = el.getBoundingClientRect();
    setRect({ top: r.top - MARGEN, left: r.left - MARGEN, width: r.width + MARGEN * 2, height: r.height + MARGEN * 2 });
  }, [actual]);

  useLayoutEffect(() => {
    const el = actual ? elementoDe(actual) : null;
    if (!el) return;
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reducirMovimiento() ? 'auto' : 'smooth' });
    medir();
    const t = setTimeout(medir, 400); // tras el desplazamiento suave
    window.addEventListener('resize', medir);
    window.addEventListener('scroll', medir, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', medir);
      window.removeEventListener('scroll', medir, true);
    };
  }, [actual, medir]);

  // El foco entra a la tarjeta cuando ya está pintada (rect calculado) y en cada indicación.
  const visible = rect !== null;
  useEffect(() => {
    if (visible) principal.current?.focus({ preventScroll: true });
  }, [visible, indice]);

  useEffect(() => {
    if (!actual) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (e.key === 'Escape') onCerrar();
      if (e.key === 'ArrowRight' && indice < indicaciones.length - 1) setIndice(indice + 1);
      if (e.key === 'ArrowLeft' && indice > 0) setIndice(indice - 1);
      if (e.key === 'Tab' && tarjeta.current) {
        // Foco atrapado dentro de la tarjeta (aria-modal).
        const enfocables = [...tarjeta.current.querySelectorAll<HTMLElement>('button')];
        const [primero, ultimo] = [enfocables[0], enfocables[enfocables.length - 1]];
        const dentro = tarjeta.current.contains(document.activeElement);
        if (!dentro || (e.shiftKey && document.activeElement === primero)) {
          e.preventDefault();
          (e.shiftKey ? ultimo : primero)?.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault();
          primero?.focus();
        }
      }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [actual, indice, indicaciones.length, onCerrar]);

  // Si al abrir no hay ningún elemento que señalar, la guía se da por vista.
  useEffect(() => {
    if (id && indicaciones.length === 0) onCerrar();
  }, [id, indicaciones.length, onCerrar]);

  if (!id || !actual || !rect) return null;

  const ultimo = indice === indicaciones.length - 1;
  const debajo = rect.top + rect.height + ALTO_ESTIMADO + 16 < window.innerHeight;
  const top = debajo ? rect.top + rect.height + 12 : Math.max(12, rect.top - ALTO_ESTIMADO - 12);
  const left = Math.min(Math.max(16, rect.left), window.innerWidth - ANCHO_TARJETA - 16);

  return createPortal(
    <div className="guia" role="presentation">
      <div className="guia__foco" style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }} aria-hidden="true" />
      <section ref={tarjeta} className="guia__tarjeta" role="dialog" aria-modal="true" aria-labelledby={idTitulo} style={{ top, left, width: ANCHO_TARJETA }}>
        <header className="guia__cabecera">
          <span className="guia__contador">
            Ayuda · {indice + 1} de {indicaciones.length}
          </span>
          <button type="button" className="guia__cerrar" aria-label="Cerrar ayuda" onClick={onCerrar}>
            <X size={18} />
          </button>
        </header>
        <h2 id={idTitulo} className="guia__titulo">
          {actual.titulo}
        </h2>
        <p className="guia__texto">{actual.texto}</p>
        <div className="guia__puntos" aria-hidden="true">
          {indicaciones.map((i, k) => (
            <span key={i.objetivo} className={k === indice ? 'guia__punto guia__punto--activo' : 'guia__punto'} />
          ))}
        </div>
        <footer className="guia__pie">
          <button type="button" className="enlace" onClick={onCerrar}>
            Omitir ayuda
          </button>
          <div className="guia__navegacion">
            {indice > 0 && (
              <button type="button" className="boton boton--secundario boton--compacto" onClick={() => setIndice(indice - 1)}>
                Anterior
              </button>
            )}
            <button ref={principal} type="button" className="boton boton--compacto" onClick={() => (ultimo ? onCerrar() : setIndice(indice + 1))}>
              {ultimo ? 'Entendido' : 'Siguiente'}
            </button>
          </div>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
