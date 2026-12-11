import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { valorTotalItem } from '../../domain/calculos';
import { FUENTES_APU, fuenteDeApu, fuentesDisponibles, fuentesPermitidas } from '../../domain/fuentes';
import type { Apu, Articulo, FuentePrecio, Item, TipoApu } from '../../domain/types';
import { ETIQUETA_FUENTE } from '../../domain/types';
import { determinarMetodologia, MSG_PRIORIDAD_HOMOLOGADO, validarItemDetallado, type CampoItem, type ErrorItem } from '../../domain/validaciones';
import { useProceso } from '../../state/ProcesoContext';
import { leerNumero, moneda, nuevoId, porcentaje } from '../format';
import { Nota } from './Avisos';
import { Modal } from './Modal';
import { SeleccionarApuModal } from './SeleccionarApuModal';
import { useToasts } from './Toasts';

const MONEDAS = ['COP', 'USD', 'EUR'] as const;

interface Borrador {
  readonly codigo: string;
  readonly grupo: string;
  readonly subgrupo: string;
  readonly moneda: string;
  readonly trm: string;
  readonly cantidad: string;
  readonly apuSeleccionadoId: string | null;
  readonly valorAplicativoBienes: string;
  readonly valorOtrasFuentesInternas: string;
  readonly valorFuenteExterna: string;
  readonly valorConsultaMercado: string;
  readonly fuentePrecio: FuentePrecio | '';
  readonly observaciones: string;
}

type CampoNumerico = 'cantidad' | 'trm' | 'valorAplicativoBienes' | 'valorOtrasFuentesInternas' | 'valorFuenteExterna' | 'valorConsultaMercado';

const txt = (v: number | null | undefined): string => (v === null || v === undefined ? '' : String(v));

function borradorDesde(item: Item | null): Borrador {
  return {
    codigo: item ? String(item.codigo) : '',
    grupo: item?.grupo ?? '',
    subgrupo: item?.subgrupo ?? '',
    moneda: item?.moneda ?? 'COP',
    trm: item ? String(item.trm) : '1',
    cantidad: txt(item?.cantidad),
    apuSeleccionadoId: item?.apuSeleccionadoId ?? null,
    valorAplicativoBienes: txt(item?.valorAplicativoBienes),
    valorOtrasFuentesInternas: txt(item?.valorOtrasFuentesInternas),
    valorFuenteExterna: txt(item?.valorFuenteExterna),
    valorConsultaMercado: txt(item?.valorConsultaMercado),
    fuentePrecio: item?.fuentePrecio && item.fuentePrecio !== 'OTRO' ? item.fuentePrecio : '',
    observaciones: item?.observaciones ?? '',
  };
}

function aItem(b: Borrador, articulo: Articulo, id: string, previo: Item | null): Item {
  const esBin = articulo.clasificacion === 'BIN';
  const apu = esBin ? undefined : articulo.apus.find((a) => a.id === b.apuSeleccionadoId);
  return {
    id,
    grupo: b.grupo.trim(),
    subgrupo: b.subgrupo.trim(),
    codigo: articulo.codigo,
    descripcion: articulo.descripcion,
    unidadMedida: articulo.unidadMedida,
    clasificacion: articulo.clasificacion,
    moneda: b.moneda,
    trm: b.moneda === 'COP' ? 1 : (leerNumero(b.trm) ?? 0),
    cantidad: leerNumero(b.cantidad) ?? 0,
    apuSeleccionadoId: apu?.id ?? null,
    valorApuHomologado: apu?.tipo === 'HOMOLOGADO' ? apu.valor : null,
    valorApuGenerico: apu?.tipo === 'GENERICO' ? apu.valor : null,
    valorAplicativoBienes: esBin ? leerNumero(b.valorAplicativoBienes) : null,
    valorOtrasFuentesInternas: leerNumero(b.valorOtrasFuentesInternas),
    valorFuenteExterna: leerNumero(b.valorFuenteExterna),
    valorConsultaMercado: leerNumero(b.valorConsultaMercado),
    fuentePrecio: b.fuentePrecio === '' ? null : b.fuentePrecio,
    valorOtro: null,
    observaciones: b.observaciones.trim(),
    pctAdministracion: previo?.pctAdministracion ?? null,
    pctUtilidad: previo?.pctUtilidad ?? null,
  };
}

