# FlashCraft CAD (móvil)

Editor CAD paramétrico táctil para FlashCraft. El motor es SolidCraft, sin su interfaz, compilado a WebAssembly. La interfaz es propia y táctil.

**Esta rama compara Glyph y CAD Táctil sobre el motor real.** Croquis con cotas, restricciones y grados de libertad; extruir, redondeo, chaflán, agujero, vaciado, empujar o tirar; parámetros con teclado de expresiones; historial; exportar STL, 3MF y STEP. El prototipo de la dirección está en `designs/glyph/`.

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

## Comparar las interfaces en Android

Las dos apps son independientes. Cada una abre la placa de ejemplo si aún no tiene un diseño guardado. Para intercambiar una pieza, guarda una copia editable en **Archivo → Diseño** y ábrela en la otra app. Instalar o probar una variante no cambia los datos de la otra.

| Variante | Código | Identificador Android |
| --- | --- | --- |
| A · CAD Original | `bb837d3`, interfaz Glyph sin cambios respecto a `3f6c8fb` | `io.github.rubendariomena.flashcraft.cad.glyph` |
| B · CAD Táctil | `codex/cad-tactil` | `io.github.rubendariomena.flashcraft.cad.tactil` |

Prueba el mismo recorrido en ambas. Selecciona una arista de la placa, cambia el radio del redondeo de 3 a 2,5 mm y cancela. Luego crea un croquis circular sobre la cara superior, termina el croquis y usa Cortar. Comprueba si ves la pieza durante la edición y si puedes corregir la selección sin mover la cámara.

Con Node 22 o posterior, JDK 21, Android SDK 36 y las dependencias del motor indicadas abajo, ejecuta `npm ci`, `npm run cad:engine` y `npm run cad:apk` en la revisión de cada variante. El APK de prueba se genera en `cad/android/app/build/outputs/apk/debug/`. Son paquetes de desarrollo. Para actualizar una instalación existente hay que usar la misma clave de firma.

## Uso de CAD Táctil

- **Selección.** Elige Auto, Caras o Aristas. Si cambias el filtro justo después de tocar la pieza, la app vuelve a evaluar el mismo punto mientras la cámara siga en su sitio.
- **Herramientas.** El panel inferior se adapta a la selección. En horizontal pasa a la derecha. Más solo incluye herramientas implementadas. Mantén pulsado un icono para consultar su uso.
- **Ajuste.** Usa los botones + y − para cambiar valores numéricos en pasos de 0,5 mm. Si la cota contiene una expresión, toca el centro para editarla. Aplicar confirma la operación y Cancelar revierte su vista previa.
- **Verificación.** Con `npm run cad:dev` en ejecución, usa `npm run cad:e2e` y `node cad/tests/touch.mjs http://127.0.0.1:4190/`. La segunda prueba admite `CHROMIUM_PATH` para usar un Chromium instalado.

## Edición común a las dos variantes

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
  src/main.js           interfaz táctil, selección, valores, teclado y croquis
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
