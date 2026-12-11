import { useMemo, useState } from 'react';
import { construirDocumento, resumenDocumento } from '../../domain/documento';
import { nombreDocumentoApu } from '../../domain/documentoApu';
import { useProceso } from '../../state/ProcesoContext';
import { USUARIO_PILOTO } from '../components/Marco';
import { moneda, numero, porcentaje } from '../format';

type Pestana = 'resumen' | 'items' | 'documentos';
const PESTANAS: ReadonlyArray<[Pestana, string]> = [
  ['resumen', 'Resumen'],
  ['items', 'Ítems y cantidades'],
  ['documentos', 'Documentos soporte'],
];

interface Props {
  readonly nombreDocumento: string;
  readonly onVolver: () => void;
  readonly onDescargar: () => void;
}

/** Previsualización del documento final sin descargarlo (#908333). */
export function Previsualizacion({ nombreDocumento, onVolver, onDescargar }: Props) {
  const { estado } = useProceso();
  const [pestana, setPestana] = useState<Pestana>('resumen');
  const doc = useMemo(() => construirDocumento(estado.items, estado.aiu), [estado.items, estado.aiu]);
  const resumen = useMemo(() => resumenDocumento(estado), [estado]);
  const bloquesAiu = doc.bloques.filter((b) => b.administracion > 0 || b.utilidad > 0);

  const titulo = (texto: string) => (
    <div className="documento__titulo">
      <h2>{texto}</h2>
      <span className="encabezado__empresa documento__marca">epm</span>
    </div>
  );

  return (
    <section className="tarjeta paso documento">
      {/* Mejora UX: las pestañas van arriba (en la app actual están al pie, fuera de la vista). */}
      <div className="pestanas-pildora pestanas-pildora--izquierda" role="tablist" data-guia="pestanas-documento">
        {PESTANAS.map(([valor, etiqueta]) => (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={pestana === valor}
            className={`pestana-pildora${pestana === valor ? ' pestana-pildora--activa' : ''}`}
            onClick={() => setPestana(valor)}
          >
            {etiqueta}
          </button>
        ))}
      </div>

      {pestana === 'resumen' && (
        <>
          {titulo('RESUMEN ÍTEMS Y CANTIDADES')}
          <table className="tabla-documento">
            <tbody>
              {resumen.map(([k, v]) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  <td>{typeof v === 'number' && k.startsWith('Valor') ? moneda(v) : String(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {pestana === 'items' && (
        <>
          {titulo('ÍTEMS Y CANTIDADES')}
          <dl className="documento__meta">
            <div>
              <dt>Empresa del grupo EPM</dt>
              <dd>EPM</dd>
            </div>
            <div>
              <dt>Solicitud de contrato - CRW</dt>
              <dd>{estado.datos.crw}</dd>
            </div>
            <div>
              <dt>Nombre del requeridor</dt>
              <dd>{USUARIO_PILOTO}</dd>
            </div>
            <div>
              <dt>Fecha de diligenciamiento</dt>
              <dd>{new Date().toLocaleDateString('es-CO')}</dd>
            </div>
          </dl>
          <div className="tabla-contenedor">
            <table className="tabla tabla--simple">
              <thead>
                <tr>
                  <th>Grupo o región</th>
                  <th>Subgrupo</th>
                  <th>Código catálogo</th>
                  <th>Ítem</th>
                  <th>Tipo ítem</th>
                  <th>Unidad</th>
                  <th>Moneda</th>
                  <th className="num">Cantidad</th>
                  <th className="num">Valor unitario</th>
                  <th className="num">Valor total</th>
                  <th className="num">% Participación</th>
                  <th>Descripción</th>
                </tr>
              </thead>
              <tbody>
                {doc.filas.map((f, k) =>
                  f.tipo === 'ITEM' && f.item ? (
                    <tr key={f.item.id}>
                      <td>{f.item.grupo}</td>
                      <td>{f.item.subgrupo}</td>
                      <td>{f.item.codigo}</td>
                      <td className="celda--descripcion">{f.item.descripcion}</td>
                      <td>{f.item.clasificacion}</td>
                      <td>{f.item.unidadMedida}</td>
                      <td>{f.item.moneda}</td>
                      <td className="num">{numero(f.item.cantidad)}</td>
                      <td className="num">{moneda(f.valorUnitario)}</td>
                      <td className="num">{moneda(f.valorTotal)}</td>
                      <td className="num">{porcentaje(f.participacion)}</td>
                      <td className="celda--descripcion">{f.item.observaciones}</td>
                    </tr>
                  ) : (
                    <tr key={`${f.etiqueta}-${k}`} className="fila--subtotal">
                      <td colSpan={9}>{f.etiqueta}</td>
                      <td className="num">{moneda(f.valorTotal)}</td>
                      <td colSpan={2} />
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
          <div className="documento__totales">
            <dl>
              <dt>VALOR TOTAL DEL PROCESO</dt>
              <dd>{moneda(doc.totales.valorTotalProceso)}</dd>
            </dl>
            <dl>
              <dt>Valor estimado de reajuste</dt>
              <dd>{moneda(estado.reajuste)}</dd>
            </dl>
          </div>
          {bloquesAiu.length > 0 && (
            <table className="tabla tabla--simple tabla--compacta">
              <thead>
                <tr>
                  <th>Bloque</th>
                  <th className="num">Costo directo</th>
                  <th className="num">% Adm.</th>
                  <th className="num">Administración</th>
                  <th className="num">% Util.</th>
                  <th className="num">Utilidad</th>
                </tr>
              </thead>
              <tbody>
                {bloquesAiu.map((b) => (
                  <tr key={b.etiqueta}>
                    <td>{b.etiqueta}</td>
                    <td className="num">{moneda(b.costoDirecto)}</td>
                    <td className="num">{porcentaje(b.pctAdministracion)}</td>
                    <td className="num">{moneda(b.administracion)}</td>
                    <td className="num">{porcentaje(b.pctUtilidad)}</td>
                    <td className="num">{moneda(b.utilidad)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {pestana === 'documentos' && (
        <>
          {titulo('DOCUMENTOS SOPORTE')}
          <table className="tabla tabla--simple tabla--documentos">
            <thead>
              <tr>
                <th>Documento</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{nombreDocumento}</td>
              </tr>
              {estado.documentoApu && (
                <tr>
                  <td>{nombreDocumentoApu(estado.datos.crw)}</td>
                </tr>
              )}
              {estado.adjuntos.map((a) => (
                <tr key={a.id}>
                  <td>{a.nombre}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <div className="pie-paso" data-guia="volver-documento">
        <button type="button" className="boton boton--secundario boton--ancho" onClick={onDescargar}>
          Descargar documento
        </button>
        <button type="button" className="boton boton--ancho" onClick={onVolver}>
          Volver
        </button>
      </div>
    </section>
  );
}
