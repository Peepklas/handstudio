<p align="center"><img src="docs/logo.svg" width="110" alt="Logo de HandStudio"></p>

<h1 align="center">HandStudio</h1>

<p align="center"><b>Mezcla y crea música con tus manos.</b><br>
Una mesa de DJ que se toca frente a la cámara, y un Estudio para hacer canciones.<br>
Gratis, de código abierto y en el navegador.</p>

<p align="center">
  <a href="https://peepklas.github.io/handstudio/"><img src="docs/boton-abrir.png" height="46" alt="Abrir HandStudio"></a>
  &nbsp;
  <a href="https://peepklas.github.io/handstudio/docs/video/handstudio-anuncio-horizontal.mp4"><img src="docs/boton-video.png" height="46" alt="Ver el video"></a>
</p>

<p align="center"><sub><a href="LICENSE">Licencia MIT</a> · JavaScript sin frameworks · Chrome y Edge · Tu cámara no sale de tu equipo</sub></p>

<p align="center"><a href="https://peepklas.github.io/handstudio/"><img src="docs/anuncio.gif" width="640" alt="HandStudio funcionando: la mesa, las manos en el aire, la mezcla automática y el Estudio"></a></p>

## Pruébala en un minuto

1. Abre **[peepklas.github.io/handstudio](https://peepklas.github.io/handstudio/)** en Chrome o Edge, en un computador. No hay que instalar nada.
2. Elige **Usar mis manos** y acepta la cámara. Si prefieres, elige **Usar mouse o pantalla**.
3. Dale play a los dos platos y mueve el crossfader. El botón **Guía** te enseña a mezclar paso a paso.

## Qué trae

### Cuatro mesas

Cada una imita un tipo de equipo, no una marca. Se cambian con un clic y la música sigue sonando.

![Las cuatro mesas: Controlador, Club, Vinilo y Pads](docs/mesas.jpg)

### Se toca con las manos

La cámara sigue tus dos manos. La mesa las dibuja como guantes sobre los controles y te dice qué estás moviendo.

<p align="center"><img src="docs/manos.gif" width="640" alt="Dos manos toman una perilla, un volumen y el crossfader en el aire"></p>

| Gesto | Qué hace |
| --- | --- |
| **Pellizco** | Junta el pulgar con el índice para tomar una perilla, un volumen o un disco. Mueve la mano o gira la muñeca para cambiarlo. |
| **Toque** | Baja el índice de golpe, como en una tecla, para tocar un pad o un botón. |
| **Mano arriba** | Abre la mano sobre la mesa y súbela: la música se cierra de a poco. Bájala y cae. |

En **Ajustes** puedes calibrarla a tu mano, cambiar la sensibilidad y el alcance, y elegir qué cámara usar.

### O se mezcla sola

Eliges varias canciones y la mesa las une a tiempo. Mueve los mismos controles que moverías tú: el crossfader, los graves, los filtros y el tempo. Si tomas un control, ese control es tuyo.

![La mezcla automática en tres pasos](docs/mezcla.jpg)

### Tu música

- Arrastra canciones, sonidos, un ZIP o una carpeta entera. Quedan guardados en tu navegador.
- A cada canción le mide el tempo, el tono y el volumen, y te muestra cuáles combinan.
- Los pads pueden tocar pedazos de tus canciones y tus propios sonidos.
- **¿No tienes archivos?** Busca en [Audius](https://audius.co), un catálogo abierto donde los artistas suben su música, y carga una canción a un plato. Suena mientras la página esté abierta y no queda guardada. Cada canción muestra a su artista y su licencia, y en una grabación solo entran las que su artista deja copiar.
- Trae **12 temas originales** para empezar. Son música calculada con código: no hay ninguna grabación.

### El Estudio

Una modalidad para hacer canciones desde cero, parecida a FL Studio pero más fácil.

- Partes de un estilo: Reggaetón, Trap, House, Techno, Lo-fi, Cumbia, Drum and bass o Retro ochentero. También puedes partir de cero.
- Armas batería, bajo, acordes y melodía con cuadros o con un piano.
- Grabas tu voz, con autotune.
- Exportas en MP3, en WAV con las pistas separadas, o llevas la canción directo a la mesa de DJ.

![El Estudio](docs/captura-estudio.png)

### Y además

- **Graba tu mezcla** en audio o en video: vertical para TikTok, Reels y Shorts, u horizontal para YouTube.
- **Escucha antes en audífonos** la canción que viene, como los DJ, con un cable divisor.
- **Mantiene el tono** de una canción cuando le cambias el tempo, si lo activas en Ajustes.

## Controles

**Con el teclado**

| Tecla | Qué hace |
| --- | --- |
| <kbd>A</kbd> <kbd>L</kbd> | Play del plato A y del plato B |
| <kbd>S</kbd> <kbd>K</kbd> | Cue de A y de B |
| <kbd>1</kbd> a <kbd>4</kbd> | Marcas de A. Del <kbd>7</kbd> al <kbd>0</kbd>, las de B |
| <kbd>←</kbd> <kbd>→</kbd> | Crossfader. <kbd>C</kbd> lo centra |
| <kbd>M</kbd> | Cambiar de mesa |
| <kbd>F</kbd> | Pantalla completa |
| <kbd>N</kbd> | En automático, mezclar ahora la que sigue |

**Con el mouse o el dedo**

| Dónde | Qué hace |
| --- | --- |
| Título de la canción | Tócalo para elegir otra |
| Onda | Arrástrala para correr la canción |
| Disco | Gíralo para hacer scratch |
| Perilla | Dos toques o doble clic la dejan en el centro |

## Cómo está hecho

Es JavaScript puro, sin frameworks y sin paso de compilación: lo que ves en el repositorio es lo que corre. Son unas 6.000 líneas de código propio.

- **Sonido:** Web Audio. Los platos y el Estudio corren en el hilo de audio (AudioWorklet).
- **Manos:** dos redes chicas de MediaPipe Hands sobre TensorFlow Lite. Corren en segundo plano, dentro de tu navegador.
- **Trabajo pesado:** analizar canciones, crear los temas y exportar se hacen en Web Workers, para que la mesa no se trabe.

| Archivo | Qué hace |
| --- | --- |
| `js/app.js` | Junta todo: dibuja la escena y recibe manos, mouse, dedos y teclado |
| `js/mesas.js` | Las cuatro mesas |
| `js/motor.js`, `js/plato-dsp.js` | El sonido: platos, mezclador, efectos y grabación |
| `js/manos.js`, `js/ojo.js` | La cámara: encuentra las manos y entiende los gestos |
| `js/analisis.js`, `js/tonos.js` | Mide el ritmo y el tono de cualquier canción |
| `js/auto.js` | La mezcla automática |
| `js/audius.js` | Busca canciones en Audius y trae su sonido |
| `js/estudio*.js`, `js/afinar.js` | El Estudio y el autotune |
| `js/temas.js` | Los 12 temas incluidos |
| `lib/` | MediaPipe, TensorFlow Lite y lamejs, sin cambios |

## Correrla en tu computador

Necesitas [Node.js](https://nodejs.org). Descarga este repositorio y, en su carpeta, corre:

```
node servidor.js . 8123
```

Después abre `http://localhost:8123` en Chrome o Edge. Sirve cualquier servidor de archivos estáticos. La cámara y el micrófono solo funcionan en `localhost` o en un sitio con https.

## Cómo ayudar

Lo que más sirve es que la pruebes y cuentes cómo te fue.

- **¿Algo falló?** [Reporta una falla](https://github.com/Peepklas/handstudio/issues/new?labels=bug&title=Falla%3A%20&body=%2A%2A%C2%BFQu%C3%A9%20pas%C3%B3%3F%2A%2A%0A%0A%0A%2A%2A%C2%BFC%C3%B3mo%20se%20repite%3F%2A%2A%0A1.%20%0A2.%20%0A%0A%2A%2A%C2%BFEn%20qu%C3%A9%20parte%3F%2A%2A%20%28mesa%2C%20manos%2C%20mezcla%20autom%C3%A1tica%2C%20mi%20m%C3%BAsica%2C%20Estudio%2C%20grabar%29%0A%0A%0A%2A%2A%C2%BFC%C3%B3mo%20la%20usabas%3F%2A%2A%20%28manos%2C%20mouse%2C%20pantalla%20t%C3%A1ctil%2C%20teclado%29%0A%0A%0A%2A%2ANavegador%20y%20equipo%2A%2A%0A%0A).
- **¿Se te ocurre una mejora?** [Propón una idea](https://github.com/Peepklas/handstudio/issues/new?labels=enhancement&title=Idea%3A%20&body=%2A%2A%C2%BFCu%C3%A1l%20es%20la%20idea%3F%2A%2A%0A%0A%0A%2A%2A%C2%BFPara%20qu%C3%A9%20servir%C3%ADa%3F%2A%2A%0A%0A%0A%2A%2A%C2%BFDe%20qu%C3%A9%20parte%20es%3F%2A%2A%20%28mesa%2C%20manos%2C%20mezcla%20autom%C3%A1tica%2C%20mi%20m%C3%BAsica%2C%20Estudio%2C%20grabar%29%0A%0A).
- **¿Quieres meter mano en el código?** Lee [CONTRIBUTING.md](CONTRIBUTING.md).

Lo que ya se sabe que está flojo:

- En celular está poco probada.
- La mezcla automática mide mal las canciones que se aceleran mucho.

## Privacidad

- La cámara y el micrófono se procesan en tu equipo. La página no envía imagen, sonido ni canciones a ningún servidor.
- Tus canciones, sonidos y ajustes quedan guardados solo en tu navegador.
- La página no carga nada de otros sitios: los programas, las tipografías y los modelos van dentro de esta carpeta.
- La única salida a internet es la búsqueda en Audius, y solo si la usas: lo que escribes en ese buscador y las canciones que eliges se le piden a Audius.

## Qué cambia dentro y fuera de Claude

La página nació dentro de Claude. La parte de **Mi Spotify**, que trae tus listas, usa la conexión de Claude con Spotify y fuera de ahí no aparece. La búsqueda en **Audius** es al revés: funciona aquí y en tu computador, pero no dentro de Claude, donde una página no puede pedirle nada a otros sitios. Todo lo demás funciona igual.

## Piezas de otras personas

Están detalladas en [licencias.txt](licencias.txt): MediaPipe y TensorFlow Lite (Apache 2.0), lamejs (LGPL 3.0) y las tipografías Archivo y Chivo Mono (SIL Open Font 1.1).

## Licencia

El código de HandStudio y su música incluida están bajo la [licencia MIT](LICENSE). Las piezas de otras personas mantienen sus propias licencias, detalladas en [licencias.txt](licencias.txt).

El proyecto antes se llamaba «Manos al aire».
