/** Validaciones de ítem, de continuidad al paso 2 y de finalización. Ver docs/SPEC.md §6.2, §6.4 y §10. */
import { validarAiu } from './aiu';
import { calcularPareto, normalizarSubgrupo, precioReferenteUnitario } from './calculos';
import type { Apu, DatosProceso, EstadoProceso, FuentePrecio, Item } from './types';
import { ETIQUETA_FUENTE } from './types';

export const MAX_ADJUNTOS_BYTES = 15 * 1024 * 1024;

export const MAX_GRUPO = 256;
export const MAX_SUBGRUPO = 100;

export type Metodologia = 'A' | 'B' | 'C' | 'D';

/** Tabla de reglas de la HU #1060517. */
export function determinarMetodologia(datos: DatosProceso): Metodologia {
  if (!datos.categoriaAplicaApu) return 'A';
  if (datos.tipoSolicitud === 'RENOVACION') return 'D';
  return datos.tractoSucesivo ? 'C' : 'B';
}

/** Campo del formulario al que se asocia un error (para mostrarlo junto al control). */
export type CampoItem =
  | 'grupo'
  | 'subgrupo'
  | 'cantidad'
  | 'moneda'
  | 'trm'
  | 'apu'
  | 'valorAplicativoBienes'
  | 'valorOtrasFuentesInternas'
  | 'valorFuenteExterna'
  | 'valorConsultaMercado'
  | 'fuentePrecio'
  | 'observaciones';

export interface ErrorItem {
  readonly campo: CampoItem;
  readonly mensaje: string;
}

type CampoValor = 'valorApuHomologado' | 'valorApuGenerico' | 'valorAplicativoBienes' | 'valorOtrasFuentesInternas' | 'valorFuenteExterna' | 'valorConsultaMercado' | 'valorOtro';

const CAMPOS_NUMERICOS: ReadonlyArray<[CampoValor, string, CampoItem]> = [
  ['valorApuHomologado', 'Valor APU homologado', 'apu'],
  ['valorApuGenerico', 'Valor APU genérico', 'apu'],
  ['valorAplicativoBienes', 'Valor aplicativo de bienes', 'valorAplicativoBienes'],
  ['valorOtrasFuentesInternas', 'Valor otras fuentes internas', 'valorOtrasFuentesInternas'],
  ['valorFuenteExterna', 'Valor fuente externa', 'valorFuenteExterna'],
  ['valorConsultaMercado', 'Valor consulta al mercado', 'valorConsultaMercado'],
  ['valorOtro', 'Otro valor', 'fuentePrecio'],
];

/** Columna del formulario que alimenta cada fuente de precio. */
const CAMPO_DE_FUENTE: Readonly<Record<FuentePrecio, CampoItem>> = {
  APU_HOMOLOGADO: 'apu',
  APU_GENERICO: 'apu',
  APLICATIVO_BIENES: 'valorAplicativoBienes',
  OTRAS_FUENTES_INTERNAS: 'valorOtrasFuentesInternas',
  FUENTE_EXTERNA: 'valorFuenteExterna',
  CONSULTA_MERCADO: 'valorConsultaMercado',
  OTRO: 'fuentePrecio',
};

/** Reglas de un ítem individual (modal Agregar/Editar y carga masiva). */
export const MSG_PRIORIDAD_HOMOLOGADO =
  'Existen APU homologados disponibles para este ítem. Por prioridad metodológica no puede usar APU genérico; debe seleccionar un APU homologado.';
export const MSG_SER_SIN_APLICATIVO = 'Los ítems de obra/servicio no deben registrar valor en el campo Aplicativo bienes';
export const MSG_OBSERVACIONES_OBLIGATORIAS = 'Diligencie las observaciones: describa las fuentes de los valores de referencia y las consideraciones relevantes';
export const MSG_JUSTIFICACION_BIN = 'Para ítems BIN con fuente distinta a Aplicativo de bienes, justifique en Observaciones';
export const MAX_DECIMALES = 2;

export const tieneMasDecimales = (valor: number, decimales: number): boolean => {
  const escalado = valor * 10 ** decimales;
  return Math.abs(escalado - Math.round(escalado)) > 1e-6;
};