/** Campo del borrador → campo de validación cuyo error se limpia al editarlo. */
const CAMPO_DE_BORRADOR: Partial<Record<keyof Borrador, CampoItem>> = {
  grupo: 'grupo',
  subgrupo: 'subgrupo',
  moneda: 'moneda',
  trm: 'trm',
  cantidad: 'cantidad',
  apuSeleccionadoId: 'apu',
  valorAplicativoBienes: 'valorAplicativoBienes',
  valorOtrasFuentesInternas: 'valorOtrasFuentesInternas',
  valorFuenteExterna: 'valorFuenteExterna',
  valorConsultaMercado: 'valorConsultaMercado',
  fuentePrecio: 'fuentePrecio',
  observaciones: 'observaciones',
};

const Obligatorio = () => (
  <abbr className="obligatorio" title="Obligatorio">
    *
  </abbr>
);

interface Props {
  readonly abierto: boolean;
  readonly item: Item | null;
  readonly onCerrar: () => void;
  readonly onGuardar: (item: Item) => void;
}

/** Modal Agregar / Editar ítem V2 (#908328, #1094478, #1058847, #1054587, #1084477). */
export function ItemModal({ abierto, item, onCerrar, onGuardar }: Props) {
  const { estado, buscarArticulo } = useProceso();
  const toasts = useToasts();
  const [b, setB] = useState<Borrador>(() => borradorDesde(item));
  const [articulo, setArticulo] = useState<Articulo | null>(null);
  const [errorCodigo, setErrorCodigo] = useState<string | null>(null);
  const [errores, setErrores] = useState<readonly ErrorItem[]>([]);
  const [selectorApu, setSelectorApu] = useState<TipoApu | null>(null);
  const trmGlobal = estado.trmPorMoneda;

  useEffect(() => {
    if (!abierto) return;
    setB(borradorDesde(item));
    setArticulo(item ? buscarArticulo(item.codigo) : null);
    setErrorCodigo(null);
    setErrores([]);
    setSelectorApu(null);
  }, [abierto, item, buscarArticulo]);

  const metodologia = determinarMetodologia(estado.datos);
  // Mejora UX: al corregir un campo desaparece su error, sin esperar al siguiente «Guardar».
  const limpiarError = (campo: CampoItem) => setErrores((prev) => (prev.some((e) => e.campo === campo) ? prev.filter((e) => e.campo !== campo) : prev));
  const cambiar = <K extends keyof Borrador>(campo: K, valor: Borrador[K]) => {
    setB((prev) => ({ ...prev, [campo]: valor }));
    const asociado = CAMPO_DE_BORRADOR[campo];
    if (asociado) limpiarError(asociado);
  };
  const errorDe = (campo: CampoItem) => {
    const mensajes = errores.filter((e) => e.campo === campo).map((e) => e.mensaje);
    return mensajes.length === 0 ? null : (
      <small className="texto-error" id={`error-${campo}`}>
        {mensajes.join(' · ')}
      </small>
    );
  };
  const invalido = (campo: CampoItem) => errores.some((e) => e.campo === campo);

  const buscar = () => {
    const codigo = b.codigo.trim();
    const encontrado = /^\d+$/.test(codigo) ? buscarArticulo(Number(codigo)) : null;
    if (!encontrado) {
      setArticulo(null);
      setB((prev) => ({ ...borradorDesde(null), codigo: prev.codigo, grupo: prev.grupo, subgrupo: prev.subgrupo }));
      setErrorCodigo('El código no se encuentra registrado en el catálogo');
      return;
    }
    setErrorCodigo(null);
    setErrores([]);
    setArticulo(encontrado);
    setB((prev) => ({ ...prev, apuSeleccionadoId: null, fuentePrecio: '', valorAplicativoBienes: '' }));
  };

  const esBin = articulo?.clasificacion === 'BIN';
  const tieneApus = (articulo?.apus.length ?? 0) > 0;
  // Opciones del precio referente: permitidas en el proceso y con valor diligenciado. Si la fuente
  // elegida deja de estar disponible (p. ej. se borra su valor), el ítem queda sin fuente.
  const valores = useMemo(() => (articulo ? aItem(b, articulo, item?.id ?? 'vista', item) : null), [b, articulo, item]);
  const fuentes = valores ? fuentesDisponibles(valores, metodologia, tieneApus) : [];
  const fuenteVigente: FuentePrecio | '' = b.fuentePrecio !== '' && fuentes.includes(b.fuentePrecio) ? b.fuentePrecio : '';
  const fuenteDescartada = b.fuentePrecio !== '' && fuenteVigente === '' ? b.fuentePrecio : null;
  const vista = useMemo(() => (valores ? { ...valores, fuentePrecio: fuenteVigente === '' ? null : fuenteVigente } : null), [valores, fuenteVigente]);
  const participacion = useMemo(() => {
    if (!vista) return null;
    const otros = estado.items.filter((i) => i.id !== vista.id).reduce((s, i) => s + valorTotalItem(i), 0);
    const total = otros + valorTotalItem(vista);
    return total > 0 ? valorTotalItem(vista) / total : 0;
  }, [vista, estado.items]);

  const seleccionarApu = (apu: Apu) => {
    if (apu.tipo === 'GENERICO' && articulo?.apus.some((a) => a.tipo === 'HOMOLOGADO')) {
      toasts.error(MSG_PRIORIDAD_HOMOLOGADO);
      return;
    }
    const permitidas = fuentesPermitidas(articulo?.clasificacion ?? 'SER', metodologia, true);
    setB((prev) => {
      // El precio pasa al valor del APU elegido, salvo otra fuente que el proceso admita (p. ej. en renovación).
      const conservar = prev.fuentePrecio !== '' && !FUENTES_APU.includes(prev.fuentePrecio) && permitidas.includes(prev.fuentePrecio);
      return { ...prev, apuSeleccionadoId: apu.id, fuentePrecio: conservar ? prev.fuentePrecio : fuenteDeApu(apu.tipo) };
    });
    limpiarError('fuentePrecio');
    setSelectorApu(null);
    limpiarError('apu');
  };

  const guardar = () => {
    if (!articulo) {
      setErrorCodigo(b.codigo.trim() === '' ? 'Ingrese el código del ítem y presione Enter para buscarlo' : 'Busque un código válido del catálogo (presione Enter)');
      return;
    }
    const nuevo = aItem({ ...b, fuentePrecio: fuenteVigente }, articulo, item?.id ?? nuevoId(), item);
    const encontrados = validarItemDetallado(nuevo, estado.items, { apus: articulo.apus, manual: { metodologia } });
    setErrores(encontrados);
    if (encontrados.length > 0) {
      // Lleva el foco al primer campo con error; si no es enfocable (p. ej. el APU), al resumen.
      requestAnimationFrame(() => {
        const campo = document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]:not(:disabled)');
        (campo ?? document.querySelector<HTMLElement>('dialog[open] .resumen-errores'))?.focus();
      });
      return;
    }
    onGuardar(nuevo);
  };
  const apuObligatorio = metodologia !== 'A' && !esBin && tieneApus;
  const motivoDescarte =
    fuenteDescartada === null
      ? null
      : fuentesPermitidas(articulo?.clasificacion ?? 'SER', metodologia, tieneApus).includes(fuenteDescartada)
        ? 'su campo no tiene valor'
        : 'no se admite como precio de este ítem en este proceso';
  const textoSinOpciones = apuObligatorio && b.apuSeleccionadoId === null ? 'Seleccione primero el APU' : 'Diligencie un valor de referencia';

  const celdaApu = (tipo: TipoApu) => {
    if (!articulo) return null;
    const disponibles = articulo.apus.filter((a) => a.tipo === tipo);
    const actual = articulo.apus.find((a) => a.id === b.apuSeleccionadoId && a.tipo === tipo);
    const etiqueta = tipo === 'HOMOLOGADO' ? 'APU homologado' : 'APU genérico';
    return (
      <div className="campo">
        <span>
          {etiqueta}
          {apuObligatorio && tipo === 'HOMOLOGADO' && <Obligatorio />}
        </span>
        {actual ? (
          <>
            <input readOnly value={moneda(actual.valor)} aria-label={etiqueta} title={actual.id} />
            <button type="button" className="enlace" onClick={() => setSelectorApu(tipo)}>
              Cambiar ({actual.id})
            </button>
          </>
        ) : disponibles.length > 0 ? (
          <button type="button" className="enlace enlace--destacado" onClick={() => setSelectorApu(tipo)}>
            {disponibles.length} APU relacionados - Seleccionar
          </button>
        ) : (
          <span className="ayuda campo__vacio">Sin APU disponibles</span>
        )}
      </div>
    );
  };

  const numerico = (campo: CampoNumerico, etiqueta: string, opciones: { deshabilitado?: boolean; obligatorio?: boolean } = {}) => (
    <label className="campo">
      <span>
        {etiqueta}
        {opciones.obligatorio && <Obligatorio />}
      </span>
      <input
        type="number"
        min={0}
        step="0.01"
        placeholder="Indicar"
        disabled={opciones.deshabilitado}
        value={b[campo]}
        aria-invalid={invalido(campo)}
        aria-describedby={invalido(campo) ? `error-${campo}` : undefined}
        onChange={(e) => cambiar(campo, e.target.value)}
      />
      {errorDe(campo)}
    </label>
  );

  return (
    <>
      <Modal
        abierto={abierto && selectorApu === null}
        ancho="amplio"
        titulo={item ? 'Editar ítem' : 'Agregar ítem'}
        onCerrar={onCerrar}
        pie={
          <>
            <button type="button" className="boton boton--secundario" onClick={onCerrar}>
              Cancelar
            </button>
            <button type="button" className="boton" onClick={guardar}>
              Guardar
            </button>
          </>
        }
      >
        {errores.length > 0 && (
          <div className="alerta alerta--error resumen-errores" role="alert" tabIndex={-1}>
            <strong>Revise {errores.length === 1 ? 'el campo marcado' : `los ${errores.length} puntos marcados`} antes de guardar:</strong>
            <ul>
              {errores.map((e) => (
                <li key={`${e.campo}-${e.mensaje}`}>{e.mensaje}</li>
              ))}
            </ul>
          </div>
        )}
        {item === null && (
          <label className="campo campo--busqueda">
            <span>
              Buscar ID del ítem en el catálogo
              <Obligatorio />
            </span>
            <input
              type="search"
              inputMode="numeric"
              placeholder="Buscar código"
              value={b.codigo}
              aria-invalid={errorCodigo !== null}
              onChange={(e) => {
                cambiar('codigo', e.target.value);
                setArticulo(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && buscar()}
              onBlur={() => b.codigo.trim() !== '' && !articulo && buscar()}
            />
            <Search size={20} aria-hidden="true" />
            {errorCodigo && <small className="texto-error">{errorCodigo}</small>}
          </label>
        )}
        {articulo ? (
          <div className="descripcion-item">
            <strong>{articulo.codigo}</strong> · {articulo.descripcion}
          </div>
        ) : (
          item === null && <p className="ayuda">Ingrese el código y presione Enter para cargar la descripción, la clasificación y la unidad de medida.</p>
        )}

        {articulo && (
          <>
            <div className="form-grid form-grid--2">
              <label className="campo">
                <span>Grupo o región</span>
                <input placeholder="Indicar" maxLength={256} value={b.grupo} aria-invalid={invalido('grupo')} onChange={(e) => cambiar('grupo', e.target.value)} />
                {errorDe('grupo')}
              </label>
              <label className="campo">
                <span>Subgrupo</span>
                <input placeholder="Indicar" maxLength={100} value={b.subgrupo} aria-invalid={invalido('subgrupo')} onChange={(e) => cambiar('subgrupo', e.target.value)} />
                {errorDe('subgrupo')}
              </label>
              <label className="campo">
                <span>Clasificación · Unidad de medida</span>
                <input readOnly value={`${articulo.clasificacion} · ${articulo.unidadMedida}`} />
              </label>
              <label className="campo">
                <span>Moneda</span>
                <select
                  value={b.moneda}
                  onChange={(e) => {
                    const m = e.target.value;
                    setB((prev) => ({ ...prev, moneda: m, trm: m === 'COP' ? '1' : trmGlobal?.[m] !== undefined ? String(trmGlobal[m]) : '' }));
                    limpiarError('trm');
                  }}
                >
                  {[...new Set([...MONEDAS, b.moneda])].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-grid form-grid--3">
              {numerico('cantidad', 'Cantidad', { obligatorio: true })}
              {numerico('trm', 'TRM', { deshabilitado: b.moneda === 'COP', obligatorio: b.moneda !== 'COP' })}
              <label className="campo">
                <span>% participación</span>
                <input readOnly value={participacion === null ? '' : porcentaje(participacion)} />
              </label>
            </div>

            <Nota>
              {esBin ? (
                <>
                  Los <strong>bienes (BIN)</strong> no requieren APU. Use el campo <strong>«Aplicativo de bienes»</strong>.
                </>
              ) : (
                <>
                  Los <strong>ítems de obra/servicio</strong> no deben registrar valor en el campo <strong>Aplicativo de bienes</strong>.
                </>
              )}
            </Nota>

            <hr className="separador" />
            <h3 className="subtitulo">Valores de referencia</h3>
            {apuObligatorio && (
              <Nota tipo="info">
                {metodologia === 'D' ? (
                  <>
                    En una renovación, los ítems de obra o servicio deben tener un APU seleccionado y usar <strong>«Otras fuentes internas»</strong> (valor del contrato anterior) como precio referente.
                  </>
                ) : (
                  <>
                    En este proceso, los ítems de obra o servicio deben tener un APU seleccionado y usar <strong>su valor</strong> como precio referente unitario.
                  </>
                )}
              </Nota>
            )}
            {!esBin && errorDe('apu')}
            <div className="form-grid form-grid--3">
              {!esBin && celdaApu('HOMOLOGADO')}
              {!esBin && celdaApu('GENERICO')}
              {numerico('valorAplicativoBienes', 'Aplicativo de bienes', { deshabilitado: !esBin, obligatorio: esBin })}
              {numerico('valorOtrasFuentesInternas', 'Otras fuentes internas')}
              {numerico('valorFuenteExterna', 'Fuente externa')}
              {numerico('valorConsultaMercado', 'Consulta al mercado')}
              <label className="campo">
                <span>
                  Precio referente unitario
                  <Obligatorio />
                </span>
                <select
                  value={fuenteVigente}
                  aria-invalid={invalido('fuentePrecio')}
                  aria-describedby={fuenteDescartada ? 'fuente-descartada' : undefined}
                  onChange={(e) => cambiar('fuentePrecio', e.target.value as FuentePrecio | '')}
                >
                  <option value="">{fuentes.length === 0 ? textoSinOpciones : 'Seleccione la fuente'}</option>
                  {fuentes.map((f) => (
                    <option key={f} value={f}>
                      {ETIQUETA_FUENTE[f]}
                    </option>
                  ))}
                </select>
                {fuenteDescartada && (
                  <small className="ayuda" id="fuente-descartada">
                    «{ETIQUETA_FUENTE[fuenteDescartada]}» no está disponible: {motivoDescarte}.
                  </small>
                )}
                {errorDe('fuentePrecio')}
              </label>
              <div className="campo">
                <span>Valor total del ítem</span>
                <output className="valor-destacado">{vista ? moneda(valorTotalItem(vista)) : '—'}</output>
              </div>
            </div>
            {esBin && b.fuentePrecio !== '' && b.fuentePrecio !== 'APLICATIVO_BIENES' && (
              <Nota>
                Por favor justifica en el campo <strong>Observaciones</strong> por qué el precio de referencia unitario es distinto al del{' '}
                <strong>Aplicativo de Bienes</strong>.
              </Nota>
            )}
            <label className="campo">
              <span>
                Observaciones
                <Obligatorio />
              </span>
              <small className="ayuda">Descripción de las fuentes de los valores de referencia y observaciones relevantes (TRM, estimaciones, consideraciones, etc.)</small>
              <textarea
                rows={2}
                value={b.observaciones}
                aria-invalid={invalido('observaciones')}
                aria-describedby={invalido('observaciones') ? 'error-observaciones' : undefined}
                onChange={(e) => cambiar('observaciones', e.target.value)}
              />
              {errorDe('observaciones')}
            </label>
          </>
        )}
      </Modal>
      <SeleccionarApuModal
        abierto={abierto && selectorApu !== null}
        articulo={articulo}
        tipo={selectorApu ?? 'HOMOLOGADO'}
        seleccionadoId={b.apuSeleccionadoId}
        onCerrar={() => setSelectorApu(null)}
        onSeleccionar={seleccionarApu}
        bloqueoGenerico={articulo?.apus.some((a) => a.tipo === 'HOMOLOGADO') ? MSG_PRIORIDAD_HOMOLOGADO : undefined}
      />
    </>
  );
}
