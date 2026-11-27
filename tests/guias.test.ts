import { CLAVE_GUIAS, guiaVista, leerGuiasVistas, marcarGuiaVista, reiniciarGuias } from '../src/ui/guias/progreso';

function almacen(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial));
  return {
    datos,
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

describe('progreso de las ayudas de primer uso', () => {
  test('sin datos previos ninguna guía está vista', () => {
    const a = almacen();
    expect(leerGuiasVistas(a)).toEqual([]);
    expect(guiaVista(a, 'paso-1')).toBe(false);
  });

  test('marcar una guía la persiste sin duplicar', () => {
    const a = almacen();
    marcarGuiaVista(a, 'paso-1');
    marcarGuiaVista(a, 'paso-1');
    marcarGuiaVista(a, 'paso-2');
    expect(leerGuiasVistas(a)).toEqual(['paso-1', 'paso-2']);
    expect(guiaVista(a, 'paso-2')).toBe(true);
  });

  test('datos corruptos o con otro formato se tratan como vacíos', () => {
    expect(leerGuiasVistas(almacen({ [CLAVE_GUIAS]: '{no-json' }))).toEqual([]);
    expect(leerGuiasVistas(almacen({ [CLAVE_GUIAS]: '{"a":1}' }))).toEqual([]);
    expect(leerGuiasVistas(almacen({ [CLAVE_GUIAS]: '["paso-1", 3]' }))).toEqual(['paso-1']);
  });

  test('un almacenamiento bloqueado no rompe la aplicación', () => {
    const bloqueado = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('bloqueado');
      },
      removeItem: () => {
        throw new Error('bloqueado');
      },
    };
    expect(leerGuiasVistas(bloqueado)).toEqual([]);
    expect(() => marcarGuiaVista(bloqueado, 'paso-1')).not.toThrow();
    expect(() => reiniciarGuias(bloqueado)).not.toThrow();
  });

  test('reiniciar borra el progreso', () => {
    const a = almacen();
    marcarGuiaVista(a, 'paso-1');
    reiniciarGuias(a);
    expect(leerGuiasVistas(a)).toEqual([]);
  });
});
