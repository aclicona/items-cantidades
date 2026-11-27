import { CircleAlert, Info, MessageCircleWarning } from 'lucide-react';
import type { ReactNode } from 'react';

/** Franja delgada con ícono de exclamación (p. ej. recordatorio del PDF del APU). */
export function Franja({ children }: { readonly children: ReactNode }) {
  return (
    <div className="tarjeta franja" role="note">
      <CircleAlert size={30} />
      <span>{children}</span>
    </div>
  );
}

/** Aviso destacado con ícono grande (p. ej. ítems Pareto requieren APU). */
export function AvisoDestacado({ children }: { readonly children: ReactNode }) {
  return (
    <div className="tarjeta aviso-destacado" role="note">
      <CircleAlert size={46} />
      <span>{children}</span>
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
