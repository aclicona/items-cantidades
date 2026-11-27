import { useProceso } from '../../state/ProcesoContext';
import { AvisoDestacado } from '../components/Avisos';
import { useToasts } from '../components/Toasts';
import { ArchivosCargados, ZonaCarga } from '../components/ZonaCarga';
import { leerNumero } from '../format';
import { useAdjuntar } from '../useAdjuntar';

interface Props {
  readonly onContinuar: () => void;
}

/** Paso 3 V2 — Valor de reajuste (#930426). */
export function Paso3Reajuste({ onContinuar }: Props) {
  const { estado, dispatch, editable } = useProceso();
  const toasts = useToasts();
  const adjuntar = useAdjuntar('MEMORIA_REAJUSTE');
  const memorias = estado.adjuntos.filter((a) => a.categoria === 'MEMORIA_REAJUSTE');

  const continuar = () => {
    if (editable && estado.reajuste > 0 && memorias.length === 0) {
      toasts.error('Cargue la memoria de cálculo del reajuste.');
      return;
    }
    onContinuar();
  };

  return (
    <>
      <AvisoDestacado>Si, durante la ejecución del contrato, tus ítems tendrán reajuste de precio, ingresa el valor adicional proyectado de pago por reajustes</AvisoDestacado>
      <section className="tarjeta paso">
        <label className="campo" data-guia="reajuste">
          <span>Ingresa el valor del reajuste</span>
          <input
            type="number"
            min={0}
            step="0.01"
            placeholder="Indicar"
            disabled={!editable}
            value={estado.reajuste === 0 ? '' : estado.reajuste}
            onChange={(e) => dispatch({ type: 'FIJAR_REAJUSTE', valor: leerNumero(e.target.value) ?? 0 })}
          />
        </label>
        {estado.reajuste > 0 ? (
          <div className="dos-columnas" data-guia="memoria">
            <ZonaCarga titulo="Carga la memoria del cálculo del reajuste" deshabilitada={!editable} onArchivos={adjuntar} />
            <ArchivosCargados archivos={memorias} editable={editable} onQuitar={(id) => dispatch({ type: 'QUITAR_ADJUNTO', id })} />
          </div>
        ) : (
          <p className="ayuda">Si el reajuste es 0 o vacío no se solicita memoria de cálculo.</p>
        )}
        <div className={estado.reajuste > 0 ? 'pie-paso pie-paso--derecha' : 'pie-paso pie-paso--centrado'}>
          <button type="button" className="boton" onClick={continuar} data-guia="continuar">
            Continuar
          </button>
        </div>
      </section>
    </>
  );
}
