import { CircleCheck, SquareCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AmbitoValidacion, ResultadoContinuidad } from '../../domain/validaciones';
import { Modal } from './Modal';

interface Props {
  readonly resultado: ResultadoContinuidad | null;
  readonly onCerrar: () => void;
  /** Si todas las validaciones se cumplen, el modal confirma y ofrece continuar al paso 2. */
  readonly onContinuar?: () => void;
}

const PESTANAS: ReadonlyArray<[AmbitoValidacion, string]> = [
  ['PRESUPUESTO', 'Validaciones de presupuesto'],
  ['ITEMS', 'Validaciones de ítems'],
];

/** Panel de validaciones V2: pestañas «presupuesto» e «ítems» (#1060517, #1084527). */
export function ValidacionesModal({ resultado, onCerrar, onContinuar }: Props) {
  const [pestana, setPestana] = useState<AmbitoValidacion>('PRESUPUESTO');

  // Mejora UX: abre en la pestaña que tiene incumplimientos.
  useEffect(() => {
    if (!resultado) return;
    const conError = resultado.resultados.find((r) => !r.cumple);
    setPestana(conError?.ambito ?? 'PRESUPUESTO');
  }, [resultado]);

  if (!resultado) return null;
  const visibles = resultado.resultados.filter((r) => r.ambito === pestana);
  const fallas = (ambito: AmbitoValidacion) => resultado.resultados.filter((r) => r.ambito === ambito && !r.cumple).length;
  const confirmar = resultado.aprobado && onContinuar !== undefined;

  return (
    <Modal
      abierto
      ancho="amplio"
      titulo={`Validaciones — Metodología tipo ${resultado.metodologia}`}
      onCerrar={onCerrar}
      pie={
        confirmar ? (
          <>
            <button type="button" className="boton boton--secundario" onClick={onCerrar}>
              Revisar listado
            </button>
            <button type="button" className="boton" onClick={onContinuar}>
              Continuar al paso 2
            </button>
          </>
        ) : (
          <button type="button" className="boton" onClick={onCerrar}>
            Cerrar
          </button>
        )
      }
    >
      {confirmar && (
        <div className="validaciones__exito" role="status">
          <CircleCheck size={28} aria-hidden="true" />
          <div>
            <strong>El listado cumple todas las validaciones ({resultado.resultados.length}).</strong>
            <span>Revise el detalle en las pestañas y confirme para continuar con administración y utilidad.</span>
          </div>
        </div>
      )}
      <div className="pestanas-pildora" role="tablist">
        {PESTANAS.map(([ambito, etiqueta]) => {
          const total = resultado.resultados.filter((r) => r.ambito === ambito).length;
          return (
            <button
              key={ambito}
              type="button"
              role="tab"
              aria-selected={pestana === ambito}
              className={`pestana-pildora${pestana === ambito ? ' pestana-pildora--activa' : ''}`}
              onClick={() => setPestana(ambito)}
            >
              {etiqueta} ({total}){fallas(ambito) > 0 && <span className="contador-error">{fallas(ambito)} por corregir</span>}
            </button>
          );
        })}
      </div>
      <ul className="validaciones">
        {visibles.map((r) => (
          <li key={r.codigo} className={r.cumple ? 'validacion validacion--ok' : 'validacion validacion--error'}>
            <span className="validacion__icono">{r.cumple ? <SquareCheck size={22} /> : <X size={24} strokeWidth={3} />}</span>
            <div>
              <strong>
                {r.codigo.replace('_', '-')} — {r.titulo}:
              </strong>{' '}
              {r.detalle}
              {!r.cumple && r.items.length > 0 && (
                <ul className="validacion__items">
                  {r.items.map((i) => (
                    <li key={`${i.codigo}-${i.grupo}`}>
                      • {i.codigo} - {i.grupo ? `Grupo ${i.grupo}` : 'Sin grupo'}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
