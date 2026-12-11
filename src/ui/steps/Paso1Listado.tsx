import { ArrowDownUp, DollarSign, Download, FileSpreadsheet, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { calcularPareto, calcularTotales, ordenarItems, precioReferenteUnitario, valorTotalItem } from '../../domain/calculos';
import { codigosPendientes, crearSolicitudes } from '../../domain/homologacion';
import type { Apu, Item } from '../../domain/types';
import { ETIQUETA_FUENTE } from '../../domain/types';
import { determinarMetodologia, validarContinuidad, type Metodologia, type ReferenciaItem, type ResultadoContinuidad } from '../../domain/validaciones';
import { itemsDemo } from '../../data/demo';
import { useProceso } from '../../state/ProcesoContext';
import { AvisoDestacado } from '../components/Avisos';
import { CargaMasivaModal } from '../components/CargaMasivaModal';
import { ItemModal } from '../components/ItemModal';
import { Confirmar } from '../components/Modal';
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

type EstadoApu = 'BIN' | 'PENDIENTE' | 'HOMOLOGADO' | 'GENERICO' | 'POR_SELECCIONAR' | 'SIN_APU';
const INSIGNIA: Readonly<Record<EstadoApu, readonly [string, string]>> = {
  BIN: ['Tipo BIN — No aplica APU', 'insignia--gris'],
  PENDIENTE: ['Pendiente de homologación', 'insignia--ambar'],
  HOMOLOGADO: ['Homologado', 'insignia--bosque'],
  GENERICO: ['Genérico', 'insignia--citrico'],
  POR_SELECCIONAR: ['Seleccionar APU', 'insignia--naranja'],
  SIN_APU: ['Sin APU', 'insignia--roja'],
};

function estadoApu(item: Item, apus: readonly Apu[], pendientes: ReadonlySet<number>): EstadoApu {
  if (item.clasificacion === 'BIN') return 'BIN';
  if (pendientes.has(item.codigo) && !apus.some((a) => a.tipo === 'HOMOLOGADO')) return 'PENDIENTE';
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

/** Qué APU exige cada metodología (HU #1060517 C1, #1084527, #1056825 C6). Los BIN nunca requieren APU. */
const REGLA_APU: Readonly<Record<Metodologia, string>> = {
  A: '',
  B: 'Todos los ítems de obra o servicio requieren APU (homologado si existe, si no genérico) y su valor como precio referente. Los bienes (BIN) no requieren APU.',
  C: 'Tracto sucesivo: los ítems de obra o servicio usan el valor de su APU como precio referente; los del Pareto requieren APU homologado (si solo tienen genérico, se solicita la homologación al equipo GIP). Los bienes (BIN) no requieren APU.',
  D: 'Renovación: todos los ítems de obra o servicio requieren APU (homologado si existe) y precio referente «Otras fuentes internas». Los bienes (BIN) no requieren APU.',
};

/** Paso 1 V2 — Listado artículos y cantidades (#930449, #908330, #908329, #1094478, #1084477). */
export function Paso1Listado({ onContinuar, onDescargarDocumento }: Props) {
  const { estado, dispatch, editable, buscarArticulo, apusDe } = useProceso();
  const toasts = useToasts();
  const [modalItem, setModalItem] = useState<{ abierto: boolean; item: Item | null }>({ abierto: false, item: null });
  const [trmAbierto, setTrmAbierto] = useState(false);
  const [seleccion, setSeleccion] = useState<ReadonlySet<string>>(new Set());
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const [cargaMasiva, setCargaMasiva] = useState(false);
  const [filtros, setFiltros] = useState<Partial<Record<Columna, string>>>({});
  const [soloPareto, setSoloPareto] = useState(false);
  const [orden, setOrden] = useState<Orden>('grupo');
  const [validaciones, setValidaciones] = useState<ResultadoContinuidad | null>(null);

  // Memoizado: Pareto y orden se recalculan solo cuando cambian los ítems (#1083998).
  const pareto = useMemo(() => calcularPareto(estado.items), [estado.items]);
  const pendientes = useMemo(() => codigosPendientes(estado.solicitudesHomologacion), [estado.solicitudesHomologacion]);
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
    dispatch({ type: 'GUARDAR_ITEM', item });
    setModalItem({ abierto: false, item: null });
    toasts.exito('Información guardada de manera exitosa');
  };

  const descargarIndice = async () => {
    try {
      await (await import('../../infra/excel')).descargarIndiceApu(estado, apusDe);
    } catch (e) {
      toasts.error(`No fue posible generar el índice APU: ${(e as Error).message}`);
    }
  };

  // Si todo se cumple avanza sin ventana; si no, muestra solo lo que hay que corregir.
  const continuar = () => {
    const resultado = validarContinuidad(estado.items, estado.datos, apusDe, pendientes);
    if (resultado.aprobado) onContinuar();
    else setValidaciones(resultado);
  };
  // HU #1059057 C1-C4 y #1084527 C7: se envía desde la misma ventana, que se actualiza con los ítems en espera.
  const solicitarHomologacion = (refs: readonly ReferenciaItem[]) => {
    const afectados = estado.items.filter(
      (i) => !pendientes.has(i.codigo) && refs.some((r) => r.codigo === i.codigo && r.grupo === i.grupo.trim()),
    );
    const solicitudes = crearSolicitudes(afectados, apusDe, { fecha: new Date().toISOString(), solicitante: 'Requeridor' });
    if (solicitudes.length === 0) {
      toasts.error(
        afectados.length === 0
          ? 'La homologación de estos ítems ya fue solicitada.'
          : 'Estos ítems no tienen APU genérico para homologar. Edite cada ítem y cree primero su APU genérico.',
      );
      return;
    }
    dispatch({ type: 'SOLICITAR_HOMOLOGACION', solicitudes });
    toasts.exito('Solicitud de homologación enviada al equipo GIP');
    const enEspera = new Set([...pendientes, ...solicitudes.map((s) => s.codigo)]);
    setValidaciones(validarContinuidad(estado.items, estado.datos, apusDe, enEspera));
  };
  const editarDesdeValidaciones = (ref: ReferenciaItem) => {
    const item = estado.items.find((i) => i.codigo === ref.codigo && i.grupo.trim() === ref.grupo);
    setValidaciones(null);
    if (item) setModalItem({ abierto: true, item });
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
        <AvisoDestacado
          tono="pareto"
          detalle={
            <>
              {REGLA_APU[determinarMetodologia(estado.datos)]} Los ítems Pareto se resaltan con{' '}
              <span className="leyenda-pareto" aria-hidden="true" /> fondo verde. El PDF con los APU seleccionados se genera automáticamente al llegar
              al paso 5 (documentos soporte).
            </>
          }
        >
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
          <button type="button" className="boton boton--secundario" onClick={() => setCargaMasiva(true)} data-guia="carga-masiva">
            <FileSpreadsheet size={18} /> Carga masiva
          </button>
          <button type="button" className="boton boton--secundario acciones-listado__derecha" disabled={estado.items.length === 0} onClick={descargarIndice}>
            <Download size={18} /> Descargar Índice APU
          </button>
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
                        Aún no hay ítems. Use <strong>Agregar ítem</strong> o la{' '}
                        <button type="button" className="enlace" onClick={() => setCargaMasiva(true)}>
                          carga masiva
                        </button>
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
                const [texto, clase] = INSIGNIA[estadoApu(i, apusDe(i.codigo), pendientes)];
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
      <CargaMasivaModal abierto={cargaMasiva} onCerrar={() => setCargaMasiva(false)} />
      <ValidacionesModal
        resultado={validaciones}
        onCerrar={() => setValidaciones(null)}
        onEditarItem={editarDesdeValidaciones}
        onSolicitarHomologacion={editable ? solicitarHomologacion : undefined}
      />
    </>
  );
}
