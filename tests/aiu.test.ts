import { aiuHabilitado, MSG_MEMORIA_AIU, MSG_SIN_GRUPOS_AIU, resumirGruposAiu, validarAiu } from '../src/domain/aiu';
import { calcularAiu, claveAiu } from '../src/domain/calculos';
import type { ConfigAiu, EstadoProceso } from '../src/domain/types';
import { crearItem } from './fixtures';

const AIU = (pctAdministracion: number, pctUtilidad: number): ConfigAiu => ({ modalidad: 'AIU', pctAdministracion, pctUtilidad });
const TODO_COSTO: ConfigAiu = { modalidad: 'TODO_COSTO', pctAdministracion: 0, pctUtilidad: 0 };

const norte = crearItem({ grupo: 'NORTE', subgrupo: 'Obra', valorConsultaMercado: 1000 });
const norteBin = crearItem({ grupo: 'NORTE', subgrupo: 'Obra', clasificacion: 'BIN', fuentePrecio: 'APLICATIVO_BIENES', valorAplicativoBienes: 500, valorConsultaMercado: null });
const sur = crearItem({ grupo: 'SUR', valorConsultaMercado: 2000 });
const items = [norte, norteBin, sur];

function estado(aiu: Record<string, ConfigAiu>, extra: Partial<EstadoProceso> = {}): Pick<EstadoProceso, 'items' | 'aiu' | 'aiuHabilitado' | 'adjuntos'> {
  return { items, aiu, aiuHabilitado: true, adjuntos: [], ...extra };
}

describe('resumirGruposAiu', () => {
  test('resume por grupo: habilitado si algún bloque es AIU y totales del grupo', () => {
    // Arrange
    const aiu = { [claveAiu(norte)]: AIU(0.1, 0.05), [claveAiu(norteBin)]: TODO_COSTO, [claveAiu(sur)]: TODO_COSTO };

    // Act
    const grupos = resumirGruposAiu(calcularAiu(items, aiu));

    // Assert
    expect(grupos.map((g) => [g.grupo, g.habilitado, g.costoDirecto, g.administracion, g.utilidad, g.bloques.length])).toEqual([
      ['NORTE', true, 1500, 100, 50, 2],
      ['SUR', false, 2000, 0, 0, 1],
    ]);
    expect(grupos[0].conPorcentajes).toBe(true);
  });
});

describe('validarAiu (paso 2 por grupo)', () => {
  test('sin pendientes si la respuesta es «No» o no hay ítems', () => {
    expect(validarAiu(estado({}, { aiuHabilitado: false }))).toEqual([]);
    expect(validarAiu(estado({}, { items: [] }))).toEqual([]);
  });

  test('exige al menos un grupo con A&U cuando la respuesta es «Sí»', () => {
    expect(validarAiu(estado({ [claveAiu(sur)]: TODO_COSTO }))).toEqual([MSG_SIN_GRUPOS_AIU]);
  });

  test('un grupo marcado sin porcentajes queda pendiente; los demás grupos pueden ir a todo costo', () => {
    const pendientes = validarAiu(estado({ [claveAiu(norte)]: AIU(0, 0), [claveAiu(sur)]: TODO_COSTO }));
    expect(pendientes).toEqual(['El grupo «NORTE» está marcado con administración y utilidad pero no tiene porcentajes. Ingréselos o marque «No» para ese grupo']);
  });

  test('con porcentajes exige la memoria de cálculo y la acepta cuando está cargada', () => {
    const aiu = { [claveAiu(norte)]: AIU(0.1, 0), [claveAiu(sur)]: TODO_COSTO };
    expect(validarAiu(estado(aiu))).toEqual([MSG_MEMORIA_AIU]);
    const memoria = { id: 'm', nombre: 'memoria.xlsx', tamano: 10, categoria: 'MEMORIA_AIU' as const };
    expect(validarAiu(estado(aiu, { adjuntos: [memoria] }))).toEqual([]);
  });
});

describe('aiuHabilitado', () => {
  test('usa la respuesta guardada o la deduce de la configuración (estados anteriores a V2)', () => {
    expect(aiuHabilitado({ aiu: {}, aiuHabilitado: true })).toBe(true);
    expect(aiuHabilitado({ aiu: { k: AIU(0.1, 0) } })).toBe(true);
    expect(aiuHabilitado({ aiu: { k: TODO_COSTO } })).toBe(false);
  });
});
