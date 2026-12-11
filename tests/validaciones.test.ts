import {
  determinarMetodologia,
  validarContinuidad,
  validarItem,
  validarSubgrupos,
} from '../src/domain/validaciones';
import type { Apu, DatosProceso } from '../src/domain/types';
import { crearItem } from './fixtures';

const DATOS_BASE: DatosProceso = {
  crw: 'CRW000001',
  objeto: 'Prueba',
  tipoSolicitud: 'NUEVA_NECESIDAD',
  tractoSucesivo: false,
  categoriaAplicaApu: true,
  presupuestoUi: 0,
};

const HOMOLOGADO: Apu = { id: 'APU-H-1', tipo: 'HOMOLOGADO', valor: 1000 };
const GENERICO: Apu = { id: 'APU-G-1', tipo: 'GENERICO', valor: 900 };

describe('determinarMetodologia', () => {
  test.each([
    [{ categoriaAplicaApu: false }, 'A'],
    [{ categoriaAplicaApu: false, tipoSolicitud: 'RENOVACION' as const }, 'A'],
    [{}, 'B'],
    [{ tractoSucesivo: true }, 'C'],
    [{ tipoSolicitud: 'RENOVACION' as const }, 'D'],
    [{ tipoSolicitud: 'RENOVACION' as const, tractoSucesivo: true }, 'D'],
  ])('para %o retorna %s', (parcial, esperado) => {
    expect(determinarMetodologia({ ...DATOS_BASE, ...parcial })).toBe(esperado);
  });
});

describe('validarItem', () => {
  test('acepta un ítem válido', () => {
    expect(validarItem(crearItem(), [])).toEqual([]);
  });

  test('rechaza cantidad menor o igual a cero', () => {
    expect(validarItem(crearItem({ cantidad: 0 }), [])).toContain('La cantidad debe ser mayor que cero');
  });

  test('rechaza subgrupo sin grupo', () => {
    const errores = validarItem(crearItem({ grupo: '', subgrupo: 'Obra' }), []);
    expect(errores).toContain('Para asignar un subgrupo, primero seleccione el Grupo o zona.');
  });

  test('rechaza subgrupo de más de 100 caracteres y grupo de más de 256', () => {
    const errores = validarItem(crearItem({ grupo: 'g'.repeat(257), subgrupo: 's'.repeat(101) }), []);
    expect(errores).toContain('El subgrupo supera 100 caracteres');
    expect(errores).toContain('El grupo o zona supera 256 caracteres');
  });

  test('rechaza duplicado Grupo + Código, ignorando el mismo ítem', () => {
    const existente = crearItem({ grupo: 'Z', codigo: 5 });
    const nuevo = crearItem({ grupo: 'Z', codigo: 5 });
    expect(validarItem(nuevo, [existente])).toContain('El ítem 5 ya existe en el grupo Z');
    expect(validarItem(existente, [existente])).toEqual([]);
  });

  test('exige precio referente y valor de la fuente', () => {
    expect(validarItem(crearItem({ fuentePrecio: null }), [])).toContain(
      'Seleccione el precio referente unitario',
    );
    expect(validarItem(crearItem({ fuentePrecio: 'OTRO', valorOtro: null }), [])).toContain(
      'La columna Otro valor debe tener un valor para la fuente seleccionada',
    );
  });

  test('BIN: exige aplicativo de bienes y justificación si la fuente es otra', () => {
    const bin = crearItem({ clasificacion: 'BIN', valorAplicativoBienes: null, observaciones: '' });
    const errores = validarItem(bin, []);
    expect(errores).toContain('El valor aplicativo de bienes es obligatorio para ítems BIN (admite cero)');
    expect(errores).toContain(
      'Para ítems BIN con fuente distinta a Aplicativo de bienes, justifique en Observaciones',
    );
  });

  test('BIN: admite aplicativo de bienes en cero con fuente Aplicativo bienes', () => {
    const bin = crearItem({
      clasificacion: 'BIN',
      valorAplicativoBienes: 0,
      fuentePrecio: 'APLICATIVO_BIENES',
    });
    expect(validarItem(bin, [])).toEqual([]);
  });

  test('rechaza moneda inválida y TRM no positiva', () => {
    const errores = validarItem(crearItem({ moneda: 'US', trm: 0 }), []);
    expect(errores).toContain('La moneda debe tener 3 caracteres');
    expect(errores).toContain('La TRM debe ser mayor que cero');
  });
});

