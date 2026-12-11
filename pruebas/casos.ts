/**
 * Casos de prueba de la carga masiva. Fuente única de verdad: `generar.ts` crea los .xlsx de
 * `carga-masiva/` a partir de estas filas y `tests/pruebas-carga-masiva.test.ts` verifica que el
 * resultado de cargarlos coincida con lo esperado. Si cambia un caso, regenere con `npm run pruebas:generar`.
 */
import type { FilaParaPlantilla } from '../src/infra/excel';

export interface ErrorEsperado {
  /** Fila del Excel (la 1 es el encabezado). */
  readonly fila: number;
  /** Fragmento del mensaje que debe mostrar el resultado. */
  readonly contiene: string;
  readonly tipo?: 'GIP';
}

export interface CasoCarga {
  readonly archivo: string;
  readonly titulo: string;
  readonly objetivo: string;
  readonly filas: readonly FilaParaPlantilla[];
  readonly esperado: {
    readonly cargados: number;
    readonly errores: readonly ErrorEsperado[];
    /** true: con el proceso de demostración (metodología B) el paso 1 aprueba todas las validaciones. */
    readonly aprobarPaso1?: boolean;
    /** Grupos que quedan con administración y utilidad precargada en el paso 2. */
    readonly gruposConAiu?: readonly string[];
    /** Con «Tracto sucesivo» activo: códigos del Pareto que deben solicitar homologación al equipo GIP. */
    readonly paretoSinHomologado?: readonly number[];
  };
}

const FUENTE = {
  homologado: 'Valor APU homologado',
  generico: 'Valor APU genéricos',
  bienes: 'Valor aplicativo de bienes',
  externa: 'Valor de referencia fuente externa',
  mercado: 'Valor investigación del mercado',
} as const;

type Extra = FilaParaPlantilla;

const fila = (codigo: number | string, grupo: string, subgrupo: string, cantidad: number, extra: Extra = {}): FilaParaPlantilla => ({
  'Codigo del item': codigo,
  'Grupo o zona': grupo,
  Subgrupo: subgrupo,
  Cantidad: cantidad,
  Moneda: 'COP',
  ...extra,
});

/** Precio desde el APU homologado (el valor se toma del catálogo; con GIP, de ese APU). */
const homologado = (gip?: string, extra: Extra = {}): Extra => ({
  'Precio referente unitario': FUENTE.homologado,
  ...(gip ? { 'Código GIP APU Homologado': gip } : {}),
  ...extra,
});

/** Precio desde el APU genérico (el valor se toma del catálogo; con GIP, de ese APU). */
const generico = (gip?: string, extra: Extra = {}): Extra => ({
  'Precio referente unitario': FUENTE.generico,
  ...(gip ? { 'Código GIP APU Genérico': gip } : {}),
  ...extra,
});

/** Precio de un ítem BIN desde el aplicativo de bienes. */
const bienes = (valor: number, extra: Extra = {}): Extra => ({ 'Valor aplicativo de bienes': valor, 'Precio referente unitario': FUENTE.bienes, ...extra });

const CASO_VALIDO: CasoCarga = {
  archivo: '01-valido-flujo-completo.xlsx',
  titulo: 'Carga válida para recorrer el flujo completo',
  objetivo:
    '10 ítems (8 SER con APU homologado, 2 BIN con aplicativo de bienes) en 3 grupos con y sin subgrupo. Se cargan todos y el paso 1 aprueba las validaciones de la metodología B.',
  filas: [
    fila(408493, 'ZONA NORTE', 'Obra civil', 1, homologado('APU-HOMOLOGADO-408493-01')),
    fila(408517, 'ZONA NORTE', 'Obra civil', 1, homologado()),
    fila(408515, 'ZONA NORTE', 'Obra civil', 2, homologado(undefined, { 'Valor APU homologado': 3_150_000 })),
    fila(408449, 'ZONA NORTE', 'Suministro', 100, bienes(300_000)),
    fila(408525, 'ZONA NORTE', 'Suministro', 5, homologado('APU-HOMOLOGADO-408525-01')),
    fila(408519, 'ZONA ORIENTE', 'Diseños', 1, homologado()),
    fila(337207, 'ZONA ORIENTE', 'Ensayos', 1, homologado('APU-HOMOLOGADO-337207-01')),
    fila(408518, 'ZONA SUR', '', 400, homologado()),
    fila(292143, 'ZONA SUR', '', 2000, bienes(5_200, { Observaciones: 'Precio del aplicativo de bienes vigente' })),
    fila(282278, 'ZONA SUR', '', 20, homologado()),
  ],
  esperado: { cargados: 10, errores: [], aprobarPaso1: true, gruposConAiu: [] },
};

