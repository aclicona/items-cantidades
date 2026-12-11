import { CircleAlert, Lock } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ETIQUETA_ESTADO } from '../domain/types';
import { useProceso } from '../state/ProcesoContext';
import { BarraEstado, Encabezado, PanelInformacion, PASOS, Stepper, USUARIO_PILOTO } from './components/Marco';
import { Modal } from './components/Modal';
import { ToastsProvider, useToasts } from './components/Toasts';
import { GUIA_POR_PASO, type IdGuia } from './guias/contenido';
import { GuiaPaso } from './guias/GuiaPaso';
import { guiaVista, marcarGuiaVista, reiniciarGuias, type AlmacenGuias } from './guias/progreso';
import { Paso1Listado } from './steps/Paso1Listado';
import { Paso2Aiu } from './steps/Paso2Aiu';
import { Paso3Reajuste } from './steps/Paso3Reajuste';
import { Paso4Aceptacion } from './steps/Paso4Aceptacion';
import { Paso5Documentos } from './steps/Paso5Documentos';
import { Previsualizacion } from './steps/Previsualizacion';
import { useCompactarAlDesplazar } from './useCompactarAlDesplazar';

const nombreDocumento = (crw: string) => `003-Ítems y cantidades (presupuestación) ${crw}.xlsx`;
const RETARDO_AYUDA_MS = 350;

/** localStorage si está disponible; si no, memoria de la sesión (las ayudas se repetirán). */
function crearAlmacenGuias(): AlmacenGuias {
  try {
    const almacen = window.localStorage;
    almacen.getItem('');
    return almacen;
  } catch {
    const memoria = new Map<string, string>();
    return { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => void memoria.set(k, v), removeItem: (k) => void memoria.delete(k) };
  }
}

export function App() {
  return (
    <ToastsProvider>
      <Pantalla />
    </ToastsProvider>
  );
}

