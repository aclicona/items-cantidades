import { useEffect, useId, useRef, type ReactNode } from 'react';

interface Props {
  readonly titulo: string;
  readonly abierto: boolean;
  readonly onCerrar: () => void;
  readonly children: ReactNode;
  readonly pie?: ReactNode;
  readonly ancho?: 'normal' | 'amplio';
}

/** Diálogo accesible basado en <dialog>; Escape cierra. */
export function Modal({ titulo, abierto, onCerrar, children, pie, ancho = 'normal' }: Props) {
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
      <header className="modal__cabecera">
        <h2 id={idTitulo}>{titulo}</h2>
        <button type="button" className="boton-icono" aria-label="Cerrar" onClick={onCerrar}>
          ×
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
      <p>{mensaje}</p>
    </Modal>
  );
}
