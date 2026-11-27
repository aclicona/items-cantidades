import { ENCABEZADOS, filasExportacion, procesarPlantilla } from '../src/domain/plantilla';
import { validarItem } from '../src/domain/validaciones';
import type { Apu, Articulo } from '../src/domain/types';
import { crearArticulo, crearItem } from './fixtures';

const H: Apu = { id: 'APU-HOMOLOGADO-408496-01', tipo: 'HOMOLOGADO', valor: 100 };
const G: Apu = { id: 'APU-GENERICO-408496-01', tipo: 'GENERICO', valor: 90 };
const ART: Articulo = crearArticulo({ codigo: 408496, apus: [G, H] });
const SOLO_G: Articulo = crearArticulo({ codigo: 408497, apus: [G] });
const buscar = (c: number) => (c === 408496 ? ART : c === 408497 ? SOLO_G : null);
let n = 0;
const id = () => `v2-${++n}`;

/** Fila con los encabezados reales de la plantilla V2 (items_y_cantidades0021.xlsx). */
const filaReal = (numero: number, valores: Record<string, unknown>) => ({
  numero,
  valores: {
    'Codigo del item': 408496,
    'Grupo o zona': `G${numero}`,
    Cantidad: 2,
    'Valor investigacion del mercado': 50,
    'Precio referente unitario': 'Valor investigación del mercado',
    ...valores,
  },
});

describe('V2 — plantilla real', () => {
  test('lee los encabezados reales y las etiquetas de la lista de SharePoint', () => {
    const r = procesarPlantilla(
      [
        filaReal(2, {}),
        filaReal(3, { 'Valor fuente interna': 70, 'Precio referente unitario': 'Valor de referencia fuente interna' }),
      ],
      [],
      buscar,
      id,
    );
    expect(r.errores).toEqual([]);
    expect(r.validos.map((i) => i.fuentePrecio)).toEqual(['CONSULTA_MERCADO', 'OTRAS_FUENTES_INTERNAS']);
    expect(r.validos[1].valorOtrasFuentesInternas).toBe(70);
  });

  test('selecciona el APU por «Código GIP APU Homologado» y cuenta los GIP no encontrados', () => {
    const r = procesarPlantilla(
      [
        filaReal(2, { 'Código GIP APU Homologado': H.id, 'Precio referente unitario': 'Valor APU homologado' }),
        filaReal(3, { 'Código GIP APU Homologado': 'APU-HOMOLOGADO-999-01' }),
      ],
      [],
      buscar,
      id,
    );
    expect(r.validos[0].apuSeleccionadoId).toBe(H.id);
    expect(r.validos[0].valorApuHomologado).toBe(100);
    expect(r.errores).toEqual([
      { fila: 3, codigo: '408496', mensaje: 'El código GIP APU-HOMOLOGADO-999-01 no corresponde a un APU del ítem 408496', tipo: 'GIP' },
    ]);
  });

  test('rechaza un código GIP del tipo equivocado (revisión M4)', () => {
    const r = procesarPlantilla([filaReal(2, { 'Código GIP APU Homologado': G.id })], [], buscar, id);
    expect(r.validos).toHaveLength(0);
    expect(r.errores[0]).toEqual({
      fila: 2,
      codigo: '408496',
      mensaje: `El código GIP ${G.id} no corresponde a un APU homologado del ítem 408496`,
      tipo: 'GIP',
    });
  });

  test('«Otro» ya no es una fuente permitida en V2 (revisión L11)', () => {
    const r = procesarPlantilla([filaReal(2, { 'Precio referente unitario': 'Otro' })], [], buscar, id);
    expect(r.errores[0].mensaje).toBe('El precio referente unitario debe ser una de las opciones permitidas');
  });

  test('exporta con los encabezados de la plantilla real', () => {
    expect(ENCABEZADOS[0]).toBe('Codigo del item');
    expect(ENCABEZADOS).toContain('Código GIP APU Genérico');
    const fila = filasExportacion([crearItem({ apuSeleccionadoId: G.id, valorApuGenerico: 90, fuentePrecio: 'APU_GENERICO' })])[0];
    expect(fila['Código GIP APU Genérico']).toBe(G.id);
    expect(fila['Precio referente unitario']).toBe('Valor APU genéricos');
  });
});

describe('V2 — reglas del modal Editar ítem', () => {
  test('no permite APU genérico si existen APU homologados disponibles', () => {
    const item = crearItem({ codigo: 408496, apuSeleccionadoId: G.id, valorApuGenerico: 90, fuentePrecio: 'APU_GENERICO' });
    expect(validarItem(item, [], ART.apus)).toContain(
      'Existen APU homologados disponibles para este ítem. Por prioridad metodológica no puede usar APU genérico; debe seleccionar un APU homologado.',
    );
    const soloGenerico = crearItem({ codigo: 408497, apuSeleccionadoId: G.id, valorApuGenerico: 90, fuentePrecio: 'APU_GENERICO' });
    expect(validarItem(soloGenerico, [], SOLO_G.apus)).toEqual([]);
  });

  test('los ítems de obra/servicio no registran valor en Aplicativo bienes', () => {
    expect(validarItem(crearItem({ valorAplicativoBienes: 10 }), [])).toContain(
      'Los ítems de obra/servicio no deben registrar valor en el campo Aplicativo bienes',
    );
  });
});