describe('validarSubgrupos — regla «todos o ninguno»', () => {
  test('detecta grupos que mezclan ítems con y sin subgrupo', () => {
    const items = [
      crearItem({ grupo: 'NORTE', subgrupo: 'Obra', codigo: 1 }),
      crearItem({ grupo: 'NORTE', subgrupo: '', codigo: 2 }),
      crearItem({ grupo: 'SUR', subgrupo: '', codigo: 3 }),
    ];
    const resultado = validarSubgrupos(items);
    expect(resultado).toEqual({
      grupos: ['NORTE'],
      mensaje: 'En los grupos NORTE todos los ítems deben tener subgrupo o ninguno debe tenerlo. Revise los ítems: 2.',
    });
  });

  test('retorna null cuando se cumple la regla', () => {
    expect(validarSubgrupos([crearItem({ subgrupo: 'a' }), crearItem({ subgrupo: 'b' })])).toBeNull();
  });
});

describe('validarContinuidad', () => {
  const apusDe = (mapa: Record<number, Apu[]>) => (codigo: number) => mapa[codigo] ?? [];

  test('metodología A: solo exige precio referente', () => {
    const items = [crearItem({ fuentePrecio: null, codigo: 11 })];
    const r = validarContinuidad(items, { ...DATOS_BASE, categoriaAplicaApu: false }, apusDe({}));
    expect(r.metodologia).toBe('A');
    expect(r.aprobado).toBe(false);
    expect(r.resultados.map((x) => x.codigo)).toEqual(['A', 'SUBGRUPO', 'BIN_APLICATIVO', 'BIN']);
    expect(r.resultados.filter((x) => x.ambito === 'ITEMS').map((x) => x.codigo)).toEqual(['BIN_APLICATIVO', 'BIN']);
    expect(r.resultados.find((x) => x.codigo === 'A')?.items).toEqual([{ codigo: 11, grupo: 'ZONA NORTE' }]);
  });

  test('metodología B: falla ítem SER sin APU y pide selección cuando hay APU sin seleccionar', () => {
    const sinApu = crearItem({ codigo: 408449 });
    const sinSeleccion = crearItem({ codigo: 408493 });
    const bin = crearItem({ codigo: 1, clasificacion: 'BIN', fuentePrecio: 'APLICATIVO_BIENES', valorAplicativoBienes: 5 });
    const r = validarContinuidad([sinApu, sinSeleccion, bin], DATOS_BASE, apusDe({ 408493: [GENERICO] }));
    const b = r.resultados.find((x) => x.codigo === 'B');
    const sel = r.resultados.find((x) => x.codigo === 'SELECCION_APU');
    expect(b?.cumple).toBe(false);
    expect(b?.items.map((i) => i.codigo)).toEqual([408449]);
    expect(sel?.items.map((i) => i.codigo)).toEqual([408493]);
    expect(r.aprobado).toBe(false);
  });

  test('metodología B aprobada cuando todos los SER tienen APU seleccionado', () => {
    const item = crearItem({ codigo: 408493, apuSeleccionadoId: GENERICO.id });
    const r = validarContinuidad([item], DATOS_BASE, apusDe({ 408493: [GENERICO] }));
    expect(r.aprobado).toBe(true);
  });

  test('metodología C: ítem Pareto con APU genérico falla C-Pareto', () => {
    const pareto = crearItem({ codigo: 1, valorConsultaMercado: 100_000, apuSeleccionadoId: GENERICO.id });
    const noPareto = crearItem({ codigo: 2, valorConsultaMercado: 1, apuSeleccionadoId: GENERICO.id });
    const r = validarContinuidad(
      [pareto, noPareto],
      { ...DATOS_BASE, tractoSucesivo: true },
      apusDe({ 1: [GENERICO], 2: [GENERICO] }),
    );
    expect(r.metodologia).toBe('C');
    expect(r.resultados.find((x) => x.codigo === 'C_PARETO')?.items.map((i) => i.codigo)).toEqual([1]);
    expect(r.resultados.find((x) => x.codigo === 'C_NO_PARETO')?.cumple).toBe(true);
  });


  test('sin ítems no permite continuar', () => {
    const r = validarContinuidad([], DATOS_BASE, apusDe({}));
    expect(r.aprobado).toBe(false);
    expect(r.resultados[0].codigo).toBe('SIN_ITEMS');
  });
});

