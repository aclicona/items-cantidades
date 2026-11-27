/**
 * Registro de las ayudas de primer uso ya vistas. Es una preferencia por navegador
 * (no un dato del proceso): si el almacenamiento falla, la ayuda simplemente se vuelve a mostrar.
 */
export const CLAVE_GUIAS = 'genia-items-cantidades:guias-vistas';

export interface AlmacenGuias {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
  removeItem(clave: string): void;
}

export function leerGuiasVistas(almacen: AlmacenGuias): readonly string[] {
  try {
    const crudo = almacen.getItem(CLAVE_GUIAS);
    if (crudo === null) return [];
    const datos: unknown = JSON.parse(crudo);
    return Array.isArray(datos) ? datos.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function guiaVista(almacen: AlmacenGuias, id: string): boolean {
  return leerGuiasVistas(almacen).includes(id);
}

export function marcarGuiaVista(almacen: AlmacenGuias, id: string): void {
  const vistas = leerGuiasVistas(almacen);
  if (vistas.includes(id)) return;
  try {
    almacen.setItem(CLAVE_GUIAS, JSON.stringify([...vistas, id]));
  } catch {
    // Sin almacenamiento disponible la ayuda se volverá a mostrar; no es un error para el usuario.
  }
}

export function reiniciarGuias(almacen: AlmacenGuias): void {
  try {
    almacen.removeItem(CLAVE_GUIAS);
  } catch {
    // Ídem: preferencia no crítica.
  }
}
