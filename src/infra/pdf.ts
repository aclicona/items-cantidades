/**
 * PDF de APU con jsPDF (se carga bajo demanda). Dibuja la estructura de `construirDocumentoApu`:
 * portada con datos del proceso, índice de APU, ítems pendientes de selección y una ficha por APU.
 */
import { jsPDF } from 'jspdf';
import { autoTable, type RowInput } from 'jspdf-autotable';
import { ETIQUETA_CAPITULO, construirDocumentoApu, nombreDocumentoApu, type DocumentoApu, type SeccionApu } from '../domain/documentoApu';
import { descargarBlob } from './descarga';
import type { BuscarApus } from '../domain/validaciones';
import type { EstadoProceso } from '../domain/types';

const VERDE: [number, number, number] = [0, 121, 52];
const VERDE_CLARO: [number, number, number] = [232, 243, 236];
const GRIS: [number, number, number] = [107, 107, 107];
const MARGEN = 14;
const ALTO_CABECERA = 22;
const ESPACIO_MINIMO_FICHA = 90;
/** Franja inferior reservada al pie de página. */
const ALTO_PIE = 16;

/** Devuelve `y` si caben `necesario` mm antes del pie; si no, agrega una página y devuelve el inicio. */
function conEspacio(doc: jsPDF, y: number, necesario: number): number {
  if (y + necesario <= doc.internal.pageSize.getHeight() - ALTO_PIE) return y;
  doc.addPage();
  return ALTO_CABECERA;
}

const MONEDA = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NUMERO = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
const moneda = (v: number) => MONEDA.format(v);
const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
const grupoSubgrupo = (grupo: string, subgrupo: string) => [grupo || '(sin grupo)', subgrupo].filter((x) => x !== '').join(' / ');
const tipoApu = (s: SeccionApu) => (s.apu.tipo === 'HOMOLOGADO' ? 'Homologado' : 'Genérico');

/** Posición vertical al terminar el último bloque dibujado. */
class Cursor {
  private y = ALTO_CABECERA;

  constructor(private readonly doc: jsPDF) {}

  get actual(): number {
    return this.y;
  }

