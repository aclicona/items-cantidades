import { construirDocumentoApu, desglosarApu, firmaDocumentoApu, nombreDocumentoApu } from '../src/domain/documentoApu';
import { estadoInicial } from '../src/data/repositorio';
import type { Apu, EstadoProceso } from '../src/domain/types';
import { crearItem } from './fixtures';

const H: Apu = { id: 'APU-HOMOLOGADO-408493-01', tipo: 'HOMOLOGADO', valor: 1000.01, planta: 'AGUAS', fecha: '14-07-2026' };
const G: Apu = { id: 'APU-GENERICO-408493-02', tipo: 'GENERICO', valor: 900 };
const apusDe = (codigo: number): readonly Apu[] => (codigo === 408493 || codigo === 408517 ? [H, G] : []);

function proceso(): EstadoProceso {
  const base = estadoInicial();
  return {
    ...base,
    items: [
      crearItem({ id: 'a', codigo: 408493, grupo: 'NORTE', cantidad: 3, apuSeleccionadoId: H.id, valorApuHomologado: H.valor, fuentePrecio: 'APU_HOMOLOGADO' }),
      crearItem({ id: 'b', codigo: 408517, grupo: 'NORTE', cantidad: 1 }),
      crearItem({ id: 'c', codigo: 408449, grupo: 'SUR', clasificacion: 'BIN', fuentePrecio: 'APLICATIVO_BIENES', valorAplicativoBienes: 10, valorConsultaMercado: null }),
    ],
  };
}

describe('desglosarApu (desglose simulado)', () => {
  test('reparte el valor por capítulos y la suma es exactamente el valor del APU', () => {
    const insumos = desglosarApu(H, 'M3');
    expect(insumos.map((i) => i.capitulo)).toEqual(['MATERIALES', 'MANO_OBRA', 'EQUIPO', 'TRANSPORTE']);
    expect(insumos[0].unidad).toBe('M3');
    const suma = insumos.reduce((s, i) => s + Math.round(i.valorParcial * 100), 0) / 100;
    expect(suma).toBe(H.valor);
  });
});

describe('construirDocumentoApu', () => {
  test('incluye solo los APU seleccionados y lista los ítems pendientes de selección', () => {
    const doc = construirDocumentoApu(proceso(), apusDe);
    expect(doc.nombre).toBe(nombreDocumentoApu('CRW000123'));
    expect(doc.metodologia).toBe('B');
    expect(doc.secciones).toHaveLength(1);
    const [s] = doc.secciones;
    expect([s.numero, s.apu.id, s.valorUnitario, s.valorTotal, s.pareto]).toEqual([1, H.id, 1000.01, 3000.03, true]);
    expect(doc.sinSeleccion.map((i) => i.id)).toEqual(['b']);
    expect(doc.itemsBin).toBe(1);
    expect(doc.valorTotal).toBe(3000.03);
  });

  test('ignora un APU seleccionado que ya no existe en el catálogo', () => {
    const p = proceso();
    const sinCatalogo = { ...p, items: [{ ...p.items[0], apuSeleccionadoId: 'APU-INEXISTENTE' }] };
    expect(construirDocumentoApu(sinCatalogo, apusDe).secciones).toEqual([]);
  });
});

describe('firmaDocumentoApu', () => {
  test('es estable y cambia cuando cambian los datos que alimentan el PDF', () => {
    const p = proceso();
    const firma = firmaDocumentoApu(p, apusDe);
    expect(firma).toMatch(/^[0-9a-f]{8}$/);
    expect(firmaDocumentoApu(proceso(), apusDe)).toBe(firma);
    const otraCantidad = { ...p, items: [{ ...p.items[0], cantidad: 4 }, ...p.items.slice(1)] };
    expect(firmaDocumentoApu(otraCantidad, apusDe)).not.toBe(firma);
    // Un ítem sin APU no altera el PDF.
    const otroSinApu = { ...p, items: [...p.items.slice(0, 1), { ...p.items[1], cantidad: 99 }, p.items[2]] };
    expect(firmaDocumentoApu(otroSinApu, apusDe)).toBe(firma);
  });
});
