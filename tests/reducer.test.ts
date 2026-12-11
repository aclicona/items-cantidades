import { claveAiu } from '../src/domain/calculos';
import { validarFinalizacion } from '../src/domain/validaciones';
import { estadoInicial } from '../src/data/repositorio';
import { esEditable, reducer } from '../src/state/reducer';
import type { EstadoProceso } from '../src/domain/types';
import { crearItem } from './fixtures';

const FECHA = '2026-11-27T10:00:00.000Z';

function conItems(): EstadoProceso {
  const base = estadoInicial({ ...estadoInicial().datos, categoriaAplicaApu: false });
  return reducer(base, { type: 'GUARDAR_ITEM', item: crearItem({ id: 'a', grupo: 'G' }) });
}

describe('reducer', () => {
  test('GUARDAR_ITEM agrega y luego reemplaza sin mutar el estado previo', () => {
    const s1 = conItems();
    const s2 = reducer(s1, { type: 'GUARDAR_ITEM', item: { ...s1.items[0], cantidad: 9 } });
    expect(s1.items[0].cantidad).toBe(1);
    expect(s2.items).toHaveLength(1);
    expect(s2.items[0].cantidad).toBe(9);
  });

  test('ELIMINAR_ITEMS retira ítems y poda la configuración A&U huérfana', () => {
    const s1 = conItems();
    const clave = claveAiu(s1.items[0]);
    const s2 = reducer(s1, { type: 'CONFIGURAR_AIU', clave, config: { modalidad: 'AIU', pctAdministracion: 0.1, pctUtilidad: 0 } });
    const s3 = reducer(s2, { type: 'ELIMINAR_ITEMS', ids: ['a'] });
    expect(s3.items).toEqual([]);
    expect(s3.aiu).toEqual({});
  });

  test('ANEXAR_ITEMS conserva el orden y precarga A&U sin pisar lo configurado', () => {
    const s1 = conItems();
    const clave = claveAiu(s1.items[0]);
    const s2 = reducer(s1, { type: 'CONFIGURAR_AIU', clave, config: { modalidad: 'AIU', pctAdministracion: 0.3, pctUtilidad: 0.1 } });
    const nuevos = [
      crearItem({ id: 'b', grupo: 'G', pctAdministracion: 0.2, pctUtilidad: 0.05 }),
      crearItem({ id: 'c', grupo: 'H', pctAdministracion: 0.15, pctUtilidad: 0.05 }),
    ];
    const s3 = reducer(s2, { type: 'ANEXAR_ITEMS', items: nuevos });
    expect(s3.items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(s3.aiu[clave].pctAdministracion).toBe(0.3);
    expect(s3.aiu[claveAiu(nuevos[1])].pctAdministracion).toBe(0.15);
  });

  test('ciclo de estados: edición → revisión (solo lectura) → rechazo → edición → finalizado', () => {
    const enRevision = reducer(conItems(), { type: 'ENVIAR_REVISION', fecha: FECHA });
    expect(enRevision.estado).toBe('EN_REVISION');
    expect(esEditable(enRevision.estado)).toBe(false);

    // En revisión no se permite editar (#1075900)
    const intento = reducer(enRevision, { type: 'GUARDAR_ITEM', item: crearItem({ id: 'z' }) });
    expect(intento).toBe(enRevision);

    // Rechazo sin comentario no aplica
    expect(reducer(enRevision, { type: 'RECHAZAR', rol: 'Negociador', comentario: ' ', fecha: FECHA })).toBe(enRevision);

    const rechazado = reducer(enRevision, { type: 'RECHAZAR', rol: 'Negociador', comentario: 'Ajustar', fecha: FECHA });
    expect(rechazado.estado).toBe('RECHAZADO');
    expect(esEditable(rechazado.estado)).toBe(true);

    const reenviado = reducer(rechazado, { type: 'ENVIAR_REVISION', fecha: FECHA });
    const finalizado = reducer(reenviado, { type: 'REVISAR', rol: 'Negociador', comentario: 'Aprobado', fecha: FECHA });
    expect(finalizado.estado).toBe('FINALIZADO');
    expect(finalizado.historial.map((h) => h.decision)).toEqual(['ENVIADO', 'RECHAZADO', 'ENVIADO', 'REVISADO']);
    expect(reducer(finalizado, { type: 'REVISAR', rol: 'x', comentario: '', fecha: FECHA })).toBe(finalizado);
  });

  test('pasos 3-5: reajuste no negativo, aceptación y adjuntos', () => {
    let s = conItems();
    s = reducer(s, { type: 'FIJAR_REAJUSTE', valor: -5 });
    expect(s.reajuste).toBe(0);
    s = reducer(s, { type: 'FIJAR_ACEPTACION', tipo: 'POR_GRUPOS' });
    s = reducer(s, { type: 'AGREGAR_ADJUNTO', adjunto: { id: 'f1', nombre: 'm.pdf', tamano: 10, categoria: 'SOPORTE' } });
    expect(s.adjuntos).toHaveLength(1);
    s = reducer(s, { type: 'QUITAR_ADJUNTO', id: 'f1' });
    expect(s.adjuntos).toHaveLength(0);
    s = reducer(s, { type: 'ACTUALIZAR_DATOS', datos: { crw: 'CRW1' } });
    expect(s.datos.crw).toBe('CRW1');
    expect(reducer(s, { type: 'CARGAR', estado: conItems() }).datos.crw).toBe('CRW000123');
  });
});

describe('validarFinalizacion (§10)', () => {
  const sinApus = () => [];

  test('exige aceptación, memoria de A&U, memoria de reajuste y límite de 15MB', () => {
    let s = conItems();
    const clave = claveAiu(s.items[0]);
    s = reducer(s, { type: 'CONFIGURAR_AIU', clave, config: { modalidad: 'AIU', pctAdministracion: 0.1, pctUtilidad: 0.05 } });
    s = reducer(s, { type: 'FIJAR_REAJUSTE', valor: 1000 });
    s = reducer(s, { type: 'AGREGAR_ADJUNTO', adjunto: { id: 'f', nombre: 'grande.zip', tamano: 16 * 1024 * 1024, categoria: 'SOPORTE' } });

    expect(validarFinalizacion(s, sinApus)).toEqual([
      'Seleccione el tipo de aceptación (paso 4)',
      'Cargue la memoria de cálculo de Administración y utilidad',
      'Cargue la memoria de cálculo del reajuste',
      'El peso total de los archivos supera 15MB',
    ]);
  });

  test('sin pendientes cuando todo está completo', () => {
    let s = conItems();
    s = reducer(s, { type: 'FIJAR_ACEPTACION', tipo: 'TODOS' });
    expect(validarFinalizacion(s, sinApus)).toEqual([]);
  });

  test('reporta validaciones pendientes del paso 1', () => {
    const vacio = estadoInicial();
    expect(validarFinalizacion(vacio, sinApus)).toContain('El paso 1 tiene validaciones pendientes');
  });
});

describe('ASIGNAR_TRM (modal «Asignar TRM»)', () => {
  test('registra la TRM por moneda y la aplica a los ítems de esa moneda', () => {
    let s = reducer(conItems(), { type: 'GUARDAR_ITEM', item: crearItem({ id: 'usd', moneda: 'USD', trm: 1 }) });
    s = reducer(s, { type: 'GUARDAR_ITEM', item: crearItem({ id: 'eur', moneda: 'EUR', trm: 1 }) });
    const s2 = reducer(s, { type: 'ASIGNAR_TRM', trm: { USD: 4000 }, aplicarATodos: true });
    expect(s2.trmPorMoneda).toEqual({ USD: 4000 });
    expect(s2.items.find((i) => i.id === 'usd')?.trm).toBe(4000);
    expect(s2.items.find((i) => i.id === 'eur')?.trm).toBe(1);
    expect(s2.items.find((i) => i.id === 'a')?.trm).toBe(1);
  });

  test('con TRM particular por ítem no sobrescribe los ítems e ignora valores no positivos', () => {
    const s = reducer(conItems(), { type: 'GUARDAR_ITEM', item: crearItem({ id: 'usd', moneda: 'USD', trm: 3900 }) });
    const s2 = reducer(s, { type: 'ASIGNAR_TRM', trm: { USD: 4100, EUR: 0 }, aplicarATodos: false });
    expect(s2.trmPorMoneda).toEqual({ USD: 4100 });
    expect(s2.items.find((i) => i.id === 'usd')?.trm).toBe(3900);
  });
});

describe('FIJAR_AIU_HABILITADO (paso 2)', () => {
  test('«No» descarta porcentajes y memoria de cálculo de A&U', () => {
    let s = conItems();
    s = reducer(s, { type: 'FIJAR_AIU_HABILITADO', valor: true });
    s = reducer(s, { type: 'CONFIGURAR_AIU', clave: claveAiu(s.items[0]), config: { modalidad: 'AIU', pctAdministracion: 0.1, pctUtilidad: 0 } });
    s = reducer(s, { type: 'AGREGAR_ADJUNTO', adjunto: { id: 'm', nombre: 'm.xlsx', tamano: 1, categoria: 'MEMORIA_AIU' } });
    expect(s.aiuHabilitado).toBe(true);
    const no = reducer(s, { type: 'FIJAR_AIU_HABILITADO', valor: false });
    expect(no.aiuHabilitado).toBe(false);
    expect(no.aiu).toEqual({});
    expect(no.adjuntos).toEqual([]);
  });

  test('la plantilla con porcentajes habilita A&U', () => {
    const s = reducer(conItems(), { type: 'ANEXAR_ITEMS', items: [crearItem({ id: 'p', pctAdministracion: 0.2, pctUtilidad: 0.05 })] });
    expect(s.aiuHabilitado).toBe(true);
  });

  test('«Sí» marca con A&U todos los grupos y conserva los porcentajes ya ingresados', () => {
    let s = reducer(conItems(), { type: 'GUARDAR_ITEM', item: crearItem({ id: 'h', grupo: 'H' }) });
    const claveG = claveAiu(s.items[0]);
    s = reducer(s, { type: 'CONFIGURAR_AIU', clave: claveG, config: { modalidad: 'TODO_COSTO', pctAdministracion: 0.1, pctUtilidad: 0 } });
    s = reducer(s, { type: 'FIJAR_AIU_HABILITADO', valor: true });
    expect(s.aiu[claveG]).toEqual({ modalidad: 'AIU', pctAdministracion: 0.1, pctUtilidad: 0 });
    expect(s.aiu[claveAiu(s.items[1])]).toEqual({ modalidad: 'AIU', pctAdministracion: 0, pctUtilidad: 0 });
  });
});

describe('FIJAR_AIU_GRUPO (A&U por grupo)', () => {
  function dosGrupos(): EstadoProceso {
    let s = reducer(conItems(), { type: 'GUARDAR_ITEM', item: crearItem({ id: 'g2', grupo: 'G', subgrupo: '', clasificacion: 'BIN', fuentePrecio: 'APLICATIVO_BIENES', valorAplicativoBienes: 5, valorConsultaMercado: null }) });
    s = reducer(s, { type: 'GUARDAR_ITEM', item: crearItem({ id: 'h', grupo: 'H' }) });
    return reducer(s, { type: 'FIJAR_AIU_HABILITADO', valor: true });
  }

  test('deshabilitar un grupo deja sus bloques a todo costo sin tocar los demás grupos', () => {
    let s = dosGrupos();
    const claveH = claveAiu(s.items[2]);
    s = reducer(s, { type: 'CONFIGURAR_AIU', clave: claveH, config: { modalidad: 'AIU', pctAdministracion: 0.2, pctUtilidad: 0.05 } });
    const sinG = reducer(s, { type: 'FIJAR_AIU_GRUPO', grupo: 'G', habilitado: false });
    expect(sinG.aiu[claveAiu(s.items[0])]).toEqual({ modalidad: 'TODO_COSTO', pctAdministracion: 0, pctUtilidad: 0 });
    expect(sinG.aiu[claveAiu(s.items[1])]).toEqual({ modalidad: 'TODO_COSTO', pctAdministracion: 0, pctUtilidad: 0 });
    expect(sinG.aiu[claveH]).toEqual({ modalidad: 'AIU', pctAdministracion: 0.2, pctUtilidad: 0.05 });
    expect(sinG.aiuHabilitado).toBe(true);
  });

  test('habilitar un grupo lo marca como AIU con los porcentajes en cero', () => {
    const s = reducer(conItems(), { type: 'FIJAR_AIU_GRUPO', grupo: ' G ', habilitado: true });
    expect(s.aiu[claveAiu(s.items[0])]).toEqual({ modalidad: 'AIU', pctAdministracion: 0, pctUtilidad: 0 });
    expect(s.aiuHabilitado).toBe(true);
  });

  test('no aplica en solo lectura', () => {
    const enRevision = reducer(dosGrupos(), { type: 'ENVIAR_REVISION', fecha: FECHA });
    expect(reducer(enRevision, { type: 'FIJAR_AIU_GRUPO', grupo: 'G', habilitado: false })).toBe(enRevision);
  });
});

describe('REGISTRAR_DOCUMENTO_APU (PDF APU del paso 5)', () => {
  test('registra y limpia los metadatos del PDF generado', () => {
    const documento = { generadoEn: FECHA, firma: 'abc12345', totalApu: 3 };
    const s = reducer(conItems(), { type: 'REGISTRAR_DOCUMENTO_APU', documento });
    expect(s.documentoApu).toEqual(documento);
    expect(reducer(s, { type: 'REGISTRAR_DOCUMENTO_APU', documento: null }).documentoApu).toBeNull();
  });
});

describe('VOLVER_A_EDICION (botón «Editar» de la barra de estado)', () => {
  const enRevision = () => reducer(conItems(), { type: 'ENVIAR_REVISION', fecha: FECHA });

  test('desde «En revisión» vuelve a «En edición», editable y con registro en el historial', () => {
    const editado = reducer(enRevision(), { type: 'VOLVER_A_EDICION', fecha: FECHA });
    expect(editado.estado).toBe('EN_EDICION');
    expect(esEditable(editado.estado)).toBe(true);
    expect(editado.historial.map((h) => h.decision)).toEqual(['ENVIADO', 'REABIERTO']);
    expect(editado.historial[1].rol).toBe('Requeridor');
  });

  test('desde «Finalizado» conserva ítems y configuración', () => {
    const finalizado = reducer(enRevision(), { type: 'REVISAR', rol: 'Negociador', comentario: 'OK', fecha: FECHA });
    const editado = reducer(finalizado, { type: 'VOLVER_A_EDICION', fecha: FECHA });
    expect(editado.estado).toBe('EN_EDICION');
    expect(editado.items).toBe(finalizado.items);
    expect(editado.aiu).toBe(finalizado.aiu);
  });

  test('en «En edición» no hace nada', () => {
    const estado = conItems();
    expect(reducer(estado, { type: 'VOLVER_A_EDICION', fecha: FECHA })).toBe(estado);
  });

  test('en «Rechazado» no hace nada: ya es editable y no debe registrar «Devuelto a edición»', () => {
    const rechazado = reducer(enRevision(), { type: 'RECHAZAR', rol: 'Negociador', comentario: 'Ajustar', fecha: FECHA });
    expect(reducer(rechazado, { type: 'VOLVER_A_EDICION', fecha: FECHA })).toBe(rechazado);
  });
});

describe('Solicitud de homologación de APU (HU #1059057)', () => {
  const GENERICO = { id: 'APU-GENERICO-408531-01', tipo: 'GENERICO' as const, valor: 3_850_000 };
  const solicitud = { codigo: 408531, apuGenerico: GENERICO, fecha: FECHA, solicitante: 'Requeridor', estado: 'PENDIENTE' as const };
  function tractoConGenerico(): EstadoProceso {
    const base = estadoInicial({ ...estadoInicial().datos, tractoSucesivo: true });
    const item = crearItem({ id: 'g', codigo: 408531, apuSeleccionadoId: GENERICO.id, valorApuGenerico: GENERICO.valor, fuentePrecio: 'APU_GENERICO' });
    return reducer(base, { type: 'GUARDAR_ITEM', item });
  }

  test('SOLICITAR_HOMOLOGACION registra la solicitud una sola vez por código', () => {
    const s1 = reducer(tractoConGenerico(), { type: 'SOLICITAR_HOMOLOGACION', solicitudes: [solicitud] });
    expect(s1.solicitudesHomologacion).toEqual([solicitud]);
    const s2 = reducer(s1, { type: 'SOLICITAR_HOMOLOGACION', solicitudes: [{ ...solicitud, fecha: 'otra' }] });
    expect(s2.solicitudesHomologacion).toEqual([solicitud]);
  });

  test('SOLICITAR_HOMOLOGACION no aplica en solo lectura', () => {
    const enRevision = reducer(tractoConGenerico(), { type: 'ENVIAR_REVISION', fecha: FECHA });
    expect(reducer(enRevision, { type: 'SOLICITAR_HOMOLOGACION', solicitudes: [solicitud] })).toBe(enRevision);
  });

  test('ATENDER_HOMOLOGACIONES homologa lo pendiente y actualiza los ítems al APU homologado', () => {
    const s1 = reducer(tractoConGenerico(), { type: 'SOLICITAR_HOMOLOGACION', solicitudes: [solicitud] });
    const s2 = reducer(s1, { type: 'ATENDER_HOMOLOGACIONES', fecha: '2026-12-12T09:00:00.000Z' });
    expect(s2.solicitudesHomologacion?.[0].estado).toBe('ATENDIDA');
    expect(s2.items[0]).toMatchObject({ apuSeleccionadoId: 'APU-HOMOLOGADO-408531-GIP01', fuentePrecio: 'APU_HOMOLOGADO', valorApuHomologado: GENERICO.valor });
    expect(reducer(s2, { type: 'ATENDER_HOMOLOGACIONES', fecha: FECHA })).toBe(s2);
  });

  test('ATENDER_HOMOLOGACIONES no modifica un módulo en solo lectura', () => {
    const conSolicitud = reducer(tractoConGenerico(), { type: 'SOLICITAR_HOMOLOGACION', solicitudes: [solicitud] });
    const enRevision = { ...conSolicitud, estado: 'EN_REVISION' as const };
    expect(reducer(enRevision, { type: 'ATENDER_HOMOLOGACIONES', fecha: FECHA })).toBe(enRevision);
  });

  test('al eliminar el último ítem de un código se descarta su solicitud pendiente', () => {
    const s1 = reducer(tractoConGenerico(), { type: 'SOLICITAR_HOMOLOGACION', solicitudes: [solicitud] });
    const s2 = reducer(s1, { type: 'ELIMINAR_ITEMS', ids: ['g'] });
    expect(s2.solicitudesHomologacion).toEqual([]);
  });

  test('una solicitud pendiente impide finalizar: el paso 1 queda con validaciones pendientes', () => {
    let s = reducer(tractoConGenerico(), { type: 'SOLICITAR_HOMOLOGACION', solicitudes: [solicitud] });
    s = reducer(s, { type: 'FIJAR_ACEPTACION', tipo: 'TODOS' });
    expect(validarFinalizacion(s, () => [GENERICO])).toContain('El paso 1 tiene validaciones pendientes');
  });
});
