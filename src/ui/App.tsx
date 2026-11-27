import { useState } from 'react';
import { calcularTotales } from '../domain/calculos';
import type { TipoSolicitud } from '../domain/types';
import { ETIQUETA_ESTADO } from '../domain/types';
import { determinarMetodologia } from '../domain/validaciones';
import { useProceso, type Rol } from '../state/ProcesoContext';
import { esEditable } from '../state/reducer';
import { EstadoIndicador } from './components/EstadoIndicador';
import { Confirmar } from './components/Modal';
import { moneda } from './format';
import { Paso1Listado } from './steps/Paso1Listado';
import { Paso2Aiu } from './steps/Paso2Aiu';
import { Paso3Reajuste } from './steps/Paso3Reajuste';
import { Paso4Aceptacion } from './steps/Paso4Aceptacion';
import { Paso5Documentos } from './steps/Paso5Documentos';

const PASOS = ['Listado artículos y cantidades', 'Administración y utilidad', 'Valor de reajuste', 'Tipo de aceptación', 'Anexar documentos soporte'] as const;
const TEXTO_GUARDADO = { cargando: 'Cargando…', guardando: 'Guardando…', guardado: 'Cambios guardados', error: 'Error al guardar' } as const;

function Encabezado() {
  const { estado, rol, cambiarRol, guardado } = useProceso();
  return (
    <header className="encabezado">
      <div className="encabezado__marca">
        <span className="logo">GenIA</span>
        <span className="encabezado__modulo">Estudios previos · Ítems y cantidades</span>
      </div>
      <div className="encabezado__estado">
        <span className="encabezado__documento" data-estado={estado.estado}>
          Estado del documento: <EstadoIndicador valor={estado.estado} />
        </span>
        <span className={guardado === 'error' ? 'texto-error' : 'ayuda'}>{TEXTO_GUARDADO[guardado]}</span>
        <label className="filtro">
          <span>Rol</span>
          <select value={rol} onChange={(e) => cambiarRol(e.target.value as Rol)}>
            <option>Requeridor</option>
            <option>Negociador</option>
          </select>
        </label>
      </div>
    </header>
  );
}

/** Panel lateral con la información general del proceso; editable para simular escenarios. */
function PanelProceso() {
  const { estado, dispatch, reiniciar } = useProceso();
  const [confirmar, setConfirmar] = useState(false);
  const d = estado.datos;
  const totales = calcularTotales(estado.items, estado.aiu);
  const bloqueado = !esEditable(estado.estado);

  return (
    <aside className="panel">
      <h2>Información general</h2>
      <dl className="panel__datos">
        <dt>ID</dt>
        <dd>{d.crw}</dd>
        <dt>Objeto</dt>
        <dd>{d.objeto}</dd>
        <dt>Presupuesto (UI)</dt>
        <dd>{moneda(d.presupuestoUi)}</dd>
        <dt>Valor total del proceso</dt>
        <dd>{moneda(totales.valorTotalProceso)}</dd>
      </dl>
      <h3>Parámetros de simulación</h3>
      <label className="campo">
        <span>Tipo de solicitud</span>
        <select disabled={bloqueado} value={d.tipoSolicitud} onChange={(e) => dispatch({ type: 'ACTUALIZAR_DATOS', datos: { tipoSolicitud: e.target.value as TipoSolicitud } })}>
          <option value="NUEVA_NECESIDAD">Nueva necesidad</option>
          <option value="RENOVACION">Renovación</option>
        </select>
      </label>
      <label className="casilla">
        <input type="checkbox" disabled={bloqueado} checked={d.tractoSucesivo} onChange={(e) => dispatch({ type: 'ACTUALIZAR_DATOS', datos: { tractoSucesivo: e.target.checked } })} />
        Tracto sucesivo / recurrente
      </label>
      <label className="casilla">
        <input type="checkbox" disabled={bloqueado} checked={d.categoriaAplicaApu} onChange={(e) => dispatch({ type: 'ACTUALIZAR_DATOS', datos: { categoriaAplicaApu: e.target.checked } })} />
        La categoría aplica elaboración de APU
      </label>
      <p className="ayuda">
        Metodología de validación: <strong>Tipo {determinarMetodologia(d)}</strong>
      </p>
      <button type="button" className="boton boton--secundario boton--bloque" onClick={() => setConfirmar(true)}>
        Reiniciar proceso de demostración
      </button>
      <Confirmar
        abierto={confirmar}
        titulo="Reiniciar"
        mensaje="Se eliminarán los ítems, configuraciones, adjuntos e historial guardados en este navegador."
        textoConfirmar="Reiniciar"
        onCancelar={() => setConfirmar(false)}
        onConfirmar={() => {
          void reiniciar();
          setConfirmar(false);
        }}
      />
    </aside>
  );
}

export function App() {
  const { estado, editable, error, guardado } = useProceso();
  const [paso, setPaso] = useState(0);
  const [alcanzado, setAlcanzado] = useState(0);
  // En solo lectura se navega libremente; en edición se avanza con «Continuar» (paso 1 valida).
  const libre = !editable || estado.estado !== 'EN_EDICION';

  const irA = (n: number) => {
    setPaso(n);
    setAlcanzado((a) => Math.max(a, n));
  };

  if (guardado === 'cargando') return <p className="cargando">Cargando módulo…</p>;

  return (
    <div className="app">
      <Encabezado />
      {error && (
        <p className="alerta alerta--error" role="alert">
          {error}
        </p>
      )}
      <div className="contenido">
        <PanelProceso />
        <main className="principal">
          <nav className="pasos" aria-label="Pasos del módulo">
            {PASOS.map((titulo, i) => (
              <button
                key={titulo}
                type="button"
                className={`pasos__item${i === paso ? ' pasos__item--activo' : ''}${i < paso ? ' pasos__item--hecho' : ''}`}
                aria-current={i === paso ? 'step' : undefined}
                disabled={!libre && i > alcanzado}
                onClick={() => setPaso(i)}
              >
                <span className="pasos__numero">{i + 1}</span>
                {titulo}
              </button>
            ))}
          </nav>
          {!editable && (
            <p className="alerta alerta--info">Modo solo lectura: el módulo está {ETIQUETA_ESTADO[estado.estado].toLowerCase()} o el rol activo no es el Requeridor.</p>
          )}

          {paso === 0 && <Paso1Listado onContinuar={() => irA(1)} />}
          {paso === 1 && <Paso2Aiu />}
          {paso === 2 && <Paso3Reajuste />}
          {paso === 3 && <Paso4Aceptacion />}
          {paso === 4 && <Paso5Documentos />}

          {paso > 0 && (
            <div className="paso__pie">
              <button type="button" className="boton boton--secundario" onClick={() => setPaso(paso - 1)}>
                Atrás
              </button>
              {paso < PASOS.length - 1 && (
                <button type="button" className="boton" onClick={() => irA(paso + 1)}>
                  Continuar
                </button>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
