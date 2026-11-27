/** Indicador de estado de GenIA: punto de color + texto (bug #1095555). */
type Tono = 'pendiente' | 'ok' | 'rechazado';

const TONO_POR_VALOR: Readonly<Record<string, Tono>> = {
  EN_EDICION: 'pendiente',
  EN_REVISION: 'pendiente',
  ENVIADO: 'pendiente',
  FINALIZADO: 'ok',
  REVISADO: 'ok',
  RECHAZADO: 'rechazado',
};

const TEXTO: Readonly<Record<string, string>> = {
  EN_EDICION: 'En edición',
  EN_REVISION: 'En revisión',
  ENVIADO: 'Enviado',
  FINALIZADO: 'Finalizado',
  REVISADO: 'Revisado',
  RECHAZADO: 'Rechazado',
};

interface Props {
  readonly valor: string;
  readonly compacto?: boolean;
}

export function EstadoIndicador({ valor, compacto = false }: Props) {
  const tono = TONO_POR_VALOR[valor] ?? 'pendiente';
  return (
    <span className={`estado estado--${tono}${compacto ? ' estado--compacto' : ''}`}>
      <span className="estado__punto" aria-hidden="true" />
      {TEXTO[valor] ?? valor}
    </span>
  );
}
