/** Tipos del dominio «Ítems y cantidades». Ver docs/SPEC.md §4. */

export type Clasificacion = 'BIN' | 'SER' | 'OBR';
export type TipoApu = 'HOMOLOGADO' | 'GENERICO';

export interface Apu {
  readonly id: string;
  readonly tipo: TipoApu;
  readonly valor: number;
  readonly descripcion?: string;
  readonly planta?: string;
  readonly fecha?: string;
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

/** Fuentes ofrecidas en V2 (lista de SharePoint vigente: sin «Otro»). */
export const FUENTES_V2: readonly FuentePrecio[] = FUENTES_PRECIO.filter((f) => f !== 'OTRO');

export const ETIQUETA_FUENTE: Readonly<Record<FuentePrecio, string>> = {
  APU_HOMOLOGADO: 'Valor APU homologado',
  APU_GENERICO: 'Valor APU genéricos',
  APLICATIVO_BIENES: 'Valor aplicativo de bienes',
  OTRAS_FUENTES_INTERNAS: 'Valor de referencia fuente interna',
  FUENTE_EXTERNA: 'Valor de referencia fuente externa',
  CONSULTA_MERCADO: 'Valor investigación del mercado',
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
  /** REABIERTO: el Requeridor devolvió el módulo a «En edición» con el botón «Editar». */
  readonly decision: 'ENVIADO' | 'REVISADO' | 'RECHAZADO' | 'REABIERTO';
  readonly comentario: string;
}

export interface DatosProceso {
  readonly crw: string;
  readonly objeto: string;
  readonly tipoSolicitud: TipoSolicitud;
  readonly tractoSucesivo: boolean;
  readonly categoriaAplicaApu: boolean;
  readonly presupuestoUi: number;
  // Datos informativos del panel «Información general» (opcionales por compatibilidad).
  readonly tipoContrato?: string;
  readonly modalidad?: string;
  readonly plazoDias?: number;
  readonly smmlv?: number;
  readonly fechaInicioEjecucion?: string;
  readonly fechaFinDocumentosPrevios?: string;
  readonly categoria?: string;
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
  /** TRM global por moneda extranjera (modal «Asignar TRM»). */
  readonly trmPorMoneda?: Readonly<Record<string, number>>;
  /** Respuesta a «¿Los ítems tienen administración y utilidad?» (paso 2). */
  readonly aiuHabilitado?: boolean;
  /** PDF de APU generado automáticamente al llegar al paso 5 (solo metadatos; el archivo se arma al descargarlo). */
  readonly documentoApu?: RegistroDocumentoApu | null;
  /** Solicitudes de homologación de APU al equipo GIP (HU #1059057). Ausente en datos guardados antes. */
  readonly solicitudesHomologacion?: readonly SolicitudHomologacion[];
}

/** Registro de una solicitud de homologación (HU #1059057 C4). */
export interface SolicitudHomologacion {
  readonly codigo: number;
  /** APU genérico que se pide homologar (copia, porque queda inactivo al homologarse). */
  readonly apuGenerico: Apu;
  readonly fecha: string;
  readonly solicitante: string;
  readonly estado: 'PENDIENTE' | 'ATENDIDA';
  readonly fechaRespuesta?: string;
  /** APU creado por el equipo GIP con su propio código (HU #1093825). */
  readonly apuHomologado?: Apu;
}

export interface RegistroDocumentoApu {
  readonly generadoEn: string;
  /** Huella de los datos que alimentan el PDF: si cambia, se regenera al volver al paso 5. */
  readonly firma: string;
  readonly totalApu: number;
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
