import { CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { ETIQUETA_ESTADO } from '../domain/types';
import { useProceso } from '../state/ProcesoContext';
import { BarraEstado, Encabezado, PanelInformacion, PASOS, Stepper, USUARIO_PILOTO } from './components/Marco';
import { Modal } from './components/Modal';
import { ToastsProvider, useToasts } from './components/Toasts';
import { Paso1Listado } from './steps/Paso1Listado';
import { Paso2Aiu } from './steps/Paso2Aiu';
import { Paso3Reajuste } from './steps/Paso3Reajuste';
import { Paso4Aceptacion } from './steps/Paso4Aceptacion';
import { Paso5Documentos } from './steps/Paso5Documentos';
import { Previsualizacion } from './steps/Previsualizacion';

const nombreDocumento = (crw: string) => `003-Ítems y cantidades (presupuestación) ${crw}.xlsx`;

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
  // En solo lectura se navega libremente; en edición se avanza con «Continuar».
  const navegacionLibre = !editable;
  const documento = nombreDocumento(estado.datos.crw);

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

  const volver = () => {
    if (previsualizando) setPrevisualizando(false);
    else if (paso > 0) setPaso(paso - 1);
  };

  if (guardado === 'cargando') return <p className="cargando">Cargando módulo…</p>;

  return (
    <div className="app">
      <Encabezado puedeVolver={previsualizando || paso > 0} onVolver={volver} onMenu={() => setPanelVisible((v) => !v)} />
      {error && (
        <p className="alerta alerta--error alerta--global" role="alert">
          {error}
        </p>
      )}
      <div className={panelVisible ? 'contenido' : 'contenido contenido--sin-panel'}>
        {panelVisible && <PanelInformacion />}
        <main className="principal">
          <BarraEstado ocultarInstrucciones={previsualizando} />
          {previsualizando ? (
            <Previsualizacion nombreDocumento={documento} onVolver={() => setPrevisualizando(false)} onDescargar={descargarDocumento} />
          ) : (
            <>
              <Stepper paso={paso} onIr={irA} />
              {!editable && (
                <p className="alerta alerta--info">
                  Modo solo lectura: el módulo está {ETIQUETA_ESTADO[estado.estado].toLowerCase()} o el rol activo no es el Requeridor.
                </p>
              )}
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

      <Modal
        abierto={notificacionApu && editable}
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
