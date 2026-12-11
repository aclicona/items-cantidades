/**
 * Modelo del PDF de APU que GenIA genera automáticamente al llegar al paso 5. Ver docs/SPEC.md §16.
 *
 * Estructura propuesta: portada con los datos del proceso, índice de APU seleccionados y una ficha
 * por APU con su desglose por capítulos (materiales, mano de obra, equipo y transporte).
 * El desglose es SIMULADO: reparte el valor unitario del APU con pesos fijos, porque el catálogo
 * del piloto no tiene insumos reales.
 */
import { calcularPareto, ordenarItems, redondear2 } from './calculos';
import type { Apu, EstadoProceso, Item } from './types';
import { determinarMetodologia, type BuscarApus, type Metodologia } from './validaciones';

export const nombreDocumentoApu = (crw: string): string => `003-APU Ítems y cantidades ${crw}.pdf`;

export type Capitulo = 'MATERIALES' | 'MANO_OBRA' | 'EQUIPO' | 'TRANSPORTE';

export const ETIQUETA_CAPITULO: Readonly<Record<Capitulo, string>> = {
  MATERIALES: 'Materiales',
  MANO_OBRA: 'Mano de obra',
  EQUIPO: 'Equipo y herramienta',
  TRANSPORTE: 'Transporte',
};

interface PlantillaInsumo {
  readonly capitulo: Capitulo;
  readonly peso: number;
  readonly descripcion: string;
  /** `null` = unidad de medida del ítem. */
  readonly unidad: string | null;
  readonly cantidad: number;
}

const DESGLOSE: readonly PlantillaInsumo[] = [
  { capitulo: 'MATERIALES', peso: 0.45, descripcion: 'Materiales e insumos según especificación técnica', unidad: null, cantidad: 1.05 },
  { capitulo: 'MANO_OBRA', peso: 0.3, descripcion: 'Cuadrilla tipo (1 oficial + 2 ayudantes)', unidad: 'HC', cantidad: 0.5 },
  { capitulo: 'EQUIPO', peso: 0.15, descripcion: 'Equipo y herramienta menor', unidad: 'HR', cantidad: 0.25 },
  { capitulo: 'TRANSPORTE', peso: 0.1, descripcion: 'Transporte de materiales e insumos', unidad: 'VIAJE', cantidad: 0.1 },
];

export interface InsumoApu {
  readonly capitulo: Capitulo;
  readonly descripcion: string;
  readonly unidad: string;
  readonly cantidad: number;
  readonly valorUnitario: number;
  readonly valorParcial: number;
}

export interface SeccionApu {
  readonly numero: number;
  readonly item: Item;
  readonly apu: Apu;
  readonly pareto: boolean;
  readonly insumos: readonly InsumoApu[];
  /** Valor unitario del APU (= Σ valores parciales del desglose). */
  readonly valorUnitario: number;
  /** Valor unitario del APU × cantidad del ítem. */
  readonly valorTotal: number;
}

export interface DocumentoApu {
  readonly nombre: string;
  readonly crw: string;
  readonly objeto: string;
  readonly metodologia: Metodologia;
  readonly secciones: readonly SeccionApu[];
  /** Ítems de obra/servicio con APU disponibles pero sin APU seleccionado (no entran al PDF). */
  readonly sinSeleccion: readonly Item[];
  /** Ítems BIN: no aplica APU. */
  readonly itemsBin: number;
  readonly valorTotal: number;
}

/** Reparte el valor del APU entre los capítulos; el último absorbe el redondeo para que la suma sea exacta. */
export function desglosarApu(apu: Apu, unidadItem: string): readonly InsumoApu[] {
  const parciales = DESGLOSE.slice(0, -1).map((d) => redondear2(apu.valor * d.peso));
  const resto = redondear2(apu.valor - parciales.reduce((s, v) => s + v, 0));
  return DESGLOSE.map((d, i) => {
    const valorParcial = parciales[i] ?? resto;
    return {
      capitulo: d.capitulo,
      descripcion: d.descripcion,
      unidad: d.unidad ?? unidadItem,
      cantidad: d.cantidad,
      valorUnitario: redondear2(valorParcial / d.cantidad),
      valorParcial,
    };
  });
}

function apuSeleccionado(item: Item, apusDe: BuscarApus): Apu | null {
  if (item.clasificacion === 'BIN' || item.apuSeleccionadoId === null) return null;
  return apusDe(item.codigo).find((a) => a.id === item.apuSeleccionadoId) ?? null;
}

/** APU seleccionados en el orden de la grilla (Grupo → Subgrupo → valor total desc.). */
export function construirDocumentoApu(estado: Pick<EstadoProceso, 'datos' | 'items'>, apusDe: BuscarApus): DocumentoApu {
  const pareto = calcularPareto(estado.items);
  const ordenados = ordenarItems(estado.items);
  const conApu = ordenados.flatMap((item) => {
    const apu = apuSeleccionado(item, apusDe);
    return apu ? [{ item, apu }] : [];
  });
  const secciones = conApu.map(({ item, apu }, i) => ({
    numero: i + 1,
    item,
    apu,
    pareto: pareto.has(item.id),
    insumos: desglosarApu(apu, item.unidadMedida),
    valorUnitario: apu.valor,
    valorTotal: redondear2(apu.valor * item.cantidad),
  }));
  return {
    nombre: nombreDocumentoApu(estado.datos.crw),
    crw: estado.datos.crw,
    objeto: estado.datos.objeto,
    metodologia: determinarMetodologia(estado.datos),
    secciones,
    sinSeleccion: ordenados.filter((i) => i.clasificacion !== 'BIN' && apusDe(i.codigo).length > 0 && apuSeleccionado(i, apusDe) === null),
    itemsBin: estado.items.filter((i) => i.clasificacion === 'BIN').length,
    valorTotal: redondear2(secciones.reduce((s, x) => s + x.valorTotal, 0)),
  };
}

/** FNV-1a de 32 bits: huella corta y estable de un texto. */
function fnv1a(texto: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Huella de los datos del PDF: cambia si cambia un APU, un ítem con APU o el proceso. */
export function firmaDocumentoApu(estado: Pick<EstadoProceso, 'datos' | 'items'>, apusDe: BuscarApus): string {
  const doc = construirDocumentoApu(estado, apusDe);
  const partes = doc.secciones.map((s) => [s.item.id, s.item.codigo, s.item.grupo, s.item.subgrupo, s.item.cantidad, s.apu.id, s.apu.valor].join('|'));
  return fnv1a([doc.crw, doc.objeto, doc.metodologia, ...partes].join('\n'));
}
