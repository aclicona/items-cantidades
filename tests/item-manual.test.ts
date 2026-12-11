import {
  MSG_JUSTIFICACION_BIN,
  MSG_OBSERVACIONES_OBLIGATORIAS,
  validarItem,
  validarItemDetallado,
} from '../src/domain/validaciones';
import type { Apu } from '../src/domain/types';
import { crearItem } from './fixtures';

const H: Apu = { id: 'APU-HOMOLOGADO-1-01', tipo: 'HOMOLOGADO', valor: 100 };
const manualB = { manual: { metodologia: 'B' as const }, apus: [H] };
const completo = crearItem({ apuSeleccionadoId: H.id, valorApuHomologado: 100, fuentePrecio: 'APU_HOMOLOGADO', observaciones: 'APU homologado GIP' });

describe('validaciones del modal Agregar/Editar ítem', () => {
  test('un ítem completo no tiene errores', () => {
    expect(validarItemDetallado(completo, [], manualB)).toEqual([]);
  });

  test('las observaciones son obligatorias al agregar manualmente, no en la carga masiva', () => {
    const sinObs = { ...completo, observaciones: '   ' };
    expect(validarItemDetallado(sinObs, [], manualB)).toEqual([{ campo: 'observaciones', mensaje: MSG_OBSERVACIONES_OBLIGATORIAS }]);
    expect(validarItem(sinObs, [], [H])).toEqual([]);
  });

  test('BIN con fuente distinta a Aplicativo de bienes muestra solo la justificación específica', () => {
    const bin = crearItem({ clasificacion: 'BIN', valorAplicativoBienes: 10, fuentePrecio: 'CONSULTA_MERCADO', observaciones: '' });
    const errores = validarItemDetallado(bin, [], { manual: { metodologia: 'A' } });
    expect(errores).toEqual([{ campo: 'observaciones', mensaje: MSG_JUSTIFICACION_BIN }]);
  });

  test('con metodología B, C o D exige seleccionar el APU disponible; con A no', () => {
    const sinApu = crearItem({ observaciones: 'Cotización', valorConsultaMercado: 100 });
    for (const metodologia of ['B', 'C', 'D'] as const) {
      const errores = validarItemDetallado(sinApu, [], { manual: { metodologia }, apus: [H] });
      // Además del APU, «investigación del mercado» no es una fuente admitida para obra o servicio con APU.
      expect(errores.map((e) => e.campo)).toEqual(['apu', 'fuentePrecio']);
      expect(errores[0].mensaje).toContain('Seleccione el APU del ítem');
      for (const e of errores) expect(e.mensaje).not.toMatch(/tipo [A-D]|metodolog/i);
    }
    expect(validarItemDetallado(sinApu, [], { manual: { metodologia: 'A' }, apus: [H] })).toEqual([]);
    expect(validarItemDetallado(sinApu, [], { manual: { metodologia: 'B' }, apus: [] })).toEqual([]);
  });

  test('los valores de referencia y la TRM admiten máximo 2 decimales (también en carga masiva)', () => {
    const item = crearItem({ valorConsultaMercado: 100.123, valorFuenteExterna: 5.5, moneda: 'USD', trm: 3950.456 });
    expect(validarItemDetallado(item, [])).toEqual([
      { campo: 'trm', mensaje: 'La TRM admite máximo 2 decimales' },
      { campo: 'valorConsultaMercado', mensaje: 'El campo Valor consulta al mercado admite máximo 2 decimales' },
    ]);
    expect(validarItem(crearItem({ valorConsultaMercado: 0.1 + 0.2 }), [])).toEqual([]);
  });

  test('cada error apunta al campo del formulario', () => {
    const item = crearItem({ grupo: '', subgrupo: 'S', cantidad: 0, fuentePrecio: 'FUENTE_EXTERNA', valorFuenteExterna: null });
    expect(validarItemDetallado(item, []).map((e) => e.campo)).toEqual(['subgrupo', 'cantidad', 'valorFuenteExterna']);
  });
});

describe('justificación BIN', () => {
  test('sin fuente elegida pide observaciones como campo obligatorio, no como justificación BIN', () => {
    const bin = crearItem({ clasificacion: 'BIN', valorAplicativoBienes: 1000, fuentePrecio: null, observaciones: '' });
    const mensajes = validarItemDetallado(bin, [], { manual: { metodologia: 'B' } }).map((e) => e.mensaje);
    expect(mensajes).toContain(MSG_OBSERVACIONES_OBLIGATORIAS);
    expect(mensajes).not.toContain(MSG_JUSTIFICACION_BIN);
  });
});
