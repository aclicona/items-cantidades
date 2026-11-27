import type { Articulo, Item } from '../src/domain/types';

let secuencia = 0;

/** Construye un ítem de prueba con valores por defecto válidos. */
export function crearItem(parcial: Partial<Item> = {}): Item {
  secuencia += 1;
  return {
    id: `item-${secuencia}`,
    grupo: 'ZONA NORTE',
    subgrupo: '',
    codigo: 100000 + secuencia,
    descripcion: 'Artículo de prueba',
    unidadMedida: 'UN',
    clasificacion: 'SER',
    moneda: 'COP',
    trm: 1,
    cantidad: 1,
    apuSeleccionadoId: null,
    valorApuHomologado: null,
    valorApuGenerico: null,
    valorAplicativoBienes: null,
    valorOtrasFuentesInternas: null,
    valorFuenteExterna: null,
    valorConsultaMercado: 1000,
    fuentePrecio: 'CONSULTA_MERCADO',
    valorOtro: null,
    observaciones: '',
    pctAdministracion: null,
    pctUtilidad: null,
    ...parcial,
  };
}

export function crearArticulo(parcial: Partial<Articulo> = {}): Articulo {
  return {
    codigo: 408493,
    descripcion: 'Artículo',
    unidadMedida: 'UN',
    clasificacion: 'SER',
    apus: [],
    ...parcial,
  };
}

/** Datos reales del análisis Pareto del CRW370531 (bug #1056723): 18 ítems SER. */
export const PARETO_CRW370531: ReadonlyArray<[number, number, number]> = [
  [283582, 2267, 295625],
  [268235, 2267, 176622],
  [315730, 2267, 146227],
  [274101, 660, 168308],
  [292051, 2, 44339654],
  [253168, 660, 78216],
  [292143, 70, 543986],
  [342093, 250, 84630],
  [209547, 3, 4713903],
  [282278, 60, 203601],
  [317188, 20, 515449],
  [252031, 1, 6607633],
  [264126, 1, 5221333],
  [337207, 1, 4575907],
  [209554, 1, 4030652],
  [282277, 60, 21770],
  [298162, 2, 649211],
  [268229, 60, 6100],
];
