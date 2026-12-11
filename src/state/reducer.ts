/** Transiciones inmutables del módulo. Ver docs/SPEC.md §2. */
import { CONFIG_AIU_DEFECTO, claveAiu } from '../domain/calculos';
import { aplicarHomologacionItems, atenderSolicitudes, codigosPendientes, podarSolicitudes } from '../domain/homologacion';
import { extraerAiuDeItems } from '../domain/plantilla';
import type {
  Adjunto,
  ConfigAiu,
  DatosProceso,
  EstadoModulo,
  EstadoProceso,
  Item,
  RegistroDocumentoApu,
  SolicitudHomologacion,
  TipoAceptacion,
} from '../domain/types';

export type Accion =
  | { type: 'CARGAR'; estado: EstadoProceso }
  | { type: 'ACTUALIZAR_DATOS'; datos: Partial<DatosProceso> }
  | { type: 'GUARDAR_ITEM'; item: Item }
  | { type: 'ELIMINAR_ITEMS'; ids: readonly string[] }
  | { type: 'ANEXAR_ITEMS'; items: readonly Item[] }
  | { type: 'ASIGNAR_TRM'; trm: Readonly<Record<string, number>>; aplicarATodos: boolean }
  | { type: 'CONFIGURAR_AIU'; clave: string; config: ConfigAiu }
  | { type: 'FIJAR_AIU_HABILITADO'; valor: boolean }
  | { type: 'FIJAR_AIU_GRUPO'; grupo: string; habilitado: boolean }
  | { type: 'REGISTRAR_DOCUMENTO_APU'; documento: RegistroDocumentoApu | null }
  | { type: 'FIJAR_REAJUSTE'; valor: number }
  | { type: 'FIJAR_ACEPTACION'; tipo: TipoAceptacion }
  | { type: 'AGREGAR_ADJUNTO'; adjunto: Adjunto }
  | { type: 'QUITAR_ADJUNTO'; id: string }
  | { type: 'ENVIAR_REVISION'; fecha: string }
  | { type: 'REVISAR'; rol: string; comentario: string; fecha: string }
  | { type: 'RECHAZAR'; rol: string; comentario: string; fecha: string }
  | { type: 'VOLVER_A_EDICION'; fecha: string }
  | { type: 'SOLICITAR_HOMOLOGACION'; solicitudes: readonly SolicitudHomologacion[] }
  | { type: 'ATENDER_HOMOLOGACIONES'; fecha: string };

const EDITABLES: readonly EstadoModulo[] = ['EN_EDICION', 'RECHAZADO'];

export const esEditable = (estado: EstadoModulo): boolean => EDITABLES.includes(estado);

function soloEditable(estado: EstadoProceso, siguiente: () => EstadoProceso): EstadoProceso {
  return esEditable(estado.estado) ? siguiente() : estado;
}

/**
 * Marca los bloques de los grupos indicados como AIU (conservando sus porcentajes) o, al
 * deshabilitarlos, los deja a todo costo y sin porcentajes. `grupos = null` aplica a todos.
 */
function fijarAiuGrupos(estado: EstadoProceso, grupos: ReadonlySet<string> | null, habilitado: boolean): EstadoProceso['aiu'] {
  const claves = new Set(estado.items.filter((i) => grupos === null || grupos.has(i.grupo.trim())).map(claveAiu));
  const cambios = Object.fromEntries(
    [...claves].map((clave): [string, ConfigAiu] => [
      clave,
      habilitado ? { ...(estado.aiu[clave] ?? CONFIG_AIU_DEFECTO), modalidad: 'AIU' } : CONFIG_AIU_DEFECTO,
    ]),
  );
  return { ...estado.aiu, ...cambios };
}

/** Conserva solo la configuración A&U de claves que siguen existiendo. */
function podarAiu(items: readonly Item[], aiu: EstadoProceso['aiu']): EstadoProceso['aiu'] {
  const vigentes = new Set(items.map(claveAiu));
  return Object.fromEntries(Object.entries(aiu).filter(([clave]) => vigentes.has(clave)));
}

/** Registra solicitudes nuevas; ignora códigos que ya esperan respuesta del equipo GIP. */
function solicitarHomologacion(estado: EstadoProceso, nuevas: readonly SolicitudHomologacion[]): EstadoProceso {
  const previas = estado.solicitudesHomologacion ?? [];
  const pendientes = codigosPendientes(previas);
  const agregar = nuevas.filter((s) => !pendientes.has(s.codigo));
  return agregar.length === 0 ? estado : { ...estado, solicitudesHomologacion: [...previas, ...agregar] };
}

/** Respuesta simulada del equipo GIP: homologa lo pendiente y lleva los ítems al APU homologado. */
function atenderHomologaciones(estado: EstadoProceso, fecha: string): EstadoProceso {
  const previas = estado.solicitudesHomologacion ?? [];
  if (codigosPendientes(previas).size === 0) return estado;
  const solicitudes = atenderSolicitudes(previas, fecha);
  const recientes = solicitudes.filter((s, i) => s !== previas[i]);
  return { ...estado, solicitudesHomologacion: solicitudes, items: aplicarHomologacionItems(estado.items, recientes) };
}

