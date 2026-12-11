import {
  calcularAiu,
  calcularPareto,
  calcularTotales,
  claveAiu,
  normalizarSubgrupo,
  ordenarItems,
  parsearPorcentaje,
  precioReferenteUnitario,
  valorTotalItem,
} from '../src/domain/calculos';
import { crearItem, PARETO_CRW370531 } from './fixtures';

describe('precioReferenteUnitario (C1)', () => {
  test('toma el valor de la columna de la fuente seleccionada', () => {
    const item = crearItem({ fuentePrecio: 'APLICATIVO_BIENES', valorAplicativoBienes: 5000 });
    expect(precioReferenteUnitario(item)).toBe(5000);
  });

  test('usa valorOtro cuando la fuente es OTRO', () => {
    const item = crearItem({ fuentePrecio: 'OTRO', valorOtro: 777 });
    expect(precioReferenteUnitario(item)).toBe(777);
  });

  test('retorna null sin fuente seleccionada', () => {
    expect(precioReferenteUnitario(crearItem({ fuentePrecio: null }))).toBeNull();
  });

  test('cubre todas las fuentes de APU y externas', () => {
    expect(precioReferenteUnitario(crearItem({ fuentePrecio: 'APU_HOMOLOGADO', valorApuHomologado: 1 }))).toBe(1);
    expect(precioReferenteUnitario(crearItem({ fuentePrecio: 'APU_GENERICO', valorApuGenerico: 2 }))).toBe(2);
    expect(
      precioReferenteUnitario(crearItem({ fuentePrecio: 'OTRAS_FUENTES_INTERNAS', valorOtrasFuentesInternas: 3 })),
    ).toBe(3);
    expect(precioReferenteUnitario(crearItem({ fuentePrecio: 'FUENTE_EXTERNA', valorFuenteExterna: 4 }))).toBe(4);
  });
});

describe('valorTotalItem (C2)', () => {
  test('multiplica TRM x precio x cantidad con 2 decimales', () => {
    const item = crearItem({ trm: 4000.5, cantidad: 3, valorConsultaMercado: 10.333 });
    expect(valorTotalItem(item)).toBe(124011.5);
  });

  test('retorna 0 cuando no hay precio', () => {
    expect(valorTotalItem(crearItem({ fuentePrecio: null }))).toBe(0);
  });
});

describe('calcularPareto (C5)', () => {
  test('marca solo los 4 ítems del CRW370531 que cruzan el 80 %', () => {
    // Arrange
    const items = PARETO_CRW370531.map(([codigo, cantidad, precio]) =>
      crearItem({ codigo, cantidad, valorConsultaMercado: precio }),
    );

    // Act
    const pareto = calcularPareto(items);

    // Assert
    const codigosPareto = items.filter((i) => pareto.has(i.id)).map((i) => i.codigo);
    expect(codigosPareto.sort()).toEqual([268235, 274101, 283582, 315730]);
  });

  test('excluye ítems BIN aunque tengan el mayor valor', () => {
    const bin = crearItem({ clasificacion: 'BIN', valorConsultaMercado: 1_000_000 });
    const ser = crearItem({ clasificacion: 'SER', valorConsultaMercado: 10 });
    const pareto = calcularPareto([bin, ser]);
    expect(pareto.has(bin.id)).toBe(false);
    expect(pareto.has(ser.id)).toBe(true);
  });

  test('retorna conjunto vacío sin ítems con valor', () => {
    expect(calcularPareto([crearItem({ fuentePrecio: null })]).size).toBe(0);
  });
});

describe('calcularAiu (C6) — sin base inflada (#1071439)', () => {
  test('aplica % Adm y % Util sobre el costo directo puro', () => {
    // CRW379904: CD SER = 1.801.433.600, Adm 20 %, Util 5 %
    const item = crearItem({ grupo: 'G1', cantidad: 1, valorConsultaMercado: 1_801_433_600 });
    const clave = claveAiu(item);
    const bloques = calcularAiu([item], {
      [clave]: { modalidad: 'AIU', pctAdministracion: 0.2, pctUtilidad: 0.05 },
    });

    expect(bloques).toHaveLength(1);
    expect(bloques[0].administracion).toBe(360_286_720);
    expect(bloques[0].utilidad).toBe(90_071_680);
  });

  test('a todo costo no genera costos indirectos', () => {
    const item = crearItem({ grupo: 'G1' });
    const bloques = calcularAiu([item], {
      [claveAiu(item)]: { modalidad: 'TODO_COSTO', pctAdministracion: 0.3, pctUtilidad: 0.1 },
    });
    expect(bloques[0].administracion).toBe(0);
    expect(bloques[0].utilidad).toBe(0);
  });

  test('agrupa por grupo + subgrupo normalizado + clasificación', () => {
    const a = crearItem({ grupo: 'Z', subgrupo: 'Obra civil', clasificacion: 'SER' });
    const b = crearItem({ grupo: 'Z', subgrupo: '  OBRA   civil ', clasificacion: 'SER' });
    const c = crearItem({ grupo: 'Z', subgrupo: 'Obra civil', clasificacion: 'BIN' });
    const bloques = calcularAiu([a, b, c], {});
    expect(bloques).toHaveLength(2);
    expect(bloques.find((x) => x.clasificacion === 'SER')?.subgrupoEtiqueta).toBe('Obra civil');
    expect(bloques.find((x) => x.clasificacion === 'SER')?.costoDirecto).toBe(2000);
  });
});

