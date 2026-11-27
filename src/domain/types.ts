/** Tipos del dominio «Ítems y cantidades». Ver docs/SPEC.md §4. */

export type Clasificacion = 'BIN' | 'SER' | 'OBR';
export type TipoApu = 'HOMOLOGADO' | 'GENERICO';

export interface Apu {
  readonly id: string;
  readonly tipo: TipoApu;
  readonly valor: number;
}

export interface Articulo {
  readonly codigo: number;
  readonly descripcion: string;
  readonly unidadMedida: string;
  readonly clasificacion: Clasificacion;
  readonly apus: readonly Apu[];
}

export const FUENTES_PRECIO = [
  'APU_HOMOLOGADO',
  'APU_GENERICO',
  'APLICATIVO_BIENES',
  'OTRAS_FUENTES_INTERNAS',
  'FUENTE_EXTERNA',
  'CONSULTA_MERCADO',
  'OTRO',
] as const;
export type FuentePrecio = (typeof FUENTES_PRECIO)[number];

export const ETIQUETA_FUENTE: Readonly<Record<FuentePrecio, string>> = {
  APU_HOMOLOGADO: 'Valor APU homologado',
  APU_GENERICO: 'Valor APU genérico',
  APLICATIVO_BIENES: 'Valor aplicativo de bienes',
  OTRAS_FUENTES_INTERNAS: 'Valor otras fuentes internas',
  FUENTE_EXTERNA: 'Valor fuente externa',
  CONSULTA_MERCADO: 'Valor consulta al mercado',
  OTRO: 'Otro valor',
};

export interface Item {
  readonly id: string;
  readonly grupo: string;
  readonly subgrupo: string;
  readonly codigo: number;
  readonly descripcion: string;
  readonly unidadMedida: string;
  readonly clasificacion: Clasificacion;
  readonly moneda: string;
  readonly trm: number;
  readonly cantidad: number;
  readonly apuSeleccionadoId: string | null;
  readonly valorApuHomologado: number | null;
  readonly valorApuGenerico: number | null;
  readonly valorAplicativoBienes: number | null;
  readonly valorOtrasFuentesInternas: number | null;
  readonly valorFuenteExterna: number | null;
  readonly valorConsultaMercado: number | null;
  readonly fuentePrecio: FuentePrecio | null;
  readonly valorOtro: number | null;
  readonly observaciones: string;
  readonly pctAdministracion: number | null;
  readonly pctUtilidad: number | null;
}

export type TipoSolicitud = 'NUEVA_NECESIDAD' | 'RENOVACION';
export type EstadoModulo = 'EN_EDICION' | 'EN_REVISION' | 'FINALIZADO' | 'RECHAZADO';
export type TipoAceptacion = 'POR_ITEMS' | 'POR_GRUPOS' | 'TODOS';
export type ModalidadAiu = 'TODO_COSTO' | 'AIU';
export type CategoriaAdjunto = 'MEMORIA_AIU' | 'MEMORIA_REAJUSTE' | 'SOPORTE';

export interface ConfigAiu {
  readonly modalidad: ModalidadAiu;
  readonly pctAdministracion: number;
  readonly pctUtilidad: number;
}

export interface Adjunto {
  readonly id: string;
  readonly nombre: string;
  readonly tamano: number;
  readonly categoria: CategoriaAdjunto;
}

export interface RegistroRevision {
  readonly fecha: string;
  readonly rol: string;
  readonly decision: 'ENVIADO' | 'REVISADO' | 'RECHAZADO';
  readonly comentario: string;
}

export interface DatosProceso {
  readonly crw: string;
  readonly objeto: string;
  readonly tipoSolicitud: TipoSolicitud;
  readonly tractoSucesivo: boolean;
  readonly categoriaAplicaApu: boolean;
  readonly presupuestoUi: number;
}

export interface EstadoProceso {
  readonly datos: DatosProceso;
  readonly estado: EstadoModulo;
  readonly items: readonly Item[];
  readonly aiu: Readonly<Record<string, ConfigAiu>>;
  readonly reajuste: number;
  readonly tipoAceptacion: TipoAceptacion | null;
  readonly adjuntos: readonly Adjunto[];
  readonly historial: readonly RegistroRevision[];
}

export const ETIQUETA_ACEPTACION: Readonly<Record<TipoAceptacion, string>> = {
  POR_ITEMS: 'Aceptación por ítems',
  POR_GRUPOS: 'Aceptación por grupos o zonas',
  TODOS: 'Aceptación de todos los ítems',
};

export const ETIQUETA_ESTADO: Readonly<Record<EstadoModulo, string>> = {
  EN_EDICION: 'En edición',
  EN_REVISION: 'En revisión',
  FINALIZADO: 'Finalizado',
  RECHAZADO: 'Rechazado',
};
