# Cómo ayudar a HandStudio

Gracias por interesarte. Hay tres formas de ayudar, de la más fácil a la más larga.

## 1. Pruébala y cuenta cómo te fue

Abre [peepklas.github.io/handstudio](https://peepklas.github.io/handstudio/) y úsala unos minutos. Después:

- Si algo falló, [reporta una falla](https://github.com/Peepklas/handstudio/issues/new?labels=bug&title=Falla%3A%20&body=%2A%2A%C2%BFQu%C3%A9%20pas%C3%B3%3F%2A%2A%0A%0A%0A%2A%2A%C2%BFC%C3%B3mo%20se%20repite%3F%2A%2A%0A1.%20%0A2.%20%0A%0A%2A%2A%C2%BFEn%20qu%C3%A9%20parte%3F%2A%2A%20%28mesa%2C%20manos%2C%20mezcla%20autom%C3%A1tica%2C%20mi%20m%C3%BAsica%2C%20Estudio%2C%20grabar%29%0A%0A%0A%2A%2A%C2%BFC%C3%B3mo%20la%20usabas%3F%2A%2A%20%28manos%2C%20mouse%2C%20pantalla%20t%C3%A1ctil%2C%20teclado%29%0A%0A%0A%2A%2ANavegador%20y%20equipo%2A%2A%0A%0A).
- Si se te ocurre una mejora, [propón una idea](https://github.com/Peepklas/handstudio/issues/new?labels=enhancement&title=Idea%3A%20&body=%2A%2A%C2%BFCu%C3%A1l%20es%20la%20idea%3F%2A%2A%0A%0A%0A%2A%2A%C2%BFPara%20qu%C3%A9%20servir%C3%ADa%3F%2A%2A%0A%0A%0A%2A%2A%C2%BFDe%20qu%C3%A9%20parte%20es%3F%2A%2A%20%28mesa%2C%20manos%2C%20mezcla%20autom%C3%A1tica%2C%20mi%20m%C3%BAsica%2C%20Estudio%2C%20grabar%29%0A%0A).

Sirve mucho saber con qué navegador, qué equipo y qué cámara la probaste. Con las manos influyen la luz y la distancia a la cámara, así que cuéntalo también.

## 2. Prueba lo que falta probar

- **Celulares y tabletas.** Está poco probada con pantalla táctil.
- **Cámaras distintas.** Cámaras de notebook, cámaras externas y poca luz.
- **Tus canciones en la mezcla automática.** Si una unión suena mal, cuenta qué dos canciones eran y en qué parte pasó.

## 3. Cambia el código

No hay nada que instalar ni que compilar: es JavaScript puro. Para correrla en tu computador necesitas [Node.js](https://nodejs.org):

```
node servidor.js . 8123
```

Después abre `http://localhost:8123` en Chrome o Edge.

Antes de un cambio grande, abre una idea para conversarlo. Para cambios chicos, manda el pull request directo.

### Dónde está cada cosa

| Archivo | Qué hace |
| --- | --- |
| `index.html`, `css/estudio.css` | La página y sus estilos |
| `js/app.js` | Junta todo: dibuja la escena y recibe manos, mouse, dedos y teclado |
| `js/mesas.js` | Las cuatro mesas y sus controles |
| `js/motor.js`, `js/plato-dsp.js` | El sonido: platos, mezclador, efectos y grabación |
| `js/manos.js`, `js/ojo.js`, `js/ojo-mediapipe.js` | La cámara: encuentra las manos y entiende los gestos |
| `js/analisis.js`, `js/tonos.js`, `js/estirar.js` | Mide el ritmo y el tono, y cambia el tempo sin cambiar el tono |
| `js/auto.js` | La mezcla automática |
| `js/biblioteca.js`, `js/cortador.js`, `js/memoria.js` | Tu música: lo que agregas, los pedazos para los pads y lo que queda guardado |
| `js/estudio.js`, `js/estudio-dsp.js`, `js/estudio-musica.js`, `js/estudio-voz.js`, `js/afinar.js` | El Estudio, la voz y el autotune |
| `js/temas.js` | Los temas incluidos, calculados con código |
| `js/trabajador.js`, `js/estudio-trabajador.js` | El trabajo pesado, aparte, para que la pantalla no se trabe |
| `lib/` | MediaPipe, TensorFlow Lite y lamejs. No se editan |

### Cómo se escribe aquí

- Los nombres y los comentarios van en español.
- Cada archivo parte con un comentario que dice qué hace.
- Los textos que ve la persona son cortos y sin palabras técnicas.
- La página no carga nada de otros sitios. Lo que haga falta va dentro de la carpeta.
- Nada de la cámara, del micrófono ni de las canciones sale del equipo de la persona.

### Antes de mandar un cambio

- Prueba la mesa con mouse y, si puedes, con las manos.
- Prueba que el Estudio abra y que una canción suene.
- Revisa que la consola del navegador no muestre errores.

## Licencia

Lo que aportes queda bajo la [licencia MIT](LICENSE), igual que el resto del proyecto.
