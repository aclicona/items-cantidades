/**
 * Solicitud de homologación de APU al equipo GIP (HU #1059057, HU #1084527 C7, HU #1093825).
 * En el piloto la respuesta del equipo GIP se simula: el APU homologado es una copia del genérico con
 * su propio código GIP, el genérico queda inactivo y los ítems pasan al homologado (HU #1059057 C7).
 */
import type { Apu, Item, SolicitudHomologacion } from './types';

export type { SolicitudHomologacion } from './types';

type BuscarApus = (codigo: number) => readonly Apu[];

export interface ContextoSolicitud {
  readonly fecha: string;
  readonly solicitante: string;
}

/** Códigos de artículo con una solicitud sin respuesta del equipo GIP. */
export function codigosPendientes(solicitudes: readonly SolicitudHomologacion[] | undefined): ReadonlySet<number> {
  return new Set((solicitudes ?? []).filter((s) => s.estado === 'PENDIENTE').map((s) => s.codigo));
}

/** Una solicitud por código, con el genérico seleccionado (o el primero). Omite ítems sin genérico. */
export function crearSolicitudes(items: readonly Item[], apusDe: BuscarApus, contexto: ContextoSolicitud): SolicitudHomologacion[] {
  const porCodigo = new Map<number, SolicitudHomologacion>();
  for (const item of items) {
    if (porCodigo.has(item.codigo)) continue;
    const genericos = apusDe(item.codigo).filter((a) => a.tipo === 'GENERICO');
    const apuGenerico = genericos.find((a) => a.id === item.apuSeleccionadoId) ?? genericos[0];
    if (apuGenerico === undefined) continue;
    porCodigo.set(item.codigo, { codigo: item.codigo, apuGenerico, fecha: contexto.fecha, solicitante: contexto.solicitante, estado: 'PENDIENTE' });
  }
  return [...porCodigo.values()];
}

/** dd-mm-aaaa, formato de fecha de los APU del catálogo. */
const fechaApu = (iso: string): string => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;

/**
 * Respuesta simulada del equipo GIP: homologa todas las solicitudes pendientes. El código GIP del
 * homologado se numera por artículo (GIP01, GIP02…) para no repetirse.
 */
export function atenderSolicitudes(solicitudes: readonly SolicitudHomologacion[], fecha: string): readonly SolicitudHomologacion[] {
  const numerados = new Map<number, number>();
  return solicitudes.map((s) => {
    const n = (numerados.get(s.codigo) ?? 0) + 1;
    numerados.set(s.codigo, n);
    if (s.estado !== 'PENDIENTE') return s;
    const id = `APU-HOMOLOGADO-${s.codigo}-GIP${String(n).padStart(2, '0')}`;
    const apuHomologado: Apu = { ...s.apuGenerico, id, tipo: 'HOMOLOGADO', fecha: fechaApu(fecha) };
    return { ...s, estado: 'ATENDIDA', fechaRespuesta: fecha, apuHomologado };
  });
}

/** Descarta las solicitudes pendientes de códigos que ya no están en el listado. */
export function podarSolicitudes(
  solicitudes: readonly SolicitudHomologacion[] | undefined,
  items: readonly Item[],
): readonly SolicitudHomologacion[] | undefined {
  if (solicitudes === undefined) return undefined;
  const codigos = new Set(items.map((i) => i.codigo));
  return solicitudes.filter((s) => s.estado !== 'PENDIENTE' || codigos.has(s.codigo));
}

const atendidasDe = (codigo: number, solicitudes: readonly SolicitudHomologacion[]) =>
  solicitudes.filter((s) => s.codigo === codigo && s.estado === 'ATENDIDA' && s.apuHomologado !== undefined);

/** APU vigentes de un artículo: agrega los homologados y retira los genéricos homologados (inactivos). */
export function apusVigentes(codigo: number, apus: readonly Apu[], solicitudes: readonly SolicitudHomologacion[]): readonly Apu[] {
  const atendidas = atendidasDe(codigo, solicitudes);
  if (atendidas.length === 0) return apus;
  const inactivos = new Set(atendidas.map((s) => s.apuGenerico.id));
  return [...apus.filter((a) => !inactivos.has(a.id)), ...atendidas.flatMap((s) => (s.apuHomologado ? [s.apuHomologado] : []))];
}

/** Los ítems que usaban el genérico homologado pasan al homologado; su precio, si era el del genérico, también. */
export function aplicarHomologacionItems(items: readonly Item[], atendidas: readonly SolicitudHomologacion[]): Item[] {
  return items.map((item) => {
    const solicitud = atendidas.find((s) => s.codigo === item.codigo && s.apuHomologado !== undefined);
    const homologado = solicitud?.apuHomologado;
    if (!solicitud || !homologado) return item;
    if (item.apuSeleccionadoId !== null && item.apuSeleccionadoId !== solicitud.apuGenerico.id) return item;
    const usabaGenerico = item.fuentePrecio === null || item.fuentePrecio === 'APU_GENERICO';
    return {
      ...item,
      apuSeleccionadoId: homologado.id,
      valorApuHomologado: homologado.valor,
      valorApuGenerico: null,
      fuentePrecio: usabaGenerico ? 'APU_HOMOLOGADO' : item.fuentePrecio,
    };
  });
}
