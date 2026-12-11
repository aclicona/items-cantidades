/** Lectura/escritura de Excel con ExcelJS: plantilla, documento final e índice APU. */
import ExcelJS from 'exceljs';
import { descargarBlob } from './descarga';
import { construirDocumento, resumenDocumento } from '../domain/documento';
import { nombreDocumentoApu } from '../domain/documentoApu';
import { ENCABEZADOS, filasExportacion, type Encabezado, type FilaPlantilla, type ResultadoCarga } from '../domain/plantilla';
import type { Apu, EstadoProceso } from '../domain/types';
import { ETIQUETA_FUENTE, FUENTES_V2 } from '../domain/types';

const VERDE = 'FF007934';
const VERDE_CLARO = 'FFE2EFDA';
const FORMATO_MONEDA = '"$"#,##0.00';
const FORMATO_PCT = '0.00%';
const NOTA_SUBGRUPO = 'Opcional. Requiere Grupo o zona. Si un ítem del grupo tiene subgrupo, todos los ítems del grupo deben tenerlo.';
const BORDE: Partial<ExcelJS.Borders> = {
  top: { style: 'thin' },
  left: { style: 'thin' },
  bottom: { style: 'thin' },
  right: { style: 'thin' },
};

export class ErrorExcel extends Error {}

export const nombreDocumento = (crw: string) => `003-Ítems y cantidades (presupuestación) ${crw}.xlsx`;

function descargar(buffer: ArrayBuffer, nombre: string): void {
  descargarBlob(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nombre);
}

function encabezadoVerde(fila: ExcelJS.Row): void {
  fila.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } };
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = BORDE;
  });
}

/** Filas con valores por encabezado de la plantilla; las columnas omitidas quedan vacías. */
export type FilaParaPlantilla = Partial<Record<Encabezado, string | number | null>>;

const FILAS_CON_LISTA = 2000;

/** Libro de la plantilla V2 (encabezados, nota de subgrupo y lista de fuentes) con las filas dadas. */
export function libroPlantilla(filas: readonly FilaParaPlantilla[]): ExcelJS.Workbook {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Hoja1');
  hoja.addRow([...ENCABEZADOS]);
  encabezadoVerde(hoja.getRow(1));
  hoja.getCell(1, ENCABEZADOS.indexOf('Subgrupo') + 1).note = NOTA_SUBGRUPO;
  hoja.columns.forEach((c) => (c.width = 22));
  for (const fila of filas) hoja.addRow(ENCABEZADOS.map((e) => fila[e] ?? null));
  // Lista de SharePoint vigente para «Precio referente unitario» (validación «Detener»).
  const lista = `"${FUENTES_V2.map((f) => ETIQUETA_FUENTE[f]).join(',')}"`;
  const colFuente = ENCABEZADOS.indexOf('Precio referente unitario') + 1;
  for (let fila = 2; fila <= Math.max(filas.length + 1, FILAS_CON_LISTA); fila++) {
    hoja.getCell(fila, colFuente).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [lista],
      showErrorMessage: true,
      errorStyle: 'stop',
      error: 'El valor ingresado no pertenece a la lista de SharePoint vigente.',
    };
  }
  return libro;
}

/** Plantilla con los encabezados reales V2; vacía o con los datos actuales. */
export async function descargarPlantilla(estado: EstadoProceso, conDatos: boolean): Promise<void> {
  const libro = libroPlantilla(conDatos ? filasExportacion(estado.items) : []);
  descargar(await libro.xlsx.writeBuffer(), `items_y_cantidades_${estado.datos.crw}${conDatos ? '' : '_vacia'}.xlsx`);
}

/** Convierte el valor de una celda en un primitivo; errores de fórmula → null. */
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

const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Lee la primera hoja visible por nombre de encabezado (V1 o V2). */
const MAX_BYTES_PLANTILLA = 10 * 1024 * 1024;
const MAX_FILAS_PLANTILLA = 10_000;