  /** Toma la posición final de la última tabla de autoTable. */
  trasTabla(): number {
    this.y = (this.doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? this.y;
    return this.y;
  }

  mover(y: number): void {
    this.y = y;
  }
}

function cabeceraYPie(doc: jsPDF, crw: string): void {
  const paginas = doc.getNumberOfPages();
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setFillColor(...VERDE);
    doc.rect(0, 0, ancho, 12, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('GenIA  |  epm', MARGEN, 8);
    doc.setFont('helvetica', 'normal');
    doc.text(`Análisis de precios unitarios - ${crw}`, ancho - MARGEN, 8, { align: 'right' });
    doc.setTextColor(...GRIS);
    doc.setFontSize(8);
    doc.text('Documento generado automáticamente por GenIA al llegar al paso 5 (simulación del piloto).', MARGEN, alto - 8);
    doc.text(`Página ${p} de ${paginas}`, ancho - MARGEN, alto - 8, { align: 'right' });
  }
}

function titulo(doc: jsPDF, texto: string, y: number): number {
  doc.setTextColor(...VERDE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(texto, MARGEN, y);
  return y + 3;
}

function portada(doc: jsPDF, cursor: Cursor, d: DocumentoApu, requeridor: string, generadoEn: string): void {
  doc.setTextColor(30, 30, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('ANÁLISIS DE PRECIOS UNITARIOS (APU)', MARGEN, ALTO_CABECERA);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...GRIS);
  doc.text('Módulo Ítems y cantidades (presupuestación)', MARGEN, ALTO_CABECERA + 6);
  autoTable(doc, {
    startY: ALTO_CABECERA + 10,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2 },
    columnStyles: { 0: { fontStyle: 'bold', fillColor: VERDE_CLARO, cellWidth: 58 } },
    body: [
      ['Solicitud de contrato - CRW', d.crw],
      ['Objeto', d.objeto],
      ['Nombre del requeridor', requeridor],
      ['Fecha de generación', fechaHora(generadoEn)],
      ['Metodología de validación', `Tipo ${d.metodologia}`],
      ['APU incluidos', String(d.secciones.length)],
      ['Valor total según APU', moneda(d.valorTotal)],
    ],
  });
  cursor.trasTabla();
}

function indice(doc: jsPDF, cursor: Cursor, d: DocumentoApu): void {
  autoTable(doc, {
    startY: titulo(doc, '1. Índice de APU seleccionados', cursor.actual + 10),
    theme: 'striped',
    headStyles: { fillColor: VERDE, fontSize: 8 },
    styles: { fontSize: 7.5, cellPadding: 1.5 },
    columnStyles: { 0: { halign: 'center', cellWidth: 8 }, 5: { halign: 'right' }, 8: { halign: 'right' }, 9: { halign: 'center' } },
    head: [['N°', 'Código', 'Ítem', 'Und.', 'Grupo / Subgrupo', 'Cant.', 'Tipo APU', 'Código GIP', 'Valor unitario', 'Pareto']],
    body: d.secciones.map((s): RowInput => [
      s.numero,
      s.item.codigo,
      s.item.descripcion,
      s.item.unidadMedida,
      grupoSubgrupo(s.item.grupo, s.item.subgrupo),
      NUMERO.format(s.item.cantidad),
      tipoApu(s),
      s.apu.id,
      moneda(s.valorUnitario),
      s.pareto ? 'Sí' : 'No',
    ]),
  });
  cursor.trasTabla();
}

function notas(doc: jsPDF, cursor: Cursor, d: DocumentoApu): void {
  const textos: string[] = [];
  if (d.sinSeleccion.length > 0) {
    textos.push(`Ítems de obra o servicio con APU disponible sin APU seleccionado (no incluidos): ${d.sinSeleccion.map((i) => i.codigo).join(', ')}.`);
  }
  if (d.itemsBin > 0) textos.push(`Ítems tipo BIN (no aplica APU): ${d.itemsBin}.`);
  doc.setTextColor(...GRIS);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2;
  let y = cursor.actual + 6;
  for (const texto of textos) {
    const lineas = doc.splitTextToSize(texto, ancho) as string[];
    y = conEspacio(doc, y, lineas.length * 4);
    doc.text(lineas, MARGEN, y);
    y += lineas.length * 4 + 1;
  }
  cursor.mover(y);
}

function ficha(doc: jsPDF, cursor: Cursor, s: SeccionApu, total: number): void {
  let y = cursor.actual + 8;
  if (y > doc.internal.pageSize.getHeight() - ESPACIO_MINIMO_FICHA) {
    doc.addPage();
    y = ALTO_CABECERA;
  }
  if (s.numero === 1) y = titulo(doc, '2. Fichas de APU', y) + 6;
  autoTable(doc, {
    startY: titulo(doc, `APU ${s.numero} de ${total} - ${s.apu.id}`, y),
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 1.5 },
    columnStyles: { 0: { fontStyle: 'bold', fillColor: VERDE_CLARO, cellWidth: 34 }, 2: { fontStyle: 'bold', fillColor: VERDE_CLARO, cellWidth: 30 } },
    body: [
      ['Ítem', `${s.item.codigo} - ${s.item.descripcion}`, 'Unidad', s.item.unidadMedida],
      ['Tipo de APU', tipoApu(s), 'Planta', s.apu.planta ?? '-'],
      ['Grupo / Subgrupo', grupoSubgrupo(s.item.grupo, s.item.subgrupo), 'Fecha APU', s.apu.fecha ?? '-'],
    ],
  });
  autoTable(doc, {
    startY: cursor.trasTabla() + 2,
    theme: 'striped',
    headStyles: { fillColor: VERDE, fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 1.5 },
    columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
    head: [['Capítulo', 'Descripción', 'Unidad', 'Cantidad', 'Valor unitario', 'Valor parcial']],
    body: s.insumos.map((i): RowInput => [ETIQUETA_CAPITULO[i.capitulo], i.descripcion, i.unidad, NUMERO.format(i.cantidad), moneda(i.valorUnitario), moneda(i.valorParcial)]),
    foot: [
      [{ content: 'COSTO DIRECTO UNITARIO DEL APU', colSpan: 5 }, moneda(s.valorUnitario)],
      [{ content: `VALOR TOTAL (${NUMERO.format(s.item.cantidad)} ${s.item.unidadMedida} x valor unitario)`, colSpan: 5 }, moneda(s.valorTotal)],
    ],
    footStyles: { fillColor: VERDE_CLARO, textColor: [30, 30, 30], halign: 'right', fontSize: 8 },
  });
  cursor.trasTabla();
}

/** Construye el PDF en memoria (sin descargarlo). */
export function generarPdfApu(estado: EstadoProceso, apusDe: BuscarApus, requeridor: string, generadoEn: string): jsPDF {
  const d = construirDocumentoApu(estado, apusDe);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const cursor = new Cursor(doc);
  doc.setProperties({ title: d.nombre, subject: 'Análisis de precios unitarios', creator: 'GenIA (piloto)' });
  portada(doc, cursor, d, requeridor, generadoEn);
  indice(doc, cursor, d);
  notas(doc, cursor, d);
  d.secciones.forEach((s) => ficha(doc, cursor, s, d.secciones.length));
  doc.setTextColor(...GRIS);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('Desglose por capítulos simulado para el piloto: distribuye el valor del APU con pesos fijos.', MARGEN, conEspacio(doc, cursor.actual + 6, 4));
  cabeceraYPie(doc, d.crw);
  return doc;
}

export async function descargarPdfApu(estado: EstadoProceso, apusDe: BuscarApus, requeridor: string, generadoEn: string): Promise<void> {
  const doc = generarPdfApu(estado, apusDe, requeridor, generadoEn);
  descargarBlob(doc.output('blob'), nombreDocumentoApu(estado.datos.crw));
}
