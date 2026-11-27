import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface Props {
  readonly titulo: ReactNode;
  readonly abierto: boolean;
  readonly onCerrar: () => void;
  readonly children: ReactNode;
  readonly pie?: ReactNode;
  readonly ancho?: 'estrecho' | 'normal' | 'amplio';
  readonly tituloCentrado?: boolean;
}

/** Modal de GenIA: esquinas de 24 px, título verde y botón de cierre circular. Escape cierra. */
export function Modal({ titulo, abierto, onCerrar, children, pie, ancho = 'normal', tituloCentrado = false }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierto && !dialogo.open) dialogo.showModal?.();
    if (!abierto && dialogo.open) dialogo.close?.();
  }, [abierto]);

  if (!abierto) return null;
  return (
    <dialog
      ref={ref}
      className={`modal modal--${ancho}`}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        onCerrar();
      }}
    >
      <header className={`modal__cabecera${tituloCentrado ? ' modal__cabecera--centrada' : ''}`}>
        <h2 id={idTitulo}>{titulo}</h2>
        <button type="button" className="boton-cerrar" aria-label="Cerrar" onClick={onCerrar}>
          <X size={22} strokeWidth={3} />
        </button>
      </header>
      <div className="modal__cuerpo">{children}</div>
      {pie && <footer className="modal__pie">{pie}</footer>}
    </dialog>
  );
}

interface ConfirmarProps {
  readonly abierto: boolean;
  readonly titulo: string;
  readonly mensaje: ReactNode;
  readonly textoConfirmar?: string;
  readonly textoCancelar?: string;
  readonly onConfirmar: () => void;
  readonly onCancelar: () => void;
}

export function Confirmar({ abierto, titulo, mensaje, textoConfirmar = 'Confirmar', textoCancelar = 'Cancelar', onConfirmar, onCancelar }: ConfirmarProps) {
  return (
    <Modal
      abierto={abierto}
      ancho="estrecho"
      titulo={titulo}
      onCerrar={onCancelar}
      pie={
        <>
          <button type="button" className="boton boton--secundario" onClick={onCancelar}>
            {textoCancelar}
          </button>
          <button type="button" className="boton" onClick={onConfirmar}>
            {textoConfirmar}
          </button>
        </>
      }
    >
      <p className="texto-centrado">{mensaje}</p>
    </Modal>
  );
}
