import type { TipoAceptacion } from '../../domain/types';
import { ETIQUETA_ACEPTACION } from '../../domain/types';
import { useProceso } from '../../state/ProcesoContext';

/** Paso 4 — Tipo de aceptación (#930430). */
export function Paso4Aceptacion() {
  const { estado, dispatch, editable } = useProceso();
  return (
    <section className="paso">
      <h2>4. Tipo de aceptación</h2>
      <label className="campo">
        <span>Tipo de aceptación de los ítems *</span>
        <select
          disabled={!editable}
          value={estado.tipoAceptacion ?? ''}
          onChange={(e) => e.target.value && dispatch({ type: 'FIJAR_ACEPTACION', tipo: e.target.value as TipoAceptacion })}
        >
          <option value="">Seleccione una opción</option>
          {(Object.keys(ETIQUETA_ACEPTACION) as TipoAceptacion[]).map((t) => (
            <option key={t} value={t}>
              {ETIQUETA_ACEPTACION[t]}
            </option>
          ))}
        </select>
      </label>
      <p className="ayuda">La opción queda almacenada en los datos del proceso para las etapas posteriores.</p>
    </section>
  );
}
