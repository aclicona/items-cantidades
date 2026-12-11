import { debeCompactar } from '../src/ui/useCompactarAlDesplazar';

describe('encabezado y tarjeta de estado fijos: modo compacto', () => {
  test('compacta al pasar el umbral si la página es lo bastante larga', () => {
    expect(debeCompactar(false, 120, 1200)).toBe(true);
  });

  test('no compacta cerca del inicio de la página', () => {
    expect(debeCompactar(false, 40, 1200)).toBe(false);
  });

  test('no compacta páginas cortas (evita que el encabezado parpadee)', () => {
    expect(debeCompactar(false, 120, 200)).toBe(false);
  });

  test('ya compacto, se mantiene hasta volver casi al inicio (histéresis)', () => {
    expect(debeCompactar(true, 40, 1200)).toBe(true);
    expect(debeCompactar(true, 4, 1200)).toBe(false);
  });
});
