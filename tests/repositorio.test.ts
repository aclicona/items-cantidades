import {
  CatalogoEnMemoria,
  ErrorRepositorio,
  estadoInicial,
  ProcesoLocalStorage,
  type Almacenamiento,
} from '../src/data/repositorio';

function almacenEnMemoria(): Almacenamiento & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return {
    datos,
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => void datos.set(k, v),
    removeItem: (k) => void datos.delete(k),
  };
}

describe('ProcesoLocalStorage', () => {
  test('guarda y recupera el proceso al reingresar (#1101667)', async () => {
    const repo = new ProcesoLocalStorage(almacenEnMemoria());
    const estado = estadoInicial();
    await repo.guardar(estado);
    expect(await repo.cargar(estado.datos.crw)).toEqual(estado);
  });

  test('retorna null si el proceso no existe y permite eliminar', async () => {
    const repo = new ProcesoLocalStorage(almacenEnMemoria());
    expect(await repo.cargar('NO-EXISTE')).toBeNull();
    await repo.guardar(estadoInicial());
    await repo.eliminar('CRW000123');
    expect(await repo.cargar('CRW000123')).toBeNull();
  });

  test('lanza ErrorRepositorio con JSON corrupto o con formato inválido', async () => {
    const almacen = almacenEnMemoria();
    const repo = new ProcesoLocalStorage(almacen);
    almacen.datos.set('genia-items-cantidades:X', '{no-json');
    await expect(repo.cargar('X')).rejects.toBeInstanceOf(ErrorRepositorio);
    almacen.datos.set('genia-items-cantidades:Y', JSON.stringify({ foo: 1 }));
    await expect(repo.cargar('Y')).rejects.toThrow('no tienen el formato esperado');
    almacen.datos.set('genia-items-cantidades:Z', JSON.stringify({ ...estadoInicial(), solicitudesHomologacion: 'x' }));
    await expect(repo.cargar('Z')).rejects.toThrow('no tienen el formato esperado');
    almacen.datos.set('genia-items-cantidades:W', JSON.stringify({ ...estadoInicial(), solicitudesHomologacion: [{}] }));
    await expect(repo.cargar('W')).rejects.toThrow('no tienen el formato esperado');
  });

  test('carga procesos guardados antes de existir las solicitudes de homologación', async () => {
    const almacen = almacenEnMemoria();
    const repo = new ProcesoLocalStorage(almacen);
    const { solicitudesHomologacion: _omitido, ...anterior } = { ...estadoInicial(), solicitudesHomologacion: [] };
    almacen.datos.set('genia-items-cantidades:CRW000123', JSON.stringify(anterior));
    expect((await repo.cargar('CRW000123'))?.solicitudesHomologacion).toBeUndefined();
  });

  test('envuelve errores del almacenamiento (p. ej. cuota excedida)', async () => {
    const fallido: Almacenamiento = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    const repo = new ProcesoLocalStorage(fallido);
    await expect(repo.guardar(estadoInicial())).rejects.toThrow('No fue posible guardar el proceso');
    await expect(repo.cargar('X')).rejects.toThrow('No fue posible leer');
  });
});

describe('CatalogoEnMemoria', () => {
  test('lista el catálogo semilla con códigos únicos', async () => {
    const articulos = await new CatalogoEnMemoria().listar();
    const codigos = articulos.map((a) => a.codigo);
    expect(new Set(codigos).size).toBe(codigos.length);
    expect(codigos).toContain(408493);
  });
});
