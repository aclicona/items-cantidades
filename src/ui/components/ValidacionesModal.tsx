import type { ResultadoContinuidad } from '../../domain/validaciones';
import { Modal } from './Modal';

interface Props {
  readonly resultado: ResultadoContinuidad | null;
  readonly onCerrar: () => void;
}

/** Panel de validaciones por metodología (#1060517, #1084527). */
export function ValidacionesModal({ resultado, onCerrar }: Props) {
  if (!resultado) return null;
  return (
    <Modal
      abierto
      ancho="amplio"
      titulo={`Validaciones del presupuesto — Metodología tipo ${resultado.metodologia}`}
      onCerrar={onCerrar}
      pie={
        <button type="button" className="boton" onClick={onCerrar}>
          Entendido
        </button>
      }
    >
      <p>No es posible continuar al paso 2 hasta corregir los incumplimientos.</p>
      <ul className="validaciones">
        {resultado.resultados.map((r) => (
          <li key={r.codigo} className={r.cumple ? 'validacion validacion--ok' : 'validacion validacion--error'}>
            <strong>
              {r.cumple ? '✅' : '❌'} {r.codigo.replace('_', '-')} — {r.titulo}:
            </strong>{' '}
            {r.detalle}
            {!r.cumple && r.items.length > 0 && (
              <ul>
                {r.items.map((i) => (
                  <li key={`${i.codigo}-${i.grupo}`}>
                    • {i.codigo} - Grupo {i.grupo || '(sin grupo)'}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
