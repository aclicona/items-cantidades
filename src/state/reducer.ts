/** Transiciones inmutables del módulo. Ver docs/SPEC.md §2. */
import { claveAiu, precioReferenteUnitario } from '../domain/calculos';
import { extraerAiuDeItems } from '../domain/plantilla';
import type {
  Adjunto,
  ConfigAiu,
  DatosProceso,
  EstadoModulo,
  EstadoProceso,
  FuentePrecio,
  Item,
  TipoAceptacion,
} from '../domain/types';

export type Accion =
  | { type: 'CARGAR'; estado: EstadoProceso }
  | { type: 'ACTUALIZAR_DATOS'; datos: Partial<DatosProceso> }
  | { type: 'GUARDAR_ITEM'; item: Item }
  | { type: 'ELIMINAR_ITEMS'; ids: readonly string[] }
  | { type: 'ANEXAR_ITEMS'; items: readonly Item[] }
  | { type: 'APLICAR_FUENTE_TODOS'; fuente: FuentePrecio }
  | { type: 'ASIGNAR_TRM'; trm: Readonly<Record<string, number>>; aplicarATodos: boolean }
  | { type: 'CONFIGURAR_AIU'; clave: string; config: ConfigAiu }
  | { type: 'FIJAR_AIU_HABILITADO'; valor: boolean }
  | { type: 'FIJAR_REAJUSTE'; valor: number }
  | { type: 'FIJAR_ACEPTACION'; tipo: TipoAceptacion }
  | { type: 'AGREGAR_ADJUNTO'; adjunto: Adjunto }
  | { type: 'QUITAR_ADJUNTO'; id: string }
  | { type: 'ENVIAR_REVISION'; fecha: string }
  | { type: 'REVISAR'; rol: string; comentario: string; fecha: string }
  | { type: 'RECHAZAR'; rol: string; comentario: string; fecha: string };

const EDITABLES: readonly EstadoModulo[] = ['EN_EDICION', 'RECHAZADO'];

export const esEditable = (estado: EstadoModulo): boolean => EDITABLES.includes(estado);

const FUENTES_APU: readonly FuentePrecio[] = ['APU_HOMOLOGADO', 'APU_GENERICO'];

/** «Aplicar a todos» solo asigna la fuente donde produce un precio válido para el tipo de ítem. */
function fuenteAplicable(item: Item, fuente: FuentePrecio): boolean {
  const esBin = item.clasificacion === 'BIN';
  if (esBin && FUENTES_APU.includes(fuente)) return false;
  if (!esBin && fuente === 'APLICATIVO_BIENES') return false;
  const precio = precioReferenteUnitario({ ...item, fuentePrecio: fuente });
  if (precio === null) return false;
  return esBin && fuente === 'APLICATIVO_BIENES' ? precio >= 0 : precio > 0;
}

function soloEditable(estado: EstadoProceso, siguiente: () => EstadoProceso): EstadoProceso {
  return esEditable(estado.estado) ? siguiente() : estado;
}

/** Conserva solo la configuración A&U de claves que siguen existiendo. */
function podarAiu(items: readonly Item[], aiu: EstadoProceso['aiu']): EstadoProceso['aiu'] {
  const vigentes = new Set(items.map(claveAiu));
  return Object.fromEntries(Object.entries(aiu).filter(([clave]) => vigentes.has(clave)));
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
        return { ...estado, items, aiu: podarAiu(items, estado.aiu) };
      });

    case 'ANEXAR_ITEMS':
      return soloEditable(estado, () => ({
        ...estado,
        items: [...estado.items, ...accion.items],
        // La configuración ya definida por el usuario prevalece sobre la de la plantilla.
        aiu: { ...extraerAiuDeItems(accion.items), ...estado.aiu },
        aiuHabilitado: estado.aiuHabilitado || Object.keys(extraerAiuDeItems(accion.items)).length > 0,
      }));

    case 'APLICAR_FUENTE_TODOS':
      return soloEditable(estado, () => ({
        ...estado,
        items: estado.items.map((i) => (fuenteAplicable(i, accion.fuente) ? { ...i, fuentePrecio: accion.fuente } : i)),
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
      // «No» / «Cancelar administración y utilidad» descarta los porcentajes y la memoria de cálculo.
      return soloEditable(estado, () =>
        accion.valor
          ? { ...estado, aiuHabilitado: true }
          : { ...estado, aiuHabilitado: false, aiu: {}, adjuntos: estado.adjuntos.filter((a) => a.categoria !== 'MEMORIA_AIU') },
      );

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

    default:
      return estado;
  }
}
