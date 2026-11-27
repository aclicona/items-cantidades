/** Plantilla de carga masiva: validación por fila y exportación. Ver docs/SPEC.md §6.3. */
import { calcularPareto, claveAiu, normalizarSubgrupo, parsearPorcentaje, precioReferenteUnitario } from './calculos';
import type { Articulo, ConfigAiu, FuentePrecio, Item, TipoApu } from './types';
import { ETIQUETA_FUENTE, FUENTES_PRECIO } from './types';
import { validarItem } from './validaciones';

export const ENCABEZADOS = [
  'Código del ítem',
  'Grupo o zona',
  'Subgrupo',
  'Cantidad',
  'Moneda',
  'TRM',
  'Valor APU homologado',
  'Valor APU genérico',
  'Valor aplicativo de bienes',
  'Valor otras fuentes internas',
  'Valor fuente externa',
  'Valor consulta al mercado',
  'Precio referente unitario',
  'Otro valor',
  'Porcentaje administración',
  'Porcentaje utilidad',
  'Observaciones',
  '¿Es pareto?',
] as const;
export type Encabezado = (typeof ENCABEZADOS)[number];

export const MAX_CODIGO = 999_999;

export interface FilaPlantilla {
  /** Número de fila en el Excel (base 1, incluye el encabezado). */
  readonly numero: number;
  readonly valores: Readonly<Record<string, unknown>>;
}

export interface ErrorCarga {
  readonly fila: number;
  readonly codigo: string;
  readonly mensaje: string;
}

export interface ResultadoCarga {
  readonly total: number;
  readonly validos: readonly Item[];
  readonly errores: readonly ErrorCarga[];
}

export type BuscarArticulo = (codigo: number) => Articulo | null;

const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');
const claveFuente = (t: string) => sinTildes(t).toLowerCase().replace(/^valor\s+/, '').replace(/\s+/g, ' ').trim();

const ALIAS_FUENTE: ReadonlyMap<string, FuentePrecio> = new Map<string, FuentePrecio>([
  ...FUENTES_PRECIO.map((f): [string, FuentePrecio] => [claveFuente(ETIQUETA_FUENTE[f]), f]),
  ['otro', 'OTRO'],
  ['apu no homologado', 'APU_GENERICO'],
  ['investigacion de mercado', 'CONSULTA_MERCADO'],
  ['referencia fuente interna', 'OTRAS_FUENTES_INTERNAS'],
  ['referencia fuente externa', 'FUENTE_EXTERNA'],
]);

/** Traduce la etiqueta de la plantilla a la fuente; `undefined` = valor no permitido. */
export function fuenteDesdeEtiqueta(texto: unknown): FuentePrecio | null | undefined {
  const crudo = texto === null || texto === undefined ? '' : String(texto).trim();
  if (crudo === '') return null;
  return ALIAS_FUENTE.get(claveFuente(crudo));
}

const texto = (v: unknown): string => (v === null || v === undefined ? '' : String(v).trim());

/** Celda numérica: vacío → null; texto con coma decimal admitido; inválido → NaN. */
export function numero(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim().replace(/\s/g, '').replace(',', '.'));
  if (typeof v !== 'number' && String(v).trim() === '') return null;
  return Number.isFinite(n) ? n : Number.NaN;
}

function parsearCodigo(v: unknown): number | null {
  const t = texto(v);
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n <= MAX_CODIGO ? n : null;
}

function apuDeTipo(articulo: Articulo, tipo: TipoApu, valor: number | null) {
  const delTipo = articulo.apus.filter((a) => a.tipo === tipo);
  return delTipo.find((a) => a.valor === valor) ?? delTipo[0] ?? null;
}

function construirItem(fila: FilaPlantilla, articulo: Articulo, fuente: FuentePrecio | null, id: string): Item {
  const v = fila.valores;
  const moneda = texto(v['Moneda']).toUpperCase() || 'COP';
  const trmCelda = numero(v['TRM']);
  const esBin = articulo.clasificacion === 'BIN';
  const celdaH = esBin ? null : numero(v['Valor APU homologado']);
  const celdaG = esBin ? null : numero(v['Valor APU genérico']);
  const apuH = esBin ? null : apuDeTipo(articulo, 'HOMOLOGADO', celdaH);
  const apuG = esBin ? null : apuDeTipo(articulo, 'GENERICO', celdaG);

  let apuSeleccionado = null;
  if (fuente === 'APU_HOMOLOGADO' || (fuente !== 'APU_GENERICO' && celdaH !== null)) apuSeleccionado = apuH;
  else if (fuente === 'APU_GENERICO' || celdaG !== null) apuSeleccionado = apuG;

  return {
    id,
    grupo: texto(v['Grupo o zona']),
    subgrupo: texto(v['Subgrupo']),
    codigo: articulo.codigo,
    descripcion: articulo.descripcion,
    unidadMedida: articulo.unidadMedida,
    clasificacion: articulo.clasificacion,
    moneda,
    trm: moneda === 'COP' ? 1 : (trmCelda ?? 0),
    cantidad: numero(v['Cantidad']) ?? 0,
    apuSeleccionadoId: apuSeleccionado?.id ?? null,
    valorApuHomologado: celdaH ?? (fuente === 'APU_HOMOLOGADO' ? (apuH?.valor ?? null) : null),
    valorApuGenerico: celdaG ?? (fuente === 'APU_GENERICO' ? (apuG?.valor ?? null) : null),
    valorAplicativoBienes: numero(v['Valor aplicativo de bienes']),
    valorOtrasFuentesInternas: numero(v['Valor otras fuentes internas']),
    valorFuenteExterna: numero(v['Valor fuente externa']),
    valorConsultaMercado: numero(v['Valor consulta al mercado']),
    fuentePrecio: fuente,
    valorOtro: numero(v['Otro valor']),
    observaciones: texto(v['Observaciones']),
    pctAdministracion: parsearPorcentaje(v['Porcentaje administración']),
    pctUtilidad: parsearPorcentaje(v['Porcentaje utilidad']),
  };
}

