import { CircleCheck, CircleX, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

/** Mensajes flotantes de GenIA: franjas a todo el ancho en la parte superior (éxito verde, error rosado). */
type Tipo = 'exito' | 'error';

interface Mensaje {
  readonly id: number;
  readonly tipo: Tipo;
  readonly texto: string;
}

interface Api {
  readonly exito: (texto: string) => void;
  readonly error: (texto: string) => void;
}

const Contexto = createContext<Api | null>(null);
const DURACION_MS = 4500;
/** Mejora UX: como máximo dos mensajes a la vez para no tapar el encabezado. */
const MAXIMO_VISIBLES = 2;

export function ToastsProvider({ children }: { readonly children: ReactNode }) {
  const [mensajes, setMensajes] = useState<readonly Mensaje[]>([]);
  const secuencia = useRef(0);

  const cerrar = useCallback((id: number) => setMensajes((m) => m.filter((x) => x.id !== id)), []);
  const mostrar = useCallback(
    (tipo: Tipo, texto: string) => {
      secuencia.current += 1;
      const id = secuencia.current;
      // Un mismo texto no se apila dos veces.
      setMensajes((m) => [...m.filter((x) => x.texto !== texto), { id, tipo, texto }].slice(-MAXIMO_VISIBLES));
      setTimeout(() => cerrar(id), DURACION_MS);
    },
    [cerrar],
  );
  const api = useMemo<Api>(() => ({ exito: (t) => mostrar('exito', t), error: (t) => mostrar('error', t) }), [mostrar]);

  return (
    <Contexto.Provider value={api}>
      <div className="toasts" aria-live="polite">
        {mensajes.map((m) => (
          <div key={m.id} className={`toast toast--${m.tipo}`} role={m.tipo === 'error' ? 'alert' : 'status'}>
            {m.tipo === 'exito' ? <CircleCheck size={24} /> : <CircleX size={24} />}
            <span>{m.texto}</span>
            <button type="button" className="toast__cerrar" aria-label="Cerrar mensaje" onClick={() => cerrar(m.id)}>
              <X size={20} />
            </button>
          </div>
        ))}
      </div>
      {children}
    </Contexto.Provider>
  );
}

export function useToasts(): Api {
  const api = useContext(Contexto);
  if (!api) throw new Error('useToasts debe usarse dentro de ToastsProvider');
  return api;
}