describe('calcularTotales (C3, C7)', () => {
  test('valor total del proceso = CD + Adm + Util, reajuste aparte', () => {
    const item = crearItem({ grupo: 'G', valorConsultaMercado: 1000, cantidad: 10 });
    const totales = calcularTotales([item], {
      [claveAiu(item)]: { modalidad: 'AIU', pctAdministracion: 0.1, pctUtilidad: 0.05 },
    });
    expect(totales.costoDirecto).toBe(10000);
    expect(totales.administracion).toBe(1000);
    expect(totales.utilidad).toBe(500);
    expect(totales.valorTotalProceso).toBe(11500);
  });
});

describe('presupuesto estimado de la barra de estado = valor total del proceso', () => {
  const norte = crearItem({ grupo: 'ZONA NORTE', valorConsultaMercado: 1000, cantidad: 10 });
  const sur = crearItem({ grupo: 'ZONA SUR', valorConsultaMercado: 2000, cantidad: 5 });

  test('sin administración y utilidad es el costo directo', () => {
    expect(calcularTotales([norte, sur], {}).valorTotalProceso).toBe(20000);
  });

  test('suma la administración y utilidad solo de los grupos con A&U', () => {
    const aiu = { [claveAiu(norte)]: { modalidad: 'AIU' as const, pctAdministracion: 0.1, pctUtilidad: 0.05 } };
    expect(calcularTotales([norte, sur], aiu).valorTotalProceso).toBe(21500);
  });

  test('un grupo a todo costo no suma aunque conserve porcentajes', () => {
    const aiu = { [claveAiu(norte)]: { modalidad: 'TODO_COSTO' as const, pctAdministracion: 0.1, pctUtilidad: 0.05 } };
    expect(calcularTotales([norte, sur], aiu).valorTotalProceso).toBe(20000);
  });
});

describe('normalizarSubgrupo y parsearPorcentaje (C9, C10)', () => {
  test('normaliza mayúsculas y espacios', () => {
    expect(normalizarSubgrupo('  Obra   CIVIL ')).toBe('obra civil');
  });

  test.each([
    ['18,63%', 0.1863],
    ['8%', 0.08],
    [0.1863, 0.1863],
    [18.63, 0.1863],
    ['0,08', 0.08],
  ])('parsea %s como %s', (entrada, esperado) => {
    expect(parsearPorcentaje(entrada)).toBeCloseTo(esperado, 6);
  });

  test('retorna null para vacío o texto inválido', () => {
    expect(parsearPorcentaje('')).toBeNull();
    expect(parsearPorcentaje(null)).toBeNull();
    expect(parsearPorcentaje('abc')).toBeNull();
  });
});

describe('ordenarItems', () => {
  test('ordena por grupo, subgrupo y % participación desc., grupos vacíos al final', () => {
    const items = [
      crearItem({ grupo: '', valorConsultaMercado: 999 }),
      crearItem({ grupo: 'ZONA SUR', valorConsultaMercado: 5 }),
      crearItem({ grupo: 'ZONA NORTE', subgrupo: 'b', valorConsultaMercado: 1 }),
      crearItem({ grupo: 'ZONA NORTE', subgrupo: 'a', valorConsultaMercado: 2 }),
      crearItem({ grupo: 'ZONA NORTE', subgrupo: 'a', valorConsultaMercado: 9 }),
    ];
    const orden = ordenarItems(items).map((i) => `${i.grupo}|${i.subgrupo}|${i.valorConsultaMercado}`);
    expect(orden).toEqual(['ZONA NORTE|a|9', 'ZONA NORTE|a|2', 'ZONA NORTE|b|1', 'ZONA SUR||5', '||999']);
  });
});
