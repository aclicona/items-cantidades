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
      objetivo: 'estado',
      titulo: 'Estado y presupuesto',
      texto: 'Aquí ve el estado del documento y el presupuesto estimado, que se recalcula con cada ítem. «Historial» muestra las revisiones y «Ayuda» repite esta guía.',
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
      texto: 'Descargue la plantilla, diligénciela y cárguela. Los ítems se anexan en el orden del archivo y el resumen indica cada error con su número de fila.',
    },
    {
      objetivo: 'grilla',
      titulo: 'Revise el listado',
      texto: 'Filtre por columna, ordene por % de participación y use «Solo Pareto». Las filas verdes son Pareto: si el proceso lo exige, requieren APU homologado.',
    },
    {
      objetivo: 'acciones-item',
      titulo: 'Estado del APU de cada ítem',
      texto: 'La insignia indica si el ítem tiene APU homologado, genérico, por seleccionar o sin APU. El lápiz abre la edición para elegirlo.',
    },
    {
      objetivo: 'continuar',
      titulo: 'Valide y continúe',
      texto: 'Al continuar se ejecutan las validaciones de presupuesto e ítems. Si algo no se cumple, verá qué ítems corregir.',
    },
  ],
  'paso-2': [
    {
      objetivo: 'pregunta-aiu',
      titulo: '¿Administración y utilidad?',
      texto: 'Responda «Sí» si los ítems tienen costos indirectos. Con «No», el valor del proceso es el costo directo.',
    },
    {
      objetivo: 'tabla-aiu',
      titulo: 'Porcentajes por bloque',
      texto: 'Ingrese % de administración y % de utilidad para cada grupo, subgrupo y clasificación. Se aplican sobre el costo directo del bloque.',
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
      texto: 'Aquí están el documento que genera GenIA (descárguelo con la flecha) y todos los archivos cargados en los pasos.',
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
