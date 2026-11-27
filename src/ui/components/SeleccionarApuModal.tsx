import { useEffect, useState } from 'react';
import type { Apu, Articulo, TipoApu } from '../../domain/types';
import { moneda } from '../format';
import { Nota } from './Avisos';
import { Modal } from './Modal';

interface Props {
  readonly abierto: boolean;
  readonly articulo: Articulo | null;
  readonly tipo: TipoApu;
  readonly seleccionadoId: string | null;
  readonly onCerrar: () => void;
  readonly onSeleccionar: (apu: Apu) => void;
  /** Motivo por el que no se puede elegir un APU genérico (prioridad del homologado). */
  readonly bloqueoGenerico?: string;
}

/** «Seleccionar APU»: tabla de APU disponibles (código GIP, descripción, planta, valor, fecha). */
export function SeleccionarApuModal({ abierto, articulo, tipo, seleccionadoId, onCerrar, onSeleccionar, bloqueoGenerico }: Props) {
  const [elegido, setElegido] = useState<string | null>(seleccionadoId);
  useEffect(() => {
    if (abierto) setElegido(seleccionadoId);
  }, [abierto, seleccionadoId]);

  if (!articulo) return null;
  const apus = articulo.apus.filter((a) => a.tipo === tipo);
  const etiquetaTipo = tipo === 'HOMOLOGADO' ? 'APU HOMOLOGADO' : 'APU GENÉRICO';
  // El mensaje va dentro del modal: un toast quedaría debajo del <dialog> (top layer).
  const bloqueado = tipo === 'GENERICO' && bloqueoGenerico !== undefined;
  const seleccionado = bloqueado ? undefined : apus.find((a) => a.id === elegido);

  return (
    <Modal
      abierto={abierto}
      ancho="amplio"
      titulo={`Seleccionar APU — ${etiquetaTipo}`}
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="boton" disabled={!seleccionado} onClick={() => seleccionado && onSeleccionar(seleccionado)}>
            Seleccionar
          </button>
          <button type="button" className="boton boton--secundario" onClick={onCerrar}>
            Cancelar
          </button>
        </>
      }
    >
      {bloqueado ? (
        <p className="alerta alerta--error" role="alert">
          {bloqueoGenerico}
        </p>
      ) : (
        <Nota tipo="info">Seleccione el APU que desea utilizar como valor de referencia.</Nota>
      )}
      <p className="ayuda">
        <strong>Ítem:</strong> {articulo.codigo} | {articulo.descripcion}
      </p>
      {apus.length === 0 ? (
        <p className="vacio">No hay {etiquetaTipo.toLowerCase()} disponibles para este ítem.</p>
      ) : (
        <div className="tabla-contenedor tabla-contenedor--corta">
          <table className="tabla tabla--suave">
            <thead>
              <tr>
                <th className="col-check" aria-label="Seleccionar" />
                <th>Código APU (GIP)</th>
                <th>Descripción</th>
                <th>Planta</th>
                <th className="num">Valor unitario</th>
                <th>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {apus.map((a) => (
                <tr key={a.id} className={a.id === elegido ? 'fila--seleccionada' : undefined} onClick={() => setElegido(a.id)}>
                  <td className="col-check">
                    <label className="radio">
                      <input type="radio" name="apu" aria-label={a.id} checked={a.id === elegido} onChange={() => setElegido(a.id)} />
                    </label>
                  </td>
                  <td>{a.id}</td>
                  <td className="celda--recortada" title={a.descripcion}>
                    {a.descripcion ?? '—'}
                  </td>
                  <td>{a.planta ?? '—'}</td>
                  <td className="num">
                    <strong>{moneda(a.valor)}</strong>
                  </td>
                  <td>{a.fecha ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