export interface OpcionesValidacionItem {
  /** APU disponibles del artículo (para la prioridad del homologado y la selección obligatoria). */
  readonly apus?: readonly Apu[];
  /**
   * Reglas adicionales del modal Agregar/Editar ítem: observaciones obligatorias y, si la metodología
   * exige APU (B, C o D), selección de APU para ítems de obra/servicio con APU disponibles.
   */
  readonly manual?: { readonly metodologia: Metodologia };
}

/** Reglas de un ítem individual. `apus` = APU disponibles del artículo (para la prioridad del homologado). */
export function validarItem(item: Item, existentes: readonly Item[], apus: readonly Apu[] = []): readonly string[] {
  return validarItemDetallado(item, existentes, { apus }).map((e) => e.mensaje);
}

/** Igual que `validarItem`, pero cada error indica el campo del formulario al que corresponde. */
export function validarItemDetallado(item: Item, existentes: readonly Item[], opciones: OpcionesValidacionItem = {}): readonly ErrorItem[] {
  const apus = opciones.apus ?? [];
  const errores: ErrorItem[] = [];
  const agregar = (campo: CampoItem, mensaje: string) => errores.push({ campo, mensaje });
  const grupo = item.grupo.trim();
  const subgrupo = item.subgrupo.trim();

  if (grupo.length > MAX_GRUPO) agregar('grupo', 'El grupo o zona supera 256 caracteres');
  if (subgrupo !== '' && grupo === '') agregar('subgrupo', 'Para asignar un subgrupo, primero seleccione el Grupo o zona.');
  if (subgrupo.length > MAX_SUBGRUPO) agregar('subgrupo', 'El subgrupo supera 100 caracteres');
  if (!(Number.isFinite(item.cantidad) && item.cantidad > 0)) agregar('cantidad', 'La cantidad debe ser mayor que cero');
  if (!/^[A-Za-z]{3}$/.test(item.moneda)) agregar('moneda', 'La moneda debe tener 3 caracteres');
  if (!(Number.isFinite(item.trm) && item.trm > 0)) agregar('trm', 'La TRM debe ser mayor que cero');
  else if (tieneMasDecimales(item.trm, MAX_DECIMALES)) agregar('trm', `La TRM admite máximo ${MAX_DECIMALES} decimales`);

  for (const [campo, etiqueta, control] of CAMPOS_NUMERICOS) {
    const valor = item[campo];
    if (typeof valor !== 'number') continue;
    if (!Number.isFinite(valor) || valor < 0) agregar(control, `El campo ${etiqueta} debe ser un número mayor o igual a cero`);
    else if (tieneMasDecimales(valor, MAX_DECIMALES)) agregar(control, `El campo ${etiqueta} admite máximo ${MAX_DECIMALES} decimales`);
  }

  errores.push(...validarPrecio(item, opciones.manual !== undefined));

  if (item.clasificacion !== 'BIN' && (item.valorAplicativoBienes !== null || item.fuentePrecio === 'APLICATIVO_BIENES')) {
    agregar('valorAplicativoBienes', MSG_SER_SIN_APLICATIVO);
  }
  const seleccionado = apus.find((a) => a.id === item.apuSeleccionadoId);
  if (seleccionado?.tipo === 'GENERICO' && apus.some((a) => a.tipo === 'HOMOLOGADO')) {
    agregar('apu', MSG_PRIORIDAD_HOMOLOGADO);
  }
  const metodologia = opciones.manual?.metodologia;
  if (metodologia !== undefined && metodologia !== 'A' && item.clasificacion !== 'BIN' && apus.length > 0 && seleccionado === undefined) {
    agregar('apu', `Seleccione el APU del ítem: la metodología tipo ${metodologia} exige APU para los ítems de obra o servicio que lo tienen disponible`);
  }

  const duplicado = existentes.some(
    (e) => e.id !== item.id && e.codigo === item.codigo && e.grupo.trim() === grupo,
  );
  if (duplicado) agregar('grupo', `El ítem ${item.codigo} ya existe en el grupo ${grupo}`);

  return errores;
}

