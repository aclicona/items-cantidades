import { useCallback } from 'react';
import type { CategoriaAdjunto } from '../domain/types';
import { MAX_ADJUNTOS_BYTES } from '../domain/validaciones';
import { useProceso } from '../state/ProcesoContext';
import { useToasts } from './components/Toasts';
import { nuevoId } from './format';

/** Registra archivos como adjuntos (solo metadatos) respetando el límite total de 15 MB. */
export function useAdjuntar(categoria: CategoriaAdjunto): (archivos: readonly File[]) => void {
  const { estado, dispatch } = useProceso();
  const toasts = useToasts();

  return useCallback(
    (archivos: readonly File[]) => {
      if (archivos.length === 0) return;
      const peso = estado.adjuntos.reduce((s, a) => s + a.tamano, 0) + archivos.reduce((s, f) => s + f.size, 0);
      if (peso > MAX_ADJUNTOS_BYTES) {
        toasts.error('El peso total de los archivos supera 15MB. Comprima los archivos o retire alguno.');
        return;
      }
      archivos.forEach((f) => dispatch({ type: 'AGREGAR_ADJUNTO', adjunto: { id: nuevoId(), nombre: f.name, tamano: f.size, categoria } }));
      toasts.exito('Archivos cargados de manera exitosa');
    },
    [estado.adjuntos, dispatch, toasts, categoria],
  );
}
