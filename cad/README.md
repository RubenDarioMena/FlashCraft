# FlashCraft CAD (móvil)

Editor CAD paramétrico táctil para FlashCraft. El motor es SolidCraft, sin su interfaz, compilado a WebAssembly. La interfaz es propia y táctil.

Estado: **interfaz Glyph sobre el motor real**. Croquis con cotas, restricciones y grados de libertad; extruir, revolución, redondeo, chaflán, agujero, vaciado, empujar o tirar; parámetros con teclado de expresiones; historial; exportar STL, 3MF y STEP. El prototipo de la dirección está en `designs/glyph/`.

## Revolución y siete interfaces móviles

Al terminar un croquis cerrado, elige **Revolución** en la vista previa de Extruir. También está en **Más → Crear**. Usa el último croquis. Elige un perfil, un eje local X/Y o una recta del croquis, y un ángulo en grados (0,01–360). Si hay cuerpos, puedes unir, cortar o intersecar. El perfil debe quedar a un lado del eje. La vista previa se descarta con Cancelar y se conserva con Aplicar.

Las siete entradas en `designs/mobile/1.html` a `7.html` usan la misma app real. Panel agrupa las tareas en pestañas, Órbita despliega herramientas en círculo, Taller organiza el trabajo por etapas, Plano muestra una paleta lateral y parámetros, Historial pone las operaciones editables junto al pulgar. En Taller, Archivo está en Proyecto. En todas, **Archivo → Ejemplo de revolución** abre un anillo parcial. Los diseños se guardan por separado en IndexedDB.

Desde la raíz, tras generar el motor, `node cad/designs/mobile/pack.mjs` compila la versión para alojamiento estático y divide el WASM comprimido para compartirlo entre las siete páginas. Publicar `designs/mobile/` como unidad. Servir por HTTP(S) para cargar el worker. Para probar la carpeta publicada, usar `node cad/designs/mobile/test.mjs URL_DE_LA_CARPETA/`. Los avisos del motor SolidCraft 0.58.2 y de Three.js están en `designs/mobile/licenses/`.

### Rotor 7a, 7b y 7c

Las tres variantes de `designs/mobile/` tienen guardados independientes. 7a reúne las entradas en un panel, 7b guía la selección paso a paso y 7c muestra una fila de opciones para el control activo. En 7c toca de nuevo el control para plegar la fila.

En **Revolución**, toca el semicírculo de la pieza inicial y después su diámetro. También puedes cambiar de croquis, elegir un perfil por su área y usar una recta, un eje local o una arista de la pieza. El ángulo abre el teclado compacto. En **Extruir**, elige el perfil, el sentido y la distancia. **Cancelar** restaura el modelo y **Aplicar** confirma una sola operación.

En 7a y 7c, **Crear → Plano** y **Croquis → Nuevo plano** abren el editor de dos filas. En 7a se ven las referencias juntas y el dial ajusta el valor cuando hay una cota. En 7c, elige una pestaña para ver sus opciones y usa el dial o **Tipo → Más** para cambiar de método. Puedes construir por desfase, ángulo, plano medio, tres puntos, tangencia, dos aristas, paralela por punto, perpendicular, eje y punto, normal en punto o posición en una trayectoria.

Toca la pieza para reemplazar la referencia activa. Los puntos se ajustan a vértices cercanos cuando el modelo los proporciona. Los demás quedan fijos en el espacio. El contorno dorado muestra el plano y la flecha marca su normal. Gira la pieza para revisar el cruce. La X descarta la vista previa y la palomita confirma el plano en el historial. Toca **Croquis en Plano 1** para usarlo de inmediato o elígelo más tarde desde **Croquis**.

Ejecuta `node cad/designs/mobile/operations.test.mjs URL_DE_LA_CARPETA/` con la carpeta servida por HTTP para probar la selección, la recuperación de un eje inválido, el teclado, las referencias de planos, su uso en croquis y el historial en tres tamaños móviles.

## Mediciones (8 dic 2026, SolidCraft v0.58.2)

| | |
| --- | --- |
| WASM | 143 MB sin comprimir, 40 MB gzip (el spike sobre 0.52.0 pesaba 111 MB: upstream creció) |
| Arranque en Chromium (Pixel 7 emulado, sin caché) | compilar 0.36 s, crear sesión 6 ms, página lista 0.5 s |
| Operaciones (ida y vuelta al worker, con mallas) | extrude 8 ms, fillet 24 ms, hole 53 ms, reconstruir W 60→80 72 ms |
| Contrato del motor | 11/11 (`npm run cad:test`) |
| Prueba de punta a punta en teléfono emulado | pasa (`npm run cad:e2e -- http://localhost:4191/`) |

