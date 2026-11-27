import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { valorTotalItem } from '../../domain/calculos';
import type { Apu, Articulo, FuentePrecio, Item, TipoApu } from '../../domain/types';
import { ETIQUETA_FUENTE, FUENTES_V2 } from '../../domain/types';
import { MSG_PRIORIDAD_HOMOLOGADO, validarItem } from '../../domain/validaciones';
import { useProceso } from '../../state/ProcesoContext';
import { leerNumero, moneda, nuevoId, porcentaje } from '../format';
import { Nota } from './Avisos';
import { Modal } from './Modal';
import { SeleccionarApuModal } from './SeleccionarApuModal';
import { useToasts } from './Toasts';

const MONEDAS = ['COP', 'USD', 'EUR'] as const;
const FUENTES_APU: readonly FuentePrecio[] = ['APU_HOMOLOGADO', 'APU_GENERICO'];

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
  const [errores, setErrores] = useState<readonly string[]>([]);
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

  const cambiar = <K extends keyof Borrador>(campo: K, valor: Borrador[K]) => setB((prev) => ({ ...prev, [campo]: valor }));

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
    setArticulo(encontrado);
    setB((prev) => ({ ...prev, apuSeleccionadoId: null, fuentePrecio: '', valorAplicativoBienes: '' }));
  };

  const esBin = articulo?.clasificacion === 'BIN';
  const fuentes = FUENTES_V2.filter((f) => (esBin ? !FUENTES_APU.includes(f) : f !== 'APLICATIVO_BIENES'));
  const vista = useMemo(() => (articulo ? aItem(b, articulo, item?.id ?? 'vista', item) : null), [b, articulo, item]);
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
    const fuenteApu: FuentePrecio = apu.tipo === 'HOMOLOGADO' ? 'APU_HOMOLOGADO' : 'APU_GENERICO';
    setB((prev) => ({
      ...prev,
      apuSeleccionadoId: apu.id,
      // Mejora UX: al elegir un APU, la fuente del precio pasa a ese APU si no había otra fuente elegida.
      fuentePrecio: prev.fuentePrecio === '' || FUENTES_APU.includes(prev.fuentePrecio) ? fuenteApu : prev.fuentePrecio,
    }));
    setSelectorApu(null);
  };

  const guardar = () => {
    if (!articulo) {
      setErrores(['Busque un código válido del catálogo']);
      return;
    }
    const nuevo = aItem(b, articulo, item?.id ?? nuevoId(), item);
    const encontrados = validarItem(nuevo, estado.items, articulo.apus);
    if (encontrados.length > 0) {
      setErrores(encontrados);
      return;
    }
    onGuardar(nuevo);
  };

  const celdaApu = (tipo: TipoApu) => {
    if (!articulo) return null;
    const disponibles = articulo.apus.filter((a) => a.tipo === tipo);
    const actual = articulo.apus.find((a) => a.id === b.apuSeleccionadoId && a.tipo === tipo);
    const etiqueta = tipo === 'HOMOLOGADO' ? 'APU homologado' : 'APU genérico';
    return (
      <div className="campo">
        <span>{etiqueta}</span>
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

  const numerico = (campo: CampoNumerico, etiqueta: string, deshabilitado = false) => (
    <label className="campo">
      <span>{etiqueta}</span>
      <input
        type="number"
        min={0}
        step="0.01"
        placeholder="Indicar"
        disabled={deshabilitado}
        value={b[campo]}
        onChange={(e) => cambiar(campo, e.target.value)}
      />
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
            <button type="button" className="boton" disabled={!articulo} onClick={guardar}>
              Guardar
            </button>
          </>
        }
      >
        {item === null && (
          <label className="campo campo--busqueda">
            <span>Buscar ID del ítem en el catálogo</span>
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
                <input placeholder="Indicar" maxLength={256} value={b.grupo} onChange={(e) => cambiar('grupo', e.target.value)} />
              </label>
              <label className="campo">
                <span>Subgrupo</span>
                <input placeholder="Indicar" maxLength={100} value={b.subgrupo} onChange={(e) => cambiar('subgrupo', e.target.value)} />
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
                  }}
                >
                  {[...new Set([...MONEDAS, b.moneda])].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-grid form-grid--3">
              {numerico('cantidad', 'Cantidad')}
              {numerico('trm', 'TRM', b.moneda === 'COP')}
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
            <div className="form-grid form-grid--3">
              {!esBin && celdaApu('HOMOLOGADO')}
              {!esBin && celdaApu('GENERICO')}
              {numerico('valorAplicativoBienes', 'Aplicativo de bienes', !esBin)}
              {numerico('valorOtrasFuentesInternas', 'Otras fuentes internas')}
              {numerico('valorFuenteExterna', 'Fuente externa')}
              {numerico('valorConsultaMercado', 'Consulta al mercado')}
              <label className="campo">
                <span>Precio referente unitario</span>
                <select value={b.fuentePrecio} onChange={(e) => cambiar('fuentePrecio', e.target.value as FuentePrecio | '')}>
                  <option value="">Seleccione la fuente</option>
                  {fuentes.map((f) => (
                    <option key={f} value={f}>
                      {ETIQUETA_FUENTE[f]}
                    </option>
                  ))}
                </select>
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
              <span>Descripción de las fuentes de los valores de referencia, observaciones relevantes (TRM, estimaciones, consideraciones, etc.)</span>
              <textarea rows={2} value={b.observaciones} onChange={(e) => cambiar('observaciones', e.target.value)} />
            </label>
          </>
        )}

        {errores.length > 0 && (
          <ul className="alerta alerta--error" role="alert">
            {errores.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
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
