# Pruebas de simulación

Material para recorrer el piloto de punta a punta con datos del catálogo de demostración
(`src/data/catalogo.ts`). El proceso de demostración (CRW000123) aplica APU y es una nueva necesidad
sin tracto sucesivo → **metodología B**: todos los ítems de obra o servicio (SER) deben tener APU
seleccionado y su valor como precio referente. La mayoría de los SER del catálogo tienen APU homologado
y genérico; los códigos **408531 a 408550 solo tienen APU genérico** (para simular la homologación);
los BIN no tienen APU. La metodología se cambia en el panel izquierdo, sección «Parámetros de
simulación (piloto)».

El desplegable «Precio referente unitario» solo ofrece las fuentes permitidas en el proceso y que
tienen valor. Con APU (sin renovación), un SER solo admite el valor de su APU seleccionado.

## 1. Escenarios para «Agregar ítem» (manual)

Usan los grupos **ZONA CENTRO** y **ZONA OCCIDENTE** para no chocar con los ítems de ejemplo ni con
el archivo `01` de carga masiva (no se admite el mismo código dos veces en el mismo grupo).
Todos los campos con `*` son obligatorios, incluidas las **Observaciones**.

| # | Código | Ítem | Datos a ingresar | Resultado esperado |
|---|---|---|---|---|
| E1 | 408493 | Excavación manual en material común (SER, M3) | Grupo `ZONA CENTRO`, subgrupo `Obra civil`, cantidad `12.5`, COP. APU homologado: `APU-HOMOLOGADO-408493-01` ($20.000.000). Precio referente: **Valor APU homologado**. Observaciones: «Cantidad según memoria de obra civil». | Se guarda. Insignia «APU homologado». Caso feliz de un SER. |
| E2 | 408527 | Estudio básico de recuperación de calor (SER, UN) | Grupo `ZONA CENTRO`, subgrupo `Obra civil`, cantidad `1`. Abra el selector de **APU genérico**: aparece el bloqueo por prioridad metodológica. Elija el homologado `APU-HOMOLOGADO-408527-02` ($231.000). Precio referente: **Valor APU homologado**. Observaciones: «Se usa el homologado más reciente». | No permite el genérico porque existe homologado. Con el segundo homologado se guarda. |
| E3 | 408449 | Tubería HD PE100 de 12 pulgadas (BIN, ML) | Grupo `ZONA CENTRO`, subgrupo `Suministro`, cantidad `250`, COP. Aplicativo de bienes `300000`. Precio referente: **Valor aplicativo de bienes**. Observaciones: «Valor del aplicativo de bienes vigente». | Se guarda. Los campos de APU no aparecen para BIN. |
| E4 | 292143 | Acero de refuerzo fy 420 MPa (BIN, KG) | Grupo `ZONA OCCIDENTE` (sin subgrupo), cantidad `3500`. Aplicativo de bienes `5200`, consulta al mercado `4950`. Precio referente: **Valor investigación del mercado**. Deje Observaciones vacías y guarde; luego escriba la justificación. | Primero: «Para ítems BIN con fuente distinta a Aplicativo de bienes, justifique en Observaciones». Con la justificación, se guarda. |
| E5 | 289636 | Transformador de distribución 75 kVA (BIN, UN) | Grupo `ZONA OCCIDENTE`, cantidad `2`, moneda **USD**, TRM `4012.355`. Aplicativo de bienes `9800`. Precio referente: **Valor aplicativo de bienes**. Observaciones: «Cotización en dólares». Guarde, corrija la TRM a `4012.35` y guarde de nuevo. | Primero: «La TRM admite máximo 2 decimales». Corregida, se guarda y el valor total se calcula en pesos con la TRM. |

### Validaciones adicionales para probar en el mismo modal

- Código `999999` → «El código no se encuentra registrado en el catálogo».
- Subgrupo sin grupo → «Para asignar un subgrupo, primero seleccione el Grupo o zona.»
- Repetir E1 (408493 en `ZONA CENTRO`) → «El ítem 408493 ya existe en el grupo ZONA CENTRO».
- Cantidad `0` → «La cantidad debe ser mayor que cero».
- Un SER sin APU seleccionado → «Seleccione el APU del ítem: en este proceso los ítems de obra o servicio con APU disponible deben tener uno seleccionado».
- Un SER con APU: el desplegable «Precio referente unitario» muestra «Seleccione primero el APU» hasta elegirlo y
  luego solo el valor de ese APU. «Fuente externa» o «Investigación del mercado» no aparecen aunque tengan valor
  (sí con la categoría sin APU, y «Otras fuentes internas» en renovación).
- Una fuente sin valor (p. ej. «Fuente externa» vacía) no aparece en el desplegable.
- Observaciones vacías en cualquier ítem → mensaje de campo obligatorio.
- Cualquier valor con 3 decimales → «admite máximo 2 decimales».