Son medidas en un Mac M-series. En un teléfono de gama media cuenta con 3 a 5 veces más tiempo, y aún falta medir la memoria en un dispositivo real.

**Tamaño.** Agrupado por crate: el kernel solidcore ocupa ~33 MB, el motor ~16 MB y el código genérico (alloc/core/serde) ~34 MB. Se cuelan los códecs Rhino, IGES, FreeCAD y USD (~5 MB) porque el workspace de SolidCraft activa esas features de `cadmpeg-registry` a nivel global. Con flags solo se recortaría eso, y exigiría cambiar SolidCraft. La palanca real sería proponer upstream una feature «núcleo sin interfaz» que deje fuera dibujo técnico, render, movimiento, chapa, etc. `wasm-opt -Oz` quita un 12 % sin comprimir pero añade un 7 % comprimido (medido en el spike).

## Interfaz: Glyph

Viene del prototipo `designs/glyph/` (la dirección elegida tras descartar los cinco primeros diseños, que siguen en `designs/index.html` con su comparativa en `designs/INFORME.md`). Ideas que la definen:

- **Iconos que dibujan su resultado** (`src/ui/icons.js`): azul lo que crea la herramienta, gris el cuerpo existente, rojo las restricciones.
- **Dock al alcance del pulgar** solo con lo que funciona; el botón de rejilla lista todas las herramientas, también las que llegan después (mantener pulsado explica cada una).
- **Barras contextuales**: tocar una cara ofrece croquis aquí, empujar o tirar, agujero, vaciado y medir; tocar una arista, redondeo y chaflán; en el croquis, las restricciones que encajan con lo seleccionado.
- **Valores sobre la pieza**: cada operación se previsualiza en vivo (checkpoint del motor, se vuelve a ejecutar con cada cambio; Aplicar deja un solo paso de deshacer). La etiqueta se arrastra para ajustar o se toca para abrir el teclado de expresiones con chips de parámetros; la extrusión tiene una flecha que se arrastra.
- **Croquis 2D** dibujado desde `sketch.inspect` y `sketch.glyphs`: cotas editables (las que usan un parámetro lo muestran), glifos de restricción, aristas proyectadas en gris y el contador «N libres» / «Definido». Al terminar un croquis nuevo se abre Extruir con sus perfiles.

`src/main.js` solo dibuja y convierte toques en comandos; todo pasa por `CadClient`. `src/ui/expr.js` es solo la vista previa del teclado: la expresión final la evalúa el motor.

## Decisión: motor canónico, no el paquete web

Criterio del usuario: poder seguir actualizando a las nuevas versiones de SolidCraft.

| | Paquete web oficial (`solidcraft-web-X.zip`) | Fuente canónica + binding propio (elegido) |
| --- | --- | --- |
| Interfaz nueva | No se puede: el WASM es la app entera (interfaz egui + motor) y no expone una API JS del motor. Solo sirve en iframe con la interfaz de escritorio. | Sí: `CadEngine.execute(id, params)` sobre el registro de comandos. |
| Actualizar | Cambiar versión y SHA-256. | Cambiar el tag en `cad/engine/Cargo.toml` (`npm run cad:update`), compilar y pasar el test de contrato. |
| Acoplamiento | Total con su interfaz. | Mínimo: el registro de comandos (el mismo contrato que usan su CLI, MCP y los clientes Python/TypeScript) y cinco funciones públicas (`Session`, mallas de visualización, exportar, leer/escribir diseño). |
| Fork de SolidCraft | No. | **No.** Dependencias git fijadas a un tag de release. El spike del 28 nov parcheaba SolidCraft para recortar formatos; desde entonces upstream los hizo opcionales (`cadir`, `mesh-convert`), así que ya no hace falta. |

El paquete web no permite la interfaz nueva, que es obligatoria. Por eso la decisión es técnica, no de preferencia. Para actualizar sin fork, el binding vive aquí, fuera del repositorio de SolidCraft, y depende de él solo por tag.

SolidCraft publica releases muy seguido (de 0.52.0 a 0.58.2 en nueve días). Por eso la actualización está automatizada y protegida con un test de contrato.

