import { calcularPareto, compararTexto, parsearPorcentaje } from '../src/domain/calculos';
import { numero, procesarPlantilla } from '../src/domain/plantilla';
import { validarContinuidad, validarItem } from '../src/domain/validaciones';
import { estadoInicial, ProcesoLocalStorage } from '../src/data/repositorio';
import type { Articulo } from '../src/domain/types';
import { crearArticulo, crearItem } from './fixtures';

const ART: Articulo = crearArticulo({ codigo: 408493 });
const buscar = (c: number) => (c === 408493 ? ART : null);
let n = 0;
const id = () => `r-${++n}`;
const fila = (numeroFila: number, valores: Record<string, unknown>) => ({
  numero: numeroFila,
  valores: {
    'Código del ítem': 408493,
    'Grupo o zona': `G${numeroFila}`,
    Cantidad: 1,
    'Precio referente unitario': 'Valor consulta al mercado',
    'Valor consulta al mercado': 100,
    ...valores,
  },
});

describe('regresiones de la revisión de código', () => {
  test('H1: valores no finitos se rechazan', () => {
    expect(Number.isNaN(numero('1e999'))).toBe(true);
    expect(validarItem(crearItem({ cantidad: Infinity }), [])).toContain('La cantidad debe ser mayor que cero');
    expect(validarItem(crearItem({ trm: Infinity }), [])).toContain('La TRM debe ser mayor que cero');
    const r = procesarPlantilla([fila(2, { Cantidad: '1e999' })], [], buscar, id);
    expect(r.validos).toHaveLength(0);
  });

  test('M1: validación A exige precio > 0 en ítems no BIN y admite 0 en BIN', () => {
    const ser = crearItem({ codigo: 1, valorConsultaMercado: 0 });
    const bin = crearItem({ codigo: 2, clasificacion: 'BIN', fuentePrecio: 'APLICATIVO_BIENES', valorAplicativoBienes: 0 });
    const r = validarContinuidad([ser, bin], { ...estadoInicial().datos, categoriaAplicaApu: false }, () => []);
    expect(r.resultados.find((x) => x.codigo === 'A')?.items.map((i) => i.codigo)).toEqual([1]);
  });

  test('M2: rechaza valores APU no numéricos y porcentajes inválidos en la plantilla', () => {
    const r = procesarPlantilla(
      [fila(2, { 'Valor APU homologado': 'abc' }), fila(3, { 'Porcentaje administración': 'xx' }), fila(4, { 'Porcentaje utilidad': '150%' })],
      [],
      buscar,
      id,
    );
    expect(r.validos).toHaveLength(0);
    expect(r.errores.map((e) => e.mensaje)).toEqual([
      'El campo Valor APU homologado debe ser un número mayor o igual a cero',
      'El porcentaje de administración debe estar entre 0% y 100%',
      'El porcentaje de utilidad debe estar entre 0% y 100%',
    ]);
  });

  test('M3: porcentajes fuera de rango retornan null', () => {
    expect(parsearPorcentaje(-5)).toBeNull();
    expect(parsearPorcentaje('150%')).toBeNull();
    expect(parsearPorcentaje(100)).toBe(1);
  });

  test('M6: el orden desempata textos equivalentes de forma estable', () => {
    expect(compararTexto('ZONA A', 'Zona A')).not.toBe(0);
  });

  test('L4: el Pareto se detiene exactamente en 80 % sin deriva de flotantes', () => {
    const items = [
      crearItem({ codigo: 1, valorConsultaMercado: 0.7 }),
      crearItem({ codigo: 2, valorConsultaMercado: 0.1 }),
      crearItem({ codigo: 3, valorConsultaMercado: 0.2 }),
    ];
    const p = calcularPareto(items);
    expect(items.filter((i) => p.has(i.id)).map((i) => i.codigo)).toEqual([1, 3]);
  });

  test('H2: rechaza estados persistidos con aiu nulo o ítems mal formados', async () => {
    const datos = new Map<string, string>();
    const repo = new ProcesoLocalStorage({ getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => void datos.set(k, v), removeItem: () => undefined });
    datos.set('genia-items-cantidades:A', JSON.stringify({ ...estadoInicial(), aiu: null }));
    datos.set('genia-items-cantidades:B', JSON.stringify({ ...estadoInicial(), items: [{ codigo: 1 }] }));
    await expect(repo.cargar('A')).rejects.toThrow('formato esperado');
    await expect(repo.cargar('B')).rejects.toThrow('formato esperado');
  });
});
