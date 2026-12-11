import { CATALOGO_SEMILLA } from '../src/data/catalogo';
import { itemsDemo } from '../src/data/demo';
import { DATOS_DEMO } from '../src/data/repositorio';
import { fuenteDeApu } from '../src/domain/fuentes';
import { validarContinuidad } from '../src/domain/validaciones';

const buscar = (codigo: number) => CATALOGO_SEMILLA.find((a) => a.codigo === codigo) ?? null;
const apusDe = (codigo: number) => buscar(codigo)?.apus ?? [];
let n = 0;
const items = itemsDemo(buscar, () => `demo-${++n}`);

describe('datos de ejemplo («Cargar ejemplo»)', () => {
  test('cada ítem de obra o servicio tiene su APU seleccionado (homologado si existe) y su valor como precio', () => {
    for (const item of items.filter((i) => i.clasificacion !== 'BIN')) {
      const apus = apusDe(item.codigo);
      const elegido = apus.find((a) => a.id === item.apuSeleccionadoId);
      expect(elegido?.tipo).toBe(apus.some((a) => a.tipo === 'HOMOLOGADO') ? 'HOMOLOGADO' : 'GENERICO');
      expect(item.fuentePrecio).toBe(fuenteDeApu(elegido?.tipo ?? 'GENERICO'));
      expect(item.observaciones).not.toBe('');
    }
  });

  test('sin tracto sucesivo pasa directo al paso 2', () => {
    expect(validarContinuidad(items, DATOS_DEMO, apusDe).aprobado).toBe(true);
  });

  test('con tracto sucesivo pide homologar los ítems del Pareto que solo tienen APU genérico', () => {
    const r = validarContinuidad(items, { ...DATOS_DEMO, tractoSucesivo: true }, apusDe);
    expect(r.resultados.find((x) => x.codigo === 'C_PARETO')?.items.map((i) => i.codigo)).toEqual([408531, 408533]);
    expect(r.resultados.filter((x) => !x.cumple).map((x) => x.codigo)).toEqual(['C_PARETO']);
  });
});
