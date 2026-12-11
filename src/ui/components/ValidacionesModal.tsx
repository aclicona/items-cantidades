import { CircleAlert, CircleCheck, Hourglass, Send } from 'lucide-react';
import type { AmbitoValidacion, ReferenciaItem, ResultadoContinuidad, ResultadoValidacion } from '../../domain/validaciones';
import { Modal } from './Modal';

interface Props {
  /** Solo se muestra cuando hay incumplimientos: si todo se cumple, el paso 1 avanza directamente. */
  readonly resultado: ResultadoContinuidad | null;
  readonly onCerrar: () => void;
  /** Abre el ítem para corregirlo desde la lista de afectados. */
  readonly onEditarItem: (item: ReferenciaItem) => void;
  /** Envía la solicitud de homologación de los ítems del Pareto sin APU homologado (HU #1059057 C1). */
  readonly onSolicitarHomologacion?: (items: readonly ReferenciaItem[]) => void;
}

/** Ítems que esperan respuesta del equipo GIP: no se corrigen editando, solo se espera. */
const EN_ESPERA = 'C_PARETO_PENDIENTE';

const SECCIONES: ReadonlyArray<[AmbitoValidacion, string]> = [
  ['PRESUPUESTO', 'Presupuesto'],
  ['ITEMS', 'Datos de los ítems'],
];

/** Ítems visibles por validación; el resto se resume en «+N más» para mantener la ventana compacta. */
const MAX_ITEMS_VISIBLES = 12;

interface PropsProblema {
  readonly r: ResultadoValidacion;
  readonly onEditarItem: Props['onEditarItem'];
  readonly onSolicitarHomologacion?: Props['onSolicitarHomologacion'];
}

function Problema({ r, onEditarItem, onSolicitarHomologacion }: PropsProblema) {
  const ocultos = r.items.length - MAX_ITEMS_VISIBLES;
  const enEspera = r.codigo === EN_ESPERA;
  const solicitar = () => {
    onSolicitarHomologacion?.(r.items);
    // El botón desaparece al registrarse la solicitud: el foco pasa a la tarjeta «en espera».
    requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog[open] .problema--espera')?.focus());
  };
  return (
    <li className={enEspera ? 'problema problema--espera' : 'problema'} tabIndex={enEspera ? -1 : undefined}>
      {enEspera ? (
        <Hourglass size={22} className="problema__icono" aria-hidden="true" />
      ) : (
        <CircleAlert size={22} className="problema__icono" aria-hidden="true" />
      )}
      <div className="problema__cuerpo">
        <p className="problema__titulo">
          {r.titulo}
          {r.items.length > 0 && <span className="problema__conteo">{r.items.length}</span>}
        </p>
        <p className="problema__accion">{r.detalle}</p>
        {r.codigo === 'C_PARETO' && onSolicitarHomologacion && (
          <button type="button" className="boton boton--secundario problema__boton" onClick={solicitar}>
            <Send size={16} aria-hidden="true" /> Solicitar homologación al equipo GIP
          </button>
        )}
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
export function ValidacionesModal({ resultado, onCerrar, onEditarItem, onSolicitarHomologacion }: Props) {
  if (!resultado) return null;
  const fallas = resultado.resultados.filter((r) => !r.cumple);
  const cumplidas = resultado.resultados.length - fallas.length;
  const porCorregir = fallas.filter((r) => r.codigo !== EN_ESPERA).length;
  const resumen =
    porCorregir === 0
      ? 'En espera de la homologación del equipo GIP'
      : porCorregir === 1
        ? 'Hay 1 punto por corregir'
        : `Hay ${porCorregir} puntos por corregir`;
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
        <strong>{resumen}</strong>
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
              <Problema key={r.codigo} r={r} onEditarItem={onEditarItem} onSolicitarHomologacion={onSolicitarHomologacion} />
            ))}
          </ul>
        </section>
      ))}
      {porCorregir < fallas.length && (
        <p className="validaciones__ayuda">
          Piloto: cierre esta ventana y use «Simular respuesta del equipo GIP» en «Parámetros de simulación (piloto)», en el panel izquierdo.
        </p>
      )}
      <p className="validaciones__ayuda">
        {porCorregir === 0
          ? 'Puede seguir editando el listado; podrá continuar cuando el equipo GIP homologue los APU.'
          : 'Seleccione un ítem para editarlo. Al terminar, pulse «Continuar» de nuevo.'}
      </p>
    </Modal>
  );
}
