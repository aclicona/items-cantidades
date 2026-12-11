/**
 * Fuentes admitidas para el «Precio referente unitario» de un ítem.
 * - HU #984743 C1-C2: si la categoría aplica APU, obra o servicio solo admite el valor del APU.
 * - Bug #1101408 C1: en renovación se admite además «Otras fuentes internas».
 * - Bug #1026873: si la categoría no aplica APU, se admiten las fuentes internas, externas y de mercado.
 * - HU #1084477 C1: los bienes usan aplicativo de bienes u otras fuentes, nunca APU.
 * - Mejora del piloto: solo se ofrecen las fuentes cuyo valor está diligenciado.
 */
import type { Clasificacion, FuentePrecio, Item, TipoApu } from './types';
import type { Metodologia } from './validaciones';

export const FUENTES_APU: readonly FuentePrecio[] = ['APU_HOMOLOGADO', 'APU_GENERICO'];
const OTRAS_FUENTES: readonly FuentePrecio[] = ['OTRAS_FUENTES_INTERNAS', 'FUENTE_EXTERNA', 'CONSULTA_MERCADO'];

export const fuenteDeApu = (tipo: TipoApu): FuentePrecio => (tipo === 'HOMOLOGADO' ? 'APU_HOMOLOGADO' : 'APU_GENERICO');

/**
 * `tieneApus`: el artículo tiene APU en la base. Sin APU no se restringe a valores de APU, para no
 * bloquear el ítem: la validación al continuar reporta la falta de APU.
 */
export function fuentesPermitidas(clasificacion: Clasificacion, metodologia: Metodologia, tieneApus: boolean): readonly FuentePrecio[] {
  if (clasificacion === 'BIN') return ['APLICATIVO_BIENES', ...OTRAS_FUENTES];
  if (metodologia === 'A' || !tieneApus) return [...FUENTES_APU, ...OTRAS_FUENTES];
  if (metodologia === 'D') return [...FUENTES_APU, 'OTRAS_FUENTES_INTERNAS'];
  return FUENTES_APU;
}

export type ValoresReferencia = Pick<
  Item,
  | 'clasificacion'
  | 'valorApuHomologado'
  | 'valorApuGenerico'
  | 'valorAplicativoBienes'
  | 'valorOtrasFuentesInternas'
  | 'valorFuenteExterna'
  | 'valorConsultaMercado'
>;

const CAMPO_VALOR: Readonly<Record<Exclude<FuentePrecio, 'OTRO'>, Exclude<keyof ValoresReferencia, 'clasificacion'>>> = {
  APU_HOMOLOGADO: 'valorApuHomologado',
  APU_GENERICO: 'valorApuGenerico',
  APLICATIVO_BIENES: 'valorAplicativoBienes',
  OTRAS_FUENTES_INTERNAS: 'valorOtrasFuentesInternas',
  FUENTE_EXTERNA: 'valorFuenteExterna',
  CONSULTA_MERCADO: 'valorConsultaMercado',
};

/** La fuente tiene un valor utilizable como precio (el aplicativo de bienes admite cero). */
function tieneValor(fuente: FuentePrecio, valores: ValoresReferencia): boolean {
  if (fuente === 'OTRO') return false;
  const valor = valores[CAMPO_VALOR[fuente]];
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return false;
  return fuente === 'APLICATIVO_BIENES' ? valor >= 0 : valor > 0;
}

/** Opciones del desplegable: fuentes permitidas en el proceso que además tienen valor. */
export function fuentesDisponibles(valores: ValoresReferencia, metodologia: Metodologia, tieneApus: boolean): readonly FuentePrecio[] {
  return fuentesPermitidas(valores.clasificacion, metodologia, tieneApus).filter((f) => tieneValor(f, valores));
}
