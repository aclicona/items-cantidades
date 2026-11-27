import { useEffect, useMemo, useState } from 'react';
import { useProceso } from '../../state/ProcesoContext';
import { leerNumero } from '../format';
import { Modal } from './Modal';

const NOMBRE_MONEDA: Readonly<Record<string, string>> = { USD: 'Dólar', EUR: 'Euro' };
const MONEDAS_BASE = ['USD', 'EUR'] as const;

interface Props {
  readonly abierto: boolean;
  readonly onCerrar: () => void;
  readonly onGuardado: () => void;
}

/** «Asignar TRM»: valor global por moneda extranjera; opcionalmente TRM particular por ítem. */
export function TrmModal({ abierto, onCerrar, onGuardado }: Props) {
  const { estado, dispatch } = useProceso();
  const monedas = useMemo(
    () => [...new Set([...MONEDAS_BASE, ...estado.items.map((i) => i.moneda).filter((m) => m !== 'COP')])],
    [estado.items],
  );
  const [valores, setValores] = useState<Record<string, string>>({});
  const [particular, setParticular] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const previos = estado.trmPorMoneda ?? {};
    setValores(Object.fromEntries(monedas.map((m) => [m, previos[m] ? String(previos[m]) : ''])));
    setParticular(false);
  }, [abierto, monedas, estado.trmPorMoneda]);

  const guardar = () => {
    const trm = Object.fromEntries(
      Object.entries(valores)
        .map(([m, v]) => [m, leerNumero(v) ?? 0] as const)
        .filter(([, v]) => v > 0),
    );
    dispatch({ type: 'ASIGNAR_TRM', trm, aplicarATodos: !particular });
    onGuardado();
  };

  return (
    <Modal
      abierto={abierto}
      titulo="Asignar TRM"
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="boton boton--secundario" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="button" className="boton" onClick={guardar}>
            Guardar
          </button>
        </>
      }
    >
      <p className="texto-centrado ayuda">Puedes asignar el valor global de la TRM para las monedas extranjeras identificadas en la lista de ítems.</p>
      <div className="form-grid form-grid--2">
        {monedas.map((m) => (
          <label key={m} className="campo">
            <span>{NOMBRE_MONEDA[m] ?? m}</span>
            <input
              type="number"
              min={0}
              step="0.01"
              placeholder="Indicar"
              value={valores[m] ?? ''}
              onChange={(e) => setValores((v) => ({ ...v, [m]: e.target.value }))}
            />
          </label>
        ))}
      </div>
      <label className="casilla">
        <input type="checkbox" checked={particular} onChange={(e) => setParticular(e.target.checked)} />
        ¿Necesitas asignar un valor de TRM particular en algún ítem? (Se conserva la TRM de cada ítem y se edita en «Editar ítem»)
      </label>
    </Modal>
  );
}