/** Reglas documentadas en la colección GenIA: HU #1060517 (tabla A/B/C/D), HU #1084527 (Selección APU y
 *  Tipo D vigentes desde 2026-08-19), HU #1056825 criterio 6, HU #984727 (Pareto sin BIN) y Bug #1102211. */
describe('validarContinuidad — qué ítems exigen APU homologado (documentación GenIA)', () => {
  const apusDe = (mapa: Record<number, Apu[]>) => (codigo: number) => mapa[codigo] ?? [];
  const TRACTO: DatosProceso = { ...DATOS_BASE, tractoSucesivo: true };
  const RENOVACION: DatosProceso = { ...DATOS_BASE, tipoSolicitud: 'RENOVACION' };
  const codigos = (r: ReturnType<typeof validarContinuidad>, codigo: string) =>
    r.resultados.find((x) => x.codigo === codigo)?.items.map((i) => i.codigo);

  test('tracto sucesivo (C): solo el ítem Pareto exige homologado; fuera del Pareto basta el genérico y el BIN no participa', () => {
    const pareto = crearItem({ codigo: 1, valorConsultaMercado: 100_000, apuSeleccionadoId: GENERICO.id });
    const noPareto = crearItem({ codigo: 2, valorConsultaMercado: 1, apuSeleccionadoId: GENERICO.id });
    const bin = crearItem({ codigo: 3, clasificacion: 'BIN', fuentePrecio: 'APLICATIVO_BIENES', valorAplicativoBienes: 9_000_000 });
    const r = validarContinuidad([pareto, noPareto, bin], TRACTO, apusDe({ 1: [GENERICO], 2: [GENERICO] }));
    expect(r.metodologia).toBe('C');
    expect(codigos(r, 'C_PARETO')).toEqual([1]);
    expect(r.resultados.find((x) => x.codigo === 'C_PARETO')?.detalle).toContain('homologación al equipo GIP');
    expect(codigos(r, 'C_NO_PARETO')).toEqual([]);
    expect(codigos(r, 'SELECCION_APU')).toEqual([]);
  });

  test('tracto sucesivo (C): Pareto con homologado y genérico disponibles y el homologado seleccionado cumple', () => {
    const pareto = crearItem({ codigo: 1, valorConsultaMercado: 100_000, apuSeleccionadoId: HOMOLOGADO.id });
    const r = validarContinuidad([pareto], TRACTO, apusDe({ 1: [GENERICO, HOMOLOGADO] }));
    expect(r.aprobado).toBe(true);
  });

  test('tracto sucesivo (C): Pareto con homologado disponible pero genérico seleccionado va a Selección APU, no a solicitud de homologación', () => {
    const pareto = crearItem({ codigo: 1, valorConsultaMercado: 100_000, apuSeleccionadoId: GENERICO.id });
    const r = validarContinuidad([pareto], TRACTO, apusDe({ 1: [GENERICO, HOMOLOGADO] }));
    expect(codigos(r, 'C_PARETO')).toEqual([]);
    expect(codigos(r, 'SELECCION_APU')).toEqual([1]);
    expect(r.aprobado).toBe(false);
  });

  test('tracto sucesivo (C): ítem Pareto sin ningún APU tampoco cumple (no tiene homologado)', () => {
    const pareto = crearItem({ codigo: 1, valorConsultaMercado: 100_000 });
    const r = validarContinuidad([pareto], TRACTO, apusDe({}));
    expect(codigos(r, 'C_PARETO')).toEqual([1]);
    expect(codigos(r, 'C_NO_PARETO')).toEqual([]);
  });

  test('sin tracto sucesivo (B): ningún ítem exige homologado, pero el genérico no vale si existe un homologado', () => {
    const conAmbos = crearItem({ codigo: 1, valorConsultaMercado: 100_000, apuSeleccionadoId: GENERICO.id });
    const soloGenerico = crearItem({ codigo: 2, valorConsultaMercado: 100_000, apuSeleccionadoId: GENERICO.id });
    const r = validarContinuidad([conAmbos, soloGenerico], DATOS_BASE, apusDe({ 1: [GENERICO, HOMOLOGADO], 2: [GENERICO] }));
    expect(r.metodologia).toBe('B');
    expect(codigos(r, 'SELECCION_APU')).toEqual([1]);
    expect(codigos(r, 'B')).toEqual([]);
  });

  test('renovación (D): D-Valor APU solo lista ítems sin APU en la base; la falta de selección va a Selección APU', () => {
    const sinApu = crearItem({ codigo: 1, fuentePrecio: 'OTRAS_FUENTES_INTERNAS', valorOtrasFuentesInternas: 10 });
    const sinSeleccion = crearItem({ codigo: 2, fuentePrecio: 'OTRAS_FUENTES_INTERNAS', valorOtrasFuentesInternas: 10 });
    const r = validarContinuidad([sinApu, sinSeleccion], RENOVACION, apusDe({ 2: [GENERICO, HOMOLOGADO] }));
    expect(r.metodologia).toBe('D');
    expect(codigos(r, 'D_VALOR_APU')).toEqual([1]);
    expect(codigos(r, 'SELECCION_APU')).toEqual([2]);
    expect(codigos(r, 'D_HISTORICO')).toEqual([]);
  });

  test('renovación (D): D-Histórico exige «Otras fuentes internas» como precio referente, no solo el valor diligenciado', () => {
    const fuenteApu = crearItem({ codigo: 1, apuSeleccionadoId: HOMOLOGADO.id, valorOtrasFuentesInternas: 500, fuentePrecio: 'APU_HOMOLOGADO', valorApuHomologado: 500 });
    const fuenteHistorica = crearItem({ codigo: 2, apuSeleccionadoId: HOMOLOGADO.id, fuentePrecio: 'OTRAS_FUENTES_INTERNAS', valorOtrasFuentesInternas: 500 });
    const r = validarContinuidad([fuenteApu, fuenteHistorica], RENOVACION, apusDe({ 1: [HOMOLOGADO], 2: [HOMOLOGADO] }));
    expect(codigos(r, 'D_HISTORICO')).toEqual([1]);
    expect(codigos(r, 'D_VALOR_APU')).toEqual([]);
    expect(codigos(r, 'SELECCION_APU')).toEqual([]);
  });
});