/** Grupos del archivo con filas con y sin subgrupo → números de fila sin subgrupo a rechazar. */
function filasSinSubgrupoEnGruposMixtos(filas: readonly FilaPlantilla[]): ReadonlyMap<number, string> {
  const porGrupo = new Map<string, { con: number; sin: number[] }>();
  for (const f of filas) {
    const grupo = texto(f.valores['Grupo o zona']);
    if (grupo === '') continue;
    const acc = porGrupo.get(grupo) ?? { con: 0, sin: [] };
    const tiene = normalizarSubgrupo(texto(f.valores['Subgrupo'])) !== '';
    porGrupo.set(grupo, tiene ? { ...acc, con: acc.con + 1 } : { ...acc, sin: [...acc.sin, f.numero] });
  }
  const rechazo = new Map<number, string>();
  for (const [grupo, acc] of porGrupo) {
    if (acc.con > 0) acc.sin.forEach((n) => rechazo.set(n, grupo));
  }
  return rechazo;
}

/** Procesa las filas: cada error rechaza solo su fila; las válidas se anexan en orden. */
export function procesarPlantilla(
  filas: readonly FilaPlantilla[],
  existentes: readonly Item[],
  buscarArticulo: BuscarArticulo,
  nuevoId: () => string,
): ResultadoCarga {
  const mixtos = filasSinSubgrupoEnGruposMixtos(filas);
  const validos: Item[] = [];
  const errores: ErrorCarga[] = [];

  for (const fila of filas) {
    const codigoTexto = texto(fila.valores['Código del ítem']);
    const rechazar = (mensaje: string) => errores.push({ fila: fila.numero, codigo: codigoTexto, mensaje });

    const codigo = parsearCodigo(fila.valores['Código del ítem']);
    if (codigo === null) {
      rechazar(`El código del ítem debe ser numérico entre 0 y ${MAX_CODIGO}`);
      continue;
    }
    const articulo = buscarArticulo(codigo);
    if (articulo === null) {
      rechazar(`El artículo ${codigo} no se encuentra en la base de datos`);
      continue;
    }
    const fuente = fuenteDesdeEtiqueta(fila.valores['Precio referente unitario']);
    if (fuente === undefined) {
      rechazar('El precio referente unitario debe ser una de las opciones permitidas');
      continue;
    }
    const grupoMixto = mixtos.get(fila.numero);
    if (grupoMixto !== undefined) {
      rechazar(`En el grupo ${grupoMixto} todos los ítems deben tener subgrupo o ninguno`);
      continue;
    }
    const pctInvalido = (['administración', 'utilidad'] as const).find((nombre) => {
      const crudo = fila.valores[`Porcentaje ${nombre}`];
      return texto(crudo) !== '' && parsearPorcentaje(crudo) === null;
    });
    if (pctInvalido !== undefined) {
      rechazar(`El porcentaje de ${pctInvalido} debe estar entre 0% y 100%`);
      continue;
    }
    const item = construirItem(fila, articulo, fuente, nuevoId());
    const [primerError] = validarItem(item, existentes.concat(validos));
    if (primerError !== undefined) {
      rechazar(primerError);
      continue;
    }
    validos.push(item);
  }

  return { total: filas.length, validos, errores };
}

/** Precarga del paso 2 a partir de los porcentajes de la plantilla (#1094479 C2). */
export function extraerAiuDeItems(items: readonly Item[]): Record<string, ConfigAiu> {
  const config: Record<string, ConfigAiu> = {};
  for (const item of items) {
    if (item.pctAdministracion === null && item.pctUtilidad === null) continue;
    const clave = claveAiu(item);
    if (clave in config) continue;
    config[clave] = {
      modalidad: 'AIU',
      pctAdministracion: item.pctAdministracion ?? 0,
      pctUtilidad: item.pctUtilidad ?? 0,
    };
  }
  return config;
}

export type FilaExportada = Record<Encabezado, string | number | null>;

/** Filas de la plantilla con datos (#941758), incluida la columna informativa «¿Es pareto?». */
export function filasExportacion(items: readonly Item[]): readonly FilaExportada[] {
  const pareto = calcularPareto(items);
  return items.map((i) => ({
    'Código del ítem': i.codigo,
    'Grupo o zona': i.grupo,
    Subgrupo: i.subgrupo,
    Cantidad: i.cantidad,
    Moneda: i.moneda,
    TRM: i.trm,
    'Valor APU homologado': i.valorApuHomologado,
    'Valor APU genérico': i.valorApuGenerico,
    'Valor aplicativo de bienes': i.valorAplicativoBienes,
    'Valor otras fuentes internas': i.valorOtrasFuentesInternas,
    'Valor fuente externa': i.valorFuenteExterna,
    'Valor consulta al mercado': i.valorConsultaMercado,
    'Precio referente unitario': i.fuentePrecio ? ETIQUETA_FUENTE[i.fuentePrecio] : '',
    'Otro valor': i.valorOtro,
    'Porcentaje administración': i.pctAdministracion,
    'Porcentaje utilidad': i.pctUtilidad,
    Observaciones: i.observaciones,
    '¿Es pareto?': i.clasificacion === 'BIN' ? '' : pareto.has(i.id) ? 'Sí' : 'No',
  }));
}

export { precioReferenteUnitario };