export async function leerPlantilla(archivo: File): Promise<FilaPlantilla[]> {
  if (archivo.size > MAX_BYTES_PLANTILLA) throw new ErrorExcel('La plantilla supera 10 MB. Divida la carga en varios archivos.');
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
  const nombres = [...columnas.values()].map(sinTildes);
  const faltantes = [
    ['codigo del item', 'Codigo del item'],
    ['cantidad', 'Cantidad'],
  ]
    .filter(([clave]) => !nombres.includes(clave))
    .map(([, etiqueta]) => etiqueta);
  if (faltantes.length > 0) throw new ErrorExcel(`La plantilla no tiene las columnas obligatorias: ${faltantes.join(', ')}.`);

  const filas: FilaPlantilla[] = [];
  if (hoja.rowCount > MAX_FILAS_PLANTILLA + 1) {
    throw new ErrorExcel(`La plantilla tiene más de ${MAX_FILAS_PLANTILLA} filas (o filas con formato vacías al final). Elimínelas o divida la carga.`);
  }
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

function filaEtiquetaValor(hoja: ExcelJS.Worksheet, fila: number, etiqueta: string, valor: string | number): void {
  hoja.mergeCells(fila, 2, fila, 3);
  hoja.mergeCells(fila, 4, fila, 5);
  const e = hoja.getCell(fila, 2);
  e.value = etiqueta;
  e.font = { bold: true };
  const v = hoja.getCell(fila, 4);
  v.value = valor;
  v.alignment = { horizontal: 'center', wrapText: true };
  v.border = BORDE;
  if (typeof valor === 'number' && /^Valor/.test(etiqueta)) v.numFmt = FORMATO_MONEDA;
}

const COLUMNAS_ITEMS = [
  'Grupo o Región', 'Subgrupo', 'Código del Catálogo', 'Ítem', 'Tipo Ítem', 'Unidad de Medida', 'Moneda del Ítem', 'TRM',
  'Cantidad', 'Valor unitario', 'Valor total', '% Participación', 'Valor de referencia APU Homologado',
  'Valor de referencia APU genéricos', "Valor de referencia 'Aplicativo de Bienes'", "Valor de referencia 'Otras fuentes internas'",
  'Valor de referencia Fuente Externa', 'Valor de referencia Consulta al mercado', 'Descripción',
] as const;
// Columnas de Excel (base 1; la columna A queda como margen, igual que el documento real).
const COL = { valorUnitario: 11, valorTotal: 12, participacion: 13, refInicio: 14, refFin: 19 } as const;

/** Documento final con la estructura del documento real (RESUMEN, Ítems y cantidades, Documentos Soporte). */
export async function descargarDocumento(estado: EstadoProceso, requeridor: string): Promise<void> {
  const doc = construirDocumento(estado.items, estado.aiu);
  const libro = new ExcelJS.Workbook();

  const resumen = libro.addWorksheet('RESUMEN');
  resumen.columns = [{ width: 3 }, { width: 22 }, { width: 22 }, { width: 24 }, { width: 24 }];
  resumen.mergeCells('B2:E2');
  resumen.getCell('B2').value = 'RESUMEN ÍTEMS Y CANTIDADES';
  resumen.getCell('B2').font = { bold: true, size: 14 };
  resumenDocumento(estado).forEach(([k, v], i) => filaEtiquetaValor(resumen, 4 + i, k, v));

  const hoja = libro.addWorksheet('Ítems y cantidades');
  hoja.mergeCells('B2:E2');
  hoja.getCell('B2').value = 'ÍTEMS Y CANTIDADES';
  hoja.getCell('B2').font = { bold: true, size: 14 };
  const meta: Array<[string, string, string, string]> = [
    ['Empresa del grupo EPM:', 'Empresas Públicas de Medellín E.S.P.', 'Solicitud de Contrato - CRW:', estado.datos.crw],
    ['Nombre del Requeridor:', requeridor, 'Fecha de diligenciamiento:', new Date().toLocaleDateString('es-CO')],
  ];
  meta.forEach(([a, b, c, d], i) => {
    const r = 4 + i;
    hoja.getCell(r, 2).value = a;
    hoja.getCell(r, 4).value = b;
    hoja.getCell(r, 7).value = c;
    hoja.getCell(r, 9).value = d;
    hoja.getCell(r, 2).font = { bold: true };
    hoja.getCell(r, 7).font = { bold: true };
  });

  const inicio = 7;
  const filaGrupo = hoja.getRow(inicio);
  filaGrupo.getCell(COL.refInicio).value = 'VALORES DE REFERENCIA';
  hoja.mergeCells(inicio, COL.refInicio, inicio, COL.refFin);
  encabezadoVerde(filaGrupo);
  const enc = hoja.getRow(inicio + 1);
  COLUMNAS_ITEMS.forEach((c, i) => (enc.getCell(i + 2).value = c));
  encabezadoVerde(enc);
  hoja.columns = [{ width: 3 }, ...COLUMNAS_ITEMS.map((c) => ({ width: c === 'Ítem' ? 46 : 16 }))];

  let r = inicio + 2;
  for (const f of doc.filas) {
    const fila = hoja.getRow(r++);
    if (f.tipo === 'ITEM' && f.item) {
      const i = f.item;
      const valores = [
        i.grupo, i.subgrupo, i.codigo, i.descripcion, i.clasificacion, i.unidadMedida, i.moneda, i.trm, i.cantidad,
        f.valorUnitario, f.valorTotal, f.participacion, i.valorApuHomologado, i.valorApuGenerico, i.valorAplicativoBienes,
        i.valorOtrasFuentesInternas, i.valorFuenteExterna, i.valorConsultaMercado, i.observaciones,
      ];
      valores.forEach((v, k) => (fila.getCell(k + 2).value = v));
      for (let c = COL.refInicio; c <= COL.refFin; c++) fila.getCell(c).numFmt = FORMATO_MONEDA;
      fila.getCell(COL.valorUnitario).numFmt = FORMATO_MONEDA;
      fila.getCell(COL.valorTotal).numFmt = FORMATO_MONEDA;
      fila.getCell(COL.participacion).numFmt = FORMATO_PCT;
    } else {
      fila.getCell(2).value = f.etiqueta;
      fila.getCell(COL.valorTotal).value = f.valorTotal;
      fila.getCell(COL.valorTotal).numFmt = FORMATO_MONEDA;
      fila.font = { bold: true };
      for (let c = 2; c <= COLUMNAS_ITEMS.length + 1; c++) {
        fila.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE_CLARO } };
      }
    }
  }
  r += 1;
  const total = hoja.getRow(r++);
  total.getCell(2).value = 'VALOR TOTAL DEL PROCESO';
  total.getCell(5).value = doc.totales.valorTotalProceso;
  total.getCell(5).numFmt = FORMATO_MONEDA;
  total.font = { bold: true };
  for (const b of doc.bloques.filter((x) => x.administracion > 0 || x.utilidad > 0)) {
    const lineas: ReadonlyArray<readonly [string, number | null, number]> = [
      ['Costo directo', null, b.costoDirecto],
      ['Administración', b.pctAdministracion, b.administracion],
      ['Utilidad', b.pctUtilidad, b.utilidad],
    ];
    for (const [nombre, pct, valor] of lineas) {
      const fila = hoja.getRow(r++);
      fila.getCell(2).value = `${nombre} ${b.etiqueta}`;
      fila.getCell(5).value = valor;
      fila.getCell(5).numFmt = FORMATO_MONEDA;
      if (pct !== null) {
        fila.getCell(6).value = pct;
        fila.getCell(6).numFmt = FORMATO_PCT;
      }
    }
  }
  r += 1;
  const reajuste = hoja.getRow(r);
  reajuste.getCell(2).value = 'Valor estimado de reajuste';
  reajuste.getCell(5).value = estado.reajuste;
  reajuste.getCell(5).numFmt = FORMATO_MONEDA;

  const soportes = libro.addWorksheet('Documentos Soporte');
  soportes.getCell('A1').value = 'Vincular acá, como objeto, los archivos soporte.';
  soportes.addRow([]);
  encabezadoVerde(soportes.addRow(['Documento', 'Tipo', 'Tamaño (bytes)']));
  soportes.columns = [{ width: 60 }, { width: 28 }, { width: 16 }];
  if (estado.documentoApu) soportes.addRow([nombreDocumentoApu(estado.datos.crw), 'PDF APU (generado por GenIA)', null]);
  estado.adjuntos.forEach((a) => soportes.addRow([a.nombre, a.categoria, a.tamano]));

  descargar(await libro.xlsx.writeBuffer(), nombreDocumento(estado.datos.crw));
}

