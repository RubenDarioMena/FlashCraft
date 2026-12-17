# FlashCraft CAD móvil · Ciclo 2

La referencia canónica es Rotor 7c, elegida en [9a1fd9e](https://github.com/RubenDarioMena/FlashCraft/commit/9a1fd9e765a9b90729c26d40c8731d71f2cf14fd). Las versiones anteriores se conservan en el [archivo del primer ciclo](../mobile-archive-01/). La numeración de propuestas vuelve a **1**. El número de versión de Android sigue avanzando de forma independiente.

## Orden propuesto para las 18 herramientas pendientes

| Propuesta | Herramientas | Qué probar primero |
|---|---|---|
| 1 | Mover | Seleccionar uno o varios cuerpos en el lienzo y el navegador. Trasladar y girar con valores precisos. Cancelar y deshacer sin desplazar otros cuerpos. |
| 2 | Unir, Restar, Intersecar | Distinguir el cuerpo objetivo de las herramientas, poder conservarlas y avisar cuando no hay solape. |
| 3 | Sección, Dividir | Inspeccionar un corte sin alterar la pieza. Reutilizar el plano y elegir qué fragmentos conservar al dividir. |
| 4 | Simetría de croquis, Simetría de cuerpos | Diferenciar un eje del croquis y un plano de reflexión. Evitar duplicados sobre el eje. |
| 5 | Patrón lineal, Patrón circular | Repetir una selección por dirección o alrededor de un eje. Previsualizar cantidad, separación y extensión. |
| 6 | Spline, Barrido | Editar puntos de paso y usar una cadena continua como trayectoria. Mostrar dónde empieza el barrido. |
| 7 | Transición, Desmoldeo | Ordenar perfiles y evitar torsiones en una transición. Identificar caras y plano neutro en desmoldeo. |
| 8 | Componente, Fijar, Junta, Contacto | Organizar cuerpos, crear grupos rígidos, comprobar grados de libertad y detener el movimiento al entrar en contacto. |

En el ciclo 1, Unir, Cortar e Intersecar ya existen como resultados de Extruir y Revolución. El paso 2 cubre la operación independiente sobre cuerpos existentes.

Cada propuesta debe probar selección y cambio de referencias, vista previa, validación, cancelar, aplicar, deshacer, rehacer y reapertura en móvil. Los pasos son una propuesta de trabajo, sin fechas comprometidas.
