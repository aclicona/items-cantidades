import { CircleAlert, CircleCheck, Download, FileSpreadsheet, LoaderCircle, TriangleAlert, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { procesarPlantilla, type ResultadoCarga } from '../../domain/plantilla';
import { useProceso } from '../../state/ProcesoContext';
import { nuevoId } from '../format';
import { Modal } from './Modal';
import { useToasts } from './Toasts';

const MAX_MB = 10;
type Fase = 'preparar' | 'resultado';
type Filtro = 'TODOS' | 'VALIDACION' | 'GIP';

const tamano = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);

function validarArchivo(archivo: File): string | null {
  if (!archivo.name.toLowerCase().endsWith('.xlsx')) return 'Seleccione un archivo de Excel con extensión .xlsx (la plantilla descargada).';
  if (archivo.size > MAX_MB * 1024 * 1024) return `El archivo supera ${MAX_MB} MB. Divida la carga en varios archivos.`;
  return null;
}

interface Props {
  readonly abierto: boolean;
  readonly onCerrar: () => void;
}

/**
 * Carga masiva guiada: (1) descargar la plantilla, (2) diligenciarla, (3) cargarla con arrastrar y soltar.
 * Al procesar muestra el resultado en el mismo modal: indicadores, errores por fila y reporte descargable.
 */
export function CargaMasivaModal({ abierto, onCerrar }: Props) {
  const { estado, dispatch, editable, buscarArticulo } = useProceso();
  const toasts = useToasts();
  const [fase, setFase] = useState<Fase>('preparar');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoCarga | null>(null);

  const reiniciar = () => {
    setFase('preparar');
    setArchivo(null);
    setErrorArchivo(null);
    setResultado(null);
  };
  // Cerrar o reabrir el modal invalida una carga en curso: no se anexan ítems de un intento abandonado.
  const intento = useRef(0);
  useEffect(() => {
    intento.current += 1;
    if (abierto) reiniciar();
  }, [abierto]);

  const elegir = (seleccionado: File | undefined) => {
    if (!seleccionado) return;
    const error = validarArchivo(seleccionado);
    setErrorArchivo(error);
    setArchivo(error ? null : seleccionado);
  };

  const procesar = async () => {
    if (!editable) return;
    if (!archivo) {
      setErrorArchivo('Primero seleccione la plantilla diligenciada.');
      return;
    }
    const id = ++intento.current;
    setProcesando(true);
    try {
      const { leerPlantilla } = await import('../../infra/excel');
      const filas = await leerPlantilla(archivo);
      if (intento.current !== id) return;
      const r = procesarPlantilla(filas, estado.items, buscarArticulo, nuevoId);
      if (r.validos.length > 0) dispatch({ type: 'ANEXAR_ITEMS', items: r.validos });
      setResultado(r);
      setFase('resultado');
    } catch (e) {
      setErrorArchivo((e as Error).message);
    } finally {
      setProcesando(false);
    }
  };

  const descargar = async (accion: (excel: typeof import('../../infra/excel')) => Promise<void>) => {
    try {
      await accion(await import('../../infra/excel'));
    } catch (e) {
      toasts.error(`No fue posible generar el archivo: ${(e as Error).message}`);
    }
  };

  const pie =
    fase === 'preparar' ? (
      <>
        <button type="button" className="boton boton--secundario" onClick={onCerrar}>
          {editable ? 'Cancelar' : 'Cerrar'}
        </button>
        {editable && (
          <button type="button" className="boton" disabled={procesando} onClick={() => void procesar()}>
            {procesando ? <LoaderCircle size={18} className="girando" /> : <Upload size={18} />} {procesando ? 'Procesando…' : 'Validar y cargar ítems'}
          </button>
        )}
      </>
    ) : (
      <>
        <button type="button" className="boton boton--secundario" onClick={reiniciar}>
          Cargar otro archivo
        </button>
        <button type="button" className="boton" onClick={onCerrar}>
          Ver listado
        </button>
      </>
    );

  return (
    <Modal abierto={abierto} ancho="amplio" titulo="Carga masiva de ítems" onCerrar={onCerrar} pie={pie}>
      {fase === 'preparar' && (
        <Preparacion
          editable={editable}
          totalItems={estado.items.length}
          archivo={archivo}
          error={errorArchivo}
          onElegir={elegir}
          onQuitar={() => {
            setArchivo(null);
            setErrorArchivo(null);
          }}
          onPlantilla={(conDatos) => descargar((x) => x.descargarPlantilla(estado, conDatos))}
        />
      )}
      {fase === 'resultado' && resultado && (
        <Resultado resultado={resultado} onReporte={() => descargar((x) => x.descargarReporteErrores(resultado, estado.datos.crw))} />
      )}
    </Modal>
  );
}