const CASO_ERRORES: CasoCarga = {
  archivo: '02-errores-por-fila.xlsx',
  titulo: 'Un error distinto por fila',
  objetivo: 'Cada fila con error se rechaza sola y se reporta con su número; las filas 2 y 16 son válidas y se cargan.',
  filas: [
    fila(408493, 'GRUPO A', '', 1, homologado()),
    fila('ABC', 'GRUPO A', '', 1, homologado()),
    fila(999999, 'GRUPO A', '', 1, homologado()),
    fila(408515, 'GRUPO A', '', 0, homologado()),
    fila(408519, 'GRUPO A', '', 1, { 'Precio referente unitario': 'Otro valor', 'Valor fuente externa': 10 }),
    fila(408449, 'GRUPO A', '', 10, { 'Valor aplicativo de bienes': 300_000, 'Valor fuente externa': 350_000, 'Precio referente unitario': FUENTE.externa }),
    fila(408527, 'GRUPO A', '', 1, { 'Precio referente unitario': FUENTE.generico }),
    fila(292143, 'GRUPO A', '', 10, { 'Valor aplicativo de bienes': 5_000, 'Precio referente unitario': FUENTE.homologado, Observaciones: 'Prueba de fuente APU en un BIN' }),
    fila(408518, 'GRUPO A', '', 10, { 'Precio referente unitario': FUENTE.mercado }),
    fila(408525, 'GRUPO A', '', 1, { 'Valor investigacion del mercado': 1_000_000.555, 'Precio referente unitario': FUENTE.mercado }),
    fila(408493, 'GRUPO A', '', 3, homologado()),
    fila(405919, '', 'Cables', 50, bienes(12_000)),
    fila(408517, 'GRUPO A', '', 1, homologado(undefined, { 'Porcentaje administración': '150%' })),
    fila(289636, 'GRUPO A', '', 1, bienes(9_800, { Moneda: 'USD' })),
    fila(288173, 'GRUPO A', '', 4, bienes(1_850_000)),
  ],
  esperado: {
    cargados: 2,
    errores: [
      { fila: 3, contiene: 'debe ser numérico' },
      { fila: 4, contiene: 'no se encuentra en la base de datos' },
      { fila: 5, contiene: 'La cantidad debe ser mayor que cero' },
      { fila: 6, contiene: 'opciones permitidas' },
      { fila: 7, contiene: 'justifique en Observaciones' },
      { fila: 8, contiene: 'homologado' },
      { fila: 9, contiene: 'no admiten APU' },
      { fila: 10, contiene: 'debe tener un valor' },
      { fila: 11, contiene: 'máximo 2 decimales' },
      { fila: 12, contiene: 'ya existe en el grupo GRUPO A' },
      { fila: 13, contiene: 'primero seleccione el Grupo o zona' },
      { fila: 14, contiene: 'porcentaje de administración' },
      { fila: 15, contiene: 'TRM' },
    ],
  },
};

