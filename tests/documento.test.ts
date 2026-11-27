import { claveAiu } from '../src/domain/calculos';
import { construirDocumento } from '../src/domain/documento';
import type { ConfigAiu, Item } from '../src/domain/types';
import { crearItem } from './fixtures';

/** Datos de prueba de la HU #1094479 (filas de la hoja «Ítems y cantidades» esperada). */
function itemsHu1094479(): Item[] {
  const filas: Array<[string, string, number, 'SER' | 'BIN', number]> = [
    ['ZONA NORTE', 'Obra civil', 408493, 'SER', 20_000_000],
    ['ZONA NORTE', 'Obra civil', 408517, 'SER', 20_000_000],
    ['ZONA NORTE', 'Obra civil', 408515, 'SER', 6_000_000],
    ['ZONA NORTE', 'Suministro', 408449, 'BIN', 30_000_000],
    ['ZONA NORTE', 'Suministro', 408525, 'SER', 5_000_000],
    ['ZONA ORIENTE', 'Diseños', 408519, 'SER', 5_000_000],
    ['ZONA SUR', '', 408449, 'BIN', 15_000_000],
    ['ZONA SUR', '', 408518, 'SER', 12_000_000],
  ];
  return filas.map(([grupo, subgrupo, codigo, clasificacion, valor]) =>
    crearItem({ grupo, subgrupo, codigo, clasificacion, cantidad: 1, valorConsultaMercado: valor, observaciones: 'x' }),
  );
}

describe('construirDocumento (#1094479 C6-C7)', () => {
  test('ordena por grupo/subgrupo e inserta subtotales que suman el costo directo', () => {
    // Arrange
    const items = itemsHu1094479();

    // Act
    const doc = construirDocumento(items, {});

    // Assert
    const subtotales = doc.filas.filter((f) => f.tipo !== 'ITEM').map((f) => [f.etiqueta, f.valorTotal]);
    expect(subtotales).toEqual([
      ['Subtotal Obra civil', 46_000_000],
      ['Subtotal Suministro', 35_000_000],
      ['Subtotal ZONA NORTE', 81_000_000],
      ['Subtotal Diseños', 5_000_000],
      ['Subtotal ZONA ORIENTE', 5_000_000],
      ['Subtotal ZONA SUR', 27_000_000],
    ]);
    expect(doc.totales.costoDirecto).toBe(113_000_000);
    const codigosOrden = doc.filas.filter((f) => f.tipo === 'ITEM').map((f) => f.item?.codigo);
    expect(codigosOrden).toEqual([408493, 408517, 408515, 408449, 408525, 408519, 408449, 408518]);
  });

  test('% participación del documento se calcula sobre el valor total del proceso', () => {
    const items = itemsHu1094479();
    const config: Record<string, ConfigAiu> = {};
    for (const i of items) config[claveAiu(i)] = { modalidad: 'AIU', pctAdministracion: 0.1, pctUtilidad: 0.05 };

    const doc = construirDocumento(items, config);

    expect(doc.totales.valorTotalProceso).toBe(129_950_000);
    const primera = doc.filas.find((f) => f.tipo === 'ITEM');
    expect(primera?.participacion).toBeCloseTo(20_000_000 / 129_950_000, 8);
    expect(doc.bloques.map((b) => b.etiqueta)).toContain('ZONA NORTE,Obra civil,SER');
    expect(doc.bloques.map((b) => b.etiqueta)).toContain('ZONA SUR,SER');
  });
});

describe('resumenDocumento (hoja RESUMEN real)', () => {
  test('incluye los 9 indicadores del documento real', async () => {
    const { resumenDocumento } = await import('../src/domain/documento');
    const { estadoInicial } = await import('../src/data/repositorio');
    const base = estadoInicial();
    const estado = { ...base, items: itemsHu1094479(), reajuste: 200_000, tipoAceptacion: 'POR_ITEMS' as const };
    const filas = resumenDocumento(estado);
    expect(filas.map(([k]) => k)).toEqual([
      'Valor total del proceso',
      'Valor costo directo',
      'Valor administración y utilidad',
      'Valor estimado de reajuste',
      'Cantidad de ítems',
      'Número de grupos o regiones',
      'Categoría',
      'Forma de aceptación',
      '¿Estimación a partir de APU?',
    ]);
    expect(filas[0][1]).toBe(113_000_000);
    expect(filas[4][1]).toBe(8);
    expect(filas[5][1]).toBe(3);
    expect(filas[7][1]).toBe('Aceptación por ítems');
    expect(filas[8][1]).toBe('Sí');
  });
});
