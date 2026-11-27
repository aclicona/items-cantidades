import { useMemo, useState } from 'react';
import type { CategoriaAdjunto } from '../../domain/types';
import { MAX_ADJUNTOS_BYTES, validarFinalizacion } from '../../domain/validaciones';
import { useProceso } from '../../state/ProcesoContext';
import { EstadoIndicador } from '../components/EstadoIndicador';
import { nuevoId } from '../format';

const ETIQUETA_CATEGORIA: Readonly<Record<CategoriaAdjunto, string>> = {
  MEMORIA_AIU: 'Memoria de cálculo A&U',
  MEMORIA_REAJUSTE: 'Memoria de cálculo del reajuste',
  SOPORTE: 'Soporte (APU, aplicativo de bienes, cotizaciones)',
};
const EXTENSIONES = '.pdf,.xlsx,.xls,.docx,.zip,.png,.jpg';

const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

/** Paso 5 — Anexar documentos soporte, documento final y flujo de revisión (#998574, #908333, #995452). */
export function Paso5Documentos() {
  const { estado, dispatch, editable, apusDe, rol } = useProceso();
  const [categoria, setCategoria] = useState<CategoriaAdjunto>('SOPORTE');
  const [comentario, setComentario] = useState('');
  const [error, setError] = useState<string | null>(null);
  const pendientes = useMemo(() => validarFinalizacion(estado, apusDe), [estado, apusDe]);
  const peso = estado.adjuntos.reduce((s, a) => s + a.tamano, 0);
  const ahora = () => new Date().toISOString();

  const adjuntar = (archivos: FileList | null) => {
    if (!archivos) return;
    Array.from(archivos).forEach((f) =>
      dispatch({ type: 'AGREGAR_ADJUNTO', adjunto: { id: nuevoId(), nombre: f.name, tamano: f.size, categoria } }),
    );
  };

  const documento = async () => {
    setError(null);
    try {
      const { descargarDocumento } = await import('../../infra/excel');
      await descargarDocumento(estado);
    } catch (e) {
      setError(`No fue posible generar el documento: ${(e as Error).message}`);
    }
  };

  const puedeRevisar = rol === 'Negociador' && estado.estado === 'EN_REVISION';

  return (
    <section className="paso">
      <h2>5. Anexar documentos soporte</h2>
      <div className="alerta alerta--info" role="note">
        Carga los documentos soporte necesarios: memorias de cálculo de APU, soporte del aplicativo de bienes o cotizaciones de mercado. Puedes cargar archivos
        .zip. <strong>Asegúrate que el peso del total de los archivos no supere 15MB</strong>.
      </div>

      {editable && (
        <div className="barra">
          <label className="filtro">
            <span>Tipo de documento</span>
            <select value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaAdjunto)}>
              {(Object.keys(ETIQUETA_CATEGORIA) as CategoriaAdjunto[]).map((c) => (
                <option key={c} value={c}>
                  {ETIQUETA_CATEGORIA[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="boton boton--secundario">
            Anexar archivos
            <input type="file" multiple hidden accept={EXTENSIONES} onChange={(e) => { adjuntar(e.target.files); e.target.value = ''; }} />
          </label>
          <span className={peso > MAX_ADJUNTOS_BYTES ? 'texto-error' : 'ayuda'}>
            Peso total: {mb(peso)} / 15 MB
          </span>
        </div>
      )}

      <ul className="lista-adjuntos">
        {estado.adjuntos.length === 0 && <li className="vacio">No hay documentos anexados.</li>}
        {estado.adjuntos.map((a) => (
          <li key={a.id}>
            <span>📎 {a.nombre}</span>
            <span className="ayuda">
              {ETIQUETA_CATEGORIA[a.categoria]} · {mb(a.tamano)}
            </span>
            {editable && (
              <button type="button" className="boton-icono" aria-label={`Quitar ${a.nombre}`} onClick={() => dispatch({ type: 'QUITAR_ADJUNTO', id: a.id })}>
                🗑️
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="ayuda">En el piloto solo se registran nombre, tamaño y categoría de los archivos; el contenido no se almacena.</p>

      {editable && pendientes.length > 0 && (
        <ul className="alerta alerta--advertencia">
          {pendientes.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {error && (
        <p className="alerta alerta--error" role="alert">
          {error}
        </p>
      )}

      <div className="barra">
        <button type="button" className="boton boton--secundario" onClick={documento}>
          Previsualizar / descargar documento
        </button>
        {editable && (
          <button type="button" className="boton" disabled={pendientes.length > 0} onClick={() => dispatch({ type: 'ENVIAR_REVISION', fecha: ahora() })}>
            Guardar y enviar a revisión
          </button>
        )}
      </div>

      {puedeRevisar && (
        <fieldset className="revision">
          <legend>Revisión — {rol}</legend>
          <label className="campo campo--ancho">
            <span>Observaciones (obligatorias para rechazar)</span>
            <textarea rows={2} value={comentario} onChange={(e) => setComentario(e.target.value)} />
          </label>
          <div className="barra">
            <button type="button" className="boton" onClick={() => { dispatch({ type: 'REVISAR', rol, comentario, fecha: ahora() }); setComentario(''); }}>
              Revisado
            </button>
            <button type="button" className="boton boton--peligro" disabled={comentario.trim() === ''} onClick={() => { dispatch({ type: 'RECHAZAR', rol, comentario, fecha: ahora() }); setComentario(''); }}>
              Rechazar
            </button>
          </div>
        </fieldset>
      )}
      {rol === 'Requeridor' && estado.estado === 'EN_REVISION' && (
        <p className="alerta alerta--info">El módulo está en revisión. Cambie al rol «Negociador» en el encabezado para simular la revisión.</p>
      )}

      {estado.historial.length > 0 && (
        <>
          <h3>Historial de revisión</h3>
          <table className="tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Rol</th>
                <th>Decisión</th>
                <th>Comentario</th>
              </tr>
            </thead>
            <tbody>
              {estado.historial.map((h) => (
                <tr key={`${h.fecha}-${h.decision}`}>
                  <td>{new Date(h.fecha).toLocaleString('es-CO')}</td>
                  <td>{h.rol}</td>
                  <td>
                    <EstadoIndicador valor={h.decision} />
                  </td>
                  <td>{h.comentario}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <p className="ayuda">
        Estado actual del módulo: <EstadoIndicador valor={estado.estado} />
      </p>
    </section>
  );
}
