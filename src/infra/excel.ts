/** Lectura/escritura de Excel con ExcelJS: plantilla de carga masiva y documento final. */
import ExcelJS from 'exceljs';
import { construirDocumento } from '../domain/documento';
import { ENCABEZADOS, filasExportacion, type FilaPlantilla } from '../domain/plantilla';
import type { EstadoProceso } from '../domain/types';
import { ETIQUETA_ACEPTACION, ETIQUETA_FUENTE, FUENTES_PRECIO } from '../domain/types';

const HOJA_ITEMS = 'Ítems y cantidades';
const FORMATO_MONEDA = '#,##0.00';
const FORMATO_PCT = '0.00%';
const NOTA_SUBGRUPO = 'Opcional. Requiere Grupo o zona. Si un ítem del grupo tiene subgrupo, todos los ítems del grupo deben tenerlo.';

export class ErrorExcel extends Error {}

function descargar(buffer: ArrayBuffer, nombre: string): void {
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Plantilla vacía (sin ítems) o con los datos actuales (#908329, #941758). */
export async function descargarPlantilla(estado: EstadoProceso, conDatos: boolean): Promise<void> {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet(HOJA_ITEMS);
  const listas = libro.addWorksheet('Listas', { state: 'veryHidden' });
  FUENTES_PRECIO.forEach((f, i) => (listas.getCell(i + 1, 1).value = ETIQUETA_FUENTE[f]));

  hoja.addRow([...ENCABEZADOS]);
  hoja.getRow(1).font = { bold: true };
  hoja.getCell(1, ENCABEZADOS.indexOf('Subgrupo') + 1).note = NOTA_SUBGRUPO;
  hoja.columns.forEach((c) => (c.width = 22));

  if (conDatos) {
    for (const fila of filasExportacion(estado.items)) hoja.addRow(ENCABEZADOS.map((e) => fila[e]));
  }

  // Lista desplegable con validación «Detener» en la columna de fuente (#1036628).
  const colFuente = ENCABEZADOS.indexOf('Precio referente unitario') + 1;
  const ultimaFila = Math.max(estado.items.length + 1, 2000);
  for (let fila = 2; fila <= ultimaFila; fila++) {
    hoja.getCell(fila, colFuente).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`Listas!$A$1:$A$${FUENTES_PRECIO.length}`],
      showErrorMessage: true,
      errorStyle: 'stop',
      error: 'Seleccione una de las opciones permitidas',
    };
  }

  const nombre = `items_y_cantidades_${estado.datos.crw}${conDatos ? '' : '_vacia'}.xlsx`;
  descargar(await libro.xlsx.writeBuffer(), nombre);
}

/** Convierte el valor de una celda de ExcelJS en un valor primitivo. */
function valorCelda(valor: ExcelJS.CellValue): unknown {
  if (valor === null || valor === undefined) return null;
  if (typeof valor !== 'object') return valor;
  if (valor instanceof Date) return valor.toISOString();
  if ('error' in valor) return null;
  if ('result' in valor) return valorCelda((valor.result ?? null) as ExcelJS.CellValue);
  if ('richText' in valor) return valor.richText.map((t) => t.text).join('');
  if ('text' in valor) return valor.text;
  return null;
}

/** Lee la primera hoja visible por nombre de encabezado (no por posición). */
export async function leerPlantilla(archivo: File): Promise<FilaPlantilla[]> {
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(await archivo.arrayBuffer());
  } catch {
    throw new ErrorExcel('El archivo no es un Excel (.xlsx) válido o está dañado.');
  }
  const hoja = libro.worksheets.find((h) => h.state === 'visible') ?? libro.worksheets[0];
  if (!hoja) throw new ErrorExcel('El archivo no contiene hojas.');

  const columnas = new Map<number, string>();
  hoja.getRow(1).eachCell((celda, col) => columnas.set(col, String(valorCelda(celda.value) ?? '').trim()));
  const requeridos = ['Código del ítem', 'Cantidad'];
  const faltantes = requeridos.filter((r) => ![...columnas.values()].includes(r));
  if (faltantes.length > 0) throw new ErrorExcel(`La plantilla no tiene las columnas obligatorias: ${faltantes.join(', ')}.`);

  const filas: FilaPlantilla[] = [];
  for (let n = 2; n <= hoja.rowCount; n++) {
    const fila = hoja.getRow(n);
    const valores: Record<string, unknown> = {};
    let vacia = true;
    columnas.forEach((nombre, col) => {
      const v = valorCelda(fila.getCell(col).value);
      if (v !== null && String(v).trim() !== '') vacia = false;
      valores[nombre] = v;
    });
    if (!vacia) filas.push({ numero: n, valores });
  }
  return filas;
}

