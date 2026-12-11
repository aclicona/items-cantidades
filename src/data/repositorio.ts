/**
 * Acceso a datos (patrón repositorio). La UI y el estado dependen solo de las
 * interfaces; para Power Platform se implementan con los servicios que genera
 * `pac code add-data-source` (Dataverse/SQL) sin tocar dominio ni UI.
 */
import type { Articulo, DatosProceso, EstadoProceso } from '../domain/types';
import { CATALOGO_SEMILLA } from './catalogo';

export interface CatalogoRepository {
  listar(): Promise<readonly Articulo[]>;
}

export interface ProcesoRepository {
  cargar(crw: string): Promise<EstadoProceso | null>;
  guardar(estado: EstadoProceso): Promise<void>;
  eliminar(crw: string): Promise<void>;
}

export class CatalogoEnMemoria implements CatalogoRepository {
  constructor(private readonly articulos: readonly Articulo[] = CATALOGO_SEMILLA) {}

  async listar(): Promise<readonly Articulo[]> {
    return this.articulos;
  }
}

/** Almacenamiento mínimo compatible con `window.localStorage`. */
export interface Almacenamiento {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
  removeItem(clave: string): void;
}

const PREFIJO = 'genia-items-cantidades:';

export class ErrorRepositorio extends Error {}

function esItem(valor: unknown): boolean {
  if (typeof valor !== 'object' || valor === null) return false;
  const i = valor as Record<string, unknown>;
  const finito = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  return (
    typeof i.id === 'string' &&
    typeof i.grupo === 'string' &&
    typeof i.subgrupo === 'string' &&
    typeof i.observaciones === 'string' &&
    typeof i.moneda === 'string' &&
    ['BIN', 'SER', 'OBR'].includes(i.clasificacion as string) &&
    finito(i.codigo) &&
    finito(i.cantidad) &&
    finito(i.trm)
  );
}

/** Forma mínima de una solicitud de homologación guardada (evita fallos con datos corruptos). */
function esSolicitud(valor: unknown): boolean {
  if (typeof valor !== 'object' || valor === null) return false;
  const s = valor as Record<string, unknown>;
  const apu = s.apuGenerico as Record<string, unknown> | null | undefined;
  return typeof s.codigo === 'number' && (s.estado === 'PENDIENTE' || s.estado === 'ATENDIDA') && typeof apu?.id === 'string';
}

function esEstadoProceso(valor: unknown): valor is EstadoProceso {
  if (typeof valor !== 'object' || valor === null) return false;
  const v = valor as Record<string, unknown>;
  return (
    typeof v.datos === 'object' &&
    v.datos !== null &&
    typeof (v.datos as Record<string, unknown>).crw === 'string' &&
    typeof v.estado === 'string' &&
    Array.isArray(v.items) &&
    typeof v.aiu === 'object' &&
    v.aiu !== null &&
    (v.items as unknown[]).every(esItem) &&
    Array.isArray(v.adjuntos) &&
    Array.isArray(v.historial) &&
    (v.solicitudesHomologacion === undefined || (Array.isArray(v.solicitudesHomologacion) && v.solicitudesHomologacion.every(esSolicitud)))
  );
}

export class ProcesoLocalStorage implements ProcesoRepository {
  constructor(private readonly almacen: Almacenamiento) {}

  async cargar(crw: string): Promise<EstadoProceso | null> {
    let crudo: string | null;
    try {
      crudo = this.almacen.getItem(PREFIJO + crw);
    } catch (error) {
      throw new ErrorRepositorio(`No fue posible leer el proceso ${crw}: ${(error as Error).message}`);
    }
    if (crudo === null) return null;
    let datos: unknown;
    try {
      datos = JSON.parse(crudo);
    } catch {
      throw new ErrorRepositorio(`Los datos guardados del proceso ${crw} están corruptos`);
    }
    if (!esEstadoProceso(datos)) throw new ErrorRepositorio(`Los datos guardados del proceso ${crw} no tienen el formato esperado`);
    return datos;
  }

  async guardar(estado: EstadoProceso): Promise<void> {
    try {
      this.almacen.setItem(PREFIJO + estado.datos.crw, JSON.stringify(estado));
    } catch (error) {
      throw new ErrorRepositorio(`No fue posible guardar el proceso: ${(error as Error).message}`);
    }
  }

  async eliminar(crw: string): Promise<void> {
    this.almacen.removeItem(PREFIJO + crw);
  }
}

export const DATOS_DEMO: DatosProceso = {
  crw: 'CRW000123',
  objeto: 'Rehabilitación de redes de acueducto (proceso de demostración)',
  tipoSolicitud: 'NUEVA_NECESIDAD',
  tractoSucesivo: false,
  categoriaAplicaApu: true,
  presupuestoUi: 150_000_000,
  tipoContrato: 'Obra pública',
  modalidad: 'Solicitud pública de ofertas',
  plazoDias: 600,
  smmlv: 105.6,
  fechaInicioEjecucion: '2027/02/01',
  fechaFinDocumentosPrevios: '2026/12/15',
  categoria: 'Construcción de obras civiles de acueducto (dato de demostración)',
};

export function estadoInicial(datos: DatosProceso = DATOS_DEMO): EstadoProceso {
  return {
    datos,
    estado: 'EN_EDICION',
    items: [],
    aiu: {},
    reajuste: 0,
    tipoAceptacion: null,
    adjuntos: [],
    historial: [],
  };
}
