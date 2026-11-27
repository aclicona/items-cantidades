/** Plantilla de carga masiva: validación por fila y exportación. Ver docs/SPEC.md §6.3. */
import { calcularPareto, claveAiu, normalizarSubgrupo, parsearPorcentaje, precioReferenteUnitario } from './calculos';
import type { Articulo, ConfigAiu, FuentePrecio, Item, TipoApu } from './types';
import { ETIQUETA_FUENTE, FUENTES_V2 } from './types';
import { validarItem } from './validaciones';

/** Encabezados de la plantilla real V2 (items_y_cantidades0021.xlsx), en su orden. */
export const ENCABEZADOS = [
  'Codigo del item',
  'Grupo o zona',
  'Subgrupo',
  'Cantidad',
  'Moneda',
  'Valor APU homologado',
  'Valor APU genéricos',
  'Valor aplicativo de bienes',
  'Valor fuente interna',
  'Valor fuente externa',
  'Valor investigacion del mercado',
  'Precio referente unitario',
  'TRM',
  'Porcentaje administración',
  'Porcentaje utilidad',
  'Observaciones',
  '¿Es pareto?',
  'Código GIP APU Homologado',
  'Código GIP APU Genérico',
] as const;
export type Encabezado = (typeof ENCABEZADOS)[number];

/** Nombres internos de campo; las filas se normalizan a estos antes de validar. */
const CAMPOS_INTERNOS = [
  'Código del ítem', 'Grupo o zona', 'Subgrupo', 'Cantidad', 'Moneda', 'TRM', 'Valor APU homologado',
  'Valor APU genérico', 'Valor aplicativo de bienes', 'Valor otras fuentes internas', 'Valor fuente externa',
  'Valor consulta al mercado', 'Precio referente unitario', 'Otro valor', 'Porcentaje administración',
  'Porcentaje utilidad', 'Observaciones', '¿Es pareto?', 'Código GIP APU Homologado', 'Código GIP APU Genérico',
] as const;

const claveEncabezado = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const ALIAS_ENCABEZADO: ReadonlyMap<string, string> = new Map<string, string>([
  ...CAMPOS_INTERNOS.map((c): [string, string] => [claveEncabezado(c), c]),
  ['valor apu genericos', 'Valor APU genérico'],
  ['valor fuente interna', 'Valor otras fuentes internas'],
  ['valor de referencia fuente interna', 'Valor otras fuentes internas'],
  ['valor de referencia fuente externa', 'Valor fuente externa'],
  ['valor investigacion del mercado', 'Valor consulta al mercado'],
]);

/** Traduce los encabezados de la plantilla (V1 o V2) a los nombres internos. */
export function normalizarFila(fila: FilaPlantilla): FilaPlantilla {
  const valores: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fila.valores)) valores[ALIAS_ENCABEZADO.get(claveEncabezado(k)) ?? k] = v;
  return { numero: fila.numero, valores };
}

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
  /** 'GIP' cuando el código GIP del APU no existe para el ítem. */
  readonly tipo?: 'GIP';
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
  // V2: la lista de SharePoint vigente no incluye «Otro».
  ...FUENTES_V2.map((f): [string, FuentePrecio] => [claveFuente(ETIQUETA_FUENTE[f]), f]),
  ['apu genericos', 'APU_GENERICO'],
  ['fuente interna', 'OTRAS_FUENTES_INTERNAS'],
  ['otras fuentes internas', 'OTRAS_FUENTES_INTERNAS'],
  ['fuente externa', 'FUENTE_EXTERNA'],
  ['consulta al mercado', 'CONSULTA_MERCADO'],
  ['investigacion del mercado', 'CONSULTA_MERCADO'],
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

  const gipH = esBin ? undefined : articulo.apus.find((a) => a.tipo === 'HOMOLOGADO' && a.id === texto(v['Código GIP APU Homologado']));
  const gipG = esBin ? undefined : articulo.apus.find((a) => a.tipo === 'GENERICO' && a.id === texto(v['Código GIP APU Genérico']));
  let apuSeleccionado = gipH ?? gipG ?? null;
  if (apuSeleccionado === null) {
    if (fuente === 'APU_HOMOLOGADO' || (fuente !== 'APU_GENERICO' && celdaH !== null)) apuSeleccionado = apuH;
    else if (fuente === 'APU_GENERICO' || celdaG !== null) apuSeleccionado = apuG;
  }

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
    valorApuHomologado: gipH ? gipH.valor : (celdaH ?? (fuente === 'APU_HOMOLOGADO' ? (apuH?.valor ?? null) : null)),
    valorApuGenerico: gipG && !gipH ? gipG.valor : (celdaG ?? (fuente === 'APU_GENERICO' ? (apuG?.valor ?? null) : null)),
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
  const normalizadas = filas.map(normalizarFila);
  const mixtos = filasSinSubgrupoEnGruposMixtos(normalizadas);
  const validos: Item[] = [];
  const errores: ErrorCarga[] = [];

  for (const fila of normalizadas) {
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
    const errorGip = (['HOMOLOGADO', 'GENERICO'] as const)
      .map((tipo) => {
        const gip = texto(fila.valores[`Código GIP APU ${tipo === 'HOMOLOGADO' ? 'Homologado' : 'Genérico'}`]);
        if (gip === '') return null;
        const apu = articulo.apus.find((a) => a.id === gip);
        if (!apu) return `El código GIP ${gip} no corresponde a un APU del ítem ${codigo}`;
        if (apu.tipo !== tipo) return `El código GIP ${gip} no corresponde a un APU ${tipo === 'HOMOLOGADO' ? 'homologado' : 'genérico'} del ítem ${codigo}`;
        return null;
      })
      .find((m) => m !== null);
    if (errorGip) {
      errores.push({ fila: fila.numero, codigo: codigoTexto, mensaje: errorGip, tipo: 'GIP' });
      continue;
    }
    const item = construirItem(fila, articulo, fuente, nuevoId());
    const [primerError] = validarItem(item, existentes.concat(validos), articulo.apus);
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
    'Codigo del item': i.codigo,
    'Grupo o zona': i.grupo,
    Subgrupo: i.subgrupo,
    Cantidad: i.cantidad,
    Moneda: i.moneda,
    'Valor APU homologado': i.valorApuHomologado,
    'Valor APU genéricos': i.valorApuGenerico,
    'Valor aplicativo de bienes': i.valorAplicativoBienes,
    'Valor fuente interna': i.valorOtrasFuentesInternas,
    'Valor fuente externa': i.valorFuenteExterna,
    'Valor investigacion del mercado': i.valorConsultaMercado,
    'Precio referente unitario': i.fuentePrecio ? ETIQUETA_FUENTE[i.fuentePrecio] : '',
    TRM: i.trm,
    'Porcentaje administración': i.pctAdministracion,
    'Porcentaje utilidad': i.pctUtilidad,
    Observaciones: i.observaciones,
    '¿Es pareto?': i.clasificacion === 'BIN' ? '' : pareto.has(i.id) ? 'Sí' : 'No',
    'Código GIP APU Homologado': i.valorApuHomologado !== null ? (i.apuSeleccionadoId ?? '') : '',
    'Código GIP APU Genérico': i.valorApuGenerico !== null ? (i.apuSeleccionadoId ?? '') : '',
  }));
}

export { precioReferenteUnitario };
