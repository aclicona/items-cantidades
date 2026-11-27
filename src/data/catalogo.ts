/**
 * Catálogo semilla que reemplaza la base de artículos del ERP y el módulo APU.
 * Datos FICTICIOS para el piloto: los códigos coinciden con ejemplos de las HU,
 * pero descripciones, unidades y valores de APU son ilustrativos.
 */
import type { Apu, Articulo, Clasificacion } from '../domain/types';

type Semilla = [codigo: number, descripcion: string, unidad: string, clasificacion: Clasificacion, apus?: Apu[]];

const PLANTAS = ['AGUAS', 'GENERACION', 'T&D ENERGIA'] as const;
const FECHAS = ['14-07-2026', '09-07-2026', '22-06-2026'] as const;
const apu = (tipo: Apu['tipo'], codigo: number, valor: number, n: number): Apu => ({
  id: `APU-${tipo === 'HOMOLOGADO' ? 'HOMOLOGADO' : 'GENERICO'}-${codigo}-0${n}`,
  tipo,
  valor,
  planta: PLANTAS[(n - 1) % PLANTAS.length],
  fecha: FECHAS[(n - 1) % FECHAS.length],
});
const h = (codigo: number, valor: number, n = 1): Apu => apu('HOMOLOGADO', codigo, valor, n);
const g = (codigo: number, valor: number, n = 1): Apu => apu('GENERICO', codigo, valor, n);

const SEMILLA: Semilla[] = [
  [408493, 'Excavación manual en material común', 'M3', 'SER', [g(408493, 19_500_000), h(408493, 20_000_000, 2)]],
  [408517, 'Relleno compactado con material seleccionado', 'M3', 'SER', [h(408517, 20_000_000)]],
  [408515, 'Concreto de 3000 psi para obras civiles', 'M3', 'SER', [g(408515, 6_000_000)]],
  [408496, 'Estudio energético nivel detallado cuantificado para edificaciones', 'UN', 'SER', [g(408496, 129_600_000, 3), g(408496, 21_937_500, 2), g(408496, 76_789_440, 1)]],
  [408527, 'Estudio básico de recuperación de calor', 'UN', 'SER', [h(408527, 220_704, 1), h(408527, 231_000, 2), g(408527, 198_500, 3)]],
  [408449, 'Tubería HD PE100 de 12 pulgadas', 'ML', 'BIN'],
  [408525, 'Transporte de materiales a obra', 'VIAJE', 'SER', [g(408525, 5_000_000)]],
  [408519, 'Diseño hidráulico de detalle', 'GL', 'SER', [h(408519, 5_000_000)]],
  [408518, 'Instalación de tubería en zanja', 'ML', 'SER'],
  [283582, 'Demolición de estructura en concreto', 'M3', 'SER', [h(283582, 295_625)]],
  [268235, 'Reparación de fisuras con inyección epóxica', 'ML', 'SER', [g(268235, 176_622)]],
  [315730, 'Reforzamiento con fibra de carbono', 'M2', 'SER', [h(315730, 146_227)]],
  [274101, 'Impermeabilización de tanque', 'M2', 'SER', [g(274101, 168_308)]],
  [292051, 'Andamio certificado (alquiler mensual)', 'MES', 'SER'],
  [253168, 'Limpieza con hidrolavadora', 'M2', 'SER', [g(253168, 78_216)]],
  [292143, 'Acero de refuerzo fy 420 MPa', 'KG', 'BIN'],
  [342093, 'Mortero de nivelación', 'M2', 'SER', [g(342093, 84_630)]],
  [209547, 'Interventoría técnica especializada', 'MES', 'SER', [h(209547, 4_713_903)]],
  [282278, 'Señalización temporal de obra', 'UN', 'SER'],
  [317188, 'Válvula de compuerta 8 pulgadas', 'UN', 'BIN'],
  [252031, 'Plan de manejo ambiental', 'GL', 'SER', [g(252031, 6_607_633)]],
  [264126, 'Topografía y replanteo', 'GL', 'SER', [g(264126, 5_221_333)]],
  [337207, 'Ensayos de laboratorio de concretos', 'GL', 'SER'],
  [209554, 'Gestión social del proyecto', 'GL', 'SER', [g(209554, 4_030_652)]],
  [405919, 'Cable de cobre aislado 2 AWG', 'M', 'BIN'],
  [289636, 'Transformador de distribución 75 kVA', 'UN', 'BIN'],
  [288173, 'Poste de concreto 12 m', 'UN', 'BIN'],
];

export const CATALOGO_SEMILLA: readonly Articulo[] = SEMILLA.map(([codigo, descripcion, unidadMedida, clasificacion, apus]) => ({
  codigo,
  descripcion,
  unidadMedida,
  clasificacion,
  apus: (apus ?? []).map((a) => ({ ...a, descripcion: descripcion.toUpperCase() })),
}));
