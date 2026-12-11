import {
  aplicarHomologacionItems,
  apusVigentes,
  atenderSolicitudes,
  codigosPendientes,
  crearSolicitudes,
  type SolicitudHomologacion,
} from '../src/domain/homologacion';
import type { Apu } from '../src/domain/types';
import { crearItem } from './fixtures';

const GENERICO: Apu = { id: 'APU-GENERICO-408531-01', tipo: 'GENERICO', valor: 3_850_000, planta: 'AGUAS', fecha: '14-07-2026', descripcion: 'MANTENIMIENTO' };
const OTRO_GENERICO: Apu = { id: 'APU-GENERICO-408531-02', tipo: 'GENERICO', valor: 4_000_000 };
const HOMOLOGADO: Apu = { id: 'APU-HOMOLOGADO-1-01', tipo: 'HOMOLOGADO', valor: 10 };
const CONTEXTO = { fecha: '2026-12-11T15:30:00.000Z', solicitante: 'Requeridor' };
const apusDe = (mapa: Record<number, readonly Apu[]>) => (codigo: number) => mapa[codigo] ?? [];

describe('crearSolicitudes — «Solicitar homologación al equipo GIP» (HU #1059057 C1-C4)', () => {
  test('crea una solicitud pendiente por código con el APU genérico seleccionado', () => {
    const item = crearItem({ codigo: 408531, apuSeleccionadoId: OTRO_GENERICO.id });
    const [solicitud, ...resto] = crearSolicitudes([item], apusDe({ 408531: [GENERICO, OTRO_GENERICO] }), CONTEXTO);
    expect(resto).toEqual([]);
    expect(solicitud).toEqual({ codigo: 408531, apuGenerico: OTRO_GENERICO, fecha: CONTEXTO.fecha, solicitante: 'Requeridor', estado: 'PENDIENTE' });
  });

  test('sin APU seleccionado usa el primer genérico; el mismo código en dos grupos genera una sola solicitud', () => {
    const items = [crearItem({ codigo: 408531, grupo: 'A' }), crearItem({ codigo: 408531, grupo: 'B' })];
    const solicitudes = crearSolicitudes(items, apusDe({ 408531: [GENERICO, OTRO_GENERICO] }), CONTEXTO);
    expect(solicitudes.map((s) => s.apuGenerico.id)).toEqual([GENERICO.id]);
  });

  test('omite los ítems sin APU genérico (no hay APU que homologar)', () => {
    expect(crearSolicitudes([crearItem({ codigo: 7 })], apusDe({}), CONTEXTO)).toEqual([]);
  });
});

describe('atenderSolicitudes — respuesta del equipo GIP (HU #1059057 C5-C7, HU #1093825)', () => {
  const pendiente: SolicitudHomologacion = { codigo: 408531, apuGenerico: GENERICO, fecha: CONTEXTO.fecha, solicitante: 'Requeridor', estado: 'PENDIENTE' };

  test('crea el APU homologado como copia del genérico con su propio código GIP', () => {
    const [atendida] = atenderSolicitudes([pendiente], '2026-12-12T09:00:00.000Z');
    expect(atendida.estado).toBe('ATENDIDA');
    expect(atendida.fechaRespuesta).toBe('2026-12-12T09:00:00.000Z');
    expect(atendida.apuHomologado).toEqual({ ...GENERICO, id: 'APU-HOMOLOGADO-408531-GIP01', tipo: 'HOMOLOGADO', fecha: '12-12-2026' });
  });

  test('cada homologado de un mismo código recibe un código GIP distinto', () => {
    const [primera] = atenderSolicitudes([pendiente], '2026-12-12T09:00:00.000Z');
    const segunda: SolicitudHomologacion = { ...pendiente, apuGenerico: OTRO_GENERICO };
    const [, atendida] = atenderSolicitudes([primera, segunda], '2026-12-13T09:00:00.000Z');
    expect(atendida.apuHomologado?.id).toBe('APU-HOMOLOGADO-408531-GIP02');
  });

  test('no modifica las solicitudes ya atendidas ni el arreglo original', () => {
    const [atendida] = atenderSolicitudes([pendiente], '2026-12-12T09:00:00.000Z');
    const otraVez = atenderSolicitudes([atendida], '2026-12-20T09:00:00.000Z');
    expect(otraVez[0]).toBe(atendida);
    expect(pendiente.estado).toBe('PENDIENTE');
  });

  test('codigosPendientes solo incluye solicitudes sin respuesta', () => {
    const [atendida] = atenderSolicitudes([pendiente], '2026-12-12T09:00:00.000Z');
    expect([...codigosPendientes([pendiente, { ...pendiente, codigo: 9 }])]).toEqual([408531, 9]);
    expect(codigosPendientes([atendida]).size).toBe(0);
    expect(codigosPendientes(undefined).size).toBe(0);
  });

  test('apusVigentes agrega el homologado e inactiva el genérico homologado', () => {
    const [atendida] = atenderSolicitudes([pendiente], '2026-12-12T09:00:00.000Z');
    const vigentes = apusVigentes(408531, [GENERICO, OTRO_GENERICO], [atendida]);
    expect(vigentes.map((a) => a.id)).toEqual([OTRO_GENERICO.id, 'APU-HOMOLOGADO-408531-GIP01']);
    expect(apusVigentes(1, [HOMOLOGADO], [atendida])).toEqual([HOMOLOGADO]);
    expect(apusVigentes(408531, [GENERICO], [pendiente])).toEqual([GENERICO]);
  });

  test('los ítems con el genérico pasan al homologado y su precio referente a «Valor APU homologado» (C7)', () => {
    const [atendida] = atenderSolicitudes([pendiente], '2026-12-12T09:00:00.000Z');
    const conGenerico = crearItem({ codigo: 408531, apuSeleccionadoId: GENERICO.id, valorApuGenerico: GENERICO.valor, fuentePrecio: 'APU_GENERICO' });
    const otraFuente = crearItem({ codigo: 408531, grupo: 'B', apuSeleccionadoId: GENERICO.id, valorApuGenerico: GENERICO.valor });
    const ajeno = crearItem({ codigo: 5 });
    const [a, b, c] = aplicarHomologacionItems([conGenerico, otraFuente, ajeno], [atendida]);
    expect(a).toMatchObject({ apuSeleccionadoId: 'APU-HOMOLOGADO-408531-GIP01', valorApuHomologado: GENERICO.valor, valorApuGenerico: null, fuentePrecio: 'APU_HOMOLOGADO' });
    expect(b).toMatchObject({ apuSeleccionadoId: 'APU-HOMOLOGADO-408531-GIP01', fuentePrecio: 'CONSULTA_MERCADO' });
    expect(c).toBe(ajeno);
    expect(conGenerico.fuentePrecio).toBe('APU_GENERICO');
  });

  test('un ítem que eligió otro genérico del mismo código conserva su selección', () => {
    const [atendida] = atenderSolicitudes([pendiente], '2026-12-12T09:00:00.000Z');
    const item = crearItem({ codigo: 408531, apuSeleccionadoId: OTRO_GENERICO.id });
    expect(aplicarHomologacionItems([item], [atendida])[0]).toBe(item);
  });
});
