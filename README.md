<p align="center"><img src="docs/logo.svg" width="120" alt="Logo de HandStudio"></p>

<h1 align="center">HandStudio</h1>

<p align="center"><b>Mezcla y crea música con tus manos.</b><br>
Una mesa de DJ que se toca con las manos frente a la cámara, y un Estudio para hacer canciones.<br>
Gratis, de código abierto y en el navegador.</p>

<p align="center"><a href="https://peepklas.github.io/handstudio/"><b>Abrir HandStudio</b></a> · <a href="https://peepklas.github.io/handstudio/docs/video/handstudio-anuncio-horizontal.mp4">Ver el video</a></p>

<p align="center"><a href="https://peepklas.github.io/handstudio/"><img src="docs/anuncio.gif" width="640" alt="HandStudio funcionando: la mesa, las manos en el aire, la mezcla automática y el Estudio"></a></p>

## Qué trae

- **Cuatro mesas:** Controlador, Club, Vinilo y Pads.
- **Manos en el aire:** junta el pulgar con el índice para tomar una perilla, un volumen o un disco. También se usa con el mouse, con el dedo o con el teclado.
- **Tu música:** arrastra tus canciones y sonidos. Quedan guardados en el navegador, y la mesa les mide el tempo, el tono y el volumen.
- **Mezcla automática:** eliges varias canciones y la mesa las une sola, a tiempo. Puedes tomar cualquier control cuando quieras.
- **Estudio:** una modalidad para hacer canciones, parecida a FL Studio pero más fácil. Graba voz, tiene autotune y exporta en MP3.
- **Grabación:** guarda tu mezcla en audio o en video vertical.
- **12 temas incluidos:** música original creada con código, lista para mezclar.

![La mesa de HandStudio](docs/captura-mesa.png)

## Cómo probarla

**Lo más fácil:** abre [peepklas.github.io/handstudio](https://peepklas.github.io/handstudio/) en Chrome o Edge. No hay que instalar nada.

**En tu computador:** necesitas [Node.js](https://nodejs.org). Descarga este repositorio y, en su carpeta, corre:

```
node servidor.js . 8123
```

Después abre `http://localhost:8123` en Chrome o Edge. La cámara y el micrófono solo funcionan en `localhost` o en un sitio con https.

![El Estudio](docs/captura-estudio.png)

## Video

- [Anuncio horizontal](https://peepklas.github.io/handstudio/docs/video/handstudio-anuncio-horizontal.mp4)
- [Anuncio vertical](https://peepklas.github.io/handstudio/docs/video/handstudio-anuncio-vertical.mp4)

## Ideas y fallas

Si algo no funciona o se te ocurre una mejora, cuéntalo en los [issues](https://github.com/Peepklas/handstudio/issues). Sirve mucho saber con qué navegador y qué cámara la probaste.

Lo que ya se sabe que está flojo:

- En celular está poco probada.
- La mezcla automática mide mal las canciones que se aceleran mucho.

## Qué no funciona fuera de Claude

La página nació dentro de Claude. La parte de **Mi Spotify**, que trae tus listas, usa la conexión de Claude con Spotify y fuera de ahí no aparece. Todo lo demás funciona igual.

## Privacidad

- La cámara y el micrófono se procesan en tu equipo. La página no envía imagen, sonido ni canciones a ningún servidor.
- Tus canciones, sonidos y ajustes quedan guardados solo en tu navegador.
- La página no carga nada de otros sitios: los programas, las tipografías y los modelos van dentro de esta carpeta.

## Piezas de otras personas

Están detalladas en [licencias.txt](licencias.txt): MediaPipe y TensorFlow Lite (Apache 2.0), lamejs (LGPL 3.0) y las tipografías Archivo y Chivo Mono (SIL Open Font 1.1).

## Licencia

El código de HandStudio y su música incluida están bajo la [licencia MIT](LICENSE). Las piezas de otras personas mantienen sus propias licencias, detalladas en [licencias.txt](licencias.txt).

El proyecto antes se llamaba «Manos al aire».