const CASO_GIP: CasoCarga = {
  archivo: '03-codigos-gip.xlsx',
  titulo: 'Códigos GIP de APU',
  objetivo: 'Valida que el código GIP exista para el ítem y sea del tipo de su columna; un genérico válido se rechaza si el ítem tiene homologado.',
  filas: [
    fila(408493, 'FRENTE 1', '', 1, homologado('APU-HOMOLOGADO-408493-01')),
    fila(408515, 'FRENTE 1', '', 2, homologado('APU-HOMOLOGADO-999999-01')),
    fila(408519, 'FRENTE 1', '', 1, homologado('APU-GENERICO-408519-02')),
    fila(408496, 'FRENTE 1', '', 1, { 'Precio referente unitario': FUENTE.generico, 'Código GIP APU Genérico': 'APU-GENERICO-408496-02' }),
    fila(408527, 'FRENTE 1', '', 3, homologado('APU-HOMOLOGADO-408527-02')),
    fila(408525, 'FRENTE 1', '', 4, { 'Precio referente unitario': FUENTE.generico, 'Código GIP APU Genérico': 'GIP-123' }),
  ],
  esperado: {
    cargados: 2,
    errores: [
      { fila: 3, contiene: 'no corresponde a un APU del ítem 408515', tipo: 'GIP' },
      { fila: 4, contiene: 'no corresponde a un APU homologado', tipo: 'GIP' },
      { fila: 5, contiene: 'homologado' },
      { fila: 7, contiene: 'GIP-123', tipo: 'GIP' },
    ],
  },
};

const CASO_SUBGRUPOS: CasoCarga = {
  archivo: '04-subgrupos-todos-o-ninguno.xlsx',
  titulo: 'Regla de subgrupos «todos o ninguno»',
  objetivo: 'En ZONA NORTE una fila no tiene subgrupo y se rechaza; ZONA SUR no usa subgrupos y se carga completa.',
  filas: [
    fila(408493, 'ZONA NORTE', 'Obra civil', 1, homologado()),
    fila(408517, 'ZONA NORTE', 'OBRA CIVIL', 1, homologado()),
    fila(408515, 'ZONA NORTE', '', 2, homologado()),
    fila(408518, 'ZONA SUR', '', 100, homologado()),
    fila(288173, 'ZONA SUR', '', 6, bienes(1_850_000)),
  ],
  esperado: { cargados: 4, errores: [{ fila: 4, contiene: 'todos los ítems deben tener subgrupo o ninguno' }] },
};

const CASO_AIU: CasoCarga = {
  archivo: '05-aiu-por-grupo.xlsx',
  titulo: 'Administración y utilidad por grupo',
  objetivo: 'ZONA NORTE y ZONA ORIENTE traen porcentajes (quedan con A&U en el paso 2); ZONA SUR no los trae y queda a todo costo.',
  filas: [
    fila(408493, 'ZONA NORTE', 'Obra civil', 1, homologado(undefined, { 'Porcentaje administración': '12%', 'Porcentaje utilidad': '5%' })),
    fila(408515, 'ZONA NORTE', 'Obra civil', 3, homologado()),
    fila(408449, 'ZONA NORTE', 'Suministro', 80, bienes(300_000, { 'Porcentaje administración': 0.08, 'Porcentaje utilidad': 0.04 })),
    fila(408519, 'ZONA ORIENTE', '', 1, homologado(undefined, { 'Porcentaje administración': 10, 'Porcentaje utilidad': 5 })),
    fila(209547, 'ZONA ORIENTE', '', 12, homologado()),
    fila(408518, 'ZONA SUR', '', 300, homologado()),
    fila(282278, 'ZONA SUR', '', 15, homologado()),
  ],
  esperado: { cargados: 7, errores: [], aprobarPaso1: true, gruposConAiu: ['ZONA NORTE', 'ZONA ORIENTE'] },
};

