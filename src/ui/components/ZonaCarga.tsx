import { Download, FileSpreadsheet, FolderUp, Paperclip, Trash2 } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';

const EXTENSIONES = '.pdf,.xlsx,.xls,.docx,.zip,.png,.jpg';

interface ZonaProps {
  readonly titulo?: string;
  readonly deshabilitada?: boolean;
  readonly onArchivos: (archivos: readonly File[]) => void;
}

/** Zona de carga de GenIA: recuadro punteado, carpeta, «Arrastra aquí o Cargar archivos». */
export function ZonaCarga({ titulo, deshabilitada = false, onArchivos }: ZonaProps) {
  const entrada = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);

  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setEncima(false);
    if (!deshabilitada) onArchivos(Array.from(e.dataTransfer.files));
  };

  return (
    <div
      className={`zona-carga${encima ? ' zona-carga--activa' : ''}${deshabilitada ? ' zona-carga--deshabilitada' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!deshabilitada) setEncima(true);
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={soltar}
    >
      {titulo && <p className="zona-carga__titulo">{titulo}</p>}
      <FolderUp className="zona-carga__icono" size={84} strokeWidth={1.4} aria-hidden="true" />
      <div className="zona-carga__acciones">
        <span>Arrastra aquí</span>
        <span>o</span>
        <button type="button" className="boton boton--secundario" disabled={deshabilitada} onClick={() => entrada.current?.click()}>
          Cargar archivos
        </button>
      </div>
      <input
        ref={entrada}
        type="file"
        multiple
        hidden
        accept={EXTENSIONES}
        aria-label={titulo ?? 'Cargar archivos'}
        onChange={(e) => {
          onArchivos(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
    </div>
  );
}

export interface ArchivoListado {
  readonly id: string;
  readonly nombre: string;
  readonly detalle?: string;
  readonly generado?: boolean;
}

interface ListaProps {
  readonly archivos: readonly ArchivoListado[];
  readonly editable: boolean;
  readonly onQuitar: (id: string) => void;
  readonly onDescargarGenerado?: () => void;
}

/** «Archivos cargados»: lista con descargar y eliminar. */
export function ArchivosCargados({ archivos, editable, onQuitar, onDescargarGenerado }: ListaProps) {
  return (
    <section className="archivos" aria-label="Archivos cargados">
      <h3 className="archivos__titulo">Archivos cargados</h3>
      {archivos.length === 0 && <p className="ayuda texto-centrado">Aún no hay archivos.</p>}
      <ul className="archivos__lista">
        {archivos.map((a) => (
          <li key={a.id}>
            {a.generado ? <FileSpreadsheet size={20} aria-hidden="true" /> : <Paperclip size={18} aria-hidden="true" />}
            <span className="archivos__nombre">
              {a.nombre}
              {a.detalle && <small>{a.detalle}</small>}
            </span>
            {a.generado && onDescargarGenerado && (
              <button type="button" className="boton-icono" aria-label={`Descargar ${a.nombre}`} onClick={onDescargarGenerado}>
                <Download size={22} />
              </button>
            )}
            {!a.generado && editable && (
              <button type="button" className="boton-icono boton-icono--peligro" aria-label={`Eliminar ${a.nombre}`} onClick={() => onQuitar(a.id)}>
                <Trash2 size={22} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
