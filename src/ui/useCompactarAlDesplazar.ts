import { useEffect, useState } from 'react';

/** Desplazamiento (px) a partir del cual el encabezado y la tarjeta de estado pasan a modo compacto. */
const UMBRAL_COMPACTAR = 96;
/** Por debajo de este desplazamiento vuelven a tamaño normal (histéresis: evita parpadeo). */
const UMBRAL_EXPANDIR = 8;
/** Altura aproximada que se libera al compactar; si la página no es lo bastante larga no se compacta. */
const REDUCCION_ESTIMADA = 140;

/** Decide el modo compacto según el desplazamiento actual, el recorrido disponible y el modo previo. */
export function debeCompactar(actual: boolean, desplazamiento: number, recorrido: number): boolean {
  if (actual) return desplazamiento > UMBRAL_EXPANDIR;
  return desplazamiento > UMBRAL_COMPACTAR && recorrido - REDUCCION_ESTIMADA > UMBRAL_COMPACTAR;
}

/** true mientras la ventana está desplazada: el encabezado y la tarjeta de estado fijos se compactan. */
export function useCompactarAlDesplazar(): boolean {
  const [compacta, setCompacta] = useState(false);
  useEffect(() => {
    let cuadro = 0;
    const revisar = () => {
      cuadro = 0;
      const recorrido = document.documentElement.scrollHeight - window.innerHeight;
      setCompacta((actual) => debeCompactar(actual, window.scrollY, recorrido));
    };
    const alDesplazar = () => {
      if (cuadro === 0) cuadro = window.requestAnimationFrame(revisar);
    };
    window.addEventListener('scroll', alDesplazar, { passive: true });
    return () => {
      window.removeEventListener('scroll', alDesplazar);
      if (cuadro !== 0) window.cancelAnimationFrame(cuadro);
    };
  }, []);
  return compacta;
}