interface PreparacionProps {
  readonly editable: boolean;
  readonly totalItems: number;
  readonly archivo: File | null;
  readonly error: string | null;
  readonly onElegir: (archivo: File | undefined) => void;
  readonly onQuitar: () => void;
  readonly onPlantilla: (conDatos: boolean) => void;
}

function Preparacion({ editable, totalItems, archivo, error, onElegir, onQuitar, onPlantilla }: PreparacionProps) {
  return (
    <>
      <p className="carga__intro">
        Agregue muchos ítems a la vez con la plantilla de Excel. Las filas válidas se agregan al listado en el orden del archivo; las filas con error no se cargan y
        se reportan con su número de fila para corregirlas.
      </p>
      <ol className="carga__pasos">
        <li className="carga__paso">
          <span className="carga__numero" aria-hidden="true">1</span>
          <div>
            <h3>Descargue la plantilla</h3>
            <p>Trae los encabezados vigentes y la lista desplegable de fuentes de precio.</p>
            <div className="carga__botones">
              <button type="button" className="boton boton--secundario boton--compacto" onClick={() => onPlantilla(false)}>
                <Download size={16} /> Plantilla vacía
              </button>
              <button
                type="button"
                className="boton boton--secundario boton--compacto"
                disabled={totalItems === 0}
                title={totalItems === 0 ? 'Aún no hay ítems en el listado' : 'Exporta el listado actual (respaldo o revisión fuera de línea)'}
                onClick={() => onPlantilla(true)}
              >
                <Download size={16} /> Con los {totalItems} ítems actuales
              </button>
            </div>
          </div>
        </li>
        <li className="carga__paso">
          <span className="carga__numero" aria-hidden="true">2</span>
          <div>
            <h3>Diligénciela</h3>
            <ul className="carga__reglas">
              <li><strong>Obligatorio:</strong> código del ítem, cantidad y precio referente unitario (lista) con valor en su columna.</li>
              <li><strong>Subgrupo:</strong> opcional; dentro de un grupo, todos los ítems lo tienen o ninguno.</li>
              <li><strong>Código GIP:</strong> opcional; selecciona el APU del ítem.</li>
              <li><strong>% administración y utilidad:</strong> opcionales; precargan el paso 2.</li>
              <li><strong>Valores y TRM:</strong> máximo 2 decimales.</li>
              <li>No cambie los nombres de las columnas; el orden no importa.</li>
            </ul>
          </div>
        </li>
        <li className="carga__paso carga__paso--ancho">
          <span className="carga__numero" aria-hidden="true">3</span>
          <div>
            <h3>Cárguela</h3>
            {editable ? (
              <ZonaPlantilla archivo={archivo} onElegir={onElegir} onQuitar={onQuitar} />
            ) : (
              <p className="ayuda">La carga está deshabilitada: el módulo está en solo lectura.</p>
            )}
            {error && (
              <p className="carga__error" role="alert">
                <CircleAlert size={18} aria-hidden="true" /> {error}
              </p>
            )}
          </div>
        </li>
      </ol>
    </>
  );
}

interface ZonaProps {
  readonly archivo: File | null;
  readonly onElegir: (archivo: File | undefined) => void;
  readonly onQuitar: () => void;
}

