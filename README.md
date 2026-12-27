<p align="center"><img src="docs/logo.svg" width="120" alt="Logo de Manos al aire"></p>

# Manos al aire

**Mezcla sin tener una mesa.** Una mesa de DJ que se toca con las manos frente a la cámara, con el mouse, con el dedo o con el teclado. Funciona en el navegador y no hay que instalar nada.

![Manos al aire](docs/anuncio.png)

## Qué trae

- **Cuatro mesas:** Controlador, Club, Vinilo y Pads.
- **Manos en el aire:** junta el pulgar con el índice para tomar una perilla, un volumen o un disco. La imagen de la cámara se procesa en tu equipo y no se envía a ninguna parte.
- **Tu música:** arrastra tus canciones y sonidos. Quedan guardados en el navegador, y la mesa les mide el tempo, el tono y el volumen.
- **Mezcla automática:** eliges varias canciones y la mesa las une sola, a tiempo. Puedes tomar cualquier control cuando quieras.
- **Estudio:** una modalidad para hacer canciones, parecida a FL Studio pero más fácil. Graba voz y tiene autotune.
- **Grabación:** guarda tu mezcla en audio o en video vertical.
- **Temas incluidos:** música original creada con código, lista para mezclar.

![El Estudio](docs/captura-estudio.png)

## Cómo probarla en tu computador

Necesitas [Node.js](https://nodejs.org). En la carpeta del proyecto:

```
node servidor.js . 8123
```

Después abre `http://localhost:8123` en Chrome o Edge. La cámara y el micrófono solo funcionan en `localhost` o en un sitio con https.

## Qué no funciona fuera de Claude

La página nació dentro de Claude. La parte de **Mi Spotify**, que trae tus listas, usa la conexión de Claude con Spotify y fuera de ahí no aparece. Todo lo demás funciona igual.

## Piezas de otras personas

Están detalladas en [licencias.txt](licencias.txt): MediaPipe y TensorFlow Lite (Apache 2.0), lamejs (LGPL 3.0) y las tipografías Archivo y Chivo Mono (SIL Open Font 1.1).

## Privacidad

- La cámara y el micrófono se procesan en tu equipo. La página no envía imagen, sonido ni canciones a ningún servidor.
- Tus canciones, sonidos y ajustes quedan guardados solo en tu navegador.
- La página no carga nada de otros sitios: los programas, las tipografías y los modelos van dentro de esta carpeta.

## Licencia

El código de Manos al aire y su música incluida están bajo la [licencia MIT](LICENSE). Las piezas de otras personas mantienen sus propias licencias, detalladas en [licencias.txt](licencias.txt).
