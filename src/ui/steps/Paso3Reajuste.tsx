import { useProceso } from '../../state/ProcesoContext';
import { leerNumero, moneda } from '../format';

/** Paso 3 — Valor de reajuste (#930426). */
export function Paso3Reajuste() {
  const { estado, dispatch, editable } = useProceso();
  return (
    <section className="paso">
      <h2>3. Valor de reajuste</h2>
      <div className="alerta alerta--info" role="note">
        Si, durante la ejecución del contrato, tus ítems tendrán reajuste de precio, ingresa el valor adicional proyectado de pago
        por reajustes.
      </div>
      <label className="campo">
        <span>Valor de la proyección de reajuste (COP)</span>
        <input
          type="number"
          min={0}
          step="0.01"
          disabled={!editable}
          value={estado.reajuste === 0 ? '' : estado.reajuste}
          placeholder="0"
          onChange={(e) => dispatch({ type: 'FIJAR_REAJUSTE', valor: leerNumero(e.target.value) ?? 0 })}
        />
      </label>
      <p className="ayuda">
        Valor registrado: <strong>{moneda(estado.reajuste)}</strong>.{' '}
        {estado.reajuste > 0
          ? 'La memoria de cálculo del reajuste será obligatoria en el paso 5.'
          : 'Con valor 0 no se solicita memoria de cálculo del reajuste.'}
      </p>
    </section>
  );
}
