import { claveAiu } from '../src/domain/calculos';
import {
  ENCABEZADOS,
  extraerAiuDeItems,
  filasExportacion,
  procesarPlantilla,
  type FilaPlantilla,
} from '../src/domain/plantilla';
import type { Articulo } from '../src/domain/types';
import { crearArticulo, crearItem } from './fixtures';

const CATALOGO: Record<number, Articulo> = {
  408493: crearArticulo({
    codigo: 408493,
    descripcion: 'Excavación manual',
    apus: [{ id: 'APU-H-408493', tipo: 'HOMOLOGADO', valor: 50000 }],
  }),
  408449: crearArticulo({ codigo: 408449, descripcion: 'Tubería', clasificacion: 'BIN' }),
};
const buscar = (codigo: number) => CATALOGO[codigo] ?? null;
let id = 0;
const nuevoId = () => `n-${++id}`;

function fila(numero: number, valores: Record<string, unknown>): FilaPlantilla {
  return {
    numero,
    valores: {
      'Código del ítem': 408493,
      'Grupo o zona': 'ZONA NORTE',
      Cantidad: 10,
      'Precio referente unitario': 'Valor consulta al mercado',
      'Valor consulta al mercado': 1000,
      ...valores,
    },
  };
}

describe('procesarPlantilla', () => {
  test('carga filas válidas con datos del catálogo y conserva el orden', () => {
    // Arrange
    const filas = [fila(2, { 'Código del ítem': ' 408493 ' }), fila(3, { 'Código del ítem': 408449, 'Precio referente unitario': 'Valor aplicativo de bienes', 'Valor aplicativo de bienes': 0 })];

    // Act
    const r = procesarPlantilla(filas, [], buscar, nuevoId);

    // Assert
    expect(r.total).toBe(2);
    expect(r.errores).toEqual([]);
    expect(r.validos.map((i) => i.codigo)).toEqual([408493, 408449]);
    expect(r.validos[0].descripcion).toBe('Excavación manual');
    expect(r.validos[1].clasificacion).toBe('BIN');
  });

  test('identifica los errores por número de fila del Excel (#1102012)', () => {
    const filas = [
      fila(2, { Cantidad: 0 }),
      fila(3, { 'Código del ítem': 999999 }),
      fila(4, { 'Código del ítem': 'abc' }),
      fila(5, { 'Precio referente unitario': 'Cualquier cosa' }),
      fila(6, { 'Precio referente unitario': 'Valor fuente externa' }),
      fila(7, { Cantidad: '' }),
    ];
    const r = procesarPlantilla(filas, [], buscar, nuevoId);
    expect(r.validos).toHaveLength(0);
    expect(r.errores).toEqual([
      { fila: 2, codigo: '408493', mensaje: 'La cantidad debe ser mayor que cero' },
      { fila: 3, codigo: '999999', mensaje: 'El artículo 999999 no se encuentra en la base de datos' },
      { fila: 4, codigo: 'abc', mensaje: 'El código del ítem debe ser numérico entre 0 y 999999' },
      { fila: 5, codigo: '408493', mensaje: 'El precio referente unitario debe ser una de las opciones permitidas' },
      { fila: 6, codigo: '408493', mensaje: 'La columna Valor de referencia fuente externa debe tener un valor para la fuente seleccionada' },
      { fila: 7, codigo: '408493', mensaje: 'La cantidad debe ser mayor que cero' },
    ]);
  });

  test('rechaza duplicados Grupo + Código en el archivo y contra los existentes', () => {
    const existente = crearItem({ codigo: 408449, grupo: 'ZONA SUR' });
    const filas = [
      fila(2, {}),
      fila(3, {}),
      fila(4, {
        'Código del ítem': 408449,
        'Grupo o zona': 'ZONA SUR',
        'Precio referente unitario': 'Valor aplicativo de bienes',
        'Valor aplicativo de bienes': 1,
      }),
    ];
    const r = procesarPlantilla(filas, [existente], buscar, nuevoId);
    expect(r.validos).toHaveLength(1);
    expect(r.errores.map((e) => [e.fila, e.mensaje])).toEqual([
      [3, 'El ítem 408493 ya existe en el grupo ZONA NORTE'],
      [4, 'El ítem 408449 ya existe en el grupo ZONA SUR'],
    ]);
  });

  test('aplica «todos o ninguno» dentro del archivo: rechaza filas sin subgrupo del grupo mixto', () => {
    const filas = [
      fila(2, { Subgrupo: 'Obra civil' }),
      fila(3, { 'Código del ítem': 408449, 'Valor aplicativo de bienes': 0, 'Precio referente unitario': 'Valor aplicativo de bienes' }),
    ];
    const r = procesarPlantilla(filas, [], buscar, nuevoId);
    expect(r.validos.map((i) => i.codigo)).toEqual([408493]);
    expect(r.errores[0]).toEqual({
      fila: 3,
      codigo: '408449',
      mensaje: 'En el grupo ZONA NORTE todos los ítems deben tener subgrupo o ninguno',
    });
  });

  test('selecciona el APU del catálogo cuando la fila trae valor APU homologado', () => {
    const r = procesarPlantilla(
      [fila(2, { 'Valor APU homologado': 50000, 'Precio referente unitario': 'Valor APU homologado' })],
      [],
      buscar,
      nuevoId,
    );
    expect(r.validos[0].apuSeleccionadoId).toBe('APU-H-408493');
    expect(r.validos[0].valorApuHomologado).toBe(50000);
  });

  test('lee porcentajes de administración y utilidad', () => {
    const r = procesarPlantilla(
      [fila(2, { 'Porcentaje administración': 0.1863, 'Porcentaje utilidad': '8%' })],
      [],
      buscar,
      nuevoId,
    );
    expect(r.validos[0].pctAdministracion).toBeCloseTo(0.1863);
    expect(r.validos[0].pctUtilidad).toBeCloseTo(0.08);
  });

  test('acepta plantilla sin columna Subgrupo y moneda distinta de COP con TRM', () => {
    const r = procesarPlantilla([fila(2, { Moneda: 'usd', TRM: 4000 })], [], buscar, nuevoId);
    expect(r.validos[0].subgrupo).toBe('');
    expect(r.validos[0].moneda).toBe('USD');
    expect(r.validos[0].trm).toBe(4000);
  });
});

describe('extraerAiuDeItems', () => {
  test('precarga A&U por clave a partir de los porcentajes de los ítems', () => {
    const item = crearItem({ grupo: 'G', pctAdministracion: 0.2, pctUtilidad: 0.05 });
    expect(extraerAiuDeItems([item, crearItem({ grupo: 'H' })])).toEqual({
      [claveAiu(item)]: { modalidad: 'AIU', pctAdministracion: 0.2, pctUtilidad: 0.05 },
    });
  });
});

describe('filasExportacion', () => {
  test('exporta los encabezados y marca ¿Es pareto? vacío para BIN', () => {
    const ser = crearItem({ codigo: 1, valorConsultaMercado: 100 });
    const bin = crearItem({ codigo: 2, clasificacion: 'BIN', fuentePrecio: 'APLICATIVO_BIENES', valorAplicativoBienes: 1 });
    const filas = filasExportacion([ser, bin]);
    expect(Object.keys(filas[0])).toEqual([...ENCABEZADOS]);
    expect(filas[0]['¿Es pareto?']).toBe('Sí');
    expect(filas[1]['¿Es pareto?']).toBe('');
    expect(filas[0]['Precio referente unitario']).toBe('Valor investigación del mercado');
  });
});