/** Documento final «003-Ítems y cantidades (presupuestación) <CRW>.xlsx» (§11). */
export async function descargarDocumento(estado: EstadoProceso): Promise<void> {
  const doc = construirDocumento(estado.items, estado.aiu);
  const libro = new ExcelJS.Workbook();

  const resumen = libro.addWorksheet('RESUMEN');
  resumen.columns = [{ width: 38 }, { width: 28 }];
  const filasResumen: Array<[string, string | number]> = [
    ['Solicitud de contrato', estado.datos.crw],
    ['Objeto', estado.datos.objeto],
    ['Fecha de diligenciamiento', new Date().toLocaleDateString('es-CO')],
    ['Tipo de aceptación', estado.tipoAceptacion ? ETIQUETA_ACEPTACION[estado.tipoAceptacion] : 'Sin definir'],
    ['Valor costo directo', doc.totales.costoDirecto],
    ['Administración', doc.totales.administracion],
    ['Utilidad', doc.totales.utilidad],
    ['VALOR TOTAL DEL PROCESO', doc.totales.valorTotalProceso],
    ['Valor estimado de reajuste', estado.reajuste],
  ];
  filasResumen.forEach(([k, v]) => {
    const fila = resumen.addRow([k, v]);
    if (typeof v === 'number') fila.getCell(2).numFmt = FORMATO_MONEDA;
  });
  resumen.getColumn(1).font = { bold: true };

  const hoja = libro.addWorksheet(HOJA_ITEMS);
  const encabezado = ['Grupo o Región', 'Subgrupo', 'Código', 'Descripción', 'Tipo', 'Unidad', 'Moneda', 'TRM', 'Cantidad', 'Valor unitario', 'Valor total', '% Participación'];
  hoja.addRow(encabezado).font = { bold: true };
  hoja.columns = encabezado.map((_, i) => ({ width: i === 3 ? 44 : 16 }));
  const filaValor = (etiqueta: string, pct: number | null, valor: number) => {
    const fila = hoja.addRow([etiqueta, '', '', '', '', '', '', '', '', pct, valor]);
    fila.getCell(10).numFmt = FORMATO_PCT;
    fila.getCell(11).numFmt = FORMATO_MONEDA;
    return fila;
  };

  for (const f of doc.filas) {
    if (f.tipo === 'ITEM' && f.item) {
      const i = f.item;
      const fila = hoja.addRow([i.grupo, i.subgrupo, i.codigo, i.descripcion, i.clasificacion, i.unidadMedida, i.moneda, i.trm, i.cantidad, f.valorUnitario, f.valorTotal, f.participacion]);
      fila.getCell(10).numFmt = FORMATO_MONEDA;
      fila.getCell(11).numFmt = FORMATO_MONEDA;
      fila.getCell(12).numFmt = FORMATO_PCT;
    } else {
      filaValor(f.etiqueta, null, f.valorTotal).font = { bold: true };
    }
  }
  hoja.addRow([]);
  filaValor('VALOR TOTAL DEL PROCESO', null, doc.totales.valorTotalProceso).font = { bold: true };
  for (const b of doc.bloques) {
    filaValor(`Costo directo ${b.etiqueta}`, null, b.costoDirecto);
    filaValor(`Administración ${b.etiqueta}`, b.pctAdministracion, b.administracion);
    filaValor(`Utilidad ${b.etiqueta}`, b.pctUtilidad, b.utilidad);
  }
  filaValor('Valor estimado de reajuste', null, estado.reajuste);

  const soportes = libro.addWorksheet('Documentos Soporte');
  soportes.addRow(['Nombre', 'Categoría', 'Tamaño (bytes)']).font = { bold: true };
  soportes.columns = [{ width: 44 }, { width: 22 }, { width: 16 }];
  estado.adjuntos.forEach((a) => soportes.addRow([a.nombre, a.categoria, a.tamano]));

  descargar(await libro.xlsx.writeBuffer(), `003-Ítems y cantidades (presupuestación) ${estado.datos.crw}.xlsx`);
}
