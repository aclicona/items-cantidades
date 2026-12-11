/**
 * Contenido de las ayudas de primer uso. Cada indicación señala un elemento con `data-guia`;
 * las que no están en pantalla (p. ej. la tabla de A&U antes de responder «Sí») se omiten.
 */
export interface Indicacion {
  readonly objetivo: string;
  readonly titulo: string;
  readonly texto: string;
}

export type IdGuia = 'paso-1' | 'paso-2' | 'paso-3' | 'paso-4' | 'paso-5' | 'previsualizacion';

export const GUIAS: Readonly<Record<IdGuia, readonly Indicacion[]>> = {
  'paso-1': [
    {
      objetivo: 'editar',
      titulo: 'Volver a edición',
      texto: 'El módulo está en revisión o finalizado. «Editar» lo devuelve a «En edición» para ajustarlo; luego debe enviarlo de nuevo a revisión.',
    },
    {
      objetivo: 'estado',
      titulo: 'Estado y presupuesto',
      texto: 'Aquí ve el estado del documento y el presupuesto estimado (costo directo más administración y utilidad), que se recalcula con cada cambio. «Historial» muestra las revisiones y «Ayuda» repite esta guía.',
    },
    {
      objetivo: 'stepper',
      titulo: 'Los 5 pasos del módulo',
      texto: 'Avance con «Continuar». Puede volver a cualquier paso ya completado (marcado con ✓); los siguientes se habilitan al completar el actual.',
    },
    {
      objetivo: 'acciones',
      titulo: 'Agregue los ítems',
      texto: '«Agregar ítem» busca el código en el catálogo y carga descripción, clasificación y unidad. «Agregar TRM» fija la TRM de las monedas extranjeras.',
    },
    {
      objetivo: 'carga-masiva',
      titulo: 'O cárguelos de forma masiva',
      texto: '«Carga masiva» lo guía en tres pasos: descargar la plantilla, diligenciarla y arrastrarla. El resultado muestra cuántos ítems se cargaron y cada error con su fila; puede descargar el reporte de errores.',
    },
    {
      objetivo: 'grilla',
      titulo: 'Revise el listado',
      texto: 'Filtre por columna, ordene por % de participación y use «Solo Pareto». Las filas verdes son Pareto: si el proceso lo exige, requieren APU homologado.',
    },
    {
      objetivo: 'acciones-item',
      titulo: 'Estado del APU de cada ítem',
      texto: 'La insignia indica si el ítem tiene APU homologado, genérico, por seleccionar, sin APU o pendiente de homologación. El lápiz abre la edición para elegirlo.',
    },
    {
      objetivo: 'continuar',
      titulo: 'Valide y continúe',
      texto: 'Al continuar se validan el presupuesto y los ítems. Si todo se cumple pasa al paso 2; si no, verá qué corregir y podrá abrir cada ítem desde la ventana.',
    },
  ],
  'paso-2': [
    {
      objetivo: 'pregunta-aiu',
      titulo: '¿Administración y utilidad?',
      texto: 'Responda «Sí» si al menos un grupo tiene costos indirectos. Con «No», todo el proceso se presupuesta a todo costo.',
    },
    {
      objetivo: 'grupos-aiu',
      titulo: 'Un grupo a la vez',
      texto: 'Cada pestaña es un grupo del listado e indica si tiene «A&U» o va a «Todo costo».',
    },
    {
      objetivo: 'interruptor-grupo',
      titulo: 'A&U por grupo',
      texto: 'Marque «Sí» o «No» para el grupo: así unos grupos llevan administración y utilidad y otros no.',
    },
    {
      objetivo: 'tabla-aiu',
      titulo: 'Porcentajes por bloque',
      texto: 'En los grupos con «Sí», ingrese % de administración y % de utilidad por subgrupo y clasificación. Se aplican sobre el costo directo del bloque.',
    },
    {
      objetivo: 'memoria',
      titulo: 'Memoria de cálculo',
      texto: 'Si registra porcentajes, cargue la memoria de cálculo: es obligatoria para continuar.',
    },
    { objetivo: 'continuar', titulo: 'Continuar', texto: 'Guarda la información y pasa al valor de reajuste.' },
  ],
  'paso-3': [
    {
      objetivo: 'reajuste',
      titulo: 'Valor de reajuste',
      texto: 'Si los precios se reajustarán durante el contrato, ingrese el valor adicional proyectado. Déjelo vacío si no aplica.',
    },
    {
      objetivo: 'memoria',
      titulo: 'Memoria del reajuste',
      texto: 'Con un valor mayor que cero, la memoria de cálculo del reajuste es obligatoria.',
    },
    { objetivo: 'continuar', titulo: 'Continuar', texto: 'Guarda la información y pasa al tipo de aceptación.' },
  ],
  'paso-4': [
    {
      objetivo: 'aceptacion',
      titulo: 'Tipo de aceptación',
      texto: 'Elija cómo se aceptarán los ítems durante la ejecución: por ítem, por grupo o zona, o todos a la vez.',
    },
    { objetivo: 'continuar', titulo: 'Continuar', texto: 'Guarda la selección y pasa a los documentos soporte.' },
  ],
  'paso-5': [
    {
      objetivo: 'zona-soportes',
      titulo: 'Documentos soporte',
      texto: 'Arrastre o cargue memorias de APU, soportes del aplicativo de bienes o cotizaciones. El total no puede superar 15 MB.',
    },
    {
      objetivo: 'archivos',
      titulo: 'Archivos del proceso',
      texto: 'Aquí están los documentos que genera GenIA (el Excel y, si hay APU seleccionados, el PDF de APU creado automáticamente al llegar a este paso) y todos los archivos cargados en los pasos.',
    },
    { objetivo: 'previsualizar', titulo: 'Previsualizar', texto: 'Revise el documento final sin descargarlo: resumen, ítems y documentos soporte.' },
    {
      objetivo: 'finalizar',
      titulo: 'Guardar y finalizar',
      texto: 'Envía el módulo a revisión. Si falta algo, se indica qué completar.',
    },
  ],
  previsualizacion: [
    { objetivo: 'pestanas-documento', titulo: 'Hojas del documento', texto: 'Cambie entre el resumen, el detalle de ítems con subtotales y los documentos soporte.' },
    { objetivo: 'volver-documento', titulo: 'Volver', texto: 'Regrese al paso 5 para finalizar o descargue el documento en Excel.' },
  ],
};

export const GUIA_POR_PASO: readonly IdGuia[] = ['paso-1', 'paso-2', 'paso-3', 'paso-4', 'paso-5'];