/** Zona para arrastrar la plantilla o elegirla; con archivo elegido muestra su nombre y tamaño. */
function ZonaPlantilla({ archivo, onElegir, onQuitar }: ZonaProps) {
  const entrada = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setEncima(false);
    onElegir(e.dataTransfer.files[0]);
  };

  return (
    <>
      {archivo ? (
        // Soltar otro archivo sobre la tarjeta lo reemplaza (evita que el navegador lo abra).
        <div className="carga__archivo" onDragOver={(e) => e.preventDefault()} onDrop={soltar}>
          <FileSpreadsheet size={36} aria-hidden="true" />
          <span>
            <strong>{archivo.name}</strong>
            <small>{tamano(archivo.size)} · listo para validar</small>
          </span>
          <button type="button" className="boton-icono" aria-label="Quitar archivo" onClick={onQuitar}>
            <X size={20} />
          </button>
        </div>
      ) : (
        <div
          className={`carga__zona${encima ? ' carga__zona--activa' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setEncima(true);
          }}
          onDragLeave={() => setEncima(false)}
          onDrop={soltar}
        >
          <FileSpreadsheet size={44} strokeWidth={1.5} aria-hidden="true" />
          <span>
            Arrastre aquí la plantilla diligenciada o{' '}
            <button type="button" className="enlace" onClick={() => entrada.current?.click()}>
              selecciónela en su equipo
            </button>
          </span>
          <small>Solo .xlsx · máximo {MAX_MB} MB</small>
        </div>
      )}
      <input
        ref={entrada}
        type="file"
        accept=".xlsx"
        hidden
        aria-label="Archivo de plantilla"
        onChange={(e) => {
          onElegir(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </>
  );
}

const FILTROS = (validacion: number, gip: number): ReadonlyArray<readonly [Filtro, string]> => [
  ['TODOS', `Todos (${validacion + gip})`],
  ['VALIDACION', `Validación (${validacion})`],
  ['GIP', `GIP (${gip})`],
];

function veredictoDe(resultado: ResultadoCarga) {
  const cargados = resultado.validos.length;
  if (resultado.total === 0) {
    return { clase: 'fallo', exito: false, titulo: 'El archivo no tiene filas con datos', texto: 'Diligencie al menos una fila debajo de los encabezados.' };
  }
  if (resultado.errores.length === 0) {
    return { clase: 'exito', exito: true, titulo: `Carga exitosa: se agregaron ${cargados} ítems al listado`, texto: 'Todos los registros del archivo pasaron las validaciones.' };
  }
  if (cargados > 0) {
    return {
      clase: 'parcial',
      exito: false,
      titulo: `Carga parcial: se agregaron ${cargados} de ${resultado.total} ítems`,
      texto: 'Corrija las filas con error y cargue solo esas filas: las ya cargadas se reportarían como duplicadas.',
    };
  }
  return { clase: 'fallo', exito: false, titulo: 'No se cargó ningún ítem', texto: 'Todas las filas tienen errores. Corríjalas y cargue el archivo de nuevo.' };
}

function Resultado({ resultado, onReporte }: { readonly resultado: ResultadoCarga; readonly onReporte: () => void }) {
  const [filtro, setFiltro] = useState<Filtro>('TODOS');
  const gip = resultado.errores.filter((e) => e.tipo === 'GIP').length;
  const validacion = resultado.errores.length - gip;
  const visibles = resultado.errores.filter((e) => filtro === 'TODOS' || (filtro === 'GIP') === (e.tipo === 'GIP'));
  const veredicto = veredictoDe(resultado);

  return (
    <>
      <div className={`carga__veredicto carga__veredicto--${veredicto.clase}`} role="status">
        {veredicto.exito ? <CircleCheck size={32} aria-hidden="true" /> : <TriangleAlert size={32} aria-hidden="true" />}
        <div>
          <strong>{veredicto.titulo}</strong>
          <span>{veredicto.texto}</span>
        </div>
      </div>
      <dl className="carga__kpis">
        <div>
          <dt>Registros analizados</dt>
          <dd>{resultado.total}</dd>
        </div>
        <div className="carga__kpi--ok">
          <dt>Cargados</dt>
          <dd>{resultado.validos.length}</dd>
        </div>
        <div className={validacion > 0 ? 'carga__kpi--error' : undefined}>
          <dt>Con errores de validación</dt>
          <dd>{validacion}</dd>
        </div>
        <div className={gip > 0 ? 'carga__kpi--error' : undefined}>
          <dt>Códigos GIP no encontrados</dt>
          <dd>{gip}</dd>
        </div>
      </dl>
      {resultado.errores.length > 0 && (
        <>
          <div className="carga__barra-errores">
            <div className="chips" role="group" aria-label="Filtrar errores">
              {FILTROS(validacion, gip).map(([valor, etiqueta]) => (
                <button key={valor} type="button" className={`chip${filtro === valor ? ' chip--activo' : ''}`} aria-pressed={filtro === valor} onClick={() => setFiltro(valor)}>
                  {etiqueta}
                </button>
              ))}
            </div>
            <button type="button" className="boton boton--secundario boton--compacto" onClick={onReporte}>
              <Download size={16} /> Descargar reporte de errores
            </button>
          </div>
          <div className="tabla-contenedor tabla-contenedor--corta">
            <table className="tabla tabla--simple">
              <thead>
                <tr>
                  <th className="num">Fila</th>
                  <th>Código</th>
                  <th>Error</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((e) => (
                  <tr key={`${e.fila}-${e.mensaje}`}>
                    <td className="num">{e.fila}</td>
                    <td>{e.codigo || '—'}</td>
                    <td className="celda--descripcion">
                      {e.tipo === 'GIP' && <span className="insignia insignia--naranja insignia--mini">GIP</span>} {e.mensaje}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
