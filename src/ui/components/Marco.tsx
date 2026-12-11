/** Marco de la pantalla V2: encabezado, «Información general», barra de estado y stepper. */
import {
  ArrowRight,
  BadgeDollarSign,
  BookText,
  Bot,
  CalendarDays,
  Check,
  CircleHelp,
  CalendarSearch,
  ChevronLeft,
  ClipboardCheck,
  FileClock,
  FileSearch,
  FileText,
  Flag,
  FolderOpen,
  Hash,
  ListChecks,
  ListTodo,
  Menu,
  Pencil,
  Tag,
  UserRound,
} from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { calcularTotales } from '../../domain/calculos';
import { codigosPendientes } from '../../domain/homologacion';
import type { TipoSolicitud } from '../../domain/types';
import { determinarMetodologia } from '../../domain/validaciones';
import { useProceso, type Rol } from '../../state/ProcesoContext';
import { useToasts } from './Toasts';
import { esEditable } from '../../state/reducer';
import { moneda } from '../format';
import { EstadoIndicador } from './EstadoIndicador';
import { Confirmar, Modal } from './Modal';

export const USUARIO_PILOTO = 'USUARIO PILOTO';
const ROLES: readonly Rol[] = ['Requeridor', 'Negociador'];
const ETIQUETA_SOLICITUD: Readonly<Record<TipoSolicitud, string>> = { NUEVA_NECESIDAD: 'NUEVA NECESIDAD', RENOVACION: 'RENOVACIÓN' };
const ENTERO = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

interface EncabezadoProps {
  readonly puedeVolver: boolean;
  readonly onVolver: () => void;
  readonly onMenu: () => void;
}

export function Encabezado({ puedeVolver, onVolver, onMenu }: EncabezadoProps) {
  const { rol, cambiarRol, guardado } = useProceso();
  return (
    <header className="encabezado">
      <div className="encabezado__izq">
        <button type="button" className="boton-menu" aria-label="Mostrar u ocultar información general" onClick={onMenu}>
          <Menu size={40} strokeWidth={2.2} />
        </button>
        <button type="button" className="boton boton--volver" disabled={!puedeVolver} onClick={onVolver}>
          <ChevronLeft size={26} /> Volver
        </button>
      </div>
      <div className="encabezado__centro">
        <span className="encabezado__marca">GenIA</span>
        <span className="encabezado__divisor" aria-hidden="true" />
        <span className="encabezado__empresa">epm</span>
        <span className="encabezado__divisor" aria-hidden="true" />
        <span className="encabezado__modulo">Ítems y cantidades</span>
      </div>
      <div className="encabezado__der">
        <span className="encabezado__asistente" title="Asistente GenIA (fuera del alcance del piloto)">
          <Bot size={30} />
        </span>
        <div className="encabezado__usuario">
          <div className="encabezado__nombre">{USUARIO_PILOTO}</div>
          <select className="encabezado__rol" aria-label="Rol activo" value={rol} onChange={(e) => cambiarRol(e.target.value as Rol)}>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <div className="encabezado__guardado">{guardado === 'guardando' ? 'Guardando…' : guardado === 'error' ? 'Error al guardar' : ''}</div>
        </div>
        <UserRound size={44} className="encabezado__avatar" />
      </div>
    </header>
  );
}

function Dato({ icono, etiqueta, children }: { readonly icono: ReactNode; readonly etiqueta: string; readonly children: ReactNode }) {
  return (
    <li className="panel__dato">
      <span className="panel__icono">{icono}</span>
      <div>
        <div className="panel__etiqueta">{etiqueta}</div>
        <div className="panel__valor">{children}</div>
      </div>
    </li>
  );
}

