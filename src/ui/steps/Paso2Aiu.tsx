import { useMemo, useState } from 'react';
import { calcularAiu, calcularTotales, compararTexto, redondear2, type BloqueAiu } from '../../domain/calculos';
import { useProceso } from '../../state/ProcesoContext';
import { Confirmar } from '../components/Modal';
import { useToasts } from '../components/Toasts';
import { ArchivosCargados, ZonaCarga } from '../components/ZonaCarga';
import { leerNumero, moneda } from '../format';
import { useAdjuntar } from '../useAdjuntar';

const SIN_GRUPO = '(sin grupo)';
const pctTexto = (v: number) => (v === 0 ? '0' : String(redondear2(v * 100)));
const leerPct = (texto: string) => redondear2(Math.min(100, Math.max(0, leerNumero(texto) ?? 0))) / 100;

interface Props {
  readonly onContinuar: () => void;
}

/** Paso 2 V2 — Administración y utilidad (#930428, #1094479, #1035988, #1071439). */
export function Paso2Aiu({ onContinuar }: Props) {
  const { estado, dispatch, editable } = useProceso();
  const toasts = useToasts();
  const adjuntar = useAdjuntar('MEMORIA_AIU');
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  const bloques = useMemo(() => calcularAiu(estado.items, estado.aiu), [estado.items, estado.aiu]);
  const totales = useMemo(() => calcularTotales(estado.items, estado.aiu), [estado.items, estado.aiu]);
  const grupos = useMemo(() => [...new Set(bloques.map((b) => b.grupo))].sort(compararTexto), [bloques]);
  const [pestana, setPestana] = useState<string | null>(null);
  const activa = pestana !== null && grupos.includes(pestana) ? pestana : (grupos[0] ?? null);
  // Estados guardados antes de V2 no tienen la respuesta: se deduce de la configuración existente.
  const habilitado = estado.aiuHabilitado ?? Object.values(estado.aiu).some((c) => c.modalidad === 'AIU');
  const memorias = estado.adjuntos.filter((a) => a.categoria === 'MEMORIA_AIU');
  const conSubgrupo = bloques.some((b) => b.grupo === activa && b.subgrupoEtiqueta !== '');

  const fijarPct = (b: BloqueAiu, campo: 'pctAdministracion' | 'pctUtilidad', texto: string) => {
    const config = { ...b.config, [campo]: leerPct(texto) };
    const modalidad = config.pctAdministracion > 0 || config.pctUtilidad > 0 ? 'AIU' : 'TODO_COSTO';
    dispatch({ type: 'CONFIGURAR_AIU', clave: b.clave, config: { ...config, modalidad } });
  };

  const continuar = () => {
    if (habilitado && editable) {
      if (totales.administracion + totales.utilidad === 0) {
        toasts.error('Ingrese al menos un porcentaje de administración o utilidad, o responda «No».');
        return;
      }
      if (memorias.length === 0) {
        toasts.error('Cargue la memoria de cálculo de administración y utilidad.');
        return;
      }
    }
    onContinuar();
  };

  return (
    <section className="tarjeta paso">
      <div className="pregunta" data-guia="pregunta-aiu">
        <span className="pregunta__texto">¿Los ítems tienen administración y utilidad?</span>
        <div className="opciones" role="radiogroup" aria-label="¿Los ítems tienen administración y utilidad?">
          <label className="radio radio--grande">
            <input type="radio" name="aiu" disabled={!editable} checked={habilitado} onChange={() => dispatch({ type: 'FIJAR_AIU_HABILITADO', valor: true })} />
            Sí
          </label>
          <label className="radio radio--grande">
            <input type="radio" name="aiu" disabled={!editable} checked={!habilitado} onChange={() => habilitado && setConfirmarCancelar(true)} />
            No
          </label>
        </div>
      </div>

      {habilitado && (
        <>
          <div className="pestanas-pildora pestanas-pildora--izquierda" role="tablist">
            {grupos.map((g) => (
              <button key={g} type="button" role="tab" aria-selected={g === activa} className={`pestana-pildora${g === activa ? ' pestana-pildora--activa' : ''}`} onClick={() => setPestana(g)}>
                {g || SIN_GRUPO}
              </button>
            ))}
          </div>
          <div className="tabla-contenedor" data-guia="tabla-aiu">
            <table className="tabla tabla--centrada">
              <thead>
                <tr>
                  {conSubgrupo && <th>Subgrupo</th>}
                  <th>Clasificación</th>
                  <th>Costo directo</th>
                  <th>% administración</th>
                  <th>% utilidad</th>
                  <th>Administración</th>
                  <th>Utilidad</th>
                </tr>
              </thead>
              <tbody>
                {bloques
                  .filter((b) => b.grupo === activa)
                  .map((b) => (
                    <tr key={b.clave}>
                      {conSubgrupo && <td>{b.subgrupoEtiqueta || '—'}</td>}
                      <td>{b.clasificacion}</td>
                      <td className="num">{moneda(b.costoDirecto)}</td>
                      <td>
                        <input type="number" min={0} max={100} step="0.01" aria-label={`% administración ${b.clave}`} disabled={!editable} value={pctTexto(b.config.pctAdministracion)} onChange={(e) => fijarPct(b, 'pctAdministracion', e.target.value)} />
                      </td>
                      <td>
                        <input type="number" min={0} max={100} step="0.01" aria-label={`% utilidad ${b.clave}`} disabled={!editable} value={pctTexto(b.config.pctUtilidad)} onChange={(e) => fijarPct(b, 'pctUtilidad', e.target.value)} />
                      </td>
                      <td className="num">{moneda(b.administracion)}</td>
                      <td className="num">{moneda(b.utilidad)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <dl className="metricas">
            <div>
              <dt>Costo directo</dt>
              <dd>{moneda(totales.costoDirecto)}</dd>
            </div>
            <div>
              <dt>Administración</dt>
              <dd>{moneda(totales.administracion)}</dd>
            </div>
            <div>
              <dt>Utilidad</dt>
              <dd>{moneda(totales.utilidad)}</dd>
            </div>
            <div>
              <dt>Valor total del proceso</dt>
              <dd>{moneda(totales.valorTotalProceso)}</dd>
            </div>
          </dl>
          <div className="dos-columnas" data-guia="memoria">
            <ZonaCarga titulo="Carga memoria de cálculo" deshabilitada={!editable} onArchivos={adjuntar} />
            <ArchivosCargados archivos={memorias} editable={editable} onQuitar={(id) => dispatch({ type: 'QUITAR_ADJUNTO', id })} />
          </div>
        </>
      )}

      <div className={habilitado ? 'pie-paso' : 'pie-paso pie-paso--centrado'}>
        {habilitado && editable && (
          <button type="button" className="boton boton--secundario" onClick={() => setConfirmarCancelar(true)}>
            Cancelar administración y utilidad
          </button>
        )}
        <button type="button" className="boton" onClick={continuar} data-guia="continuar">
          Continuar
        </button>
      </div>

      <Confirmar
        abierto={confirmarCancelar}
        titulo="Cancelar administración y utilidad"
        mensaje="Se descartarán los porcentajes ingresados y la memoria de cálculo cargada. ¿Desea continuar?"
        textoConfirmar="Sí, cancelar"
        textoCancelar="No"
        onCancelar={() => setConfirmarCancelar(false)}
        onConfirmar={() => {
          dispatch({ type: 'FIJAR_AIU_HABILITADO', valor: false });
          setConfirmarCancelar(false);
        }}
      />
    </section>
  );
}
