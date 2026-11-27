import type { ResultadoCarga } from '../../domain/plantilla';
import { Modal } from './Modal';

interface Props {
  readonly resultado: ResultadoCarga | null;
  readonly onCerrar: () => void;
}

/** «Resumen del proceso de carga de ítems y cantidades» con errores por número de fila (#1102012). */
export function ResumenCargaModal({ resultado, onCerrar }: Props) {
  if (!resultado) return null;
  return (
    <Modal
      abierto
      ancho="amplio"
      titulo="Resumen del proceso de carga de ítems y cantidades"
      onCerrar={onCerrar}
      pie={
        <button type="button" className="boton" onClick={onCerrar}>
          Aceptar
        </button>
      }
    >
      <dl className="metricas">
        <div>
          <dt>Registros procesados</dt>
          <dd>{resultado.total}</dd>
        </div>
        <div>
          <dt>Registros cargados</dt>
          <dd className="texto-ok">{resultado.validos.length}</dd>
        </div>
        <div>
          <dt>Registros con errores de validación</dt>
          <dd className={resultado.errores.length > 0 ? 'texto-error' : ''}>{resultado.errores.length}</dd>
        </div>
      </dl>
      {resultado.errores.length > 0 && (
        <>
          <p className="alerta alerta--advertencia">Revise los errores antes de intentar una nueva carga. Solo se cargaron los registros válidos.</p>
          <div className="tabla-contenedor tabla-contenedor--corta">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Código</th>
                  <th>Error</th>
                </tr>
              </thead>
              <tbody>
                {resultado.errores.map((e) => (
                  <tr key={`${e.fila}-${e.mensaje}`}>
                    <td>{e.fila}</td>
                    <td>{e.codigo || '—'}</td>
                    <td>{e.mensaje}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}
