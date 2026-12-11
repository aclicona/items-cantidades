/** Validaciones de ítem, de continuidad al paso 2 y de finalización. Ver docs/SPEC.md §6.2, §6.4 y §10. */
import { validarAiu } from './aiu';
import { calcularPareto, normalizarSubgrupo, precioReferenteUnitario } from './calculos';
import { fuenteDeApu, fuentesPermitidas } from './fuentes';
import { codigosPendientes } from './homologacion';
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
export const MSG_FUENTE_SOLO_APU =
  'En este proceso, el precio referente de los ítems de obra o servicio debe ser el valor de su APU (homologado o genérico)';
export const MSG_FUENTE_RENOVACION =
  'En una renovación, el precio referente de los ítems de obra o servicio debe ser el valor de su APU u «Otras fuentes internas»';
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
    agregar('apu', 'Seleccione el APU del ítem: en este proceso los ítems de obra o servicio con APU disponible deben tener uno seleccionado');
  }
  const fuente = item.fuentePrecio;
  if (metodologia !== undefined && metodologia !== 'A' && item.clasificacion !== 'BIN' && fuente !== null && fuente !== 'APLICATIVO_BIENES') {
    if (!fuentesPermitidas(item.clasificacion, metodologia, apus.length > 0).includes(fuente)) {
      agregar('fuentePrecio', metodologia === 'D' ? MSG_FUENTE_RENOVACION : MSG_FUENTE_SOLO_APU);
    }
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
  | 'PRECIO_APU'
  | 'C_PARETO'
  | 'C_PARETO_PENDIENTE'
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

/** Texto de cada validación en lenguaje del usuario: qué falla y qué hacer (sin jerga de metodología). */
interface Texto {
  readonly titulo: string;
  readonly ok: string;
  readonly accion: string;
}

const CREAR_APU = 'Edite cada ítem y cree un APU genérico con el botón ➕ junto a «APU genérico».';

const TEXTOS: Readonly<Record<Exclude<CodigoValidacion, 'SIN_ITEMS' | 'SUBGRUPO'>, Texto>> = {
  A: {
    titulo: 'Ítems sin precio referente unitario',
    ok: 'Todos los ítems tienen precio referente unitario.',
    accion: 'Edite cada ítem y seleccione la fuente del precio referente unitario.',
  },
  B: { titulo: 'Ítems de obra o servicio sin APU', ok: 'Todos los ítems de obra o servicio tienen APU.', accion: CREAR_APU },
  SELECCION_APU: {
    titulo: 'APU sin seleccionar o mal seleccionado',
    ok: 'Todos los ítems tienen el APU correcto seleccionado.',
    accion: 'Edite cada ítem y seleccione su APU. Si hay uno homologado disponible, debe elegir ese.',
  },
  PRECIO_APU: {
    titulo: 'Precio referente distinto del valor del APU',
    ok: 'Los ítems de obra o servicio usan el valor de su APU como precio referente.',
    accion:
      'En este proceso, el precio referente de obra o servicio debe ser el valor del APU seleccionado. Edite cada ítem y elija «Valor APU homologado» o «Valor APU genéricos», según su APU.',
  },
  C_PARETO_PENDIENTE: {
    titulo: 'Ítems en espera de homologación',
    ok: 'No hay solicitudes de homologación pendientes.',
    accion: 'Se solicitó la homologación de su APU. En espera de respuesta del equipo GIP: puede seguir editando, pero no avanzar hasta que se homologue.',
  },
  C_PARETO: {
    titulo: 'Ítems del Pareto sin APU homologado',
    ok: 'Todos los ítems del Pareto tienen APU homologado.',
    accion: 'En un proceso de tracto sucesivo, los ítems del Pareto requieren APU homologado: solicite la homologación al equipo GIP.',
  },
  C_NO_PARETO: { titulo: 'Ítems fuera del Pareto sin APU', ok: 'Los ítems fuera del Pareto tienen APU genérico u homologado.', accion: CREAR_APU },
  D_VALOR_APU: { titulo: 'Ítems de obra o servicio sin APU', ok: 'Todos los ítems de obra o servicio tienen APU.', accion: CREAR_APU },
  D_HISTORICO: {
    titulo: 'Precio referente distinto de «Otras fuentes internas»',
    ok: 'Todos los ítems de obra o servicio usan «Otras fuentes internas» como precio referente.',
    accion: 'En una renovación, el precio referente de obra o servicio debe ser «Otras fuentes internas» (valor del contrato anterior). Edite cada ítem y selecciónela.',
  },
  BIN_APLICATIVO: {
    titulo: 'Bienes sin valor en el aplicativo de bienes',
    ok: 'Todos los bienes tienen valor en el aplicativo de bienes.',
    accion: 'Edite cada bien y registre el valor del aplicativo de bienes (admite cero).',
  },
  BIN: {
    titulo: 'Bienes sin justificación del precio',
    ok: 'Los bienes con otra fuente de precio están justificados.',
    accion: 'Si la fuente del precio no es el aplicativo de bienes, justifíquela en Observaciones.',
  },
};

function resultado(codigo: keyof typeof TEXTOS, fallidos: readonly Item[]): ResultadoValidacion {
  const texto = TEXTOS[codigo];
  const cumple = fallidos.length === 0;
  return { codigo, ambito: ambitoDe(codigo), titulo: texto.titulo, cumple, detalle: cumple ? texto.ok : texto.accion, items: fallidos.map(ref) };
}

function apuSeleccionado(item: Item, apusDe: BuscarApus): Apu | null {
  if (item.apuSeleccionadoId === null) return null;
  return apusDe(item.codigo).find((a) => a.id === item.apuSeleccionadoId) ?? null;
}

function validacionSubgrupos(items: readonly Item[]): ResultadoValidacion {
  const falla = validarSubgrupos(items);
  const grupos = new Set(falla?.grupos ?? []);
  const sinSubgrupo = items.filter((i) => grupos.has(i.grupo.trim()) && normalizarSubgrupo(i.subgrupo) === '');
  return {
    codigo: 'SUBGRUPO',
    ambito: 'PRESUPUESTO',
    titulo: 'Subgrupos incompletos',
    cumple: falla === null,
    detalle:
      falla === null
        ? 'En cada grupo, todos los ítems tienen subgrupo o ninguno lo tiene.'
        : `En ${[...grupos].join(', ')} todos los ítems deben tener subgrupo o ninguno. Asigne subgrupo a estos ítems o quíteselo a los demás.`,
    items: sinSubgrupo.map(ref),
  };
}

function validacionPrecio(items: readonly Item[]): ResultadoValidacion {
  return resultado(
    'A',
    items.filter((i) => {
      const precio = precioReferenteUnitario(i);
      return precio === null || (i.clasificacion === 'BIN' ? precio < 0 : precio <= 0);
    }),
  );
}

/**
 * Validaciones de APU según el proceso (#1060517 C1, #1084527 C2-C7, #984743 C3). Los BIN quedan fuera (#1084477).
 * `pendientes`: códigos con solicitud de homologación sin respuesta del equipo GIP (#1059057 C3).
 */
function validacionesApu(metodologia: Metodologia, items: readonly Item[], apusDe: BuscarApus, pendientes: ReadonlySet<number>): ResultadoValidacion[] {
  if (metodologia === 'A') return [];
  const apuItems = items.filter((i) => i.clasificacion !== 'BIN');
  const sinApuDisponible = (i: Item) => apusDe(i.codigo).length === 0;
  const tieneHomologado = (i: Item) => apusDe(i.codigo).some((a) => a.tipo === 'HOMOLOGADO');
  // Selección APU: sin selección, o genérico seleccionado existiendo un homologado.
  const seleccionIncorrecta = (i: Item) => {
    const seleccionado = apuSeleccionado(i, apusDe);
    return seleccionado === null || (seleccionado.tipo === 'GENERICO' && tieneHomologado(i));
  };
  const seleccion = resultado('SELECCION_APU', apuItems.filter((i) => !sinApuDisponible(i) && seleccionIncorrecta(i)));
  // Precio referente = valor del APU elegido (#984743 C3). Sin APU elegido lo reporta «Selección APU».
  const precioDistintoDelApu = (i: Item) => {
    const seleccionado = apuSeleccionado(i, apusDe);
    return seleccionado !== null && i.fuentePrecio !== fuenteDeApu(seleccionado.tipo);
  };
  const precio = resultado('PRECIO_APU', apuItems.filter(precioDistintoDelApu));

  if (metodologia === 'B') return [resultado('B', apuItems.filter(sinApuDisponible)), seleccion, precio];
  if (metodologia === 'C') {
    // Tracto sucesivo: solo los ítems Pareto exigen homologado (#1056825 C6). Si el homologado existe pero no
    // está seleccionado lo reporta «Selección APU»; aquí quedan los que requieren solicitar la homologación.
    const pareto = calcularPareto(items);
    const paretoSinHomologado = apuItems.filter((i) => pareto.has(i.id) && !tieneHomologado(i));
    return [
      resultado('C_PARETO', paretoSinHomologado.filter((i) => !pendientes.has(i.codigo))),
      resultado('C_PARETO_PENDIENTE', paretoSinHomologado.filter((i) => pendientes.has(i.codigo))),
      resultado('C_NO_PARETO', apuItems.filter((i) => !pareto.has(i.id) && sinApuDisponible(i))),
      seleccion,
      precio,
    ];
  }
  // Renovación: APU disponible, precio referente «Otras fuentes internas» (deroga el «histórico diligenciado»).
  return [
    resultado('D_VALOR_APU', apuItems.filter(sinApuDisponible)),
    resultado('D_HISTORICO', apuItems.filter((i) => i.fuentePrecio !== 'OTRAS_FUENTES_INTERNAS')),
    seleccion,
  ];
}

function validacionesBienes(items: readonly Item[]): ResultadoValidacion[] {
  const bienes = items.filter((i) => i.clasificacion === 'BIN');
  return [
    resultado('BIN_APLICATIVO', bienes.filter((i) => !((i.valorAplicativoBienes ?? -1) >= 0))),
    resultado('BIN', bienes.filter((i) => i.fuentePrecio !== 'APLICATIVO_BIENES' && i.observaciones.trim() === '')),
  ];
}

/** Validaciones al pulsar «Continuar» en el paso 1 (#1060517, #1084527). */
export function validarContinuidad(
  items: readonly Item[],
  datos: DatosProceso,
  apusDe: BuscarApus,
  pendientes: ReadonlySet<number> = new Set(),
): ResultadoContinuidad {
  const metodologia = determinarMetodologia(datos);
  if (items.length === 0) {
    const vacio: ResultadoValidacion = {
      codigo: 'SIN_ITEMS',
      ambito: 'PRESUPUESTO',
      titulo: 'El listado no tiene ítems',
      cumple: false,
      detalle: 'Agregue al menos un ítem para continuar.',
      items: [],
    };
    return { metodologia, aprobado: false, resultados: [vacio] };
  }
  const todos = [
    validacionPrecio(items),
    validacionSubgrupos(items),
    ...validacionesApu(metodologia, items, apusDe, pendientes),
    ...validacionesBienes(items),
  ];
  return { metodologia, aprobado: todos.every((r) => r.cumple), resultados: todos };
}

/** Requisitos para «Guardar y enviar a revisión» (paso 5). Retorna los pendientes. */
export function validarFinalizacion(estado: EstadoProceso, apusDe: BuscarApus): readonly string[] {
  const pendientes: string[] = [];
  if (!validarContinuidad(estado.items, estado.datos, apusDe, codigosPendientes(estado.solicitudesHomologacion)).aprobado) {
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