export function reducer(estado: EstadoProceso, accion: Accion): EstadoProceso {
  switch (accion.type) {
    case 'CARGAR':
      return accion.estado;

    case 'ACTUALIZAR_DATOS':
      return { ...estado, datos: { ...estado.datos, ...accion.datos } };

    case 'GUARDAR_ITEM':
      return soloEditable(estado, () => {
        const existe = estado.items.some((i) => i.id === accion.item.id);
        const items = existe
          ? estado.items.map((i) => (i.id === accion.item.id ? accion.item : i))
          : [...estado.items, accion.item];
        return { ...estado, items, aiu: podarAiu(items, estado.aiu) };
      });

    case 'ELIMINAR_ITEMS':
      return soloEditable(estado, () => {
        const ids = new Set(accion.ids);
        const items = estado.items.filter((i) => !ids.has(i.id));
        const solicitudes = podarSolicitudes(estado.solicitudesHomologacion, items);
        return { ...estado, items, aiu: podarAiu(items, estado.aiu), ...(solicitudes ? { solicitudesHomologacion: solicitudes } : {}) };
      });

    case 'ANEXAR_ITEMS':
      return soloEditable(estado, () => ({
        ...estado,
        items: [...estado.items, ...accion.items],
        // La configuración ya definida por el usuario prevalece sobre la de la plantilla.
        aiu: { ...extraerAiuDeItems(accion.items), ...estado.aiu },
        aiuHabilitado: estado.aiuHabilitado || Object.keys(extraerAiuDeItems(accion.items)).length > 0,
      }));

    case 'ASIGNAR_TRM':
      return soloEditable(estado, () => {
        const validas = Object.fromEntries(Object.entries(accion.trm).filter(([, v]) => Number.isFinite(v) && v > 0));
        return {
          ...estado,
          trmPorMoneda: { ...(estado.trmPorMoneda ?? {}), ...validas },
          items: accion.aplicarATodos
            ? estado.items.map((i) => (i.moneda in validas ? { ...i, trm: validas[i.moneda] } : i))
            : estado.items,
        };
      });

    case 'FIJAR_AIU_HABILITADO':
      // «Sí» marca todos los grupos con A&U (luego se desmarcan los que no aplican).
      // «No» / «Cancelar administración y utilidad» descarta los porcentajes y la memoria de cálculo.
      return soloEditable(estado, () =>
        accion.valor
          ? { ...estado, aiuHabilitado: true, aiu: fijarAiuGrupos(estado, null, true) }
          : { ...estado, aiuHabilitado: false, aiu: {}, adjuntos: estado.adjuntos.filter((a) => a.categoria !== 'MEMORIA_AIU') },
      );

    case 'FIJAR_AIU_GRUPO':
      return soloEditable(estado, () => ({
        ...estado,
        aiuHabilitado: estado.aiuHabilitado || accion.habilitado,
        aiu: fijarAiuGrupos(estado, new Set([accion.grupo.trim()]), accion.habilitado),
      }));

    case 'REGISTRAR_DOCUMENTO_APU':
      return soloEditable(estado, () => ({ ...estado, documentoApu: accion.documento }));

    case 'CONFIGURAR_AIU':
      return soloEditable(estado, () => ({ ...estado, aiu: { ...estado.aiu, [accion.clave]: accion.config } }));

    case 'FIJAR_REAJUSTE':
      return soloEditable(estado, () => ({ ...estado, reajuste: Math.max(0, accion.valor) }));

    case 'FIJAR_ACEPTACION':
      return soloEditable(estado, () => ({ ...estado, tipoAceptacion: accion.tipo }));

    case 'AGREGAR_ADJUNTO':
      return soloEditable(estado, () => ({ ...estado, adjuntos: [...estado.adjuntos, accion.adjunto] }));

    case 'QUITAR_ADJUNTO':
      return soloEditable(estado, () => ({ ...estado, adjuntos: estado.adjuntos.filter((a) => a.id !== accion.id) }));

    case 'ENVIAR_REVISION':
      return soloEditable(estado, () => ({
        ...estado,
        estado: 'EN_REVISION',
        historial: [
          ...estado.historial,
          { fecha: accion.fecha, rol: 'Requeridor', decision: 'ENVIADO', comentario: 'Envío de módulo Ítems y cantidades a revisión' },
        ],
      }));

    case 'REVISAR':
      if (estado.estado !== 'EN_REVISION') return estado;
      // El piloto modela un único revisor (último de la secuencia): «Revisado» finaliza.
      return {
        ...estado,
        estado: 'FINALIZADO',
        historial: [...estado.historial, { fecha: accion.fecha, rol: accion.rol, decision: 'REVISADO', comentario: accion.comentario }],
      };

    case 'RECHAZAR':
      if (estado.estado !== 'EN_REVISION' || accion.comentario.trim() === '') return estado;
      return {
        ...estado,
        estado: 'RECHAZADO',
        historial: [...estado.historial, { fecha: accion.fecha, rol: accion.rol, decision: 'RECHAZADO', comentario: accion.comentario }],
      };

    case 'VOLVER_A_EDICION':
      // «Editar»: el Requeridor retoma un módulo en revisión o finalizado; debe enviarlo de nuevo a revisión.
      if (estado.estado !== 'EN_REVISION' && estado.estado !== 'FINALIZADO') return estado;
      return {
        ...estado,
        estado: 'EN_EDICION',
        historial: [
          ...estado.historial,
          { fecha: accion.fecha, rol: 'Requeridor', decision: 'REABIERTO', comentario: 'El Requeridor volvió el módulo a «En edición»' },
        ],
      };

    case 'SOLICITAR_HOMOLOGACION':
      return soloEditable(estado, () => solicitarHomologacion(estado, accion.solicitudes));

    case 'ATENDER_HOMOLOGACIONES':
      // Cambia APU y precios de los ítems: solo con el módulo en edición (en el piloto no llega en revisión).
      return soloEditable(estado, () => atenderHomologaciones(estado, accion.fecha));

    default:
      return estado;
  }
}
