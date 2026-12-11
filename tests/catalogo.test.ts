import { CATALOGO_SEMILLA } from '../src/data/catalogo';

describe('catálogo semilla del piloto', () => {
  test('todo artículo SER tiene al menos un APU homologado y uno genérico', () => {
    const incompletos = CATALOGO_SEMILLA.filter(
      (a) => a.clasificacion === 'SER' && !(a.apus.some((x) => x.tipo === 'HOMOLOGADO') && a.apus.some((x) => x.tipo === 'GENERICO')),
    );
    expect(incompletos.map((a) => a.codigo)).toEqual([]);
  });

  test('los artículos BIN no tienen APU y los códigos de APU son únicos', () => {
    expect(CATALOGO_SEMILLA.filter((a) => a.clasificacion === 'BIN' && a.apus.length > 0)).toEqual([]);
    const ids = CATALOGO_SEMILLA.flatMap((a) => a.apus.map((x) => x.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('APU-HOMOLOGADO-408493-01');
  });
});