function validarPrecio(item: Item, manual: boolean): readonly ErrorItem[] {
  const errores: ErrorItem[] = [];
  const esBin = item.clasificacion === 'BIN';
  const sinObservaciones = item.observaciones.trim() === '';

  if (esBin && item.valorAplicativoBienes === null) {
    errores.push({ campo: 'valorAplicativoBienes', mensaje: 'El valor aplicativo de bienes es obligatorio para ítems BIN (admite cero)' });
  }
  // La justificación BIN es el caso específico; en el modal, cualquier ítem exige observaciones.
  const fuenteDistintaAplicativo = item.fuentePrecio !== null && item.fuentePrecio !== 'APLICATIVO_BIENES';
  if (esBin && fuenteDistintaAplicativo && sinObservaciones) {
    errores.push({ campo: 'observaciones', mensaje: MSG_JUSTIFICACION_BIN });
  } else if (manual && sinObservaciones) {
    errores.push({ campo: 'observaciones', mensaje: MSG_OBSERVACIONES_OBLIGATORIAS });
  }
  if (item.fuentePrecio === null) {
    errores.push({ campo: 'fuentePrecio', mensaje: 'Seleccione el precio referente unitario' });
    return errores;
  }
  if (esBin && (item.fuentePrecio === 'APU_HOMOLOGADO' || item.fuentePrecio === 'APU_GENERICO')) {
    errores.push({ campo: 'fuentePrecio', mensaje: 'Los ítems BIN no admiten APU como precio referente' });
    return errores;
  }

  const precio = precioReferenteUnitario(item);
  const admiteCero = esBin && item.fuentePrecio === 'APLICATIVO_BIENES';
  const valido = precio !== null && (admiteCero ? precio >= 0 : precio > 0);
  if (!valido) {
    errores.push({
      campo: CAMPO_DE_FUENTE[item.fuentePrecio],
      mensaje: `La columna ${ETIQUETA_FUENTE[item.fuentePrecio]} debe tener un valor para la fuente seleccionada`,
    });
  }
  return errores;
}

export interface ResultadoSubgrupo {
  readonly grupos: readonly string[];
  readonly mensaje: string;
}

/** Regla «todos o ninguno» por Grupo o zona (#1094478). */
export function validarSubgrupos(items: readonly Item[]): ResultadoSubgrupo | null {
  const porGrupo = new Map<string, Item[]>();
  for (const item of items) {
    const grupo = item.grupo.trim();
    if (grupo === '') continue;
    porGrupo.set(grupo, [...(porGrupo.get(grupo) ?? []), item]);
  }

  const grupos: string[] = [];
  const codigos: number[] = [];
  for (const [grupo, lista] of porGrupo) {
    const conSubgrupo = lista.filter((i) => normalizarSubgrupo(i.subgrupo) !== '');
    if (conSubgrupo.length > 0 && conSubgrupo.length < lista.length) {
      grupos.push(grupo);
      codigos.push(...lista.filter((i) => normalizarSubgrupo(i.subgrupo) === '').map((i) => i.codigo));
    }
  }
  if (grupos.length === 0) return null;
  return {
    grupos,
    mensaje: `En los grupos ${grupos.join(', ')} todos los ítems deben tener subgrupo o ninguno debe tenerlo. Revise los ítems: ${codigos.join(', ')}.`,
  };
}

export type CodigoValidacion =
  | 'SIN_ITEMS'
  | 'SUBGRUPO'
  | 'BIN'
  | 'BIN_APLICATIVO'
  | 'A'
  | 'B'
  | 'SELECCION_APU'
  | 'C_PARETO'
  | 'C_NO_PARETO'
  | 'D_VALOR_APU'
  | 'D_HISTORICO';

export interface ReferenciaItem {
  readonly codigo: number;
  readonly grupo: string;
}

/** Pestaña del modal: «Validaciones de presupuesto» o «Validaciones de ítems». */
export type AmbitoValidacion = 'PRESUPUESTO' | 'ITEMS';

const ambitoDe = (codigo: CodigoValidacion): AmbitoValidacion =>
  codigo === 'BIN' || codigo === 'BIN_APLICATIVO' ? 'ITEMS' : 'PRESUPUESTO';

