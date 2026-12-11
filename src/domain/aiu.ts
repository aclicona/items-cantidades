/**
 * Administración y utilidad por Grupo o zona (paso 2). Ver docs/SPEC.md §7.
 *
 * Un grupo «tiene A&U» cuando alguno de sus bloques (Subgrupo + Clasificación) está en modalidad AIU.
 * Así cada grupo se habilita o no por separado, sin cambiar el modelo de configuración por bloque.
 */
import { calcularAiu, compararTexto, redondear2, type BloqueAiu } from './calculos';
import type { EstadoProceso } from './types';

export interface GrupoAiu {
  readonly grupo: string;
  readonly habilitado: boolean;
  readonly costoDirecto: number;
  readonly administracion: number;
  readonly utilidad: number;
  /** Al menos un bloque del grupo tiene % de administración o de utilidad mayor que cero. */
  readonly conPorcentajes: boolean;
  readonly bloques: readonly BloqueAiu[];
}

export const MSG_MEMORIA_AIU = 'Cargue la memoria de cálculo de Administración y utilidad';
export const MSG_SIN_GRUPOS_AIU = 'Marque al menos un grupo con administración y utilidad o responda «No» a la pregunta del paso 2';

const tienePorcentaje = (b: BloqueAiu) => b.config.modalidad === 'AIU' && (b.config.pctAdministracion > 0 || b.config.pctUtilidad > 0);

/** Resumen por grupo en orden alfabético (vacío al final), con sus bloques. */
export function resumirGruposAiu(bloques: readonly BloqueAiu[]): readonly GrupoAiu[] {
  const grupos = [...new Set(bloques.map((b) => b.grupo))].sort(compararTexto);
  return grupos.map((grupo) => {
    const propios = bloques.filter((b) => b.grupo === grupo);
    const suma = (f: (b: BloqueAiu) => number) => redondear2(propios.reduce((s, b) => s + f(b), 0));
    return {
      grupo,
      habilitado: propios.some((b) => b.config.modalidad === 'AIU'),
      costoDirecto: suma((b) => b.costoDirecto),
      administracion: suma((b) => b.administracion),
      utilidad: suma((b) => b.utilidad),
      conPorcentajes: propios.some(tienePorcentaje),
      bloques: propios,
    };
  });
}

/** Respuesta a «¿Los ítems tienen A&U?»; los estados anteriores a V2 la deducen de la configuración. */
export function aiuHabilitado(estado: Pick<EstadoProceso, 'aiu' | 'aiuHabilitado'>): boolean {
  return estado.aiuHabilitado ?? Object.values(estado.aiu).some((c) => c.modalidad === 'AIU');
}

const etiquetaGrupo = (grupo: string) => (grupo === '' ? '(sin grupo)' : grupo);

/** Pendientes del paso 2: grupos marcados sin porcentajes y memoria de cálculo obligatoria. */
export function validarAiu(estado: Pick<EstadoProceso, 'items' | 'aiu' | 'aiuHabilitado' | 'adjuntos'>): readonly string[] {
  if (!aiuHabilitado(estado) || estado.items.length === 0) return [];
  const grupos = resumirGruposAiu(calcularAiu(estado.items, estado.aiu));
  const habilitados = grupos.filter((g) => g.habilitado);
  if (habilitados.length === 0) return [MSG_SIN_GRUPOS_AIU];

  const pendientes = habilitados
    .filter((g) => !g.conPorcentajes)
    .map((g) => `El grupo «${etiquetaGrupo(g.grupo)}» está marcado con administración y utilidad pero no tiene porcentajes. Ingréselos o marque «No» para ese grupo`);
  const tieneMemoria = estado.adjuntos.some((a) => a.categoria === 'MEMORIA_AIU');
  if (habilitados.some((g) => g.conPorcentajes) && !tieneMemoria) pendientes.push(MSG_MEMORIA_AIU);
  return pendientes;
}