## Estructura

```
cad/
  engine/               crate Rust `flashcraft-cad-engine` (workspace propio)
    Cargo.toml          SolidCraft por git + tag; perfil wasm-release
    rust-toolchain.toml el mismo Rust que esa release de SolidCraft
    src/lib.rs          CadEngine: execute, undo/redo, listCommands, displayMeshes, exportBytes, saveDesign, loadDesign
    build.sh            compila y genera pkg/ (app) y pkg-node/ (tests)
    contract.test.mjs   todo lo que la app espera del motor
  src/core/             núcleo de la app, independiente del diseño elegido
    engine.worker.js    el motor en un Web Worker (la interfaz no se congela)
    cad-client.js       API con promesas + eventos 'change' (estado + mallas)
    viewport.js         three.js, Z arriba, gestos táctiles, selección de caras/aristas por toque
    files.js            autoguardado (IndexedDB) y exportar (descarga o Documents en Android)
  src/main.js           la interfaz Glyph (dock, barras contextuales, etiquetas, teclado, croquis)
  src/ui/               iconos ilustrados y vista previa de expresiones
  designs/              prototipos de interfaz (cinco descartados y Glyph)
  index.html, vite.config.mjs
scripts/update-solidcraft.mjs
```

## Uso

```sh
npm run cad:engine   # compila el motor (la primera vez tarda; necesita wasm-bindgen-cli 0.2.129)
npm run cad:test     # test de contrato del motor
npm run cad:dev      # http://127.0.0.1:4190/ (y en la red local para probar en el teléfono)
npm run cad:build    # dist/cad/
```

Para servir CAD junto al portal, ejecuta `npm run build -- --require-cad` después de compilar el motor y abre `/cad/` en `npm run preview`. Los despliegues web preparan el motor mediante `npm run build:web`. La app Android conserva su build independiente con `npm run cad:apk`.

## Actualizar SolidCraft

```sh
npm run cad:update -- --check   # ¿hay release nueva? (sale con código 10 si la hay)
npm run cad:update              # sube a la última, ajusta el Rust, compila y pasa el contrato
```

Si el contrato falla, el test dice qué comando o campo cambió en upstream. Se arregla en `src/lib.rs` o en el núcleo JS, nunca en SolidCraft. Después se prueba la app y se hace commit de `cad/engine/` (Cargo.toml, Cargo.lock, rust-toolchain.toml).

## Selección en el viewport

El motor elige caras y aristas con un punto 3D del mundo, que ajusta a la cara o arista más cercana (`faces: [[x,y,z]]`, `edges: [[x,y,z]]`, `position`). El viewport convierte un toque en ese punto:

- **Cara**: raycast sobre la malla de visualización. Se resalta la región de triángulos unida sin cruzar un pliegue de más de 25°, que coincide con la cara B-rep.
- **Arista**: la arista dibujada más cercana al dedo en pantalla (18 px), si es visible. Se envía el punto más cercano de ese segmento y se resalta la cadena de segmentos que forma la arista (los arcos incluidos).
- **Croquis**: el toque se proyecta sobre el plano del croquis (`document.inspect` da su origen y ejes) y se convierte a coordenadas 2D.

## Aplicar y cancelar

Cada operación toma `edit.checkpoint` antes. **Cancel** hace `edit.restore_checkpoint` y **Done** lo descarta con `forget`. El panel «ajustar» es genérico: lee las entradas de la operación con `timeline.inspect` y las cambia con `parameters.change`. Sirve para cualquier operación y para editar el historial.

### Compás, Rotor y comparación por función

En las versiones 6 y 7, gira la corona superior izquierda y suelta. El sector más cercano al marco (45° hacia abajo y a la derecha) queda seleccionado. También se puede tocar un sector o enfocar la rueda y usar flechas. En croquis, Cota y Recortar ocupan el centro. Para recuperar el método de dibujo gira o toca la corona. Círculo admite centro y radio, extremos del diámetro y tres puntos.

`designs/mobile/comparar.html` muestra capturas de las siete versiones en nueve situaciones. Cada pantalla enlaza con su demo. Para regenerar las imágenes, sirve la carpeta estática y ejecuta `node cad/designs/mobile/screens.mjs URL_DE_LA_CARPETA/`. Este recorrido también verifica el ajuste angular y el círculo por tres puntos.