export interface ResultadoValidacion {
  readonly codigo: CodigoValidacion;
  readonly ambito: AmbitoValidacion;
  readonly titulo: string;
  readonly cumple: boolean;
  readonly detalle: string;
  readonly items: readonly ReferenciaItem[];
}

export interface ResultadoContinuidad {
  readonly metodologia: Metodologia;
  readonly aprobado: boolean;
  readonly resultados: readonly ResultadoValidacion[];
}

export type BuscarApus = (codigo: number) => readonly Apu[];

const ref = (i: Item): ReferenciaItem => ({ codigo: i.codigo, grupo: i.grupo.trim() });

function resultado(
  codigo: CodigoValidacion,
  titulo: string,
  fallidos: readonly Item[],
  okDetalle: string,
  falloDetalle: (n: number) => string,
): ResultadoValidacion {
  const cumple = fallidos.length === 0;
  return {
    codigo,
    ambito: ambitoDe(codigo),
    titulo,
    cumple,
    detalle: cumple ? okDetalle : falloDetalle(fallidos.length),
    items: fallidos.map(ref),
  };
}

function apuSeleccionado(item: Item, apusDe: BuscarApus): Apu | null {
  if (item.apuSeleccionadoId === null) return null;
  return apusDe(item.codigo).find((a) => a.id === item.apuSeleccionadoId) ?? null;
}

