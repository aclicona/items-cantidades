import { useMemo, useState } from 'react';
import { aiuHabilitado, resumirGruposAiu, validarAiu, type GrupoAiu } from '../../domain/aiu';
import { calcularAiu, calcularTotales, redondear2, type BloqueAiu } from '../../domain/calculos';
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

/** Paso 2 V2 — Administración y utilidad, habilitable por Grupo o zona (#930428, #1094479, #1035988, #1071439). */
export function Paso2Aiu({ onContinuar }: Props) {
  const { estado, dispatch, editable } = useProceso();
  const toasts = useToasts();
  const adjuntar = useAdjuntar('MEMORIA_AIU');
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  const [grupoADescartar, setGrupoADescartar] = useState<GrupoAiu | null>(null);
  const [intentoContinuar, setIntentoContinuar] = useState(false);
  const bloques = useMemo(() => calcularAiu(estado.items, estado.aiu), [estado.items, estado.aiu]);
  const grupos = useMemo(() => resumirGruposAiu(bloques), [bloques]);
  const totales = useMemo(() => calcularTotales(estado.items, estado.aiu), [estado.items, estado.aiu]);
  const pendientes = useMemo(() => validarAiu(estado), [estado]);
  const [pestana, setPestana] = useState<string | null>(null);
  const activo = grupos.find((g) => g.grupo === pestana) ?? grupos[0] ?? null;
  const habilitado = aiuHabilitado(estado);
  const memorias = estado.adjuntos.filter((a) => a.categoria === 'MEMORIA_AIU');
  const gruposConAiu = grupos.filter((g) => g.habilitado).length;

  const fijarPct = (b: BloqueAiu, campo: 'pctAdministracion' | 'pctUtilidad', texto: string) => {
    // El bloque pertenece a un grupo con A&U: queda en modalidad AIU aunque el porcentaje sea 0.
    dispatch({ type: 'CONFIGURAR_AIU', clave: b.clave, config: { ...b.config, [campo]: leerPct(texto), modalidad: 'AIU' } });
  };

  const fijarGrupo = (g: GrupoAiu, valor: boolean) => {
    if (!valor && g.conPorcentajes) {
      setGrupoADescartar(g);
      return;
    }
    dispatch({ type: 'FIJAR_AIU_GRUPO', grupo: g.grupo, habilitado: valor });
  };

  const continuar = () => {
    if (habilitado && editable && pendientes.length > 0) {
      setIntentoContinuar(true);
      toasts.error(pendientes.length === 1 ? pendientes[0] : `Hay ${pendientes.length} pendientes en administración y utilidad. Revíselos antes de continuar.`);
      return;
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
        {habilitado && grupos.length > 0 && (
          <span className="pregunta__resumen">
            Grupos con A&amp;U: <strong>{gruposConAiu}</strong> de {grupos.length}
          </span>
        )}
      </div>

      {habilitado && activo && (
        <>
          <p className="ayuda">Indique en cada grupo si tiene administración y utilidad. Los grupos marcados con «No» se presupuestan a todo costo.</p>
          <div className="pestanas-pildora pestanas-pildora--izquierda" role="tablist" data-guia="grupos-aiu">
            {grupos.map((g) => (
              <button
                key={g.grupo}
                type="button"
                role="tab"
                aria-selected={g.grupo === activo.grupo}
                className={`pestana-pildora${g.grupo === activo.grupo ? ' pestana-pildora--activa' : ''}`}
                onClick={() => setPestana(g.grupo)}
              >
                {g.grupo || SIN_GRUPO}
                <span className={`estado-grupo${g.habilitado ? ' estado-grupo--aiu' : ''}`}>{g.habilitado ? 'A&U' : 'Todo costo'}</span>
              </button>
            ))}
          </div>
          <PanelGrupo grupo={activo} editable={editable} onFijar={(v) => fijarGrupo(activo, v)} onPct={fijarPct} />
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

      {intentoContinuar && editable && pendientes.length > 0 && (
        <div className="pendientes" role="alert">
          <strong>Pendiente para continuar:</strong>
          <ul>
            {pendientes.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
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
        mensaje="Se descartarán los porcentajes de todos los grupos y la memoria de cálculo cargada. ¿Desea continuar?"
        textoConfirmar="Sí, cancelar"
        textoCancelar="No"
        onCancelar={() => setConfirmarCancelar(false)}
        onConfirmar={() => {
          dispatch({ type: 'FIJAR_AIU_HABILITADO', valor: false });
          setConfirmarCancelar(false);
        }}
      />
      <Confirmar
        abierto={grupoADescartar !== null}
        titulo="Grupo sin administración y utilidad"
        mensaje={`Se descartarán los porcentajes del grupo «${grupoADescartar?.grupo || SIN_GRUPO}» y sus ítems quedarán a todo costo. ¿Desea continuar?`}
        textoConfirmar="Sí, quitar"
        textoCancelar="No"
        onCancelar={() => setGrupoADescartar(null)}
        onConfirmar={() => {
          if (grupoADescartar) dispatch({ type: 'FIJAR_AIU_GRUPO', grupo: grupoADescartar.grupo, habilitado: false });
          setGrupoADescartar(null);
        }}
      />
    </section>
  );
}

interface PanelGrupoProps {
  readonly grupo: GrupoAiu;
  readonly editable: boolean;
  readonly onFijar: (habilitado: boolean) => void;
  readonly onPct: (b: BloqueAiu, campo: 'pctAdministracion' | 'pctUtilidad', texto: string) => void;
}

/** Panel de un grupo: «¿Este grupo tiene A&U?» y, si aplica, porcentajes por Subgrupo + Clasificación. */
function PanelGrupo({ grupo, editable, onFijar, onPct }: PanelGrupoProps) {
  const nombre = grupo.grupo || SIN_GRUPO;
  const conSubgrupo = grupo.bloques.some((b) => b.subgrupoEtiqueta !== '');
  return (
    <div className="grupo-aiu" role="tabpanel" aria-label={nombre}>
      <div className="grupo-aiu__cabecera">
        <div>
          <h3 className="grupo-aiu__nombre">{nombre}</h3>
          <span className="ayuda">Costo directo del grupo: {moneda(grupo.costoDirecto)}</span>
        </div>
        <div className="segmentado" role="radiogroup" aria-label={`¿El grupo ${nombre} tiene administración y utilidad?`} data-guia="interruptor-grupo">
          <span className="segmentado__pregunta">¿Este grupo tiene administración y utilidad?</span>
          <label className={grupo.habilitado ? 'segmentado__opcion segmentado__opcion--activa' : 'segmentado__opcion'}>
            <input type="radio" name={`aiu-grupo-${nombre}`} disabled={!editable} checked={grupo.habilitado} onChange={() => onFijar(true)} />
            Sí
          </label>
          <label className={grupo.habilitado ? 'segmentado__opcion' : 'segmentado__opcion segmentado__opcion--activa'}>
            <input type="radio" name={`aiu-grupo-${nombre}`} disabled={!editable} checked={!grupo.habilitado} onChange={() => onFijar(false)} />
            No
          </label>
        </div>
      </div>
      {grupo.habilitado ? (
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
              {grupo.bloques.map((b) => (
                <tr key={b.clave}>
                  {conSubgrupo && <td>{b.subgrupoEtiqueta || '—'}</td>}
                  <td>{b.clasificacion}</td>
                  <td className="num">{moneda(b.costoDirecto)}</td>
                  <td>
                    <input type="number" min={0} max={100} step="0.01" aria-label={`% administración ${b.clave}`} disabled={!editable} value={pctTexto(b.config.pctAdministracion)} onChange={(e) => onPct(b, 'pctAdministracion', e.target.value)} />
                  </td>
                  <td>
                    <input type="number" min={0} max={100} step="0.01" aria-label={`% utilidad ${b.clave}`} disabled={!editable} value={pctTexto(b.config.pctUtilidad)} onChange={(e) => onPct(b, 'pctUtilidad', e.target.value)} />
                  </td>
                  <td className="num">{moneda(b.administracion)}</td>
                  <td className="num">{moneda(b.utilidad)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="grupo-aiu__todo-costo">Los ítems de este grupo se presupuestan a todo costo: no se calcula administración ni utilidad.</p>
      )}
    </div>
  );
}
