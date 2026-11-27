import { useEffect, useMemo, useState } from 'react';
import { precioReferenteUnitario, valorTotalItem } from '../../domain/calculos';
import type { Articulo, FuentePrecio, Item } from '../../domain/types';
import { ETIQUETA_FUENTE, FUENTES_PRECIO } from '../../domain/types';
import { validarItem } from '../../domain/validaciones';
import { useProceso } from '../../state/ProcesoContext';
import { leerNumero, moneda, nuevoId } from '../format';
import { Modal } from './Modal';

const MONEDAS = ['COP', 'USD', 'EUR'] as const;
const FUENTES_APU: readonly FuentePrecio[] = ['APU_HOMOLOGADO', 'APU_GENERICO'];

interface Borrador {
  codigo: string;
  grupo: string;
  subgrupo: string;
  moneda: string;
  trm: string;
  cantidad: string;
  apuSeleccionadoId: string;
  valorAplicativoBienes: string;
  valorOtrasFuentesInternas: string;
  valorFuenteExterna: string;
  valorConsultaMercado: string;
  fuentePrecio: FuentePrecio | '';
  valorOtro: string;
  observaciones: string;
}

const txt = (v: number | null): string => (v === null ? '' : String(v));

function borradorDesde(item: Item | null): Borrador {
  return {
    codigo: item ? String(item.codigo) : '',
    grupo: item?.grupo ?? '',
    subgrupo: item?.subgrupo ?? '',
    moneda: item?.moneda ?? 'COP',
    trm: item ? String(item.trm) : '1',
    cantidad: item ? String(item.cantidad) : '',
    apuSeleccionadoId: item?.apuSeleccionadoId ?? '',
    valorAplicativoBienes: txt(item?.valorAplicativoBienes ?? null),
    valorOtrasFuentesInternas: txt(item?.valorOtrasFuentesInternas ?? null),
    valorFuenteExterna: txt(item?.valorFuenteExterna ?? null),
    valorConsultaMercado: txt(item?.valorConsultaMercado ?? null),
    fuentePrecio: item?.fuentePrecio ?? '',
    valorOtro: txt(item?.valorOtro ?? null),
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
    valorAplicativoBienes: leerNumero(b.valorAplicativoBienes),
    valorOtrasFuentesInternas: leerNumero(b.valorOtrasFuentesInternas),
    valorFuenteExterna: leerNumero(b.valorFuenteExterna),
    valorConsultaMercado: leerNumero(b.valorConsultaMercado),
    fuentePrecio: b.fuentePrecio === '' ? null : b.fuentePrecio,
    valorOtro: b.fuentePrecio === 'OTRO' ? leerNumero(b.valorOtro) : null,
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

/** Modal Agregar / Editar ítem (#908328, #1094478, #1058847, #1054587, #1084477). */
export function ItemModal({ abierto, item, onCerrar, onGuardar }: Props) {
  const { estado, buscarArticulo } = useProceso();
  const [b, setB] = useState<Borrador>(() => borradorDesde(item));
  const [articulo, setArticulo] = useState<Articulo | null>(null);
  const [errorCodigo, setErrorCodigo] = useState<string | null>(null);
  const [errores, setErrores] = useState<readonly string[]>([]);

  useEffect(() => {
    if (!abierto) return;
    setB(borradorDesde(item));
    setArticulo(item ? buscarArticulo(item.codigo) : null);
    setErrorCodigo(null);
    setErrores([]);
  }, [abierto, item, buscarArticulo]);

  const cambiar = <K extends keyof Borrador>(campo: K, valor: Borrador[K]) => setB((prev) => ({ ...prev, [campo]: valor }));

  const buscar = () => {
    const codigo = Number(b.codigo.trim());
    const encontrado = /^\d+$/.test(b.codigo.trim()) ? buscarArticulo(codigo) : null;
    if (!encontrado) {
      // Limpia los datos de la búsqueda anterior (#1058847).
      setArticulo(null);
      setB((prev) => ({ ...borradorDesde(null), codigo: prev.codigo, grupo: prev.grupo, subgrupo: prev.subgrupo }));
      setErrorCodigo('El código no se encuentra registrado');
      return;
    }
    setErrorCodigo(null);
    setArticulo(encontrado);
    if (encontrado.clasificacion === 'BIN') {
      setB((prev) => ({ ...prev, apuSeleccionadoId: '', fuentePrecio: FUENTES_APU.includes(prev.fuentePrecio as FuentePrecio) ? '' : prev.fuentePrecio }));
    }
  };

  const esBin = articulo?.clasificacion === 'BIN';
  const fuentesDisponibles = FUENTES_PRECIO.filter((f) => !(esBin && FUENTES_APU.includes(f)));
  const vistaPrevia = useMemo(() => (articulo ? aItem(b, articulo, item?.id ?? 'vista', item) : null), [b, articulo, item]);

  const guardar = () => {
    if (!articulo) {
      setErrores(['Busque un código válido del catálogo']);
      return;
    }
    const nuevo = aItem(b, articulo, item?.id ?? nuevoId(), item);
    const encontrados = validarItem(nuevo, estado.items);
    if (encontrados.length > 0) {
      setErrores(encontrados);
      return;
    }
    onGuardar(nuevo);
  };

  return (
    <Modal
      abierto={abierto}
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
      <div className="formulario">
        <label className="campo">
          <span>Código del catálogo *</span>
          <div className="campo__fila">
            <input
              value={b.codigo}
              inputMode="numeric"
              disabled={item !== null}
              onChange={(e) => {
                cambiar('codigo', e.target.value);
                setArticulo(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && buscar()}
              aria-invalid={errorCodigo !== null}
            />
            {item === null && (
              <button type="button" className="boton boton--secundario" onClick={buscar}>
                Buscar
              </button>
            )}
          </div>
          {errorCodigo && <small className="texto-error">{errorCodigo}</small>}
        </label>
        <div className="campo campo--solo-lectura">
          <span>Descripción</span>
          <output>{articulo?.descripcion ?? '—'}</output>
        </div>
        <div className="campo campo--solo-lectura">
          <span>Tipo ítem · Unidad</span>
          <output>{articulo ? `${articulo.clasificacion} · ${articulo.unidadMedida}` : '—'}</output>
        </div>

        <label className="campo">
          <span>Grupo o zona</span>
          <input value={b.grupo} maxLength={256} onChange={(e) => cambiar('grupo', e.target.value)} />
        </label>
        <label className="campo">
          <span>Subgrupo (opcional)</span>
          <input value={b.subgrupo} maxLength={100} onChange={(e) => cambiar('subgrupo', e.target.value)} />
        </label>
        <label className="campo">
          <span>Cantidad *</span>
          <input type="number" min={0} step="any" value={b.cantidad} onChange={(e) => cambiar('cantidad', e.target.value)} />
        </label>
        <label className="campo">
          <span>Moneda</span>
          <select value={b.moneda} onChange={(e) => cambiar('moneda', e.target.value)}>
            {[...new Set([...MONEDAS, b.moneda])].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>TRM</span>
          <input type="number" min={0} step="0.01" value={b.moneda === 'COP' ? '1' : b.trm} disabled={b.moneda === 'COP'} onChange={(e) => cambiar('trm', e.target.value)} />
        </label>

        {articulo && !esBin && (
          <label className="campo">
            <span>APU</span>
            <select value={b.apuSeleccionadoId} onChange={(e) => cambiar('apuSeleccionadoId', e.target.value)}>
              <option value="">{articulo.apus.length === 0 ? 'Sin APU disponibles en la base de datos' : 'Seleccione un APU'}</option>
              {articulo.apus.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.id} · {a.tipo === 'HOMOLOGADO' ? 'Homologado' : 'Genérico'} · {moneda(a.valor)}
                </option>
              ))}
            </select>
          </label>
        )}
        {esBin && <div className="etiqueta etiqueta--bin">Tipo BIN — No aplica APU</div>}

        <label className="campo">
          <span>Valor aplicativo de bienes{esBin ? ' *' : ''}</span>
          <input type="number" min={0} step="0.01" value={b.valorAplicativoBienes} onChange={(e) => cambiar('valorAplicativoBienes', e.target.value)} />
        </label>
        <label className="campo">
          <span>Valor otras fuentes internas</span>
          <input type="number" min={0} step="0.01" value={b.valorOtrasFuentesInternas} onChange={(e) => cambiar('valorOtrasFuentesInternas', e.target.value)} />
        </label>
        <label className="campo">
          <span>Valor fuente externa</span>
          <input type="number" min={0} step="0.01" value={b.valorFuenteExterna} onChange={(e) => cambiar('valorFuenteExterna', e.target.value)} />
        </label>
        <label className="campo">
          <span>Valor consulta al mercado</span>
          <input type="number" min={0} step="0.01" value={b.valorConsultaMercado} onChange={(e) => cambiar('valorConsultaMercado', e.target.value)} />
        </label>
        <label className="campo">
          <span>Precio referente unitario *</span>
          <select value={b.fuentePrecio} onChange={(e) => cambiar('fuentePrecio', e.target.value as FuentePrecio | '')}>
            <option value="">Seleccione la fuente</option>
            {fuentesDisponibles.map((f) => (
              <option key={f} value={f}>
                {ETIQUETA_FUENTE[f]}
              </option>
            ))}
          </select>
        </label>
        {b.fuentePrecio === 'OTRO' && (
          <label className="campo">
            <span>Otro valor *</span>
            <input type="number" min={0} step="0.01" value={b.valorOtro} onChange={(e) => cambiar('valorOtro', e.target.value)} />
          </label>
        )}
        <label className="campo campo--ancho">
          <span>Observaciones{esBin && b.fuentePrecio !== 'APLICATIVO_BIENES' ? ' * (justificación de la fuente)' : ''}</span>
          <textarea rows={2} value={b.observaciones} onChange={(e) => cambiar('observaciones', e.target.value)} />
        </label>
      </div>

      {vistaPrevia && (
        <p className="ayuda">
          Precio referente unitario: <strong>{moneda(precioReferenteUnitario(vistaPrevia))}</strong> · Valor total:{' '}
          <strong>{moneda(valorTotalItem(vistaPrevia))}</strong>
        </p>
      )}
      {errores.length > 0 && (
        <ul className="alerta alerta--error" role="alert">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