export function PanelInformacion({ onReactivarAyudas }: { readonly onReactivarAyudas: () => void }) {
  const { estado, dispatch, reiniciar } = useProceso();
  const toasts = useToasts();
  const [confirmar, setConfirmar] = useState(false);
  const d = estado.datos;
  const pendientes = codigosPendientes(estado.solicitudesHomologacion).size;
  // HU #1059057 C5-C7: el equipo GIP homologa y se notifica al requeridor (en el piloto, con un aviso).
  const simularRespuestaGip = () => {
    dispatch({ type: 'ATENDER_HOMOLOGACIONES', fecha: new Date().toISOString() });
    toasts.exito(`El APU solicitado ha sido homologado por el equipo GIP. Ya puede continuar con el módulo de Ítems y Cantidades del proceso ${d.crw}.`);
  };
  const bloqueado = !esEditable(estado.estado);
  const fuera = 'Fuera del alcance del piloto';

  return (
    <aside className="tarjeta panel">
      <h2 className="panel__titulo">Información general</h2>
      <ul className="panel__lista">
        <Dato icono={<FileText size={28} />} etiqueta="Objeto">{d.objeto}</Dato>
        <Dato icono={<Hash size={28} />} etiqueta="ID">{d.crw}</Dato>
        <Dato icono={<CalendarSearch size={28} />} etiqueta="Fecha fin documentos previos">{d.fechaFinDocumentosPrevios ?? '—'}</Dato>
        <Dato icono={<BadgeDollarSign size={28} />} etiqueta="Presupuesto">
          {moneda(d.presupuestoUi)}
          {d.smmlv !== undefined && <><br />SMMLV {ENTERO.format(d.smmlv)}</>}
        </Dato>
        <Dato icono={<CalendarDays size={28} />} etiqueta="Plazo (días calendario)">{d.plazoDias ?? '—'}</Dato>
        <Dato icono={<Tag size={28} />} etiqueta="Tipo de solicitud">{ETIQUETA_SOLICITUD[d.tipoSolicitud]}</Dato>
        <Dato icono={<ClipboardCheck size={28} />} etiqueta="Tipo de contrato">{d.tipoContrato ?? '—'}</Dato>
        <Dato icono={<BadgeDollarSign size={28} />} etiqueta="Modalidad">{d.modalidad ?? '—'}</Dato>
        <Dato icono={<Flag size={28} />} etiqueta="Fecha de inicio de ejecución">{d.fechaInicioEjecucion ?? '—'}</Dato>
        <Dato icono={<ListChecks size={28} />} etiqueta="Categoría">{d.categoria ?? '—'}</Dato>
      </ul>
      <div className="panel__accesos">
        <button type="button" className="boton boton--contorno-acceso" disabled title={fuera}><ListTodo size={22} /> PAC</button>
        <button type="button" className="boton boton--contorno-acceso" disabled title={fuera}><FileSearch size={22} /> Preparación de la información</button>
        <button type="button" className="boton boton--contorno-acceso" disabled title={fuera}><FolderOpen size={22} /> Documentos previos</button>
      </div>

      <details className="panel__simulacion">
        <summary>Parámetros de simulación (piloto)</summary>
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
        <p className="ayuda">Metodología de validación: <strong>Tipo {determinarMetodologia(d)}</strong></p>
        <p className="ayuda">
          Solicitudes de homologación pendientes: <strong>{pendientes}</strong>
        </p>
        <button
          type="button"
          className="boton boton--secundario boton--bloque"
          disabled={bloqueado || pendientes === 0}
          title={bloqueado ? 'Disponible con el módulo en edición' : undefined}
          onClick={simularRespuestaGip}
        >
          Simular respuesta del equipo GIP
        </button>
        <button type="button" className="boton boton--secundario boton--bloque" onClick={() => setConfirmar(true)}>
          Reiniciar proceso de demostración
        </button>
        <button type="button" className="enlace enlace--bloque" onClick={onReactivarAyudas}>
          Volver a mostrar las ayudas de primer uso
        </button>
      </details>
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

const INSTRUCCIONES: readonly string[] = [
  'Paso 1: agregue los ítems uno a uno o con la carga masiva (descargue la plantilla, diligénciela y cárguela). Para cada ítem indique cantidad, valores de referencia y el precio referente unitario.',
  'Los ítems Pareto (80 % del valor de obra y servicios) aparecen resaltados en verde y, si el proceso lo exige, requieren APU homologado.',
  'Los bienes (BIN) no requieren APU: use el campo «Aplicativo de bienes».',
  'Paso 2: indique si los ítems tienen administración y utilidad y cargue la memoria de cálculo.',
  'Paso 3: registre el valor proyectado de reajuste; si es mayor que cero, cargue su memoria de cálculo.',
  'Paso 4: seleccione el tipo de aceptación. Paso 5: cargue los documentos soporte, previsualice el documento y finalice.',
];

interface BarraEstadoProps {
  readonly ocultarInstrucciones?: boolean;
  readonly onAyuda: () => void;
  /** Se llama después de devolver el módulo a «En edición» con el botón «Editar». */
  readonly onEditado?: () => void;
}

const MENSAJE_EDITAR: Readonly<Partial<Record<string, string>>> = {
  EN_REVISION: 'El módulo se retirará de la revisión en curso y volverá a «En edición».',
  FINALIZADO: 'El módulo dejará de estar finalizado y volverá a «En edición».',
};

export function BarraEstado({ ocultarInstrucciones = false, onAyuda, onEditado }: BarraEstadoProps) {
  const { estado, dispatch, rol } = useProceso();
  const [modal, setModal] = useState<'instrucciones' | 'historial' | 'editar' | null>(null);
  // «Editar» solo aparece para el Requeridor cuando el módulo está en solo lectura (en revisión o finalizado).
  const puedeEditar = rol === 'Requeridor' && !esEditable(estado.estado);
  // El botón «Editar» desaparece al volver a edición: el foco pasa a «Historial» para no perderse.
  const historial = useRef<HTMLButtonElement>(null);
  const editar = () => {
    dispatch({ type: 'VOLVER_A_EDICION', fecha: new Date().toISOString() });
    setModal(null);
    onEditado?.();
    window.requestAnimationFrame(() => historial.current?.focus());
  };
  const totales = calcularTotales(estado.items, estado.aiu);
  const conAiu = totales.administracion + totales.utilidad > 0;
  const desglose = `Costo directo COP ${ENTERO.format(totales.costoDirecto)} + administración COP ${ENTERO.format(totales.administracion)} + utilidad COP ${ENTERO.format(totales.utilidad)}`;

  return (
    <section className="barra-estado" data-guia="estado">
      <h2 className="barra-estado__titulo">Estado del documento</h2>
      <EstadoIndicador valor={estado.estado} />
      <dl className="barra-estado__presupuesto" title={conAiu ? desglose : undefined}>
        <dt>Presupuesto estimado</dt>
        <dd>COP {ENTERO.format(totales.valorTotalProceso)}</dd>
        {conAiu && <dd className="barra-estado__desglose">Incluye A&amp;U</dd>}
      </dl>
      <div className="barra-estado__acciones">
        {puedeEditar && (
          <button type="button" className="boton" onClick={() => setModal('editar')} data-guia="editar">
            <Pencil size={20} /> Editar
          </button>
        )}
        {!ocultarInstrucciones && (
          <button type="button" className="boton boton--brillante" onClick={() => setModal('instrucciones')}>
            <BookText size={20} /> Instrucciones
          </button>
        )}
        <button ref={historial} type="button" className="boton" onClick={() => setModal('historial')}>
          <FileClock size={20} /> Historial
        </button>
        <button type="button" className="boton boton--secundario" onClick={onAyuda} title="Ver la ayuda de este paso">
          <CircleHelp size={20} /> Ayuda
        </button>
      </div>

      <Modal abierto={modal === 'instrucciones'} titulo="Instrucciones" onCerrar={() => setModal(null)}>
        <ol className="instrucciones">
          {INSTRUCCIONES.map((t) => <li key={t}>{t}</li>)}
        </ol>
      </Modal>
      <Confirmar
        abierto={modal === 'editar'}
        titulo="Volver a edición"
        mensaje={`${MENSAJE_EDITAR[estado.estado] ?? 'El módulo volverá a «En edición».'} Podrá modificar los 5 pasos y deberá enviarlo de nuevo a revisión con «Guardar y finalizar».`}
        textoConfirmar="Editar"
        onConfirmar={editar}
        onCancelar={() => setModal(null)}
      />
      <Modal abierto={modal === 'historial'} titulo="Historial de revisión" onCerrar={() => setModal(null)}>
        {estado.historial.length === 0 ? (
          <p className="vacio">El módulo aún no se ha enviado a revisión.</p>
        ) : (
          <table className="tabla tabla--simple">
            <thead>
              <tr><th>Fecha</th><th>Rol</th><th>Decisión</th><th>Comentario</th></tr>
            </thead>
            <tbody>
              {estado.historial.map((h) => (
                <tr key={`${h.fecha}-${h.decision}`}>
                  <td>{new Date(h.fecha).toLocaleString('es-CO')}</td>
                  <td>{h.rol}</td>
                  <td><EstadoIndicador valor={h.decision} compacto /></td>
                  <td className="celda--descripcion">{h.comentario}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Modal>
    </section>
  );
}

export const PASOS = ['Listado artículos y cantidades', 'Administración y utilidad', 'Valor de reajuste', 'Tipo de aceptación', 'Anexar documentos soporte'] as const;

interface StepperProps {
  readonly paso: number;
  readonly alcanzado: number;
  readonly onIr: (paso: number) => void;
}

export function Stepper({ paso, alcanzado, onIr }: StepperProps) {
  return (
    <nav className="stepper" aria-label="Pasos del módulo" data-guia="stepper">
      {PASOS.map((titulo, i) => (
        <div key={titulo} className="stepper__tramo">
          {i > 0 && (
            <span className="stepper__flecha" aria-hidden="true">
              <ArrowRight size={22} strokeWidth={1.6} />
            </span>
          )}
          <button
            type="button"
            className={`stepper__paso${i === paso ? ' stepper__paso--activo' : i < alcanzado ? ' stepper__paso--hecho' : ''}`}
            title={i > alcanzado ? 'Complete las etapas anteriores para habilitar este paso' : undefined}
            aria-current={i === paso ? 'step' : undefined}
            onClick={() => onIr(i)}
          >
            <span className="stepper__circulo">{i < alcanzado && i !== paso ? <Check size={22} strokeWidth={3} aria-label="completado" /> : i + 1}</span>
            <span className="stepper__etiqueta">{titulo}</span>
          </button>
        </div>
      ))}
    </nav>
  );
}
