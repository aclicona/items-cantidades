const MONEDA = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NUMERO = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
const PORCENTAJE = new Intl.NumberFormat('es-CO', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const moneda = (v: number | null | undefined): string => (v === null || v === undefined ? '—' : MONEDA.format(v));
export const numero = (v: number | null | undefined): string => (v === null || v === undefined ? '—' : NUMERO.format(v));
export const porcentaje = (v: number | null | undefined): string => (v === null || v === undefined ? '—' : PORCENTAJE.format(v));

/** Convierte el texto de un input numérico en número o null (acepta coma decimal). */
export function leerNumero(texto: string): number | null {
  const t = texto.trim();
  if (t === '') return null;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export const nuevoId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
