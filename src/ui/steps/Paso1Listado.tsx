import { useMemo, useRef, useState } from 'react';
import { calcularPareto, calcularTotales, ordenarItems, precioReferenteUnitario, valorTotalItem } from '../../domain/calculos';
import { procesarPlantilla, type ResultadoCarga } from '../../domain/plantilla';
import type { FuentePrecio, Item } from '../../domain/types';
import { ETIQUETA_FUENTE } from '../../domain/types';
import { validarContinuidad, type ResultadoContinuidad } from '../../domain/validaciones';
import { itemsDemo } from '../../data/demo';
import { useProceso } from '../../state/ProcesoContext';
import { ItemModal } from '../components/ItemModal';
import { Confirmar } from '../components/Modal';
import { ResumenCargaModal } from '../components/ResumenCargaModal';
import { ValidacionesModal } from '../components/ValidacionesModal';
import { moneda, nuevoId, numero, porcentaje } from '../format';

type FiltroPareto = 'TODOS' | 'PARETO' | 'NO_PARETO';

interface Props {
  readonly onContinuar: () => void;
}

/** Paso 1 — Listado artículos y cantidades (#930449, #908330, #908329, #1094478). */
export function Paso1Listado({ onContinuar }: Props) {
  const { estado, dispatch, editable, buscarArticulo, apusDe } = useProceso();
  const [modalItem, setModalItem] = useState<{ abierto: boolean; item: Item | null }>({ abierto: false, item: null });
  const [seleccion, setSeleccion] = useState<ReadonlySet<string>>(new Set());
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const [aplicarFuente, setAplicarFuente] = useState<FuentePrecio | null>(null);
  const [filtro, setFiltro] = useState<FiltroPareto>('TODOS');
  const [resumenCarga, setResumenCarga] = useState<ResultadoCarga | null>(null);
  const [validaciones, setValidaciones] = useState<ResultadoContinuidad | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  // Memoizado: el Pareto y el orden se recalculan solo cuando cambian los ítems (#1083998).
  const pareto = useMemo(() => calcularPareto(estado.items), [estado.items]);
  const ordenados = useMemo(() => ordenarItems(estado.items), [estado.items]);
  const totales = useMemo(() => calcularTotales(estado.items, estado.aiu), [estado.items, estado.aiu]);
  const visibles = ordenados.filter((i) =>
    filtro === 'TODOS' ? true : filtro === 'PARETO' ? pareto.has(i.id) : !pareto.has(i.id),
  );

  const alternar = (id: string) =>
    setSeleccion((prev) => {
      const nuevo = new Set(prev);
      if (nuevo.has(id)) nuevo.delete(id);
      else nuevo.add(id);
      return nuevo;
    });

  const guardarItem = (item: Item) => {
    const previo = estado.items.find((i) => i.id === item.id);
    dispatch({ type: 'GUARDAR_ITEM', item });
    setModalItem({ abierto: false, item: null });
    // Aplicación masiva de la fuente (#908326): se ofrece si cambió y hay más ítems.
    const hayOtros = estado.items.some((i) => i.id !== item.id);
    if (item.fuentePrecio && item.fuentePrecio !== previo?.fuentePrecio && hayOtros) {
      setAplicarFuente(item.fuentePrecio);
    }
  };

  const cargarArchivo = async (seleccionado: File | undefined) => {
    if (!seleccionado) return;
    setProcesando(true);
    setError(null);
    try {
      const { leerPlantilla } = await import('../../infra/excel');
      const filas = await leerPlantilla(seleccionado);
      const resultado = procesarPlantilla(filas, estado.items, buscarArticulo, nuevoId);
      dispatch({ type: 'ANEXAR_ITEMS', items: resultado.validos });
      setResumenCarga(resultado);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProcesando(false);
      if (archivo.current) archivo.current.value = '';
    }
  };

  const descargar = async (conDatos: boolean) => {
    setError(null);
    try {
      const { descargarPlantilla } = await import('../../infra/excel');
      await descargarPlantilla(estado, conDatos);
    } catch (e) {
      setError(`No fue posible generar la plantilla: ${(e as Error).message}`);
    }
  };

  const continuar = () => {
    const resultado = validarContinuidad(estado.items, estado.datos, apusDe);
    if (resultado.aprobado) onContinuar();
    else setValidaciones(resultado);
  };

  return (
    <section className="paso">
      <div className="paso__cabecera">
        <h2>1. Listado artículos y cantidades</h2>
        <div className="presupuesto">
          Presupuesto estimado <strong>{moneda(totales.costoDirecto)}</strong>
        </div>
      </div>

      <div className="barra">
        <button type="button" className="boton" disabled={!editable} onClick={() => setModalItem({ abierto: true, item: null })}>
          + Agregar ítem
        </button>
        <button type="button" className="boton boton--secundario" onClick={() => descargar(false)}>
          Descargar plantilla
        </button>
        <button type="button" className="boton boton--secundario" disabled={estado.items.length === 0} onClick={() => descargar(true)}>
          Exportar con datos
        </button>
        <button type="button" className="boton boton--secundario" disabled={!editable || procesando} onClick={() => archivo.current?.click()}>
          {procesando ? 'Procesando…' : 'Cargar plantilla'}
        </button>
        <input ref={archivo} type="file" accept=".xlsx" hidden aria-label="Archivo de plantilla" onChange={(e) => cargarArchivo(e.target.files?.[0])} />
        {editable && estado.items.length === 0 && (
          <button type="button" className="boton boton--secundario" onClick={() => dispatch({ type: 'ANEXAR_ITEMS', items: itemsDemo(buscarArticulo, nuevoId) })}>
            Cargar ejemplo
          </button>
        )}
        {editable && seleccion.size > 0 && (
          <button type="button" className="boton boton--peligro" onClick={() => setConfirmarEliminar(true)}>
            Eliminar seleccionados ({seleccion.size})
          </button>
        )}
        <label className="filtro">
          <span>Pareto</span>
          <select value={filtro} onChange={(e) => setFiltro(e.target.value as FiltroPareto)}>
            <option value="TODOS">Todos</option>
            <option value="PARETO">Solo Pareto</option>
            <option value="NO_PARETO">No Pareto</option>
          </select>
        </label>
      </div>

      {error && (
        <p className="alerta alerta--error" role="alert">
          {error}
        </p>
      )}

      <div className="tabla-contenedor">
        <table className="tabla tabla--items">
          <thead>
            <tr>
              <th aria-label="Seleccionar" />
              <th>Grupo o zona</th>
              <th>Subgrupo</th>
              <th>Código</th>
              <th>Descripción</th>
              <th>Tipo ítem</th>
              <th>Unidad</th>
              <th>Moneda</th>
              <th>TRM</th>
              <th>Cantidad</th>
              <th>APU homologado</th>
              <th>APU genérico</th>
              <th>Aplicativo bienes</th>
              <th>Otras fuentes internas</th>
              <th>Fuente externa</th>
              <th>Consulta mercado</th>
              <th>Precio referente unitario</th>
              <th>Valor total</th>
              <th>% participación</th>
              <th>¿Es pareto?</th>
              <th>Observaciones</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {visibles.length === 0 && (
              <tr>
                <td colSpan={22} className="vacio">
                  {estado.items.length === 0 ? 'No hay ítems. Agregue ítems o cargue una plantilla.' : 'Ningún ítem coincide con el filtro.'}
                </td>
              </tr>
            )}
            {visibles.map((i) => {
              const esPareto = pareto.has(i.id);
              const valor = valorTotalItem(i);
              return (
                <tr key={i.id} className={esPareto ? 'fila--pareto' : undefined}>
                  <td>
                    <input type="checkbox" aria-label={`Seleccionar ${i.codigo}`} disabled={!editable} checked={seleccion.has(i.id)} onChange={() => alternar(i.id)} />
                  </td>
                  <td>{i.grupo || '—'}</td>
                  <td>{i.subgrupo || '—'}</td>
                  <td>{i.codigo}</td>
                  <td className="celda--descripcion">{i.descripcion}</td>
                  <td>{i.clasificacion}</td>
                  <td>{i.unidadMedida}</td>
                  <td>{i.moneda}</td>
                  <td className="num">{numero(i.trm)}</td>
                  <td className="num">{numero(i.cantidad)}</td>
                  <td className="num">{moneda(i.valorApuHomologado)}</td>
                  <td className="num">{moneda(i.valorApuGenerico)}</td>
                  <td className="num">{moneda(i.valorAplicativoBienes)}</td>
                  <td className="num">{moneda(i.valorOtrasFuentesInternas)}</td>
                  <td className="num">{moneda(i.valorFuenteExterna)}</td>
                  <td className="num">{moneda(i.valorConsultaMercado)}</td>
                  <td className="num" title={i.fuentePrecio ? ETIQUETA_FUENTE[i.fuentePrecio] : 'Sin fuente'}>
                    {moneda(precioReferenteUnitario(i))}
                  </td>
                  <td className="num">{moneda(valor)}</td>
                  <td className="num">{porcentaje(totales.costoDirecto > 0 ? valor / totales.costoDirecto : 0)}</td>
                  <td>{i.clasificacion === 'BIN' ? '' : esPareto ? 'Sí' : 'No'}</td>
                  <td className="celda--descripcion">{i.observaciones}</td>
                  <td>
                    <div className="acciones">
                      <button type="button" className="boton-icono" aria-label={`Editar ${i.codigo}`} disabled={!editable} onClick={() => setModalItem({ abierto: true, item: i })}>
                        ✏️
                      </button>
                      {i.clasificacion === 'BIN' && <span className="etiqueta etiqueta--bin">Tipo BIN — No aplica APU</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="paso__pie">
        <span className="ayuda">
          {estado.items.length} ítem(s) · {pareto.size} en Pareto (resaltados)
        </span>
        <button type="button" className="boton" onClick={editable ? continuar : onContinuar}>
          Continuar
        </button>
      </div>

      <ItemModal abierto={modalItem.abierto} item={modalItem.item} onCerrar={() => setModalItem({ abierto: false, item: null })} onGuardar={guardarItem} />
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
        }}
      />
      <Confirmar
        abierto={aplicarFuente !== null}
        titulo="Aplicar a todos los ítems"
        mensaje={aplicarFuente ? `¿Desea aplicar «${ETIQUETA_FUENTE[aplicarFuente]}» como precio referente unitario a todos los ítems? (Las fuentes APU no se aplican a ítems BIN.)` : ''}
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
    </section>
  );
}
