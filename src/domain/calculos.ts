/** Reglas de cálculo puras. Ver docs/SPEC.md §5 (C1–C10). */
import type { Clasificacion, ConfigAiu, Item } from './types';

export const UMBRAL_PARETO = 0.8;

export function redondear2(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

/** C1: precio referente unitario según la fuente seleccionada. */
export function precioReferenteUnitario(item: Item): number | null {
  switch (item.fuentePrecio) {
    case 'APU_HOMOLOGADO':
      return item.valorApuHomologado;
    case 'APU_GENERICO':
      return item.valorApuGenerico;
    case 'APLICATIVO_BIENES':
      return item.valorAplicativoBienes;
    case 'OTRAS_FUENTES_INTERNAS':
      return item.valorOtrasFuentesInternas;
    case 'FUENTE_EXTERNA':
      return item.valorFuenteExterna;
    case 'CONSULTA_MERCADO':
      return item.valorConsultaMercado;
    case 'OTRO':
      return item.valorOtro;
    default:
      return null;
  }
}

/** C2: TRM × precio referente unitario × cantidad. */
export function valorTotalItem(item: Item): number {
  const precio = precioReferenteUnitario(item) ?? 0;
  return redondear2(item.trm * precio * item.cantidad);
}

/** C9: clave normalizada del subgrupo. */
export function normalizarSubgrupo(subgrupo: string): string {
  return subgrupo.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function claveAiu(item: Pick<Item, 'grupo' | 'subgrupo' | 'clasificacion'>): string {
  return `${item.grupo.trim()}|${normalizarSubgrupo(item.subgrupo)}|${item.clasificacion}`;
}

/** C10: "18,63%" → 0.1863; ≤ 1 → fracción; > 1 → ÷ 100. */
export function parsearPorcentaje(entrada: unknown): number | null {
  const valor = porcentajeSinRango(entrada);
  return valor === null || valor < 0 || valor > 1 ? null : valor;
}

function porcentajeSinRango(entrada: unknown): number | null {
  if (entrada === null || entrada === undefined) return null;
  if (typeof entrada === 'number') {
    if (!Number.isFinite(entrada)) return null;
    return entrada > 1 ? entrada / 100 : entrada;
  }
  const texto = String(entrada).trim();
  if (texto === '') return null;
  const tienePorcentaje = texto.endsWith('%');
  const numero = Number(texto.replace('%', '').replace(',', '.').trim());
  if (!Number.isFinite(numero)) return null;
  if (tienePorcentaje) return numero / 100;
  return numero > 1 ? numero / 100 : numero;
}

const participaEnPareto = (c: Clasificacion): boolean => c !== 'BIN';

/** C5: ids de los ítems Pareto (80 % acumulado, solo SER/OBR). */
export function calcularPareto(items: readonly Item[]): ReadonlySet<string> {
  const candidatos = items
    .filter((i) => participaEnPareto(i.clasificacion))
    .map((i) => ({ id: i.id, codigo: i.codigo, valor: valorTotalItem(i) }))
    .filter((c) => c.valor > 0)
    .sort((a, b) => b.valor - a.valor || a.codigo - b.codigo);

  // Aritmética en centavos enteros para evitar deriva de flotantes en el umbral.
  const centavos = (v: number) => Math.round(v * 100);
  const base = candidatos.reduce((suma, c) => suma + centavos(c.valor), 0);
  if (base === 0) return new Set();

  const seleccion = new Set<string>();
  let acumulado = 0;
  for (const c of candidatos) {
    if (acumulado * 100 >= base * UMBRAL_PARETO * 100) break;
    seleccion.add(c.id);
    acumulado += centavos(c.valor);
  }
  return seleccion;
}

export interface BloqueAiu {
  readonly clave: string;
  readonly grupo: string;
  readonly subgrupoEtiqueta: string;
  readonly clasificacion: Clasificacion;
  readonly costoDirecto: number;
  readonly config: ConfigAiu;
  readonly administracion: number;
  readonly utilidad: number;
}

export const CONFIG_AIU_DEFECTO: ConfigAiu = { modalidad: 'TODO_COSTO', pctAdministracion: 0, pctUtilidad: 0 };

/** C6: A&U por Grupo + Subgrupo + Clasificación sobre el costo directo puro. */
export function calcularAiu(
  items: readonly Item[],
  configuracion: Readonly<Record<string, ConfigAiu>>,
): readonly BloqueAiu[] {
  const acumulados = new Map<string, { grupo: string; subgrupo: string; clasificacion: Clasificacion; cd: number }>();
  for (const item of items) {
    const clave = claveAiu(item);
    const previo = acumulados.get(clave);
    const valor = valorTotalItem(item);
    acumulados.set(clave, {
      grupo: previo?.grupo ?? item.grupo.trim(),
      subgrupo: previo?.subgrupo ?? item.subgrupo.trim(),
      clasificacion: item.clasificacion,
      cd: (previo?.cd ?? 0) + valor,
    });
  }

  return [...acumulados.entries()]
    .map(([clave, a]) => {
      const config = configuracion[clave] ?? CONFIG_AIU_DEFECTO;
      const aplica = config.modalidad === 'AIU';
      const costoDirecto = redondear2(a.cd);
      return {
        clave,
        grupo: a.grupo,
        subgrupoEtiqueta: a.subgrupo,
        clasificacion: a.clasificacion,
        costoDirecto,
        config,
        administracion: aplica ? redondear2(costoDirecto * config.pctAdministracion) : 0,
        utilidad: aplica ? redondear2(costoDirecto * config.pctUtilidad) : 0,
      };
    })
    .sort((x, y) => compararTexto(x.grupo, y.grupo) || compararTexto(x.subgrupoEtiqueta, y.subgrupoEtiqueta) || x.clasificacion.localeCompare(y.clasificacion));
}

export interface Totales {
  readonly costoDirecto: number;
  readonly administracion: number;
  readonly utilidad: number;
  readonly valorTotalProceso: number;
}

/** C3 + C7. */
export function calcularTotales(
  items: readonly Item[],
  configuracion: Readonly<Record<string, ConfigAiu>>,
): Totales {
  const bloques = calcularAiu(items, configuracion);
  const costoDirecto = redondear2(items.reduce((s, i) => s + valorTotalItem(i), 0));
  const administracion = redondear2(bloques.reduce((s, b) => s + b.administracion, 0));
  const utilidad = redondear2(bloques.reduce((s, b) => s + b.utilidad, 0));
  return { costoDirecto, administracion, utilidad, valorTotalProceso: redondear2(costoDirecto + administracion + utilidad) };
}

/** Compara textos alfabéticamente con los vacíos al final. */
export function compararTexto(a: string, b: string): number {
  if (a === b) return 0;
  if (a === '') return 1;
  if (b === '') return -1;
  return a.localeCompare(b, 'es', { sensitivity: 'base' }) || (a < b ? -1 : 1);
}

/** Orden de grilla: Grupo → Subgrupo → valor total desc. (≡ % participación) → código. */
export function ordenarItems(items: readonly Item[]): readonly Item[] {
  return [...items].sort(
    (a, b) =>
      compararTexto(a.grupo.trim(), b.grupo.trim()) ||
      compararTexto(normalizarSubgrupo(a.subgrupo), normalizarSubgrupo(b.subgrupo)) ||
      valorTotalItem(b) - valorTotalItem(a) ||
      a.codigo - b.codigo,
  );
}