Al guardar con errores, el modal muestra el resumen arriba, marca cada campo en rojo y lleva el foco
al primero.

## 2. Archivos de carga masiva (`carga-masiva/`)

Se cargan desde **Paso 1 → Carga masiva → Cárguela**. La fila 1 es el encabezado.

| Archivo | Qué prueba | Resultado esperado |
|---|---|---|
| `01-valido-flujo-completo.xlsx` | 10 ítems (8 SER con APU homologado, 2 BIN) en ZONA NORTE y ZONA ORIENTE (con subgrupos) y ZONA SUR (sin subgrupos). Algunos SER traen código GIP. | 10 cargados, 0 errores. «Continuar» aprueba todas las validaciones del paso 1 y pasa directamente al paso 2. Base para recorrer los pasos 2 a 5 y ver el PDF de APU. |
| `02-errores-por-fila.xlsx` | Un error distinto por fila. | 2 cargados (filas 2 y 16) y 13 errores: código no numérico (3), artículo inexistente (4), cantidad 0 (5), fuente no permitida (6), BIN sin justificación (7), genérico con homologado disponible (8), BIN con fuente APU (9), fuente sin valor (10), 3 decimales (11), duplicado en el grupo (12), subgrupo sin grupo (13), % administración de 150 % (14), USD sin TRM (15). |
| `03-codigos-gip.xlsx` | Códigos GIP de APU. | 2 cargados (filas 2 y 6). 3 errores GIP: APU de otro ítem (3), genérico en la columna de homologado (4), código inexistente (7). 1 de validación: genérico válido, pero el ítem tiene homologado (5). |
| `04-subgrupos-todos-o-ninguno.xlsx` | Regla «todos o ninguno» por grupo; `Obra civil` y `OBRA CIVIL` cuentan como el mismo subgrupo. | 4 cargados y 1 error en la fila 4 (ítem de ZONA NORTE sin subgrupo). |
| `05-aiu-por-grupo.xlsx` | Porcentajes de A&U en ZONA NORTE y ZONA ORIENTE; ZONA SUR sin porcentajes. | 7 cargados. En el paso 2, ZONA NORTE y ZONA ORIENTE quedan con «A&U» y ZONA SUR con «Todo costo». |
| `06-moneda-extranjera.xlsx` | USD y EUR con TRM. | 2 cargados. Errores: TRM con 3 decimales (4), moneda `US` (5), USD sin TRM (6). |
| `07-volumen-500-items.xlsx` | 25 frentes × 20 ítems. | 500 cargados, 0 errores; aprueba el paso 1. Sirve para medir la grilla y el PDF de APU con muchas fichas. |
| `08-solo-apu-generico.xlsx` | Ítems que solo tienen APU genérico. | 7 cargados y 1 error (fila 7: «Valor APU homologado» en un ítem sin homologado). Sin tracto sucesivo aprueba el paso 1. Con «Tracto sucesivo» activo, 408531 y 408533 (Pareto) piden la homologación; ver sección 3. |

Para repetir una carga, use «Reiniciar proceso de demostración» en el panel izquierdo: las filas ya
cargadas se reportarían como duplicadas.

### Cómo se mantienen

- Las filas y los resultados esperados están en `casos.ts`.
- `npm run pruebas:generar` vuelve a crear los `.xlsx` con la misma plantilla que descarga la app.
- `tests/pruebas-carga-masiva.test.ts` carga cada archivo con el mismo lector de la app y verifica
  cantidades, filas y mensajes de error; si cambia una regla de validación, la prueba avisa.

## 3. Solicitud de homologación de APU (tracto sucesivo)

1. «Reiniciar proceso de demostración» y, en «Parámetros de simulación (piloto)», active
   **Tracto sucesivo / recurrente**.
2. Paso 1 → enlace «cargue datos de ejemplo» del listado vacío (o cargue `08-solo-apu-generico.xlsx`) y pulse **Continuar**.
3. La ventana «Antes de continuar» muestra «Ítems del Pareto sin APU homologado» con 408531 y 408533,
   que solo tienen APU genérico. Pulse **Solicitar homologación al equipo GIP**.
4. Aparece el aviso «Solicitud de homologación enviada al equipo GIP», la ventana pasa a «En espera de la
   homologación del equipo GIP» y en el listado esos ítems muestran «Pendiente de homologación».
   «Continuar» sigue bloqueado.
5. En el panel de simulación, **Simular respuesta del equipo GIP**: se crea el APU homologado
   (`APU-HOMOLOGADO-408531-GIP01`, mismo valor), el genérico queda inactivo, los ítems pasan a
   «Homologado» con «Valor APU homologado» y «Continuar» avanza al paso 2.
