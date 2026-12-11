import { CircleAlert, Info, MessageCircleWarning } from 'lucide-react';
import type { ReactNode } from 'react';

interface AvisoDestacadoProps {
  readonly children: ReactNode;
  readonly detalle?: ReactNode;
  /** «pareto»: franja ámbar para el aviso de ítems Pareto que requieren APU. */
  readonly tono?: 'normal' | 'pareto';
}

/** Aviso destacado con ícono grande (p. ej. ítems Pareto requieren APU). */
export function AvisoDestacado({ children, detalle, tono = 'normal' }: AvisoDestacadoProps) {
  return (
    <div className={tono === 'pareto' ? 'aviso-destacado aviso-destacado--pareto' : 'aviso-destacado'} role="note">
      <CircleAlert size={40} />
      <div>
        <span>{children}</span>
        {detalle && <small className="aviso-destacado__detalle">{detalle}</small>}
      </div>
    </div>
  );
}

/** Nota dentro de formularios: fondo gris y globo de exclamación verde. */
export function Nota({ children, tipo = 'nota' }: { readonly children: ReactNode; readonly tipo?: 'nota' | 'info' }) {
  return (
    <div className={`nota nota--${tipo}`} role="note">
      {tipo === 'info' ? <Info size={20} /> : <MessageCircleWarning size={22} />}
      <span>{children}</span>
    </div>
  );
}