const CASO_MONEDA: CasoCarga = {
  archivo: '06-moneda-extranjera.xlsx',
  titulo: 'Moneda extranjera y TRM',
  objetivo: 'Ítems BIN en USD y EUR con TRM; se rechazan la TRM con 3 decimales, la moneda de 2 letras y la moneda extranjera sin TRM.',
  filas: [
    fila(289636, 'IMPORTADOS', '', 2, bienes(9_800, { Moneda: 'USD', TRM: 4_012.35 })),
    fila(405919, 'IMPORTADOS', '', 500, bienes(12.5, { Moneda: 'EUR', TRM: 4_380.5 })),
    fila(408449, 'IMPORTADOS', '', 10, bienes(75, { Moneda: 'USD', TRM: 4_012.355 })),
    fila(288173, 'IMPORTADOS', '', 3, bienes(450, { Moneda: 'US', TRM: 4_012.35 })),
    fila(317188, 'IMPORTADOS', '', 6, bienes(380, { Moneda: 'USD' })),
  ],
  esperado: {
    cargados: 2,
    errores: [
      { fila: 4, contiene: 'TRM admite máximo 2 decimales' },
      { fila: 5, contiene: 'La moneda debe tener 3 caracteres' },
      { fila: 6, contiene: 'La TRM debe ser mayor que cero' },
    ],
  },
};

const SER_VOLUMEN = [408493, 408517, 408515, 408525, 408519, 408518, 283582, 268235, 315730, 274101, 253168, 342093, 282278, 252031, 264126, 337207];
const BIN_VOLUMEN = [408449, 292143, 317188, 405919];
const FRENTES = 25;

const CASO_VOLUMEN: CasoCarga = {
  archivo: '07-volumen-500-items.xlsx',
  titulo: 'Volumen: 500 ítems',
  objetivo: '25 frentes con 20 ítems cada uno (16 SER y 4 BIN). Prueba de desempeño de la carga, la grilla y el PDF de APU.',
  filas: Array.from({ length: FRENTES }, (_, f) => {
    const grupo = `FRENTE ${String(f + 1).padStart(2, '0')}`;
    return [
      ...SER_VOLUMEN.map((codigo, i) => fila(codigo, grupo, '', 1 + ((f + i) % 9), homologado())),
      ...BIN_VOLUMEN.map((codigo, i) => fila(codigo, grupo, '', 10 * (1 + ((f + i) % 5)), bienes(1_000 * (i + 1)))),
    ];
  }).flat(),
  esperado: { cargados: FRENTES * 20, errores: [], aprobarPaso1: true },
};

const CASO_SOLO_GENERICO: CasoCarga = {
  archivo: '08-solo-apu-generico.xlsx',
  titulo: 'Ítems que solo tienen APU genérico (tracto sucesivo y homologación)',
  objetivo:
    'Sin tracto sucesivo aprueba el paso 1. Con «Tracto sucesivo» activo, 408531 y 408533 quedan en el Pareto sin APU homologado y ofrecen «Solicitar homologación al equipo GIP»; los demás genéricos están fuera del Pareto y cumplen.',
  filas: [
    fila(408531, 'ZONA ORIENTE', 'Mantenimiento', 12, generico()),
    fila(408533, 'ZONA ORIENTE', 'Mantenimiento', 6, generico('APU-GENERICO-408533-01')),
    fila(408536, 'ZONA ORIENTE', 'Mantenimiento', 4, generico()),
    fila(408541, 'ZONA ORIENTE', 'Mantenimiento', 3, generico()),
    fila(408547, 'ZONA ORIENTE', 'Mantenimiento', 10, generico('APU-GENERICO-408547-02')),
    fila(408544, 'ZONA ORIENTE', 'Mantenimiento', 200, homologado()),
    fila(408493, 'ZONA SUR', '', 1, homologado('APU-HOMOLOGADO-408493-01')),
    fila(408449, 'ZONA SUR', '', 20, bienes(300_000)),
  ],
  esperado: {
    cargados: 7,
    errores: [{ fila: 7, contiene: 'debe tener un valor' }],
    aprobarPaso1: true,
    paretoSinHomologado: [408531, 408533],
  },
};

export const CASOS: readonly CasoCarga[] = [
  CASO_VALIDO,
  CASO_ERRORES,
  CASO_GIP,
  CASO_SUBGRUPOS,
  CASO_AIU,
  CASO_MONEDA,
  CASO_VOLUMEN,
  CASO_SOLO_GENERICO,
];
