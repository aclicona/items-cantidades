import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { apusVigentes } from '../domain/homologacion';
import type { Apu, Articulo, EstadoProceso } from '../domain/types';
import { DATOS_DEMO, estadoInicial, type CatalogoRepository, type ProcesoRepository } from '../data/repositorio';
import { esEditable, reducer, type Accion } from './reducer';

export type Rol = 'Requeridor' | 'Negociador';
export type EstadoGuardado = 'cargando' | 'guardado' | 'guardando' | 'error';

interface ValorContexto {
  readonly estado: EstadoProceso;
  readonly dispatch: (accion: Accion) => void;
  readonly buscarArticulo: (codigo: number) => Articulo | null;
  readonly apusDe: (codigo: number) => readonly Apu[];
  readonly editable: boolean;
  readonly rol: Rol;
  readonly cambiarRol: (rol: Rol) => void;
  readonly guardado: EstadoGuardado;
  readonly error: string | null;
  readonly reiniciar: () => Promise<void>;
}

const Contexto = createContext<ValorContexto | null>(null);

const RETARDO_GUARDADO_MS = 400;

interface Props {
  readonly procesos: ProcesoRepository;
  readonly catalogo: CatalogoRepository;
  readonly children: ReactNode;
}

export function ProcesoProvider({ procesos, catalogo, children }: Props) {
  const [estado, dispatch] = useReducer(reducer, undefined, () => estadoInicial());
  const [articulos, setArticulos] = useState<ReadonlyMap<number, Articulo>>(new Map());
  const [rol, cambiarRol] = useState<Rol>('Requeridor');
  const [guardado, setGuardado] = useState<EstadoGuardado>('cargando');
  const [error, setError] = useState<string | null>(null);
  const cargado = useRef(false);

  useEffect(() => {
    let activo = true;
    Promise.all([catalogo.listar(), procesos.cargar(DATOS_DEMO.crw)])
      .then(([lista, previo]) => {
        if (!activo) return;
        setArticulos(new Map(lista.map((a) => [a.codigo, a])));
        if (previo) dispatch({ type: 'CARGAR', estado: previo });
        cargado.current = true;
        setGuardado('guardado');
      })
      .catch((e: Error) => {
        if (!activo) return;
        // No se habilita el guardado: evita sobrescribir el registro que falló al cargar.
        setError(`${e.message}. Use «Reiniciar proceso de demostración» para descartar los datos guardados.`);
        setGuardado('error');
      });
    return () => {
      activo = false;
    };
  }, [catalogo, procesos]);

  // Al cerrar o recargar la pestaña se guarda de inmediato lo pendiente del retardo.
  const ultimo = useRef(estado);
  ultimo.current = estado;
  useEffect(() => {
    const vaciar = () => {
      if (cargado.current) void procesos.guardar(ultimo.current).catch(() => undefined);
    };
    window.addEventListener('pagehide', vaciar);
    return () => window.removeEventListener('pagehide', vaciar);
  }, [procesos]);

  // Guardado automático con retardo para no escribir en cada pulsación.
  useEffect(() => {
    if (!cargado.current) return;
    setGuardado('guardando');
    const t = setTimeout(() => {
      procesos
        .guardar(estado)
        .then(() => {
          setGuardado('guardado');
          setError(null);
        })
        .catch((e: Error) => {
          setGuardado('error');
          setError(e.message);
        });
    }, RETARDO_GUARDADO_MS);
    return () => clearTimeout(t);
  }, [estado, procesos]);

  // Catálogo vigente: incluye los APU homologados por el equipo GIP e inactiva los genéricos homologados.
  const solicitudes = estado.solicitudesHomologacion;
  const vigentes = useMemo<ReadonlyMap<number, Articulo>>(() => {
    if (!solicitudes?.some((s) => s.estado === 'ATENDIDA')) return articulos;
    return new Map([...articulos].map(([codigo, a]) => [codigo, { ...a, apus: apusVigentes(codigo, a.apus, solicitudes) }]));
  }, [articulos, solicitudes]);
  const buscarArticulo = useCallback((codigo: number) => vigentes.get(codigo) ?? null, [vigentes]);
  const apusDe = useCallback((codigo: number) => vigentes.get(codigo)?.apus ?? [], [vigentes]);

  const reiniciar = useCallback(async () => {
    await procesos.eliminar(estado.datos.crw);
    cargado.current = true;
    setError(null);
    dispatch({ type: 'CARGAR', estado: estadoInicial(estado.datos) });
  }, [procesos, estado.datos]);

  const valor = useMemo<ValorContexto>(
    () => ({
      estado,
      dispatch,
      buscarArticulo,
      apusDe,
      editable: esEditable(estado.estado) && rol === 'Requeridor',
      rol,
      cambiarRol,
      guardado,
      error,
      reiniciar,
    }),
    [estado, buscarArticulo, apusDe, rol, guardado, error, reiniciar],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useProceso(): ValorContexto {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error('useProceso debe usarse dentro de ProcesoProvider');
  return ctx;
}
