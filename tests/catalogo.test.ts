import { CATALOGO_SEMILLA } from '../src/data/catalogo';

describe('catálogo semilla del piloto', () => {
  test('todo artículo SER tiene al menos un APU', () => {
    expect(CATALOGO_SEMILLA.filter((a) => a.clasificacion === 'SER' && a.apus.length === 0).map((a) => a.codigo)).toEqual([]);
  });

  test('hay artículos SER con APU homologado y genérico y otros solo con genérico (flujo de homologación)', () => {
    const ser = CATALOGO_SEMILLA.filter((a) => a.clasificacion === 'SER');
    const soloGenerico = ser.filter((a) => a.apus.every((x) => x.tipo === 'GENERICO'));
    const conAmbos = ser.filter((a) => a.apus.some((x) => x.tipo === 'HOMOLOGADO') && a.apus.some((x) => x.tipo === 'GENERICO'));
    expect(soloGenerico.length).toBeGreaterThanOrEqual(6);
    expect(conAmbos.length).toBeGreaterThanOrEqual(20);
    expect(soloGenerico.map((a) => a.codigo)).toEqual(expect.arrayContaining([408531, 408533]));
  });

  test('los artículos BIN no tienen APU y los códigos de APU son únicos', () => {
    expect(CATALOGO_SEMILLA.filter((a) => a.clasificacion === 'BIN' && a.apus.length > 0)).toEqual([]);
    const ids = CATALOGO_SEMILLA.flatMap((a) => a.apus.map((x) => x.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('APU-HOMOLOGADO-408493-01');
  });
});
