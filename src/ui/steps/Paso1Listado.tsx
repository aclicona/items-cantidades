import { ArrowDownUp, DollarSign, Download, FileDown, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { calcularPareto, calcularTotales, ordenarItems, precioReferenteUnitario, valorTotalItem } from '../../domain/calculos';
import { procesarPlantilla, type ResultadoCarga } from '../../domain/plantilla';
import type { Apu, FuentePrecio, Item } from '../../domain/types';
import { ETIQUETA_FUENTE } from '../../domain/types';
import { validarContinuidad, type ResultadoContinuidad } from '../../domain/validaciones';
import { itemsDemo } from '../../data/demo';
import { useProceso } from '../../state/ProcesoContext';
import { AvisoDestacado } from '../components/Avisos';
import { ItemModal } from '../components/ItemModal';
import { Confirmar } from '../components/Modal';
import { ResumenCargaModal } from '../components/ResumenCargaModal';
import { useToasts } from '../components/Toasts';
import { TrmModal } from '../components/TrmModal';
import { ValidacionesModal } from '../components/ValidacionesModal';
import { moneda, nuevoId, numero, porcentaje } from '../format';

type Columna = 'grupo' | 'subgrupo' | 'codigo' | 'descripcion' | 'clasificacion' | 'unidadMedida' | 'moneda';
type Orden = 'grupo' | 'desc' | 'asc';

const FILTRABLES: ReadonlyArray<[Columna, string]> = [
  ['grupo', 'Grupo o zona'],
  ['subgrupo', 'Subgrupo'],
  ['codigo', 'Código catálogo'],
  ['descripcion', 'Descripción'],
  ['clasificacion', 'Tipo ítem'],
  ['unidadMedida', 'Unidad de medida'],
  ['moneda', 'Moneda del ítem'],
];

type EstadoApu = 'BIN' | 'HOMOLOGADO' | 'GENERICO' | 'POR_SELECCIONAR' | 'SIN_APU';
const INSIGNIA: Readonly<Record<EstadoApu, readonly [string, string]>> = {
  BIN: ['Tipo BIN — No aplica APU', 'insignia--gris'],
  HOMOLOGADO: ['Homologado', 'insignia--azul'],
  GENERICO: ['Genérico', 'insignia--verde'],
  POR_SELECCIONAR: ['Seleccionar APU', 'insignia--naranja'],
  SIN_APU: ['Sin APU', 'insignia--roja'],
};

function estadoApu(item: Item, apus: readonly Apu[]): EstadoApu {
  if (item.clasificacion === 'BIN') return 'BIN';
  const elegido = apus.find((a) => a.id === item.apuSeleccionadoId);
  if (elegido) return elegido.tipo;
  return apus.length > 0 ? 'POR_SELECCIONAR' : 'SIN_APU';
}

const SIGUIENTE_ORDEN: Readonly<Record<Orden, Orden>> = { grupo: 'desc', desc: 'asc', asc: 'grupo' };
const TEXTO_ORDEN: Readonly<Record<Orden, string>> = { grupo: 'orden por grupo', desc: 'de mayor a menor', asc: 'de menor a mayor' };

interface Props {
  readonly onContinuar: () => void;
  readonly onDescargarDocumento: () => void;
}

/** Paso 1 V2 — Listado artículos y cantidades (#930449, #908330, #908329, #1094478, #1084477). */
export function Paso1Listado({ onContinuar, onDescargarDocumento }: Props) {
  const { estado, dispatch, editable, buscarArticulo, apusDe } = useProceso();
  const toasts = useToasts();
  const [modalItem, setModalItem] = useState<{ abierto: boolean; item: Item | null }>({ abierto: false, item: null });
  const [trmAbierto, setTrmAbierto] = useState(false);
  const [seleccion, setSeleccion] = useState<ReadonlySet<string>>(new Set());
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const [aplicarFuente, setAplicarFuente] = useState<FuentePrecio | null>(null);
  const [filtros, setFiltros] = useState<Partial<Record<Columna, string>>>({});
  const [soloPareto, setSoloPareto] = useState(false);
  const [orden, setOrden] = useState<Orden>('grupo');
  const [resumenCarga, setResumenCarga] = useState<ResultadoCarga | null>(null);
  const [validaciones, setValidaciones] = useState<ResultadoContinuidad | null>(null);
  const [procesando, setProcesando] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  // Memoizado: Pareto y orden se recalculan solo cuando cambian los ítems (#1083998).
  const pareto = useMemo(() => calcularPareto(estado.items), [estado.items]);
  const ordenados = useMemo(() => ordenarItems(estado.items), [estado.items]);
  const { costoDirecto } = useMemo(() => calcularTotales(estado.items, estado.aiu), [estado.items, estado.aiu]);

  const visibles = useMemo(() => {
    const filtrados = ordenados.filter(
      (i) =>
        (!soloPareto || pareto.has(i.id)) &&
        FILTRABLES.every(([col]) => {
          const f = filtros[col]?.trim().toLowerCase();
          return !f || String(i[col]).toLowerCase().includes(f);
        }),
    );
    if (orden === 'grupo') return filtrados;
    const signo = orden === 'desc' ? -1 : 1;
    return [...filtrados].sort((a, b) => signo * (valorTotalItem(a) - valorTotalItem(b)));
  }, [ordenados, filtros, soloPareto, pareto, orden]);

  const alternar = (id: string) =>
    setSeleccion((prev) => {
      const nuevo = new Set(prev);
      if (nuevo.has(id)) nuevo.delete(id);
      else nuevo.add(id);
      return nuevo;
    });
  const todosVisibles = visibles.length > 0 && visibles.every((i) => seleccion.has(i.id));

  const guardarItem = (item: Item) => {
    const previo = estado.items.find((i) => i.id === item.id);
    dispatch({ type: 'GUARDAR_ITEM', item });
    setModalItem({ abierto: false, item: null });
    toasts.exito('Información guardada de manera exitosa');
    if (item.fuentePrecio && item.fuentePrecio !== previo?.fuentePrecio && estado.items.some((i) => i.id !== item.id)) {
      setAplicarFuente(item.fuentePrecio);
    }
  };

  const cargarArchivo = async (seleccionado: File | undefined) => {
    if (!seleccionado) return;
    setProcesando(true);
    try {
      const { leerPlantilla } = await import('../../infra/excel');
      const filas = await leerPlantilla(seleccionado);
      const resultado = procesarPlantilla(filas, estado.items, buscarArticulo, nuevoId);
      dispatch({ type: 'ANEXAR_ITEMS', items: resultado.validos });
      setResumenCarga(resultado);
    } catch (e) {
      toasts.error((e as Error).message);
    } finally {
      setProcesando(false);
      if (archivo.current) archivo.current.value = '';
    }
  };

  const ejecutar = async (accion: () => Promise<void>, error: string) => {
    try {
      await accion();
    } catch (e) {
      toasts.error(`${error}: ${(e as Error).message}`);
    }
  };
  const descargarPlantilla = () =>
    ejecutar(async () => (await import('../../infra/excel')).descargarPlantilla(estado, estado.items.length > 0), 'No fue posible generar la plantilla');
  const descargarIndice = () =>
    ejecutar(async () => (await import('../../infra/excel')).descargarIndiceApu(estado, apusDe), 'No fue posible generar el índice APU');

  const continuar = () => {
    const resultado = validarContinuidad(estado.items, estado.datos, apusDe);
    if (resultado.aprobado) onContinuar();
    else setValidaciones(resultado);
  };

  const precioCelda = (i: Item) => {
    const apus = apusDe(i.codigo);
    if (i.fuentePrecio) {
      return (
        <span className="precio-celda">
          {ETIQUETA_FUENTE[i.fuentePrecio]}
          <small>{moneda(precioReferenteUnitario(i))}</small>
        </span>
      );
    }
    if (i.clasificacion !== 'BIN' && apus.length > 0 && editable) {
      return (
        <button type="button" className="enlace enlace--cursiva" onClick={() => setModalItem({ abierto: true, item: i })}>
          {apus.length} APU relacionados - Seleccionar
        </button>
      );
    }
    return <span className="ayuda">Sin definir</span>;
  };

  const cargarEjemplo = () => dispatch({ type: 'ANEXAR_ITEMS', items: itemsDemo(buscarArticulo, nuevoId) });

  return (
    <>
      {estado.datos.categoriaAplicaApu ? (
        <AvisoDestacado detalle="Si los ítems tienen APU asociado, genere el PDF del APU cuando diligencie toda la información del paso 1.">
          Los ítems clasificados como Pareto para tu proceso de contratación requieren la elaboración de APU
        </AvisoDestacado>
      ) : (
        <AvisoDestacado>Este proceso no requiere elaboración de APU según sus características</AvisoDestacado>
      )}

      <section className="tarjeta paso">
        <div className="acciones-listado">
          {editable && (
            <div className="acciones-listado__grupo" data-guia="acciones">
              <button type="button" className="boton" onClick={() => setModalItem({ abierto: true, item: null })}>
                <Plus size={20} /> Agregar ítem
              </button>
              <button type="button" className="boton" onClick={() => setTrmAbierto(true)}>
                <DollarSign size={18} /> Agregar TRM
              </button>
            </div>
          )}
          <button type="button" className="boton boton--azul" disabled={estado.items.length === 0} onClick={descargarIndice}>
            <Download size={18} /> Descargar Índice APU
          </button>
          <button type="button" className="boton boton--azul" disabled title="La generación del PDF del APU no está disponible en el piloto">
            <FileDown size={18} /> PDF APU
          </button>
          <div className="carga-masiva" data-guia="carga-masiva">
            <span className="carga-masiva__titulo">Carga masiva</span>
            <button type="button" className="boton" onClick={descargarPlantilla} title={estado.items.length > 0 ? 'Incluye los ítems actuales' : 'Plantilla vacía'}>
              <Download size={18} /> Descargar plantilla
            </button>
            <button type="button" className="boton" disabled={!editable || procesando} onClick={() => archivo.current?.click()}>
              <Upload size={18} /> {procesando ? 'Procesando…' : 'Cargar plantilla'}
            </button>
            <input ref={archivo} type="file" accept=".xlsx" hidden aria-label="Archivo de plantilla" onChange={(e) => cargarArchivo(e.target.files?.[0])} />
          </div>
        </div>

        {editable && seleccion.size > 0 && (
          <div className="barra-seleccion">
            <span>{seleccion.size} ítem(s) seleccionado(s)</span>
            <button type="button" className="boton boton--peligro" onClick={() => setConfirmarEliminar(true)}>
              <Trash2 size={18} /> Eliminar seleccionados
            </button>
          </div>
        )}

        <div className="tabla-contenedor" data-guia="grilla">
          <table className="tabla tabla--items">
            <thead>
              <tr>
                <th className="col-check">
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todos los ítems visibles"
                    disabled={!editable || visibles.length === 0}
                    checked={todosVisibles}
                    onChange={() => setSeleccion(todosVisibles ? new Set() : new Set(visibles.map((i) => i.id)))}
                  />
                </th>
                {FILTRABLES.map(([, etiqueta]) => (
                  <th key={etiqueta}>{etiqueta}</th>
                ))}
                <th className="num">Cantidad</th>
                <th className="num">Valor total</th>
                <th>Precio referente unitario</th>
                <th>
                  <button type="button" className="encabezado-orden" onClick={() => setOrden(SIGUIENTE_ORDEN[orden])} title={`Orden actual: ${TEXTO_ORDEN[orden]}`}>
                    % de participación <ArrowDownUp size={16} />
                  </button>
                </th>
                <th>Observaciones</th>
                <th className="col-acciones" data-guia="acciones-item">
                  Acciones
                </th>
              </tr>
              <tr className="tabla__filtros">
                <th className="col-check" />
                {FILTRABLES.map(([col, etiqueta]) => (
                  <th key={col}>
                    <input aria-label={`Filtrar por ${etiqueta}`} value={filtros[col] ?? ''} onChange={(e) => setFiltros((f) => ({ ...f, [col]: e.target.value }))} />
                  </th>
                ))}
                <th />
                <th />
                <th />
                <th>
                  <label className="casilla casilla--compacta">
                    <input type="checkbox" checked={soloPareto} onChange={(e) => setSoloPareto(e.target.checked)} />
                    Solo Pareto
                  </label>
                </th>
                <th />
                <th className="col-acciones" />
              </tr>
            </thead>
            <tbody>
              {visibles.length === 0 && (
                <tr>
                  <td colSpan={14} className="vacio">
                    {estado.items.length === 0 ? (
                      <>
                        Aún no hay ítems. Use <strong>Agregar ítem</strong> o la <strong>Carga masiva</strong>
                        {editable && (
                          <>
                            {' '}o{' '}
                            <button type="button" className="enlace" onClick={cargarEjemplo}>
                              cargue datos de ejemplo
                            </button>
                          </>
                        )}
                        .
                      </>
                    ) : (
                      'Ningún ítem coincide con los filtros.'
                    )}
                  </td>
                </tr>
              )}
              {visibles.map((i) => {
                const esPareto = pareto.has(i.id);
                const valor = valorTotalItem(i);
                const [texto, clase] = INSIGNIA[estadoApu(i, apusDe(i.codigo))];
                return (
                  <tr key={i.id} className={esPareto ? 'fila--pareto' : undefined}>
                    <td className="col-check">
                      <input type="checkbox" aria-label={`Seleccionar ${i.codigo}`} disabled={!editable} checked={seleccion.has(i.id)} onChange={() => alternar(i.id)} />
                    </td>
                    <td>{i.grupo || '—'}</td>
                    <td>{i.subgrupo || '—'}</td>
                    <td>{i.codigo}</td>
                    <td className="celda--descripcion">{i.descripcion}</td>
                    <td>{i.clasificacion}</td>
                    <td>{i.unidadMedida}</td>
                    <td>{i.moneda}</td>
                    <td className="num">{numero(i.cantidad)}</td>
                    <td className="num">{moneda(valor)}</td>
                    <td>{precioCelda(i)}</td>
                    <td>
                      {porcentaje(costoDirecto > 0 ? valor / costoDirecto : 0)}
                    </td>
                    <td className="celda--descripcion">{i.observaciones}</td>
                    <td className="col-acciones">
                      <div className="acciones">
                        <button type="button" className="boton-icono" aria-label={`Editar ${i.codigo}`} disabled={!editable} onClick={() => setModalItem({ abierto: true, item: i })}>
                          <Pencil size={20} />
                        </button>
                        <span className={`insignia ${clase}`}>{texto}</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="pie-listado">
          <span>
            {estado.items.length} ítem(s) · <span className="leyenda-pareto" aria-hidden="true" /> {pareto.size} en Pareto · Más valores referentes en{' '}
            <strong>Qlik Sense</strong> y <strong>Máximo</strong>.
          </span>
          {editable ? (
            <button type="button" className="boton boton--ancho" onClick={continuar} data-guia="continuar">
              Continuar
            </button>
          ) : (
            <button type="button" className="boton boton--ancho" onClick={onDescargarDocumento}>
              <Download size={18} /> Descargar
            </button>
          )}
        </div>
      </section>

      <ItemModal abierto={modalItem.abierto} item={modalItem.item} onCerrar={() => setModalItem({ abierto: false, item: null })} onGuardar={guardarItem} />
      <TrmModal
        abierto={trmAbierto}
        onCerrar={() => setTrmAbierto(false)}
        onGuardado={() => {
          setTrmAbierto(false);
          toasts.exito('Información guardada de manera exitosa');
        }}
      />
      <Confirmar
        abierto={confirmarEliminar}
        titulo="Eliminar ítems"
        mensaje={`¿Está seguro de retirar ${seleccion.size} ítem(s) del listado? Esta acción no se puede deshacer.`}
        textoConfirmar="Eliminar"
        onCancelar={() => setConfirmarEliminar(false)}
        onConfirmar={() => {
          dispatch({ type: 'ELIMINAR_ITEMS', ids: [...seleccion] });
          setSeleccion(new Set());
          setConfirmarEliminar(false);
          toasts.exito('Ítems eliminados de manera exitosa');
        }}
      />
      <Confirmar
        abierto={aplicarFuente !== null}
        titulo="Aplicar a todos los ítems"
        mensaje={aplicarFuente ? `¿Desea aplicar «${ETIQUETA_FUENTE[aplicarFuente]}» como precio referente unitario a los demás ítems? Solo se aplicará en los ítems que tengan valor en esa fuente y en los que la fuente aplique a su tipo.` : ''}
        textoConfirmar="Sí"
        textoCancelar="No"
        onCancelar={() => setAplicarFuente(null)}
        onConfirmar={() => {
          if (aplicarFuente) dispatch({ type: 'APLICAR_FUENTE_TODOS', fuente: aplicarFuente });
          setAplicarFuente(null);
        }}
      />
      <ResumenCargaModal resultado={resumenCarga} onCerrar={() => setResumenCarga(null)} />
      <ValidacionesModal resultado={validaciones} onCerrar={() => setValidaciones(null)} />
    </>
  );
}