/** «Descargar Índice APU»: APU disponibles para los ítems del listado. */
export async function descargarIndiceApu(estado: EstadoProceso, apusDe: (codigo: number) => readonly Apu[]): Promise<void> {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Índice APU');
  encabezadoVerde(hoja.addRow(['Código catálogo', 'Ítem', 'Código APU (GIP)', 'Tipo', 'Planta', 'Valor unitario', 'Fecha', 'Seleccionado']));
  hoja.columns = [16, 46, 30, 14, 16, 18, 14, 14].map((width) => ({ width }));
  for (const i of estado.items.filter((x) => x.clasificacion !== 'BIN')) {
    for (const a of apusDe(i.codigo)) {
      const fila = hoja.addRow([
        i.codigo, i.descripcion, a.id, a.tipo === 'HOMOLOGADO' ? 'Homologado' : 'Genérico', a.planta ?? '', a.valor, a.fecha ?? '',
        a.id === i.apuSeleccionadoId ? 'Sí' : 'No',
      ]);
      fila.getCell(6).numFmt = FORMATO_MONEDA;
    }
  }
  descargar(await libro.xlsx.writeBuffer(), `Indice_APU_${estado.datos.crw}.xlsx`);
}

/** Reporte de la carga masiva: una fila por registro rechazado, con su número de fila en el Excel original. */
export async function descargarReporteErrores(resultado: ResultadoCarga, crw: string): Promise<void> {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Errores de carga');
  encabezadoVerde(hoja.addRow(['Fila del archivo', 'Código del ítem', 'Tipo de error', 'Detalle']));
  hoja.columns = [16, 18, 22, 100].map((width) => ({ width }));
  for (const e of resultado.errores) hoja.addRow([e.fila, e.codigo, e.tipo === 'GIP' ? 'Código GIP no encontrado' : 'Validación', e.mensaje]);
  descargar(await libro.xlsx.writeBuffer(), `Errores_carga_masiva_${crw}.xlsx`);
}
