# SPEC — Piloto «Ítems y cantidades» (GenIA) como Power Apps Code App

Versión 0.1 · Fuente: colección GenIA (work items de Azure DevOps indexados).
Cada regla cita la HU o bug de origen para trazabilidad.

---

## 1. Objetivo y alcance

Emular, en una Code App (React + TypeScript + Vite) ejecutable en local, el comportamiento
funcional del módulo **Ítems y cantidades (Presupuestación)** de GenIA
(Feature #908202, evoluciones #1049918, #1051124, #1067697).

**Dentro del alcance**

- Los 5 pasos del módulo: (1) Listado artículos y cantidades, (2) Administración y utilidad,
  (3) Valor de reajuste, (4) Tipo de aceptación, (5) Anexar documentos soporte (#1097168).
- Grilla de ítems, modales Agregar/Editar ítem, eliminación múltiple.
- Precio referente unitario por fuente, TRM, valor total, % participación, Pareto 80 %.
- Carga masiva (plantilla Excel), descarga de plantilla vacía y con datos, resumen de carga.
- Validaciones de continuidad por metodología A/B/C/D y reglas de ítems BIN.
- Subgrupo dentro de Grupo o zona con regla «todos o ninguno».
- A&U por Grupo + Subgrupo + Clasificación; valor total del proceso.
- Estados del módulo (En edición / En revisión / Finalizado / Rechazado) y modo solo lectura.
- Generación del documento final `003-Ítems y cantidades (presupuestación) <CRW>.xlsx`.

**Fuera del alcance (piloto)**

- Integración real con Dataverse, Ariba, ERP, Azure Blob Storage, módulo APU y equipo GIP.
  Se reemplazan por un repositorio local (`localStorage`) y un catálogo semilla.
- Flujo de aprobadores extra (AdminTRD, #1035986) y revisión en bloque (#1078400).
- Envío real de la solicitud de homologación al buzón del equipo GIP y notificación por correo
  (#1059057 C2, C5): el piloto registra la solicitud en el proceso y simula la respuesta del equipo GIP
  con el botón «Simular respuesta del equipo GIP» del panel «Parámetros de simulación (piloto)».
- Creación/particularización de APU desde la interfaz (#1056825).
- Envío de estructura a Ariba (#1094485).

---

## 2. Actores y estados

| Actor | Acciones |
|---|---|
| Requeridor (primer revisor) | Diligencia los 5 pasos, guarda y envía a revisión |
| Revisor (p. ej. Negociador) | Marca «Revisado» o «Rechazar» con observación obligatoria |

Estados (#995452, #1078400, #1082079):

```
En edición ──Enviar a revisión──▶ En revisión ──Revisado (último revisor)──▶ Finalizado
     ▲  ▲                            │  │                                         │
     │  └──────────Rechazar──────────┘  │ (estado Rechazado → editable)           │
     └──────────────Editar (Requeridor)─┴─────────────────────────────────────────┘
```

- Solo en **En edición** (o **Rechazado**) se habilitan: Agregar ítem, Cargar plantilla, Editar,
  Eliminar, edición de pasos 2-5 (#1075900, #985882).
- **Editar** (barra «Estado del documento», solo Requeridor, solo en **En revisión** o **Finalizado**):
  previa confirmación, devuelve el módulo a **En edición** conservando ítems, A&U, reajuste,
  aceptación y adjuntos; registra «Devuelto a edición» en el historial y deja todos los pasos
  accesibles. Debe enviarse de nuevo a revisión con «Guardar y finalizar».
- En cualquier otro estado el módulo se muestra **en solo lectura**, con el listado visible
  (#1101667 criterio 4). La descarga de plantilla con datos y del documento sigue disponible.
- El piloto configura la secuencia de revisión como `Requeridor → Negociador`.

---

## 3. Datos del proceso (panel lateral)

Parámetros que condicionan las reglas (#960352, #1060517):

| Campo | Valores |
|---|---|
| ID (CRW) | texto |
| Tipo de solicitud | `NUEVA_NECESIDAD` \| `RENOVACION` |
| Tracto sucesivo / recurrente | sí / no |
| Categoría aplica elaboración de APU | sí / no |
| Presupuesto estimado UI | moneda (informativo) |

En el piloto estos parámetros se editan desde el panel para simular distintos procesos.

---

## 4. Modelo de datos

### 4.1 Artículo de catálogo (origen ERP)

| Campo | Tipo | Nota |
|---|---|---|
| codigo | entero 0–999 999 | clave |
| descripcion | texto | no editable en la grilla (#930449) |
| unidadMedida | texto | no editable |
| clasificacion | `BIN` \| `SER` \| `OBR` | Bienes / Servicios / Obra |
| apus | lista `{ id, tipo: HOMOLOGADO \| GENERICO, valor }` | APU disponibles en la BD |

### 4.2 Ítem del proceso

| Campo | Regla |
|---|---|
| id | generado |
| grupo (Grupo o zona) | texto ≤ 256 (#908329) |
| subgrupo | opcional, ≤ 100, requiere grupo (#1094478) |
| codigo | debe existir en catálogo (#908328, #1070571) |
| moneda | 3 letras, por defecto `COP` |
| trm | > 0; `COP` ⇒ 1 (#931463) |
| cantidad | > 0 (#1067887) |
| apuSeleccionadoId | uno de los APU del artículo (solo SER/OBR) |
| valorApuHomologado / valorApuGenerico | derivados del APU seleccionado |
| valorAplicativoBienes, valorOtrasFuentesInternas, valorFuenteExterna, valorConsultaMercado | ≥ 0, máx. 2 decimales |
| fuentePrecio | `APU_HOMOLOGADO` \| `APU_GENERICO` \| `APLICATIVO_BIENES` \| `OTRAS_FUENTES_INTERNAS` \| `FUENTE_EXTERNA` \| `CONSULTA_MERCADO` \| `OTRO` |
| valorOtro | obligatorio y > 0 si `fuentePrecio = OTRO` (#908326, #964332) |
| observaciones | texto libre, editable (#1008101) |
| pctAdministracion / pctUtilidad | opcionales, solo para precargar el paso 2 (#1056727) |

Unicidad: **Grupo + Código** (unique together, #908328, #908329).

### 4.3 Datos de pasos 2–5

- `aiu[clave]` con `clave = grupo | subgrupoNormalizado | clasificacion`:
  `{ modalidad: TODO_COSTO | AIU, pctAdministracion, pctUtilidad }`.
- `reajuste`: número ≥ 0.
- `tipoAceptacion`: `POR_ITEMS` \| `POR_GRUPOS` \| `TODOS` (#930430).
- `adjuntos`: `{ nombre, tamaño, categoria: MEMORIA_AIU | MEMORIA_REAJUSTE | SOPORTE }`.

---

## 5. Reglas de cálculo

| ID | Regla | Origen |
|---|---|---|
| C1 | **Precio referente unitario** = valor de la columna de la fuente elegida; `OTRO` ⇒ `valorOtro` | #908326 |
| C1b | **Fuentes ofrecidas** en el desplegable (`src/domain/fuentes.ts`): solo las permitidas en el proceso **y con valor diligenciado** (> 0; el aplicativo de bienes admite 0). Obra o servicio con APU en procesos B y C: solo «Valor APU homologado» o «Valor APU genéricos», según el APU seleccionado. Renovación (D): además «Otras fuentes internas». Categoría sin APU (A) o artículo sin APU en la base: fuentes internas, externas y de mercado. BIN: aplicativo de bienes y fuentes internas, externas y de mercado, nunca APU | #984743 C1-C2, #998575, #1101408 C1, #1026873, #1084477 C1 |
| C2 | **Valor total ítem** = TRM × Precio referente unitario × Cantidad, redondeado a 2 decimales | #931463 |
| C3 | **Costo directo** = Σ Valor total de todos los ítems | #1071439 |
| C4 | **% participación (grilla)** = Valor total ítem / Costo directo | #930449 |
| C5 | **Pareto**: solo ítems `SER`/`OBR` con valor total > 0. Base = Σ valor total de esos ítems. Ordenar desc. por valor total (empate: código asc.). Se marca cada ítem mientras el acumulado **antes** de sumarlo sea < 80 % (el ítem que cruza el umbral entra). `BIN` nunca es Pareto (celda vacía) | #908330, #984727, #1056723, #1084477 |
| C6 | **A&U** por clave Grupo + Subgrupo + Clasificación: `Adm = CD_clave × %Adm`, `Util = CD_clave × %Util`, ambas sobre el **costo directo puro** (sin base inflada) | #930428, #1071439, #1094479 C4 |
| C7 | **Valor total del proceso** = Costo directo + Σ Adm + Σ Util. El reajuste se reporta aparte como «Valor estimado de reajuste» | #1094479 C7 |
| C8 | **% participación (documento)** = Valor total ítem / Valor total del proceso | #1094479 nota (b) |
| C9 | Normalización de subgrupo: minúsculas, sin espacios extremos y espacios internos colapsados; se muestra el texto del primer ítem registrado | #1094478 |
| C10 | Porcentajes de plantilla: `"18,63%"` ⇒ 0,1863; número ≤ 1 ⇒ fracción; número > 1 ⇒ ÷ 100; fuera de 0–100 % ⇒ inválido | #1036632, #1056727 (decisión del piloto) |

Orden de la grilla: Grupo (alfabético, vacíos al final) → Subgrupo (alfabético) →
% participación desc. (#1094478 C1). Pestañas del paso 2 en orden alfabético (#1035988).

---

## 6. Paso 1 — Listado artículos y cantidades

### 6.1 Grilla (#930449, #1094478)

Columnas: ☐ · Grupo o zona · Subgrupo · Código · Descripción · Tipo ítem · Unidad · Moneda ·
TRM · Cantidad · APU homologado · APU genérico · Aplicativo bienes · Otras fuentes internas ·
Fuente externa · Consulta mercado · Precio referente unitario · Valor total · % participación ·
¿Es pareto? · Observaciones · Acciones.

- No editables en grilla: Descripción, Unidad, Valor total, % participación (#930449 C2).
- Ítems Pareto resaltados con color y filtro «Solo Pareto / No Pareto / Todos» (#908330 C2-C3).
- Columna Acciones: Editar; para BIN etiqueta **«Tipo BIN — No aplica APU»** (#1084477).
- Selección múltiple → botón «Eliminar seleccionados» visible solo con selección y
  confirmación (#930449 C7).
- Indicador «Presupuesto estimado» = valor total del proceso: costo directo + administración +
  utilidad de los grupos con A&U (§7); el reajuste solo se reporta. Con A&U muestra «Incluye A&U» y
  el desglose al pasar el cursor. El % de participación de la grilla sigue sobre el costo directo.
- Recalculo inmediato sin recargar (#930449 C5, #908330 C5).

### 6.2 Modal Agregar / Editar ítem (#908328, #1094478, #1058847, #1054587)

- Buscar por código: si existe, autocompleta descripción, unidad y clasificación; si no existe,
  muestra «El código no se encuentra registrado» y **limpia** los datos previos (#1058847).
- Subgrupo sin Grupo ⇒ «Para asignar un subgrupo, primero seleccione el Grupo o zona.»
- Si clasificación = BIN: no se muestran selector de APU ni campos APU (#1054587, #1084477);
  «Aplicativo bienes» obligatorio (admite 0); si la fuente ≠ Aplicativo bienes,
  Observaciones obligatorias como justificación.
- SER/OBR: selector de APU entre los disponibles del artículo; el valor rellena
  «APU homologado» o «APU genérico».
- `OTRO` habilita «Otro valor» (#964332).
- Duplicado Grupo + Código ⇒ error y no se guarda.
- **Observaciones obligatorias** en todo ítem agregado o editado en el modal (en BIN con fuente ≠
  Aplicativo de bienes prevalece el mensaje de justificación). La carga masiva no lo exige.
- Con metodología B, C o D, un SER/OBR con APU disponibles exige seleccionar uno: «Seleccione el APU
  del ítem: en este proceso los ítems de obra o servicio con APU disponible deben tener uno seleccionado».
- TRM y valores de referencia admiten **máximo 2 decimales** (también en la carga masiva y en «Asignar TRM»).
- «Guardar» siempre está habilitado: al pulsarlo muestra el resumen de errores arriba, marca cada
  campo inválido y lleva el foco al primero. Los campos obligatorios se marcan con `*`.
- Se retiró el modal «Aplicar a todos los ítems» que se ofrecía al guardar (#908326): no se usa.

### 6.3 Plantilla de carga masiva (#908329, #941758, #1094478, #1036628, #1041899, #1042814, #1102012)

Encabezados (lectura **por nombre de encabezado**, no por posición):

`Código del ítem | Grupo o zona | Subgrupo | Cantidad | Moneda | TRM | Valor APU homologado |
Valor APU genérico | Valor aplicativo de bienes | Valor otras fuentes internas |
Valor fuente externa | Valor consulta al mercado | Precio referente unitario | Otro valor |
Porcentaje administración | Porcentaje utilidad | Observaciones | ¿Es pareto?`

- «Precio referente unitario» contiene el **nombre de la fuente** (lista desplegable en Excel);
  «¿Es pareto?» solo se exporta (se ignora al cargar).
- Plantilla vacía o con los datos actuales (exportación).
- Una plantilla sin columna Subgrupo se acepta y deja el subgrupo vacío.

Validaciones por fila (un error rechaza solo esa fila, #1067887 C5):

| Regla | Mensaje |
|---|---|
| Código vacío / no numérico (tras quitar espacios) / fuera de 0–999 999 | `El código del ítem debe ser numérico entre 0 y 999999` |
| Código inexistente en catálogo | `El artículo <código> no se encuentra en la base de datos` |
| Cantidad vacía, 0 o negativa | `La cantidad debe ser mayor que cero` |
| Grupo > 256 | `El grupo o zona supera 256 caracteres` |
| Subgrupo sin grupo | `Para asignar un subgrupo, primero seleccione el Grupo o zona` |
| Subgrupo > 100 | `El subgrupo supera 100 caracteres` |
| Moneda ≠ 3 letras | `La moneda debe tener 3 caracteres` |
| Valores negativos o no numéricos | `El campo <campo> debe ser un número mayor o igual a cero` |
| Fuente no permitida | `El precio referente unitario debe ser una de las opciones permitidas` |
| Fuente elegida sin valor válido en su columna | `La columna <columna> debe tener un valor para la fuente seleccionada` |
| TRM o valor con más de 2 decimales | `La TRM admite máximo 2 decimales` / `El campo <campo> admite máximo 2 decimales` |
| Duplicado Grupo+Código (en el archivo o con existentes) | `El ítem <código> ya existe en el grupo <grupo>` |
| Grupo del archivo con filas con y sin subgrupo | `En el grupo <grupo> todos los ítems deben tener subgrupo o ninguno` |

Comportamiento:

- Sin límite de registros (bug 256 registros, #1042814).
- Las filas válidas se **anexan** conservando el orden del archivo; no reemplazan grupos
  existentes (#1097833, #908329 C4).
- Botón **«Carga masiva»** abre un modal guiado en tres pasos: (1) descargar la plantilla vacía o
  con los ítems actuales, (2) reglas para diligenciarla, (3) arrastrar o seleccionar el `.xlsx`
  (máx. 10 MB) con vista del archivo elegido antes de procesar.
- Resultado en el mismo modal (#1102012): veredicto (exitosa / parcial / sin ítems cargados), indicadores
  de registros analizados, cargados, con errores de validación y códigos GIP no encontrados, tabla
  de errores por **número de fila del Excel** filtrable (Todos / Validación / GIP) y descarga del
  reporte de errores en Excel. Archivos de prueba en `pruebas/carga-masiva/`.
- Los % Adm/Util de la plantilla se precargan en el paso 2 por clave (#1094479 C2).

### 6.4 Continuar al paso 2 — validaciones (#1060517, #1084527, #1094478)

Se ejecutan al pulsar **Continuar** y siempre se muestra el modal de validaciones: si alguna falla,
indica qué corregir y no se avanza; si todas pasan, confirma «El listado cumple todas las
validaciones» y avanza solo con **«Continuar al paso 2»** («Revisar listado» se queda en el paso 1).
**Actualización:** si todas las validaciones se cumplen, «Continuar» avanza directamente al paso 2 sin
ventana. Si hay incumplimientos se abre la ventana compacta **«Antes de continuar»**: muestra solo los
puntos por corregir (agrupados en «Presupuesto» y «Datos de los ítems» cuando hay de ambos), cada uno
con un título en lenguaje del usuario, la acción a seguir y los ítems afectados como fichas que abren el
ítem para editarlo (máximo 12 visibles y «+N más»). No usa la jerga «Tipo A/B/C/D» ni códigos internos.

1. **Subgrupo «todos o ninguno»**: «En los grupos [lista] todos los ítems deben tener subgrupo o
   ninguno debe tenerlo. Revise los ítems: [códigos].»
2. **BIN**: justificación en Observaciones si la fuente ≠ Aplicativo bienes.
3. **Metodología** según proceso:

| Tipo solicitud | Tracto sucesivo | Categoría aplica APU | Metodología |
|---|---|---|---|
| cualquiera | cualquiera | no | **A** |
| Nueva necesidad | no | sí | **B** |
| Nueva necesidad | sí | sí | **C** |
| Renovación | cualquiera | sí | **D** |

| Validación | Regla | Aplica a |
|---|---|---|
| A — Valor referencia | Precio referente unitario > 0 (ítems BIN con fuente Aplicativo de bienes admiten 0) | todos |
| B — Todos con APU | Cada ítem tiene ≥ 1 APU disponible en la BD | SER/OBR |
| Selección APU | Ítem con APU disponibles sin selección, o con genérico seleccionado existiendo un homologado (#1084527 C2) | SER/OBR (B, C, D) |
| Precio desde el APU | Con APU seleccionado, el precio referente es el valor de ese APU (homologado ⇒ «Valor APU homologado», genérico ⇒ «Valor APU genéricos»). Sin APU seleccionado lo reporta «Selección APU» | SER/OBR (B, C) |
| C — Pareto homologado | Ítem Pareto sin APU homologado disponible → «Solicitar homologación al equipo GIP» (si el homologado existe pero no está seleccionado, lo reporta «Selección APU») | SER/OBR Pareto |
| C — En espera de homologación | Ítem Pareto con solicitud de homologación pendiente: «En espera de respuesta del equipo GIP». Bloquea el paso 2 hasta que se homologue (#1059057 C3, #1084527 C7) | SER/OBR Pareto |
| C — No Pareto con APU | Ítem no Pareto con algún APU disponible (genérico u homologado) | SER/OBR no Pareto |
| D — Valor APU | Ítem con algún APU disponible en la BD | SER/OBR |
| D — Histórico | Precio referente unitario = «Otras fuentes internas» (#1084527 C6; ya no se exige el valor histórico) | SER/OBR |

**Qué ítems exigen APU homologado** (validado contra la colección GenIA: HU #1060517, #1084527,
#1056825 C6, #984727, #1084477 y Bug #1102211):

- **Tracto sucesivo / recurrente, nueva necesidad, categoría con APU (C):** solo los ítems **Pareto**
  de obra o servicio (el Pareto se calcula sin BIN). Los ítems SER/OBR fuera del Pareto admiten APU
  genérico u homologado (homologado si existe). El modal del ítem no bloquea el genérico: la exigencia se
  evalúa al pulsar «Continuar» con el Pareto de la lista completa.
- **Sin tracto sucesivo (B) y renovación con o sin tracto sucesivo (D):** ningún ítem exige
  homologado; todos los SER/OBR requieren algún APU y, si existe un homologado, debe seleccionarse.
- **Categoría sin APU (A) y bienes (BIN) en cualquier metodología:** no requieren APU.

Cada incumplimiento se presenta como «título + acción + fichas de ítems» (ver `TEXTOS` en
`src/domain/validaciones.ts`); los códigos A/B/C/D son internos y no se muestran.

**Solicitud de homologación de APU** (`src/domain/homologacion.ts`; HU #1059057, #1084527 C7, #1093825):

1. En tracto sucesivo, la tarjeta «Ítems del Pareto sin APU homologado» de la ventana «Antes de
   continuar» ofrece «Solicitar homologación al equipo GIP». Se envía desde la misma ventana, sin
   otra confirmación, con el aviso «Solicitud de homologación enviada al equipo GIP».
2. Se registra una solicitud por código (`solicitudesHomologacion`: código, APU genérico, fecha,
   solicitante, estado). Ítems sin APU genérico no generan solicitud.
3. La ventana se actualiza: los ítems pasan a «Ítems en espera de homologación» y su insignia en la
   columna Acciones a «Pendiente de homologación». Se puede seguir editando, pero no avanzar.
4. «Simular respuesta del equipo GIP» (panel de simulación, con el módulo en edición) crea el APU
   homologado como copia del genérico con su propio código GIP (`APU-HOMOLOGADO-<código>-GIP01`,
   numerado por artículo), deja inactivo el genérico y
   pasa los ítems que lo usaban al homologado y a «Valor APU homologado» (#1059057 C7). En el sistema
   real (#1093826) el correo indica eliminar y volver a agregar el ítem; el piloto lo actualiza solo.
5. Si se eliminan del listado todos los ítems de un código, su solicitud pendiente se descarta.

---

## 7. Paso 2 — Administración y utilidad (#930428, #1094479, #1035988)

- Pregunta global «¿Los ítems tienen administración y utilidad?». «Sí» marca todos los grupos con
  A&U; «No» deja todo el proceso a todo costo.
- Una pestaña por Grupo o zona (orden alfabético) con la marca «A&U» o «Todo costo» y el conteo
  «Grupos con A&U: n de m». **Cada grupo decide** con «¿Este grupo tiene administración y
  utilidad? Sí / No»: hay procesos con grupos con A&U y grupos a todo costo.
- En un grupo con «Sí», un bloque por Subgrupo + Clasificación con % Adm y % Util; en uno con «No»,
  sus bloques quedan a todo costo. Marcar «No» en un grupo con porcentajes pide confirmación.
- Para continuar: al menos un grupo con A&U (si la respuesta global es «Sí»), porcentajes en cada
  grupo marcado y memoria de cálculo si hay porcentajes.
- Muestra costo directo, administración, utilidad y total del bloque (C6).
- Si se vuelve al paso 1 y cambian los ítems, los bloques se recalculan; se conservan los
  porcentajes de las claves que siguen existiendo.
- Resumen: costo directo, A&U total, valor total del proceso (C7).

## 8. Paso 3 — Valor de reajuste (#930426)

- Campo numérico ≥ 0 con la alerta: «Si, durante la ejecución del contrato, tus ítems tendrán
  reajuste de precio, ingresa el valor adicional proyectado de pago por reajustes.»
- Si el valor es > 0, la memoria de cálculo del reajuste es obligatoria en el paso 5.

## 9. Paso 4 — Tipo de aceptación (#930430)

- Lista: «Aceptación por ítems», «Aceptación por grupos o zonas», «Aceptación de todos los
  ítems». Obligatoria para finalizar.

## 10. Paso 5 — Anexar documentos soporte (#998574, #930428 C5, #930426)

- Texto guía: «Carga los documentos soporte necesarios: memorias de cálculo de APU, soporte del
  aplicativo de bienes o cotizaciones de mercado. Puedes cargar archivos .zip. Asegúrate que el
  peso del total de los archivos no supere 15MB».
- Obligatorios: memoria de cálculo de A&U si hay algún bloque AIU con % > 0; memoria de
  reajuste si reajuste > 0.
- Previsualizar/descargar documento final (#908333) y **Guardar y enviar a revisión**.
- Al entrar al paso, GenIA **genera automáticamente el PDF de APU** (§16) si hay ítems con APU
  seleccionado, lo lista junto al Excel con su descarga y avisa con un mensaje. Se regenera solo si
  cambiaron los ítems o los APU desde la última generación. Se retiró el botón «PDF APU» del paso 1.
- En el piloto los archivos se guardan solo como metadatos (nombre, tamaño, categoría).

## 11. Documento final (#1094479 C6-C7, #1101667)

Libro `003-Ítems y cantidades (presupuestación) <CRW>.xlsx`:

- Hoja **RESUMEN**: CRW, fecha, tipo de aceptación, valor costo directo, administración,
  utilidad, valor total del proceso, valor estimado de reajuste.
- Hoja **Ítems y cantidades**: columnas Grupo o Región · Subgrupo · Código · Descripción · Tipo ·
  Unidad · Moneda · TRM · Cantidad · Valor unitario · Valor total · % Participación.
  Orden: Grupo → Subgrupo → % participación desc. → código asc. Filas «Subtotal [Subgrupo]» y
  «Subtotal [Grupo]»; Σ subtotales de grupo = costo directo. Cierra con «VALOR TOTAL DEL
  PROCESO» y bloques «Costo directo / Administración / Utilidad [Grupo],[Subgrupo],[Clasif.]».
- Hoja **Documentos Soporte**: lista de adjuntos, incluido el PDF de APU generado.

## 12. Requisitos no funcionales

- Colores dentro de la paleta EPM: verdes corporativos para acciones e insignias de APU (homologado
  en verde bosque, genérico en verde cítrico), notas informativas con borde verde cítrico y foco de
  teclado en verde oscuro; el ámbar/naranja de la paleta complementaria se usa solo como acento
  (aviso de ítems Pareto, «Seleccionar APU», estados pendientes). No se usan azules.
- El encabezado principal y la tarjeta «Estado del documento» (barra de estado + pasos) quedan
  fijos arriba al desplazarse; tras ~100 px se compactan y vuelven a su tamaño cerca del inicio. En
  pantallas de menos de 640 px de alto la tarjeta deja de ser fija.

- Carga del paso 1 con ≥ 500 ítems en < 10 s sin bloquear la UI; Pareto calculado en
  O(n log n) y memoizado (#1083998).
- Encabezado «GenIA» en todos los pasos (#1097168).
- Persistencia: al reingresar se muestra el listado guardado (#1101667).
- Accesibilidad: controles con etiqueta, navegación por teclado en modales.

## 13. Arquitectura del piloto

```
src/
  domain/       Reglas puras (cálculos, Pareto, A&U, validaciones, plantilla)  ← probadas
  data/         ProcesoRepository (interfaz) + LocalStorageRepository + catálogo semilla
  infra/        Excel (ExcelJS): leer/escribir plantilla y documento final
  state/        Reducer inmutable del módulo + contexto React
  ui/           Componentes y pasos
```

Para migrar a Power Platform: implementar `ProcesoRepository` y `CatalogoRepository` con los
servicios generados por `pac code add-data-source` (Dataverse o SQL) sin tocar `domain/` ni `ui/`.

## 14. Preguntas abiertas para el PO

1. ¿El reajuste suma al «Valor total del proceso» o solo se reporta? (piloto: solo se reporta).
2. ¿El % participación de la grilla se calcula sobre costo directo o sobre valor total del
   proceso? (piloto: costo directo; documento: valor total del proceso).
3. Clasificación `OBR`: ¿existe como tipo de artículo o Obra se modela como SER?
4. Mensaje literal de la validación D (las HU #1084527 ajustan la regla y no se recuperó el texto
   completo).

---

## 15. Iteración V2 (UI de GenIA y ajustes funcionales)

La V2 es la única versión del módulo. Cambios respecto a las secciones anteriores, tomados de capturas de la app en Power Apps,
de la plantilla real `items_y_cantidades0021.xlsx` y del documento real `003-Ítems y cantidades (presupuestación) CRW326608.xlsx`:

| Tema | Regla V2 |
|---|---|
| Plantilla | Encabezados reales: `Codigo del item`, `Valor APU genéricos`, `Valor fuente interna`, `Valor investigacion del mercado`, `TRM` tras el precio, `Código GIP APU Homologado`, `Código GIP APU Genérico`. Se aceptan también los encabezados anteriores |
| Fuentes de precio | Lista de SharePoint vigente: Valor APU homologado, Valor APU genéricos, Valor aplicativo de bienes, Valor de referencia fuente interna, Valor de referencia fuente externa, Valor investigación del mercado. No existe «Otro» |
| Código GIP | Selecciona el APU del ítem; si no existe para el ítem, la fila se rechaza y se cuenta en «Registros GIP no encontrados» |
| Prioridad APU | Si el ítem tiene APU homologados disponibles, no se permite seleccionar un APU genérico |
| SER/OBR | No registran valor en «Aplicativo de bienes» ni lo usan como fuente |
| Validaciones | Sin ventana si todo se cumple; si no, ventana «Antes de continuar» con solo los incumplimientos («Presupuesto»: precio referente, subgrupos, APU, Selección APU; «Datos de los ítems»: bienes) y fichas para editar cada ítem |
| Paso 2 | Pregunta «¿Los ítems tienen administración y utilidad?»; con «Sí», cada grupo indica si tiene A&U (§7), porcentajes por Grupo + Subgrupo + Clasificación y carga de la memoria de cálculo en el mismo paso; «Cancelar administración y utilidad» descarta porcentajes y memoria |
| Paso 3 | La memoria de cálculo del reajuste se carga en el paso 3 cuando el valor es > 0 |
| Paso 4 | Tres tarjetas seleccionables |
| Paso 5 | Carga de soportes, «Previsualizar» (pestañas Resumen / Ítems y cantidades / Documentos soporte) y «Guardar y finalizar» |
| TRM | Modal «Asignar TRM»: valor global por moneda; opción de TRM particular por ítem |
| Navegación | Saltar a una etapa no alcanzada muestra «Debe completar las etapas anteriores antes de ingresar a esta etapa»; cada «Continuar» confirma «Información guardada de manera exitosa» |
| Documento | Hoja RESUMEN con 9 indicadores (incluye cantidad de ítems, número de grupos y «¿Estimación a partir de APU?»); hoja de ítems con encabezado de empresa/CRW/requeridor/fecha y bloque «VALORES DE REFERENCIA» |

Mejoras de UX del piloto frente a la app actual: mensajes de error explícitos en lugar de botones deshabilitados sin explicación,
pestañas de la previsualización arriba, filtro «Solo Pareto» y orden por % de participación en la grilla, columna Acciones fija
con insignia de estado del APU, selección de todos los ítems visibles, desplazamiento horizontal nativo de la grilla y apertura del
modal de validaciones en la pestaña con incumplimientos.

---

## 16. PDF de APU (`003-APU Ítems y cantidades <CRW>.pdf`)

Se genera en el navegador (jsPDF) al llegar al paso 5; en el estado solo se guardan fecha, firma de
los datos y número de APU, y el archivo se reconstruye al descargarlo. Estructura (A4):

1. **Portada**: «ANÁLISIS DE PRECIOS UNITARIOS (APU)», CRW, objeto, requeridor, fecha de
   generación, metodología, número de APU incluidos y valor total.
2. **Índice de APU seleccionados**: N°, código, ítem, unidad, grupo/subgrupo, cantidad, tipo de APU,
   código GIP, valor unitario y marca Pareto; en el orden del documento final.
3. **Notas**: SER con APU disponible sin seleccionar (no incluidos) y número de ítems BIN (no aplica).
4. **Fichas** (una por APU): datos del ítem, tipo, planta y fecha del APU; tabla de insumos por
   capítulo con costo directo unitario y valor total (cantidad × valor unitario).

Cabecera «GenIA | epm» con el CRW y pie «Página x de y». En el piloto el desglose por capítulos es
simulado: Materiales 45 %, Mano de obra 30 %, Equipo y herramienta 15 %, Transporte 10 % del valor
del APU.
