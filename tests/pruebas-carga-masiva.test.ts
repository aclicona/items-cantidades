// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { CASOS } from '../pruebas/casos';
import { CATALOGO_SEMILLA } from '../src/data/catalogo';
import { DATOS_DEMO, estadoInicial } from '../src/data/repositorio';
import { resumirGruposAiu } from '../src/domain/aiu';
import { calcularAiu } from '../src/domain/calculos';
import { procesarPlantilla } from '../src/domain/plantilla';
import { validarContinuidad } from '../src/domain/validaciones';
import { leerPlantilla } from '../src/infra/excel';
import { reducer } from '../src/state/reducer';

const buscarArticulo = (codigo: number) => CATALOGO_SEMILLA.find((a) => a.codigo === codigo) ?? null;
const apusDe = (codigo: number) => buscarArticulo(codigo)?.apus ?? [];

async function cargar(archivo: string) {
  const ruta = new URL(`../pruebas/carga-masiva/${archivo}`, import.meta.url);
  const filas = await leerPlantilla(new File([readFileSync(ruta)], archivo));
  let n = 0;
  return procesarPlantilla(filas, [], buscarArticulo, () => `id-${++n}`);
}

describe('archivos de pruebas/carga-masiva', () => {
  test.each(CASOS.map((c) => [c.archivo, c] as const))('%s produce el resultado esperado', async (archivo, caso) => {
    const resultado = await cargar(archivo);

    expect(resultado.total).toBe(caso.filas.length);
    expect(resultado.validos).toHaveLength(caso.esperado.cargados);
    expect(resultado.errores.map((e) => e.fila)).toEqual(caso.esperado.errores.map((e) => e.fila));
    caso.esperado.errores.forEach((esperado, i) => {
      expect(resultado.errores[i].mensaje).toContain(esperado.contiene);
      expect(resultado.errores[i].tipo).toBe(esperado.tipo);
    });

    if (caso.esperado.aprobarPaso1 !== undefined) {
      expect(validarContinuidad(resultado.validos, DATOS_DEMO, apusDe).aprobado).toBe(caso.esperado.aprobarPaso1);
    }
    if (caso.esperado.paretoSinHomologado !== undefined) {
      const tracto = validarContinuidad(resultado.validos, { ...DATOS_DEMO, tractoSucesivo: true }, apusDe);
      const solicitar = tracto.resultados.find((r) => r.codigo === 'C_PARETO')?.items.map((i) => i.codigo);
      expect(solicitar).toEqual(caso.esperado.paretoSinHomologado);
      expect(tracto.resultados.filter((r) => !r.cumple).map((r) => r.codigo)).toEqual(['C_PARETO']);
    }
    if (caso.esperado.gruposConAiu !== undefined) {
      const estado = reducer(estadoInicial(), { type: 'ANEXAR_ITEMS', items: resultado.validos });
      const conAiu = resumirGruposAiu(calcularAiu(estado.items, estado.aiu)).filter((g) => g.habilitado).map((g) => g.grupo);
      expect(conAiu).toEqual(caso.esperado.gruposConAiu);
    }
  });
});
