import { Boxes, ListChecks, Package, type LucideIcon } from 'lucide-react';
import type { TipoAceptacion } from '../../domain/types';
import { useProceso } from '../../state/ProcesoContext';
import { useToasts } from '../components/Toasts';

const OPCIONES: ReadonlyArray<readonly [TipoAceptacion, string, LucideIcon]> = [
  ['POR_ITEMS', 'Aceptación por ítems', Package],
  ['POR_GRUPOS', 'Aceptación por grupos o zonas', Boxes],
  ['TODOS', 'Todos los ítems', ListChecks],
];

interface Props {
  readonly onContinuar: () => void;
}

/** Paso 4 V2 — Tipo de aceptación con tarjetas seleccionables (#930430). */
export function Paso4Aceptacion({ onContinuar }: Props) {
  const { estado, dispatch, editable } = useProceso();
  const toasts = useToasts();

  const continuar = () => {
    if (editable && estado.tipoAceptacion === null) {
      toasts.error('Seleccione el tipo de aceptación de los ítems.');
      return;
    }
    onContinuar();
  };

  return (
    <section className="tarjeta paso">
      <p className="paso__instruccion">Selecciona el tipo de aceptación de los ítems</p>
      <div className="tarjetas-opcion" role="radiogroup" aria-label="Tipo de aceptación" data-guia="aceptacion">
        {OPCIONES.map(([valor, etiqueta, Icono]) => {
          const activa = estado.tipoAceptacion === valor;
          return (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={activa}
              disabled={!editable}
              className={`tarjeta-opcion${activa ? ' tarjeta-opcion--activa' : ''}`}
              onClick={() => dispatch({ type: 'FIJAR_ACEPTACION', tipo: valor })}
            >
              <Icono size={88} strokeWidth={1.6} aria-hidden="true" />
              <span>{etiqueta}</span>
            </button>
          );
        })}
      </div>
      <div className="pie-paso pie-paso--centrado">
        <button type="button" className="boton" onClick={continuar} data-guia="continuar">
          Continuar
        </button>
      </div>
    </section>
  );
}
