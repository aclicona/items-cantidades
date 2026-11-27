import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CatalogoEnMemoria, ProcesoLocalStorage } from './data/repositorio';
import { ProcesoProvider } from './state/ProcesoContext';
import { App } from './ui/App';
import './ui/styles.css';

// Punto de inyección: para Power Platform se reemplazan por repositorios sobre Dataverse/conectores.
const procesos = new ProcesoLocalStorage(window.localStorage);
const catalogo = new CatalogoEnMemoria();

const raiz = document.getElementById('root');
if (!raiz) throw new Error('No se encontró el elemento #root');

createRoot(raiz).render(
  <StrictMode>
    <ProcesoProvider procesos={procesos} catalogo={catalogo}>
      <App />
    </ProcesoProvider>
  </StrictMode>,
);
