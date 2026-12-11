import { fuenteDeApu, fuentesDisponibles, fuentesPermitidas } from '../src/domain/fuentes';
import { crearItem } from './fixtures';

describe('fuentesPermitidas — opciones del «Precio referente unitario» según el proceso', () => {
  test('obra o servicio en procesos B y C con APU disponible: solo valores de APU (HU #984743 C1-C2)', () => {
    expect(fuentesPermitidas('SER', 'B', true)).toEqual(['APU_HOMOLOGADO', 'APU_GENERICO']);
    expect(fuentesPermitidas('OBR', 'C', true)).toEqual(['APU_HOMOLOGADO', 'APU_GENERICO']);
  });

  test('obra o servicio en renovación con APU: APU u «Otras fuentes internas», sin externa ni mercado (Bug #1101408 C1)', () => {
    expect(fuentesPermitidas('SER', 'D', true)).toEqual(['APU_HOMOLOGADO', 'APU_GENERICO', 'OTRAS_FUENTES_INTERNAS']);
  });

  test('categoría sin APU (A): todas las fuentes de obra o servicio (Bug #1026873)', () => {
    expect(fuentesPermitidas('SER', 'A', true)).toEqual(['APU_HOMOLOGADO', 'APU_GENERICO', 'OTRAS_FUENTES_INTERNAS', 'FUENTE_EXTERNA', 'CONSULTA_MERCADO']);
  });

  test('obra o servicio sin APU en la base: no se bloquea el ítem; la validación al continuar reporta la falta de APU', () => {
    expect(fuentesPermitidas('SER', 'C', false)).toContain('CONSULTA_MERCADO');
  });

  test('bienes: aplicativo de bienes y fuentes internas, externas o de mercado; nunca APU (HU #1084477 C1)', () => {
    for (const metodologia of ['A', 'B', 'C', 'D'] as const) {
      expect(fuentesPermitidas('BIN', metodologia, false)).toEqual(['APLICATIVO_BIENES', 'OTRAS_FUENTES_INTERNAS', 'FUENTE_EXTERNA', 'CONSULTA_MERCADO']);
    }
  });
});

describe('fuentesDisponibles — solo se ofrecen las fuentes con valor diligenciado', () => {
  test('una fuente sin valor no aparece en el desplegable', () => {
    const item = crearItem({ valorConsultaMercado: 5_000, valorFuenteExterna: null, valorOtrasFuentesInternas: null });
    expect(fuentesDisponibles(item, 'A', false)).toEqual(['CONSULTA_MERCADO']);
  });

  test('el valor cero no habilita fuentes de obra o servicio, pero sí el aplicativo de bienes', () => {
    const ser = crearItem({ valorConsultaMercado: 0, valorFuenteExterna: 10 });
    expect(fuentesDisponibles(ser, 'A', false)).toEqual(['FUENTE_EXTERNA']);
    const bin = crearItem({ clasificacion: 'BIN', valorAplicativoBienes: 0, valorConsultaMercado: null });
    expect(fuentesDisponibles(bin, 'B', false)).toEqual(['APLICATIVO_BIENES']);
  });

  test('las opciones de APU dependen del APU seleccionado: solo la de su tipo', () => {
    const conHomologado = crearItem({ apuSeleccionadoId: 'H', valorApuHomologado: 1_000, valorConsultaMercado: 900 });
    expect(fuentesDisponibles(conHomologado, 'C', true)).toEqual(['APU_HOMOLOGADO']);
    const conGenerico = crearItem({ apuSeleccionadoId: 'G', valorApuGenerico: 800, valorOtrasFuentesInternas: 700 });
    expect(fuentesDisponibles(conGenerico, 'D', true)).toEqual(['APU_GENERICO', 'OTRAS_FUENTES_INTERNAS']);
  });

  test('en un proceso B o C sin APU seleccionado no hay opciones hasta elegir el APU', () => {
    const item = crearItem({ valorConsultaMercado: 900, valorFuenteExterna: 950 });
    expect(fuentesDisponibles(item, 'B', true)).toEqual([]);
  });
});

test('fuenteDeApu traduce el tipo de APU a su fuente de precio', () => {
  expect(fuenteDeApu('HOMOLOGADO')).toBe('APU_HOMOLOGADO');
  expect(fuenteDeApu('GENERICO')).toBe('APU_GENERICO');
});
