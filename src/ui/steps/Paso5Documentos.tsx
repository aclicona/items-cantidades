import { useMemo, useState } from 'react';
import type { CategoriaAdjunto } from '../../domain/types';
import { MAX_ADJUNTOS_BYTES, validarFinalizacion } from '../../domain/validaciones';
import { useProceso } from '../../state/ProcesoContext';
import { useToasts } from '../components/Toasts';
import { ArchivosCargados, ZonaCarga, type ArchivoListado } from '../components/ZonaCarga';
import { useAdjuntar } from '../useAdjuntar';

const ETIQUETA_CATEGORIA: Readonly<Record<CategoriaAdjunto, string>> = {
  MEMORIA_AIU: 'Memoria de cálculo A&U',
  MEMORIA_REAJUSTE: 'Memoria de cálculo del reajuste',
  SOPORTE: 'Documento soporte',
};
const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

interface Props {
  readonly nombreDocumento: string;
  readonly onPrevisualizar: () => void;
  readonly onDescargarDocumento: () => void;
}

/** Paso 5 V2 — Carga de archivos, previsualización, finalización y revisión (#998574, #908333, #995452). */
export function Paso5Documentos({ nombreDocumento, onPrevisualizar, onDescargarDocumento }: Props) {
  const { estado, dispatch, editable, apusDe, rol } = useProceso();
  const toasts = useToasts();
  const adjuntar = useAdjuntar('SOPORTE');
  const [comentario, setComentario] = useState('');
  const pendientes = useMemo(() => validarFinalizacion(estado, apusDe), [estado, apusDe]);
  const peso = estado.adjuntos.reduce((s, a) => s + a.tamano, 0);
  const ahora = () => new Date().toISOString();

  const archivos: readonly ArchivoListado[] = [
    { id: 'documento', nombre: nombreDocumento, detalle: 'Generado por GenIA', generado: true },
    ...estado.adjuntos.map((a) => ({ id: a.id, nombre: a.nombre, detalle: `${ETIQUETA_CATEGORIA[a.categoria]} · ${mb(a.tamano)}` })),
  ];

  const finalizar = () => {
    if (pendientes.length > 0) {
      pendientes.forEach((p) => toasts.error(p));
      return;
    }
    dispatch({ type: 'ENVIAR_REVISION', fecha: ahora() });
    toasts.exito('Información guardada de manera exitosa. El módulo fue enviado a revisión.');
  };

  const decidir = (tipo: 'REVISAR' | 'RECHAZAR') => {
    if (tipo === 'RECHAZAR' && comentario.trim() === '') {
      toasts.error('Las observaciones son obligatorias para rechazar.');
      return;
    }
    dispatch({ type: tipo, rol, comentario, fecha: ahora() });
    setComentario('');
    toasts.exito(tipo === 'REVISAR' ? 'Revisión registrada: módulo finalizado.' : 'Revisión registrada: módulo devuelto al Requeridor.');
  };

  return (
    <section className="tarjeta paso">
      <h2 className="paso__titulo">Carga de archivos</h2>
      <div className="dos-columnas">
        <div>
          <p>
            Carga los documentos soporte necesarios: memorias de cálculo de APU, soporte del aplicativo de bienes o cotizaciones de mercado. Puedes cargar
            archivos .zip. <strong>Asegúrate que el peso total de los archivos no supere 15MB.</strong>
          </p>
          <div data-guia="zona-soportes">
            <ZonaCarga deshabilitada={!editable} onArchivos={adjuntar} />
          </div>
          <p className={peso > MAX_ADJUNTOS_BYTES ? 'texto-error' : 'ayuda'}>Peso total: {mb(peso)} de 15 MB</p>
        </div>
        <div className="columna-archivos">
          <div data-guia="archivos">
            <ArchivosCargados archivos={archivos} editable={editable} onQuitar={(id) => dispatch({ type: 'QUITAR_ADJUNTO', id })} onDescargarGenerado={onDescargarDocumento} />
          </div>
          {editable && pendientes.length > 0 && (
            <div className="pendientes">
              <strong>Pendiente para finalizar:</strong>
              <ul>
                {pendientes.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="pie-paso">
            <button type="button" className="boton boton--ancho" onClick={onPrevisualizar} data-guia="previsualizar">
              Previsualizar
            </button>
            {editable && (
              <button type="button" className="boton boton--ancho" onClick={finalizar} data-guia="finalizar">
                Guardar y finalizar
              </button>
            )}
          </div>
        </div>
      </div>

      {rol === 'Negociador' && estado.estado === 'EN_REVISION' && (
        <fieldset className="revision">
          <legend>Revisión — {rol}</legend>
          <label className="campo">
            <span>Observaciones (obligatorias para rechazar)</span>
            <textarea rows={2} value={comentario} onChange={(e) => setComentario(e.target.value)} />
          </label>
          <div className="pie-paso pie-paso--derecha">
            <button type="button" className="boton boton--peligro" onClick={() => decidir('RECHAZAR')}>
              Rechazar
            </button>
            <button type="button" className="boton" onClick={() => decidir('REVISAR')}>
              Revisado
            </button>
          </div>
        </fieldset>
      )}
      {rol === 'Requeridor' && estado.estado === 'EN_REVISION' && (
        <p className="alerta alerta--info">El módulo está en revisión. Cambie al rol «Negociador» en el encabezado para simular la revisión.</p>
      )}
    </section>
  );
}
