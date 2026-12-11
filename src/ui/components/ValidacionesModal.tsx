import { CircleAlert, CircleCheck } from 'lucide-react';
import type { AmbitoValidacion, ReferenciaItem, ResultadoContinuidad, ResultadoValidacion } from '../../domain/validaciones';
import { Modal } from './Modal';

interface Props {
  /** Solo se muestra cuando hay incumplimientos: si todo se cumple, el paso 1 avanza directamente. */
  readonly resultado: ResultadoContinuidad | null;
  readonly onCerrar: () => void;
  /** Abre el ítem para corregirlo desde la lista de afectados. */
  readonly onEditarItem: (item: ReferenciaItem) => void;
}

const SECCIONES: ReadonlyArray<[AmbitoValidacion, string]> = [
  ['PRESUPUESTO', 'Presupuesto'],
  ['ITEMS', 'Datos de los ítems'],
];

/** Ítems visibles por validación; el resto se resume en «+N más» para mantener la ventana compacta. */
const MAX_ITEMS_VISIBLES = 12;

function Problema({ r, onEditarItem }: { readonly r: ResultadoValidacion; readonly onEditarItem: Props['onEditarItem'] }) {
  const ocultos = r.items.length - MAX_ITEMS_VISIBLES;
  return (
    <li className="problema">
      <CircleAlert size={22} className="problema__icono" aria-hidden="true" />
      <div className="problema__cuerpo">
        <p className="problema__titulo">
          {r.titulo}
          {r.items.length > 0 && <span className="problema__conteo">{r.items.length}</span>}
        </p>
        <p className="problema__accion">{r.detalle}</p>
        {r.items.length > 0 && (
          <div className="problema__items" aria-label={`Ítems afectados: ${r.items.length}`}>
            {r.items.slice(0, MAX_ITEMS_VISIBLES).map((i) => (
              <button
                key={`${i.codigo}-${i.grupo}`}
                type="button"
                className="ficha-item"
                onClick={() => onEditarItem(i)}
                title={`Editar el ítem ${i.codigo}`}
              >
                {i.codigo}
                <span>{i.grupo || 'Sin grupo'}</span>
              </button>
            ))}
            {ocultos > 0 && <span className="ficha-item ficha-item--resto">+{ocultos} más</span>}
          </div>
        )}
      </div>
    </li>
  );
}

/** Ventana de incumplimientos al continuar del paso 1 (#1060517, #1084527): qué corregir y en qué ítems. */
export function ValidacionesModal({ resultado, onCerrar, onEditarItem }: Props) {
  if (!resultado) return null;
  const fallas = resultado.resultados.filter((r) => !r.cumple);
  const cumplidas = resultado.resultados.length - fallas.length;
  const secciones = SECCIONES.map(([ambito, etiqueta]) => [etiqueta, fallas.filter((r) => r.ambito === ambito)] as const).filter(
    ([, lista]) => lista.length > 0,
  );

  return (
    <Modal
      abierto
      titulo="Antes de continuar"
      onCerrar={onCerrar}
      pie={
        <button type="button" className="boton" onClick={onCerrar}>
          Volver al listado
        </button>
      }
    >
      <p className="validaciones__resumen">
        <strong>{fallas.length === 1 ? 'Hay 1 punto por corregir' : `Hay ${fallas.length} puntos por corregir`}</strong>
        {cumplidas > 0 && (
          <span>
            <CircleCheck size={16} aria-hidden="true" /> {cumplidas} {cumplidas === 1 ? 'validación cumplida' : 'validaciones cumplidas'}
          </span>
        )}
      </p>
      {secciones.map(([etiqueta, lista]) => (
        <section key={etiqueta} className="validaciones__seccion">
          {secciones.length > 1 && <h3>{etiqueta}</h3>}
          <ul className="problemas">
            {lista.map((r) => (
              <Problema key={r.codigo} r={r} onEditarItem={onEditarItem} />
            ))}
          </ul>
        </section>
      ))}
      <p className="validaciones__ayuda">Seleccione un ítem para editarlo. Al terminar, pulse «Continuar» de nuevo.</p>
    </Modal>
  );
}