/** Validaciones al pulsar «Continuar» en el paso 1 (#1060517, #1084527). */
export function validarContinuidad(
  items: readonly Item[],
  datos: DatosProceso,
  apusDe: BuscarApus,
): ResultadoContinuidad {
  const metodologia = determinarMetodologia(datos);
  if (items.length === 0) {
    const vacio: ResultadoValidacion = {
      codigo: 'SIN_ITEMS',
      ambito: 'PRESUPUESTO',
      titulo: 'Listado',
      cumple: false,
      detalle: 'Agregue al menos un ítem para continuar.',
      items: [],
    };
    return { metodologia, aprobado: false, resultados: [vacio] };
  }

  const subgrupo = validarSubgrupos(items);
  const resultados: ResultadoValidacion[] = [
    resultado(
      'A',
      'Valor Referencia',
      items.filter((i) => {
        const precio = precioReferenteUnitario(i);
        return precio === null || (i.clasificacion === 'BIN' ? precio < 0 : precio <= 0);
      }),
      "Todos los ítems tienen el campo 'Precio Referente Unitario' diligenciado.",
      (n) => `Hay ${n} ítem(s) sin 'Precio Referente Unitario' diligenciado:`,
    ),
    {
      codigo: 'SUBGRUPO',
      ambito: 'PRESUPUESTO',
      titulo: 'Subgrupo — Todos o Ninguno',
      cumple: subgrupo === null,
      detalle: subgrupo?.mensaje ?? 'Todos los grupos cumplen con la regla de subgrupos.',
      items: [],
    },
  ];
  const validacionesItems: ResultadoValidacion[] = [
    resultado(
      'BIN_APLICATIVO',
      'Aplicativo de bienes',
      items.filter((i) => i.clasificacion === 'BIN' && !((i.valorAplicativoBienes ?? -1) >= 0)),
      'Todos los ítems clasificados como BIEN tienen valor en el Aplicativo de bienes.',
      () => 'Todos los ítems clasificados como BIEN deben tener un valor en el Aplicativo de bienes mayor o igual a 0.',
    ),
    resultado(
      'BIN',
      'Justificación BIN',
      items.filter((i) => i.clasificacion === 'BIN' && i.fuentePrecio !== 'APLICATIVO_BIENES' && i.observaciones.trim() === ''),
      'Los ítems BIN con fuente distinta a Aplicativo de bienes tienen justificación en Observaciones.',
      (n) => `Hay ${n} ítem(s) BIN con fuente distinta a Aplicativo de bienes sin justificación en Observaciones:`,
    ),
  ];

  const apuItems = items.filter((i) => i.clasificacion !== 'BIN');
  const sinApuDisponible = (i: Item) => apusDe(i.codigo).length === 0;
  const seleccionPendiente = apuItems.filter((i) => !sinApuDisponible(i) && apuSeleccionado(i, apusDe) === null);
  const resultadoSeleccion = resultado(
    'SELECCION_APU',
    'Selección APU',
    seleccionPendiente,
    'Todos los ítems tienen el APU correcto seleccionado.',
    (n) => `Hay ${n} ítem(s) con APU disponibles sin seleccionar. Edita cada ítem (✏️) y selecciona el APU:`,
  );

  if (metodologia === 'B') {
    resultados.push(
      resultado(
        'B',
        'Todos con APU',
        apuItems.filter(sinApuDisponible),
        'Todos los ítems tienen APU Genérico u Homologado asignado.',
        (n) =>
          `Hay ${n} ítem(s) sin ningún APU disponible en la base de datos. Edita cada ítem (✏️) y crea un APU Genérico desde el botón (➕) junto al campo "APU genérico":`,
      ),
      resultadoSeleccion,
    );
  }

  if (metodologia === 'C') {
    const pareto = calcularPareto(items);
    resultados.push(
      resultado(
        'C_PARETO',
        'Pareto Homologado',
        apuItems.filter((i) => pareto.has(i.id) && apuSeleccionado(i, apusDe)?.tipo !== 'HOMOLOGADO'),
        'Todos los ítems del Pareto tienen APU Homologado.',
        (n) => `Hay ${n} ítem(s) que hace(n) parte del Pareto pero no tiene(n) APU Homologado seleccionado. Debe(n) ser Homologado(s) → Solicitar homologación al equipo GIP:`,
      ),
      resultado(
        'C_NO_PARETO',
        'No Pareto con APU',
        apuItems.filter((i) => !pareto.has(i.id) && sinApuDisponible(i)),
        'Los ítems fuera del Pareto tienen APU Genérico u Homologado asignado.',
        (n) =>
          `Hay ${n} ítem(s) que NO hace(n) parte del Pareto y no tiene(n) ningún APU disponible en la base de datos. Edita cada ítem (✏️) y crea un APU Genérico:`,
      ),
      resultadoSeleccion,
    );
  }

  if (metodologia === 'D') {
    resultados.push(
      resultado(
        'D_VALOR_APU',
        'Valor APU',
        apuItems.filter((i) => apuSeleccionado(i, apusDe) === null),
        'Todos los ítems tienen valor de APU.',
        (n) => `Hay ${n} ítem(s) sin APU seleccionado:`,
      ),
      resultado(
        'D_HISTORICO',
        'Histórico',
        apuItems.filter((i) => !((i.valorOtrasFuentesInternas ?? 0) > 0)),
        "Todos los ítems tienen 'Otras fuentes internas' (histórico) diligenciado.",
        (n) => `Hay ${n} ítem(s) sin 'Otras fuentes internas' (histórico) diligenciado:`,
      ),
    );
  }

  const todos = [...resultados, ...validacionesItems];
  return { metodologia, aprobado: todos.every((r) => r.cumple), resultados: todos };
}

/** Requisitos para «Guardar y enviar a revisión» (paso 5). Retorna los pendientes. */
export function validarFinalizacion(estado: EstadoProceso, apusDe: BuscarApus): readonly string[] {
  const pendientes: string[] = [];
  if (!validarContinuidad(estado.items, estado.datos, apusDe).aprobado) {
    pendientes.push('El paso 1 tiene validaciones pendientes');
  }
  if (estado.tipoAceptacion === null) pendientes.push('Seleccione el tipo de aceptación (paso 4)');

  pendientes.push(...validarAiu(estado));
  const categorias = new Set(estado.adjuntos.map((a) => a.categoria));
  if (estado.reajuste > 0 && !categorias.has('MEMORIA_REAJUSTE')) {
    pendientes.push('Cargue la memoria de cálculo del reajuste');
  }
  const peso = estado.adjuntos.reduce((s, a) => s + a.tamano, 0);
  if (peso > MAX_ADJUNTOS_BYTES) pendientes.push('El peso total de los archivos supera 15MB');
  return pendientes;
}