describe('validarContinuidad — mensajes claros para el usuario', () => {
  const apusDe = (mapa: Record<number, Apu[]>) => (codigo: number) => mapa[codigo] ?? [];
  const PROCESOS: ReadonlyArray<[string, DatosProceso]> = [
    ['sin APU', { ...DATOS_BASE, categoriaAplicaApu: false }],
    ['instalación única', DATOS_BASE],
    ['tracto sucesivo', { ...DATOS_BASE, tractoSucesivo: true }],
    ['renovación', { ...DATOS_BASE, tipoSolicitud: 'RENOVACION' }],
  ];

  test.each(PROCESOS)('proceso %s: ningún mensaje usa la jerga «tipo A/B/C/D», «metodología» ni códigos internos', (_, datos) => {
    const items = [
      crearItem({ codigo: 1, valorConsultaMercado: 100_000 }),
      crearItem({ codigo: 2, fuentePrecio: null }),
      crearItem({ codigo: 3, clasificacion: 'BIN', fuentePrecio: 'FUENTE_EXTERNA', valorFuenteExterna: 5 }),
    ];
    for (const conjunto of [items, []]) {
      const r = validarContinuidad(conjunto, datos, apusDe({ 1: [GENERICO, HOMOLOGADO] }));
      for (const v of r.resultados) {
        expect(`${v.titulo} ${v.detalle}`).not.toMatch(/\btipo [A-D]\b|metodolog|C[-_]PARETO|SELECCION_APU|[A-D] — /i);
      }
    }
  });

  test('«todos o ninguno» de subgrupos lista los ítems del grupo que no tienen subgrupo', () => {
    const conSub = crearItem({ codigo: 1, grupo: 'ZONA NORTE', subgrupo: 'Obra civil' });
    const sinSub = crearItem({ codigo: 2, grupo: 'ZONA NORTE', subgrupo: '' });
    const otroGrupo = crearItem({ codigo: 3, grupo: 'ZONA SUR', subgrupo: '' });
    const r = validarContinuidad([conSub, sinSub, otroGrupo], { ...DATOS_BASE, categoriaAplicaApu: false }, apusDe({}));
    const subgrupo = r.resultados.find((x) => x.codigo === 'SUBGRUPO');
    expect(subgrupo?.cumple).toBe(false);
    expect(subgrupo?.items).toEqual([{ codigo: 2, grupo: 'ZONA NORTE' }]);
    expect(subgrupo?.detalle).toContain('ZONA NORTE');
  });
});
