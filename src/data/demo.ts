/** Ítems de ejemplo basados en el caso de prueba de la HU #1094479 (grupos y subgrupos). */
import type { Articulo, Item } from '../domain/types';

type Fila = [grupo: string, subgrupo: string, codigo: number, cantidad: number, precio: number];

const FILAS: Fila[] = [
  ['ZONA NORTE', 'Obra civil', 408493, 1, 20_000_000],
  ['ZONA NORTE', 'Obra civil', 408517, 1, 20_000_000],
  ['ZONA NORTE', 'Obra civil', 408515, 2, 3_000_000],
  ['ZONA NORTE', 'Suministro', 408449, 100, 300_000],
  ['ZONA NORTE', 'Suministro', 408525, 5, 1_000_000],
  ['ZONA ORIENTE', 'Diseños', 408519, 1, 5_000_000],
  ['ZONA SUR', '', 408449, 50, 300_000],
  ['ZONA SUR', '', 408518, 400, 30_000],
];

export function itemsDemo(buscar: (codigo: number) => Articulo | null, nuevoId: () => string): Item[] {
  return FILAS.flatMap(([grupo, subgrupo, codigo, cantidad, precio]) => {
    const articulo = buscar(codigo);
    if (!articulo) return [];
    const esBin = articulo.clasificacion === 'BIN';
    return [
      {
        id: nuevoId(),
        grupo,
        subgrupo,
        codigo,
        descripcion: articulo.descripcion,
        unidadMedida: articulo.unidadMedida,
        clasificacion: articulo.clasificacion,
        moneda: 'COP',
        trm: 1,
        cantidad,
        apuSeleccionadoId: null,
        valorApuHomologado: null,
        valorApuGenerico: null,
        valorAplicativoBienes: esBin ? precio : null,
        valorOtrasFuentesInternas: null,
        valorFuenteExterna: null,
        valorConsultaMercado: esBin ? null : precio,
        fuentePrecio: esBin ? 'APLICATIVO_BIENES' : 'CONSULTA_MERCADO',
        valorOtro: null,
        observaciones: '',
        pctAdministracion: null,
        pctUtilidad: null,
      },
    ];
  });
}