function Pantalla() {
  const { estado, editable, error, guardado } = useProceso();
  const toasts = useToasts();
  const [paso, setPaso] = useState(0);
  const [alcanzado, setAlcanzado] = useState(0);
  const [panelVisible, setPanelVisible] = useState(true);
  const [previsualizando, setPrevisualizando] = useState(false);
  const [notificacionApu, setNotificacionApu] = useState(true);
  const compacta = useCompactarAlDesplazar();
  // En solo lectura se navega libremente; en edición se avanza con «Continuar».
  const navegacionLibre = !editable;
  const documento = nombreDocumento(estado.datos.crw);

  // Ayudas de primer uso: se abren solas la primera vez que se entra a cada paso.
  const almacenGuias = useMemo(crearAlmacenGuias, []);
  const [guiaAbierta, setGuiaAbierta] = useState<IdGuia | null>(null);
  const idGuia: IdGuia = previsualizando ? 'previsualizacion' : GUIA_POR_PASO[paso];
  const notificacionVisible = notificacionApu && editable;
  useEffect(() => {
    const aplica = editable || previsualizando;
    if (!aplica || notificacionVisible || guardado === 'cargando' || guiaVista(almacenGuias, idGuia)) return;
    // Espera a que no haya un <dialog> abierto: la guía quedaría debajo de él (top layer).
    const t = setInterval(() => {
      if (document.querySelector('dialog[open]')) return;
      clearInterval(t);
      setGuiaAbierta(idGuia);
    }, RETARDO_AYUDA_MS);
    return () => clearInterval(t);
  }, [idGuia, editable, previsualizando, notificacionVisible, guardado, almacenGuias]);
  // Al cambiar de paso se cierra la guía del paso anterior (sin marcarla como vista).
  useEffect(() => setGuiaAbierta(null), [idGuia]);
  // Con el encabezado y la tarjeta de estado fijos, cada paso debe abrir desde su inicio.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [paso, previsualizando]);
  const cerrarGuia = useCallback(() => {
    setGuiaAbierta((actual) => {
      if (actual) marcarGuiaVista(almacenGuias, actual);
      return null;
    });
  }, [almacenGuias]);
  const reactivarAyudas = () => {
    reiniciarGuias(almacenGuias);
    toasts.exito('Las ayudas se mostrarán de nuevo al ingresar a cada paso');
    setGuiaAbierta(idGuia);
  };

  const irA = (n: number) => {
    if (navegacionLibre || n <= alcanzado) {
      setPaso(n);
      return;
    }
    toasts.error('Debe completar las etapas anteriores antes de ingresar a esta etapa');
  };

  const continuar = () => {
    toasts.exito('Información guardada de manera exitosa');
    const siguiente = Math.min(paso + 1, PASOS.length - 1);
    setAlcanzado((a) => Math.max(a, siguiente));
    setPaso(siguiente);
  };

  const descargarDocumento = async () => {
    try {
      const { descargarDocumento: descargar } = await import('../infra/excel');
      await descargar(estado, USUARIO_PILOTO);
    } catch (e) {
      toasts.error(`No fue posible generar el documento: ${(e as Error).message}`);
    }
  };

  // El módulo ya estaba completo (se envió a revisión): todos los pasos quedan accesibles.
  const alEditar = () => {
    setAlcanzado(PASOS.length - 1);
    toasts.exito('El módulo volvió a «En edición». Al terminar los ajustes, envíelo de nuevo con «Guardar y finalizar».');
  };

  const volver = () => {
    if (previsualizando) setPrevisualizando(false);
    else if (paso > 0) setPaso(paso - 1);
  };

  if (guardado === 'cargando') return <p className="cargando">Cargando módulo…</p>;

  return (
    <div className={compacta ? 'app app--compacta' : 'app'}>
      <Encabezado puedeVolver={previsualizando || paso > 0} onVolver={volver} onMenu={() => setPanelVisible((v) => !v)} />
      {error && (
        <p className="alerta alerta--error alerta--global" role="alert">
          {error}
        </p>
      )}
      <div className={panelVisible ? 'contenido' : 'contenido contenido--sin-panel'}>
        {panelVisible && <PanelInformacion onReactivarAyudas={reactivarAyudas} />}
        <main className="principal">
          <div className="tarjeta cabecera-modulo">
            <BarraEstado ocultarInstrucciones={previsualizando} onAyuda={() => setGuiaAbierta(idGuia)} onEditado={alEditar} />
            {/* Dentro de la tarjeta fija (y oculto al compactar) para no desplazar la tabla: así el listado se
                comporta igual en solo lectura que en edición. */}
            {!editable && !previsualizando && (
              <p className="cabecera-modulo__solo-lectura" role="note">
                <Lock size={16} aria-hidden="true" /> Modo solo lectura: el módulo está {ETIQUETA_ESTADO[estado.estado].toLowerCase()} o el rol activo no
                es el Requeridor.
              </p>
            )}
            {!previsualizando && <Stepper paso={paso} alcanzado={navegacionLibre ? PASOS.length : alcanzado} onIr={irA} />}
          </div>
          {previsualizando ? (
            <Previsualizacion nombreDocumento={documento} onVolver={() => setPrevisualizando(false)} onDescargar={descargarDocumento} />
          ) : (
            <>
              {paso === 0 && <Paso1Listado onContinuar={continuar} onDescargarDocumento={descargarDocumento} />}
              {paso === 1 && <Paso2Aiu onContinuar={continuar} />}
              {paso === 2 && <Paso3Reajuste onContinuar={continuar} />}
              {paso === 3 && <Paso4Aceptacion onContinuar={continuar} />}
              {paso === 4 && (
                <Paso5Documentos nombreDocumento={documento} onPrevisualizar={() => setPrevisualizando(true)} onDescargarDocumento={descargarDocumento} />
              )}
            </>
          )}
        </main>
      </div>

      <GuiaPaso id={guiaAbierta} onCerrar={cerrarGuia} />
      <Modal
        abierto={notificacionVisible}
        titulo="Notificación automática de APU"
        onCerrar={() => setNotificacionApu(false)}
        pie={
          <button type="button" className="boton" onClick={() => setNotificacionApu(false)}>
            Volver
          </button>
        }
      >
        <div className="modal-aviso">
          <CircleAlert size={72} strokeWidth={1.6} />
          <p>
            Este proceso <strong>{estado.datos.categoriaAplicaApu ? 'REQUIERE' : 'NO REQUIERE'}</strong> elaboración de APU según sus características
          </p>
        </div>
      </Modal>
    </div>
  );
}
