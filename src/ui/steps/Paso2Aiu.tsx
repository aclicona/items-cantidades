import { useMemo, useState } from 'react';
import { calcularAiu, calcularTotales, compararTexto, redondear2, type BloqueAiu } from '../../domain/calculos';
import type { ConfigAiu } from '../../domain/types';
import { useProceso } from '../../state/ProcesoContext';
import { leerNumero, moneda } from '../format';

const ETIQUETA_CLASIFICACION = { BIN: 'Bienes', SER: 'Servicios', OBR: 'Obra' } as const;
const SIN_GRUPO = '(sin grupo)';
const MODALIDADES: ReadonlyArray<[ConfigAiu['modalidad'], string]> = [
  ['TODO_COSTO', 'A todo costo'],
  ['AIU', 'Administración y utilidad'],
];

/** Paso 2 — Administración y utilidad por Grupo + Subgrupo + Clasificación (#930428, #1094479, #1035988). */
export function Paso2Aiu() {
  const { estado, dispatch, editable } = useProceso();
  const bloques = useMemo(() => calcularAiu(estado.items, estado.aiu), [estado.items, estado.aiu]);
  const totales = useMemo(() => calcularTotales(estado.items, estado.aiu), [estado.items, estado.aiu]);
  const grupos = useMemo(() => [...new Set(bloques.map((b) => b.grupo))].sort(compararTexto), [bloques]);
  const [pestana, setPestana] = useState<string | null>(null);
  const activa = pestana !== null && grupos.includes(pestana) ? pestana : (grupos[0] ?? null);

  const configurar = (bloque: BloqueAiu, cambio: Partial<ConfigAiu>) =>
    dispatch({ type: 'CONFIGURAR_AIU', clave: bloque.clave, config: { ...bloque.config, ...cambio } });

  const leerPct = (texto: string) => redondear2(Math.min(100, Math.max(0, leerNumero(texto) ?? 0))) / 100;

  if (bloques.length === 0) {
    return (
      <section className="paso">
        <h2>2. Administración y utilidad</h2>
        <p className="vacio">No hay ítems en el listado.</p>
      </section>
    );
  }

  return (
    <section className="paso">
      <h2>2. Administración y utilidad</h2>
      <p className="ayuda">
        Para cada bloque indique si los ítems son <strong>a todo costo</strong> o tienen <strong>administración y utilidad</strong>. Los porcentajes se aplican
        sobre el costo directo del bloque.
      </p>

      <div className="pestanas" role="tablist">
        {grupos.map((g) => (
          <button key={g} type="button" role="tab" aria-selected={g === activa} className={g === activa ? 'pestana pestana--activa' : 'pestana'} onClick={() => setPestana(g)}>
            {g || SIN_GRUPO}
          </button>
        ))}
      </div>

      <div className="tabla-contenedor">
        <table className="tabla">
          <thead>
            <tr>
              <th>Subgrupo</th>
              <th>Clasificación</th>
              <th>Costo directo</th>
              <th>Modalidad</th>
              <th>% Administración</th>
              <th>% Utilidad</th>
              <th>Administración</th>
              <th>Utilidad</th>
              <th>Total bloque</th>
            </tr>
          </thead>
          <tbody>
            {bloques
              .filter((b) => b.grupo === activa)
              .map((b) => {
                const aiu = b.config.modalidad === 'AIU';
                return (
                  <tr key={b.clave}>
                    <td>{b.subgrupoEtiqueta || '—'}</td>
                    <td>
                      {b.clasificacion} · {ETIQUETA_CLASIFICACION[b.clasificacion]}
                    </td>
                    <td className="num">{moneda(b.costoDirecto)}</td>
                    <td>
                      <div className="opciones" role="radiogroup" aria-label={`Modalidad ${b.clave}`}>
                        {MODALIDADES.map(([valor, etiqueta]) => (
                          <label key={valor} className="radio">
                            <input
                              type="radio"
                              name={`modalidad-${b.clave}`}
                              value={valor}
                              disabled={!editable}
                              checked={b.config.modalidad === valor}
                              onChange={() => configurar(b, { modalidad: valor })}
                            />
                            {etiqueta}
                          </label>
                        ))}
                      </div>
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        aria-label={`% administración ${b.clave}`}
                        disabled={!editable || !aiu}
                        value={aiu ? redondear2(b.config.pctAdministracion * 100) : ''}
                        onChange={(e) => configurar(b, { pctAdministracion: leerPct(e.target.value) })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        aria-label={`% utilidad ${b.clave}`}
                        disabled={!editable || !aiu}
                        value={aiu ? redondear2(b.config.pctUtilidad * 100) : ''}
                        onChange={(e) => configurar(b, { pctUtilidad: leerPct(e.target.value) })}
                      />
                    </td>
                    <td className="num">{moneda(b.administracion)}</td>
                    <td className="num">{moneda(b.utilidad)}</td>
                    <td className="num">{moneda(b.costoDirecto + b.administracion + b.utilidad)}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      <dl className="metricas">
        <div>
          <dt>Costo directo</dt>
          <dd>{moneda(totales.costoDirecto)}</dd>
        </div>
        <div>
          <dt>Administración</dt>
          <dd>{moneda(totales.administracion)}</dd>
        </div>
        <div>
          <dt>Utilidad</dt>
          <dd>{moneda(totales.utilidad)}</dd>
        </div>
        <div>
          <dt>Valor total del proceso</dt>
          <dd>
            <strong>{moneda(totales.valorTotalProceso)}</strong>
          </dd>
        </div>
      </dl>
    </section>
  );
}
