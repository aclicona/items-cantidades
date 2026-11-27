import { SquareCheck, TriangleAlert } from 'lucide-react';
import type { ResultadoCarga } from '../../domain/plantilla';
import { Modal } from './Modal';

interface Props {
  readonly resultado: ResultadoCarga | null;
  readonly onCerrar: () => void;
}

/** «Resumen del proceso de carga de ítems y cantidades» con errores por número de fila (#1102012). */
export function ResumenCargaModal({ resultado, onCerrar }: Props) {
  if (!resultado) return null;
  const gip = resultado.errores.filter((e) => e.tipo === 'GIP').length;
  const validacion = resultado.errores.length - gip;
  const exitosa = resultado.errores.length === 0;

  return (
    <Modal
      abierto
      ancho="amplio"
      tituloCentrado
      titulo="Resumen del proceso de carga de ítems y cantidades"
      onCerrar={onCerrar}
      pie={
        <button type="button" className="boton" onClick={onCerrar}>
          Cerrar
        </button>
      }
    >
      <div className="resumen-carga">
        <div>
          <p>El archivo fue procesado, detectando la siguiente distribución de registros:</p>
          <ul className="resumen-carga__lista">
            <li>
              Registros totales analizados: <strong>{resultado.total}</strong>
            </li>
            <li>
              Registros válidos (cargados): <strong>{resultado.validos.length}</strong>
            </li>
            <li>
              Registros con errores de validación: <strong>{validacion}</strong>
            </li>
            <li>
              Registros GIP no encontrados: <strong>{gip}</strong>
            </li>
          </ul>
          <p>
            {exitosa
              ? 'La carga masiva fue exitosa, todos los registros fueron cargados.'
              : 'Solo se cargaron los registros válidos. Corrija las filas indicadas en el archivo y cárguelo de nuevo (los ítems ya cargados se reportarán como duplicados).'}
          </p>
        </div>
        <span className={exitosa ? 'resumen-carga__icono' : 'resumen-carga__icono resumen-carga__icono--alerta'} aria-hidden="true">
          {exitosa ? <SquareCheck size={96} strokeWidth={1.4} /> : <TriangleAlert size={96} strokeWidth={1.4} />}
        </span>
      </div>
      {!exitosa && (
        <div className="tabla-contenedor tabla-contenedor--corta">
          <table className="tabla tabla--simple">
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
                  <td className="celda--descripcion">{e.mensaje}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
