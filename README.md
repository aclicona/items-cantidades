# GenIA · Ítems y cantidades — Piloto Code App (React)

Piloto que emula el comportamiento del módulo **Ítems y cantidades (Presupuestación)** de GenIA
como una **Power Apps Code App** (React + TypeScript + Vite). Corre 100 % en local, sin depender de
que Code Apps esté habilitado en el ambiente de Power Platform.

- Especificación funcional con trazabilidad a las HU/bugs de Azure DevOps: [`docs/SPEC.md`](docs/SPEC.md)
- Datos de catálogo y APU: **ficticios** (`src/data/catalogo.ts`). No hay conexión a Dataverse, ERP ni Ariba.

## Requisitos

- Node.js 20 o superior (probado con Node 22) y npm.

## Ejecutar en local

```bash
npm install
```

```bash
npm run dev
```

Abrir <http://localhost:3000>. Botón **Cargar ejemplo** para poblar el listado con el caso de la HU #1094479.
El estado se guarda en el `localStorage` del navegador; **Reiniciar proceso de demostración** lo borra.

## Pruebas

```bash
npm test
```

```bash
npm run coverage
```

Las pruebas cubren `src/domain`, `src/data` y `src/state` (reglas de negocio, plantilla, documento,
reducer y repositorio) con umbral del 80 %. La carpeta [`pruebas/`](pruebas/README.md) trae 5
escenarios para «Agregar ítem» y 7 archivos de carga masiva con su resultado esperado; una prueba
automática los carga y verifica. Para regenerarlos:

```bash
npm run pruebas:generar
```

 La UI se verificó con una prueba E2E de Playwright del
flujo completo (carga de ejemplo → carga masiva con errores → validaciones → A&U → reajuste →
aceptación → adjuntos → documento → revisión → persistencia).

## Qué emula

| Paso | Funcionalidad |
|---|---|
| 1. Listado artículos y cantidades | Grilla, Agregar/Editar ítem con validación por campo, eliminación múltiple, Pareto 80 % (sin BIN), carga masiva guiada (plantilla, arrastrar archivo, resultado por fila y reporte de errores), validaciones A/B/C/D al continuar con confirmación |
| 2. Administración y utilidad | Pestañas por grupo, A&U activable por grupo, bloques Grupo + Subgrupo + Clasificación, a todo costo o A&U sobre costo directo puro |
| 3. Valor de reajuste | Valor proyectado; exige memoria de cálculo si es > 0 |
| 4. Tipo de aceptación | Por ítems, por grupos o zonas, todos los ítems |
| 5. Documentos soporte | Adjuntos (solo metadatos, límite 15 MB), documento final `.xlsx`, PDF de APU generado automáticamente al entrar al paso, envío a revisión, Revisado/Rechazar |

El panel lateral permite cambiar **tipo de solicitud**, **tracto sucesivo** y **categoría aplica APU**
para probar cada metodología. El selector **Rol** del encabezado alterna Requeridor / Negociador.

## Estructura

```
src/
  domain/   Reglas puras: cálculos, Pareto, A&U, validaciones, plantilla, documento
  data/     Repositorios (interfaces + localStorage) y catálogo semilla
  infra/    Excel con ExcelJS y PDF de APU con jsPDF (se cargan bajo demanda)
  state/    Reducer inmutable + contexto React con guardado automático
  ui/       Componentes y pasos
tests/      Pruebas Vitest
pruebas/    Escenarios manuales y archivos de carga masiva para la simulación
```

## Camino a Power Platform (cuando Code Apps esté habilitado)

1. Confirmar con el administrador de Power Platform que el ambiente tiene habilitadas las Code Apps
   y que los usuarios tienen la licencia requerida (verificar en la documentación vigente de Microsoft:
   <https://learn.microsoft.com/power-apps/developer/code-apps/overview>).
2. Instalar la CLI de Power Platform (`pac`) y autenticarse en el ambiente.
3. En la raíz del proyecto: `pac code init` (genera `power.config.json`) e instalar el SDK
   `@microsoft/power-apps`.
4. Agregar las fuentes de datos (`pac code add-data-source`) para las tablas de Dataverse o conectores
   equivalentes a procesos, ítems y catálogo/APU.
5. Implementar `ProcesoRepository` y `CatalogoRepository` (`src/data/repositorio.ts`) con los servicios
   generados e inyectarlos en `src/main.tsx`. `domain/` y `ui/` no cambian.
6. Probar con `pac code run` y publicar con `npm run build` + `pac code push`.

## Limitaciones conocidas del piloto

- Revisión con un único revisor (Negociador); sin aprobadores extra ni revisión en bloque.
- Sin solicitud de homologación de APU al equipo GIP ni creación de APU desde la interfaz.
- Los adjuntos no se almacenan (solo nombre, tamaño y categoría).
- Edición de ítems por modal (no edición en celda).
- Preguntas abiertas para el PO en `docs/SPEC.md` §14.
