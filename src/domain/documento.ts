/** Modelo del documento final «003-Ítems y cantidades». Ver docs/SPEC.md §11. */
import { calcularAiu, calcularTotales, ordenarItems, precioReferenteUnitario, redondear2, valorTotalItem, type Totales } from './calculos';
import type { ConfigAiu, EstadoProceso, Item } from './types';
import { ETIQUETA_ACEPTACION } from './types';

export interface FilaDocumento {
  readonly tipo: 'ITEM' | 'SUBTOTAL_SUBGRUPO' | 'SUBTOTAL_GRUPO';
  readonly etiqueta: string;
  readonly valorTotal: number;
  readonly participacion: number | null;
  readonly valorUnitario: number | null;
  readonly item: Item | null;
}

export interface BloqueDocumento {
  readonly etiqueta: string;
  readonly costoDirecto: number;
  readonly administracion: number;
  readonly pctAdministracion: number;
  readonly utilidad: number;
  readonly pctUtilidad: number;
}

export interface Documento {
  readonly filas: readonly FilaDocumento[];
  readonly totales: Totales;
  readonly bloques: readonly BloqueDocumento[];
}

const SIN_GRUPO = '(sin grupo)';

function subtotal(tipo: FilaDocumento['tipo'], nombre: string, valor: number): FilaDocumento {
  return { tipo, etiqueta: `Subtotal ${nombre}`, valorTotal: redondear2(valor), participacion: null, valorUnitario: null, item: null };
}

export function construirDocumento(items: readonly Item[], aiu: Readonly<Record<string, ConfigAiu>>): Documento {
  const totales = calcularTotales(items, aiu);
  const base = totales.valorTotalProceso;
  const ordenados = ordenarItems(items);
  const filas: FilaDocumento[] = [];

  let i = 0;
  while (i < ordenados.length) {
    const grupo = ordenados[i].grupo.trim();
    let sumaGrupo = 0;
    while (i < ordenados.length && ordenados[i].grupo.trim() === grupo) {
      const subgrupo = ordenados[i].subgrupo.trim();
      const claveSub = subgrupo.toLowerCase().replace(/\s+/g, ' ');
      let sumaSub = 0;
      while (
        i < ordenados.length &&
        ordenados[i].grupo.trim() === grupo &&
        ordenados[i].subgrupo.trim().toLowerCase().replace(/\s+/g, ' ') === claveSub
      ) {
        const item = ordenados[i];
        const valor = valorTotalItem(item);
        filas.push({
          tipo: 'ITEM',
          etiqueta: String(item.codigo),
          valorTotal: valor,
          participacion: base > 0 ? valor / base : 0,
          valorUnitario: precioReferenteUnitario(item),
          item,
        });
        sumaSub += valor;
        i += 1;
      }
      if (subgrupo !== '') filas.push(subtotal('SUBTOTAL_SUBGRUPO', subgrupo, sumaSub));
      sumaGrupo += sumaSub;
    }
    filas.push(subtotal('SUBTOTAL_GRUPO', grupo || SIN_GRUPO, sumaGrupo));
  }

  const bloques = calcularAiu(items, aiu).map((b) => ({
    etiqueta: [b.grupo || SIN_GRUPO, b.subgrupoEtiqueta, b.clasificacion].filter((p) => p !== '').join(','),
    costoDirecto: b.costoDirecto,
    administracion: b.administracion,
    pctAdministracion: b.config.modalidad === 'AIU' ? b.config.pctAdministracion : 0,
    utilidad: b.utilidad,
    pctUtilidad: b.config.modalidad === 'AIU' ? b.config.pctUtilidad : 0,
  }));

  return { filas, totales, bloques };
}

export type FilaResumen = readonly [etiqueta: string, valor: string | number];

/** Hoja RESUMEN del documento real «003-Ítems y cantidades (presupuestación)». */
export function resumenDocumento(estado: EstadoProceso): readonly FilaResumen[] {
  const totales = calcularTotales(estado.items, estado.aiu);
  const grupos = new Set(estado.items.map((i) => i.grupo.trim().toLowerCase()));
  return [
    ['Valor total del proceso', totales.valorTotalProceso],
    ['Valor costo directo', totales.costoDirecto],
    ['Valor administración y utilidad', redondear2(totales.administracion + totales.utilidad)],
    ['Valor estimado de reajuste', estado.reajuste],
    ['Cantidad de ítems', estado.items.length],
    ['Número de grupos o regiones', grupos.size],
    ['Categoría', estado.datos.categoria ?? 'Sin definir'],
    ['Forma de aceptación', estado.tipoAceptacion ? ETIQUETA_ACEPTACION[estado.tipoAceptacion] : 'Sin definir'],
    ['¿Estimación a partir de APU?', estado.datos.categoriaAplicaApu ? 'Sí' : 'No'],
  ];
}
