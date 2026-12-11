/**
 * Catálogo semilla que reemplaza la base de artículos del ERP y el módulo APU.
 * Datos FICTICIOS para el piloto: los códigos coinciden con ejemplos de las HU,
 * pero descripciones, unidades y valores de APU son ilustrativos.
 *
 * Regla del piloto: todo artículo SER tiene al menos un APU homologado y uno genérico,
 * para poder simular el flujo completo (selección, prioridad del homologado, PDF de APU).
 * Los artículos BIN no tienen APU.
 */
import type { Apu, Articulo, Clasificacion, TipoApu } from '../domain/types';

/** [código, descripción, unidad, clasificación, valores APU homologados, valores APU genéricos]. */
type Semilla = [codigo: number, descripcion: string, unidad: string, clasificacion: Clasificacion, homologados?: number[], genericos?: number[]];

const PLANTAS = ['AGUAS', 'GENERACION', 'T&D ENERGIA'] as const;
const FECHAS = ['14-07-2026', '09-07-2026', '22-06-2026'] as const;

/** El sufijo numera los APU de cada artículo en orden de aparición (homologados primero). */
function crearApus(codigo: number, homologados: readonly number[], genericos: readonly number[]): Apu[] {
  const lista: ReadonlyArray<[TipoApu, number]> = [
    ...homologados.map((v): [TipoApu, number] => ['HOMOLOGADO', v]),
    ...genericos.map((v): [TipoApu, number] => ['GENERICO', v]),
  ];
  return lista.map(([tipo, valor], i) => ({
    id: `APU-${tipo}-${codigo}-${String(i + 1).padStart(2, '0')}`,
    tipo,
    valor,
    planta: PLANTAS[i % PLANTAS.length],
    fecha: FECHAS[i % FECHAS.length],
  }));
}

const SEMILLA: Semilla[] = [
  [408493, 'Excavación manual en material común', 'M3', 'SER', [20_000_000], [19_500_000]],
  [408517, 'Relleno compactado con material seleccionado', 'M3', 'SER', [20_000_000], [18_900_000]],
  [408515, 'Concreto de 3000 psi para obras civiles', 'M3', 'SER', [3_150_000], [3_000_000]],
  [408496, 'Estudio energético nivel detallado cuantificado para edificaciones', 'UN', 'SER', [118_500_000], [129_600_000, 21_937_500, 76_789_440]],
  [408527, 'Estudio básico de recuperación de calor', 'UN', 'SER', [220_704, 231_000], [198_500]],
  [408449, 'Tubería HD PE100 de 12 pulgadas', 'ML', 'BIN'],
  [408525, 'Transporte de materiales a obra', 'VIAJE', 'SER', [1_050_000], [1_000_000]],
  [408519, 'Diseño hidráulico de detalle', 'GL', 'SER', [5_000_000], [4_700_000]],
  [408518, 'Instalación de tubería en zanja', 'ML', 'SER', [31_500], [30_000]],
  [283582, 'Demolición de estructura en concreto', 'M3', 'SER', [295_625], [281_000]],
  [268235, 'Reparación de fisuras con inyección epóxica', 'ML', 'SER', [182_400], [176_622]],
  [315730, 'Reforzamiento con fibra de carbono', 'M2', 'SER', [146_227], [139_900]],
  [274101, 'Impermeabilización de tanque', 'M2', 'SER', [171_250], [168_308]],
  [292051, 'Andamio certificado (alquiler mensual)', 'MES', 'SER', [44_339_654], [42_800_000]],
  [253168, 'Limpieza con hidrolavadora', 'M2', 'SER', [80_100], [78_216]],
  [292143, 'Acero de refuerzo fy 420 MPa', 'KG', 'BIN'],
  [342093, 'Mortero de nivelación', 'M2', 'SER', [86_900], [84_630]],
  [209547, 'Interventoría técnica especializada', 'MES', 'SER', [4_713_903], [4_520_000]],
  [282278, 'Señalización temporal de obra', 'UN', 'SER', [203_601], [195_000]],
  [317188, 'Válvula de compuerta 8 pulgadas', 'UN', 'BIN'],
  [252031, 'Plan de manejo ambiental', 'GL', 'SER', [6_750_000], [6_607_633]],
  [264126, 'Topografía y replanteo', 'GL', 'SER', [5_300_000], [5_221_333]],
  [337207, 'Ensayos de laboratorio de concretos', 'GL', 'SER', [4_575_907], [4_390_000]],
  [209554, 'Gestión social del proyecto', 'GL', 'SER', [4_120_000], [4_030_652]],
  [405919, 'Cable de cobre aislado 2 AWG', 'M', 'BIN'],
  [289636, 'Transformador de distribución 75 kVA', 'UN', 'BIN'],
  [288173, 'Poste de concreto 12 m', 'UN', 'BIN'],
];

export const CATALOGO_SEMILLA: readonly Articulo[] = SEMILLA.map(([codigo, descripcion, unidadMedida, clasificacion, homologados = [], genericos = []]) => ({
  codigo,
  descripcion,
  unidadMedida,
  clasificacion,
  apus: crearApus(codigo, homologados, genericos).map((a) => ({ ...a, descripcion: descripcion.toUpperCase() })),
}));
