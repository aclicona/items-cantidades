/**
 * Ítems de ejemplo basados en el caso de prueba de la HU #1094479 (grupos y subgrupos).
 * Cada obra o servicio lleva su APU seleccionado (homologado si existe) y su valor como precio referente.
 * ZONA ORIENTE · Mantenimiento usa artículos que solo tienen APU genérico: con «Tracto sucesivo»
 * activo, 408531 y 408533 quedan en el Pareto y piden la homologación al equipo GIP.
 */
import { fuenteDeApu } from '../domain/fuentes';
import type { Apu, Articulo, Item } from '../domain/types';

/** [grupo, subgrupo, código, cantidad, valor del aplicativo de bienes (solo BIN)]. */
type Fila = [grupo: string, subgrupo: string, codigo: number, cantidad: number, valorBien?: number];

const FILAS: Fila[] = [
  ['ZONA NORTE', 'Obra civil', 408493, 1],
  ['ZONA NORTE', 'Obra civil', 408517, 1],
  ['ZONA NORTE', 'Obra civil', 408515, 2],
  ['ZONA NORTE', 'Suministro', 408449, 100, 300_000],
  ['ZONA NORTE', 'Suministro', 408525, 5],
  ['ZONA ORIENTE', 'Diseños', 408519, 1],
  ['ZONA ORIENTE', 'Mantenimiento', 408531, 12],
  ['ZONA ORIENTE', 'Mantenimiento', 408533, 6],
  ['ZONA ORIENTE', 'Mantenimiento', 408536, 4],
  ['ZONA ORIENTE', 'Mantenimiento', 408541, 3],
  ['ZONA SUR', '', 408449, 50, 300_000],
  ['ZONA SUR', '', 408518, 400],
];

/** Prioridad metodológica: el homologado si existe; si no, el genérico. */
const apuPreferido = (apus: readonly Apu[]): Apu | undefined => apus.find((a) => a.tipo === 'HOMOLOGADO') ?? apus[0];

function crear(articulo: Articulo, fila: Fila, id: string): Item {
  const [grupo, subgrupo, codigo, cantidad, valorBien] = fila;
  const apu = articulo.clasificacion === 'BIN' ? undefined : apuPreferido(articulo.apus);
  return {
    id,
    grupo,
    subgrupo,
    codigo,
    descripcion: articulo.descripcion,
    unidadMedida: articulo.unidadMedida,
    clasificacion: articulo.clasificacion,
    moneda: 'COP',
    trm: 1,
    cantidad,
    apuSeleccionadoId: apu?.id ?? null,
    valorApuHomologado: apu?.tipo === 'HOMOLOGADO' ? apu.valor : null,
    valorApuGenerico: apu?.tipo === 'GENERICO' ? apu.valor : null,
    valorAplicativoBienes: valorBien ?? null,
    valorOtrasFuentesInternas: null,
    valorFuenteExterna: null,
    valorConsultaMercado: null,
    fuentePrecio: apu ? fuenteDeApu(apu.tipo) : 'APLICATIVO_BIENES',
    valorOtro: null,
    observaciones: apu ? `Valor del ${apu.id}` : 'Valor del aplicativo de bienes vigente',
    pctAdministracion: null,
    pctUtilidad: null,
  };
}

export function itemsDemo(buscar: (codigo: number) => Articulo | null, nuevoId: () => string): Item[] {
  return FILAS.flatMap((fila) => {
    const articulo = buscar(fila[2]);
    return articulo ? [crear(articulo, fila, nuevoId())] : [];
  });
}
