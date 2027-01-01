<div align="center">

<img src="docs/banner.png" alt="Medusa Player, tu reproductor de música, local y hecho para Linux" width="100%">

<br>

[![Versión](https://img.shields.io/github/v/release/Mendes-Cejota/medusa-player?label=versi%C3%B3n&color=f3d3ae&labelColor=262d39)](https://github.com/Mendes-Cejota/medusa-player/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Mendes-Cejota/medusa-player/total?label=downloads&color=f3d3ae&labelColor=262d39)](https://github.com/Mendes-Cejota/medusa-player/releases)
[![Licencia](https://img.shields.io/badge/licencia-GPL--3.0-f3d3ae?labelColor=262d39)](LICENSE)
![Linux](https://img.shields.io/badge/hecho%20para-Linux-f3d3ae?labelColor=262d39&logo=linux&logoColor=white)

**[⬇️ Descargar](https://github.com/Mendes-Cejota/medusa-player/releases/latest)** &nbsp; **[📸 Ver las pantallas](#-pantallas)** &nbsp; **[🚀 Instalar](#-instalar)** &nbsp; **[🔧 Bajo el capó](#-bajo-el-capó)** &nbsp; **[💬 Informar un error](https://github.com/Mendes-Cejota/medusa-player/issues)**

[Português](README.md) | [English](README.en.md) | Español

</div>

<br>

**Medusa Player** reproduce la música que está en tu computadora. No pide cuenta, no muestra anuncios y guarda todo en las carpetas que eliges. Medusa te acompaña desde el instalador hasta la última canción de la cola.

<div align="center">
<img src="docs/telas/artistas.gif" alt="Carrusel de la pantalla Artistas pasando de un artista a otro" width="100%">
</div>

## 🔄 Novedades de la 1.1.7

🎤 **Tu letra ahora sigue la canción, y las descargas son más firmes** cuando YouTube limita tu internet.

<table>
<tr>
<td width="33%" valign="top"><img src="docs/telas/sincronizar-letra.png" alt="Letra sin tiempo, con el botón Sincronizar letra" width="100%"><br><b>🎤 Sincronizar letra</b></td>
<td width="33%" valign="top"><img src="docs/telas/marcar-na-mao.png" alt="Marcar a mano, con la línea actual destacada" width="100%"><br><b>👆 Marcar a mano</b></td>
<td width="33%" valign="top"><img src="docs/telas/soundcloud.png" alt="Opciones de SoundCloud, para oír un trozo y usar una" width="100%"><br><b>☁️ SoundCloud como segunda opción</b></td>
</tr>
</table>

- 🎤 **Sincronizar letra.** Pega la letra, y la app escucha la canción en tu computadora y encuentra el tiempo de cada línea. El texto no cambia.
- 👆 **Marcar a mano.** Pulsa Espacio cuando empiece cada línea. Puedes adelantar, atrasar y volver a escuchar cada una.
- ☁️ **SoundCloud como segunda opción.** Cuando YouTube limite tu internet, busca la misma canción en SoundCloud. En la duda, escuchas y eliges.
- 🐧 **Icono del sistema.** Automático, de la lista o una imagen tuya. Está en Ajustes.
- 📉 **Menos pedidos a YouTube:** de hasta 6 a hasta 2 por canción.
- ⏳ **La canción queda guardada** y se descarga sola cuando YouTube lo permita, con la hora del próximo intento.
- 🔄 **El módulo de descarga se actualiza solo.** Se puede apagar en Ajustes.
- 💬 **Avisos más claros** para cada problema: límite de YouTube, video eliminado, sin internet y módulo antiguo.
- 🐛 El icono del entorno gráfico aparecía en lugar del icono del sistema.

**ℹ️ Conviene saber**

- YouTube todavía puede limitar las descargas. La app hace menos pedidos y espera el momento correcto.
- En un estribillo muy repetido, la letra puede salirse del tiempo unos segundos. Usa **Marcar a mano**.
- En SoundCloud, muchas canciones solo tienen un avance. En ese caso, la app no las descarga.
- **Sincronizar letra** descarga un modelo una sola vez: 190 MB o 574 MB, según la computadora. La app muestra el tamaño y pregunta antes.

### 🔄 De la 1.1.6

<table>
<tr>
<td width="33%" valign="top"><img src="docs/telas/sincronizar.png" alt="Sincronizar: marca los que son el mismo" width="100%"><br><b>Sincronizar: marca los que son el mismo</b></td>
<td width="33%" valign="top"><img src="docs/telas/sincronizar-confirmar.png" alt="Elige en qué nombre queda todo" width="100%"><br><b>Elige en qué nombre queda todo</b></td>
<td width="33%" valign="top"><img src="docs/telas/foto-link.png" alt="Pega el enlace de una imagen" width="100%"><br><b>Pega el enlace de una imagen</b></td>
</tr>
</table>

- **Sincronizar.** En Artistas y en Álbumes, haz clic en los que son el mismo y une todo en un solo nombre. Los archivos también se actualizan, y Deshacer lo devuelve todo.
- **Foto por enlace.** En Cambiar foto, usa Pegar enlace de la imagen. Puede ser de cualquier sitio que muestre la imagen sin pedir cuenta.
- **El artista es quien canta.** Productores e invitados ya no tienen tarjeta aparte. El invitado aparece junto al nombre, y la producción está en los Detalles de la canción.
- **Colaboraciones.** En la página del artista, las canciones en las que es invitado van aparte.
- **Revisa.** Si no está claro quién canta, la app avisa y te deja elegir.
- **Canciones repetidas.** La app avisa antes de descargar otra vez y muestra lado a lado las que ya tienes. Nada se borra solo.
- **Descargas más firmes.** Si el sitio rechaza por un momento, la app lo intenta una vez más. Los errores quedan guardados en tu ordenador, en Ajustes.
- Corrección: con varios artistas, los nombres quedan en una sola línea.

### 🎤 De la 1.1.5

🎤 **Tus artistas ahora tienen su propia pantalla**, con foto, álbumes y canciones. Y, al descargar una playlist, puedes separarla por álbum, por artista o por los dos.

<table>
<tr>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: light)" srcset="docs/telas/artista-claro.png"><img src="docs/telas/artista-escuro.png" alt="Página de un artista, con el álbum y las canciones dentro" width="100%"></picture><br>
<b>🎤 Pantalla Artistas en carrusel</b><br>Sube y baja: usa las flechas, la rueda del ratón, el teclado o arrastra. Dos botones reproducen todo del artista o lo ponen en la cola. Haz clic en la foto para abrir su página, con los álbumes y las canciones dentro.</td>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: light)" srcset="docs/telas/foto-artista-claro.png"><img src="docs/telas/foto-artista-escuro.png" alt="Ventana para ajustar la foto del artista" width="100%"></picture><br>
<b>🖼️ Foto del artista</b><br>La app busca la foto, o tú la eliges: una imagen de tu computadora o la portada de un álbum. Ajústala antes de guardar. ¿Cambiaste de idea? <b>Deshacer</b>.</td>
</tr>
<tr>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: light)" srcset="docs/telas/passo2-claro.png"><img src="docs/telas/passo2-escuro.png" alt="Paso Álbumes y artistas, con las dos opciones activadas" width="100%"></picture><br>
<b>💿 Separar por álbum, por artista o por los dos</b><br>Sirve para una playlist o un álbum entero. Las dos opciones ya vienen activadas, y la app recuerda tu última elección. El género sigue valiendo también.</td>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: light)" srcset="docs/telas/escolher-claro.png"><img src="docs/telas/escolher-escuro.png" alt="Lista para elegir o crear un álbum" width="100%"></picture><br>
<b>➕ Crear o elegir álbumes y artistas</b><br>Usa la flechita junto a cada canción, o marca varias y cámbialas de una vez.</td>
</tr>
</table>

- 🔗 **Descargar funciona solo por enlace.** Las opciones de enviar archivo y pegar lista ya no están.
- 👀 **Lectura más fácil.** Los paneles y los textos se ven más claros con las Medusas bailando.
- 👤 **El nombre del artista lleva a su página** desde las listas, los álbumes y la barra de abajo. Allí puedes cambiar el nombre y unir repetidos.

## ✨ Qué hace

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/icones/artista.svg" width="44" alt="Artistas en primer plano"><br>
<b>🎤 Artistas en primer plano</b><br>
Un carrusel solo para ellos, con foto y una página para cada artista, con los álbumes y las canciones.
</td>
<td width="50%" valign="top">
<img src="docs/icones/album.svg" width="44" alt="Álbumes y artistas en orden"><br>
<b>💿 Álbumes y artistas en orden</b><br>
Al descargar una playlist, sepárala por álbum, por artista o por los dos.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/icones/letra.svg" width="44" alt="Letra y traducción"><br>
<b>🎤 Letra y traducción</b><br>
Busca la letra sola y muestra la traducción al lado. Si no la encuentra, escucha la canción en tu computadora y la escribe.
</td>
<td width="50%" valign="top">
<img src="docs/icones/mixer.svg" width="44" alt="Medusa Mixer"><br>
<b>🎚️ Medusa Mixer</b><br>
Graves, ritmo, cuerpo, voz y brillo, con mezclas listas. El 8D y el 9D hacen girar el sonido en los auriculares.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/icones/bolinha.svg" width="44" alt="Una burbuja en la pantalla"><br>
<b>🫧 Una burbuja en la pantalla</b><br>
Minimiza y el reproductor se vuelve una burbuja en el borde. Mantén Ctrl y arrástrala a la izquierda, a la derecha o arriba.
</td>
<td valign="top">
<img src="docs/icones/temas.svg" width="44" alt="A tu manera"><br>
<b>🎨 A tu manera</b><br>
Temas oscuros y claros, fondos, flores animadas, portadas en movimiento y un personaje que mueve la cabeza al ritmo.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/icones/baixar.svg" width="44" alt="Organización rápida"><br>
<b>⚡ Organización rápida</b><br>
Pega el enlace de una canción o de una <b>playlist entera</b>: cada una va al género correcto. ¿Sin tiempo? Haz clic en <b>Tengo prisa</b> y organiza después.
</td>
<td valign="top">
<img src="docs/icones/disco.svg" width="44" alt="Tu disco, tus carpetas"><br>
<b>💾 Tu disco, tus carpetas</b><br>
Funciona con discos externos y memorias USB. Si lo desconectas, la música vuelve cuando vuelve el disco.
</td>
</tr>
</table>

<details>
<summary><b>Ver la lista completa</b></summary>

- **Artistas:** foto, álbumes y canciones de cada uno. Puedes cambiar el nombre y unir repetidos, con Deshacer.
- **Álbumes y artistas al descargar:** separa por uno, por el otro o por los dos, y cambia varias canciones de una vez.
- **Letra:** sigue la canción, con el original y la traducción en portugués, inglés y español. Puedes editarla, pegarla, subir TXT o LRC, minimizarla y ajustarla para versiones slowed.
- **Portadas en movimiento:** movimiento suave, un GIF o video tuyo, o un trozo del videoclip.
- **Playlists por enlace:** de YouTube, YouTube Music y SoundCloud. La app sugiere los géneros, no descarga lo que ya tienes y continúa donde se quedó.
- **Si YouTube limita tu internet:** la canción queda guardada y se descarga sola después. Si quieres, la app busca la misma canción en SoundCloud.
- **Playlists de Spotify y Apple Music:** pega el enlace y la app solo lee los nombres en la página pública y busca cada canción en YouTube. Ningún audio viene de Spotify ni de Apple. De Spotify, lee las 100 primeras.
- **Bailes de Medusa:** cuatro bailes al ritmo de la música, en el fondo y en Sonando ahora. Elige cuántas bailan y dónde se queda una sola.
- **Formatos:** reproduce e importa MP3, M4A, FLAC, OGG, Opus y WAV. Descarga en MP3 o M4A.
- **Abrir con:** reproduce un archivo de tu computadora sin tocar la biblioteca, o importa una copia.
- **Burbuja y panel:** cambia de canción, ajusta el volumen y mira la portada sin abrir la ventana. Funciona con más de un monitor.
- **Temas:** ocho de Medusa (Noche, Nord, Azul, Amarillo, Verde, Rojo, Morado y Rosa) y clásicos como Vidrio, Negro, Dracula, Gruvbox, Everforest y Catppuccin.
- **Quién escucha contigo:** Miku o el Chico con auriculares, con el cabello del color del tema.
- **Biblioteca:** géneros, álbumes, listas, cola, favoritos y búsqueda. Una canción puede estar en varias listas sin ocupar más espacio.
- **Teclado:** <kbd>Espacio</kbd> reproduce, <kbd>Ctrl</kbd>+<kbd>→</kbd> pasa, <kbd>Ctrl</kbd>+<kbd>F</kbd> busca y <kbd>F1</kbd> los muestra todos.
- **Idiomas:** portugués, inglés y español.

</details>

## 💃 Medusa baila

💃 **Cuatro bailes al ritmo.** Medusa Hakari, Medusa Halloween, Medusa Corazón y Medusa Corbata Negra, o **Todas juntas**.

<div align="center">
<img src="docs/telas/dancas.gif" alt="Medusas bailando en el fondo de la pantalla Álbumes" width="100%">
</div>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/telas/animacoes.png" alt="Cuántas bailan"><br>
<b>🎛️ Cuántas bailan</b><br>Una sola, Pocas, Medio o Muchas. Está en <b>Temas > Animaciones</b>.</td>
<td width="50%" valign="top"><img src="docs/telas/unica.png" alt="Una sola baila donde quieras"><br>
<b>📍 Una sola baila donde quieras</b><br>Elige su lugar en la pantalla. Después, mantén <kbd>Ctrl</kbd> para arrastrarla.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/telas/tocando.png" alt="Una Medusa en Sonando ahora"><br>
<b>🎵 Una Medusa en Sonando ahora</b><br>Baila debajo del volumen, cuando hay espacio. Puedes desactivarla.</td>
<td width="50%" valign="top"><img src="docs/telas/album-botoes.png" alt="Botones en el álbum"><br>
<b>➕ Botones en el álbum</b><br>Reproduce el álbum o ponlo en la cola con un clic. ¿Cambiaste de idea? <b>Deshacer</b>.</td>
</tr>
</table>

## 📸 Pantallas

<table>
<tr>
<td width="50%"><img src="docs/telas/inicio.png" alt="Pantalla de inicio"><br><div align="center"><b>Inicio</b></div></td>
<td width="50%"><img src="docs/telas/albuns.png" alt="Álbumes en portadas"><br><div align="center"><b>Álbumes</b></div></td>
</tr>
<tr>
<td><img src="docs/telas/letra.png" alt="Letra con la traducción al lado"><br><div align="center"><b>Letra y traducción</b></div></td>
<td><img src="docs/telas/mixer.png" alt="Medusa Mixer"><br><div align="center"><b>Medusa Mixer</b></div></td>
</tr>
<tr>
<td><img src="docs/telas/playlist.png" alt="Playlist con un género para cada canción"><br><div align="center"><b>Organización rápida</b></div></td>
<td><img src="docs/telas/temas.png" alt="Elección de temas"><br><div align="center"><b>Temas</b></div></td>
</tr>
<tr>
<td><img src="docs/telas/bolinha.png" alt="Burbuja y panel en el escritorio"><br><div align="center"><b>Burbuja y panel</b></div></td>
<td><img src="docs/telas/spotify.png" alt="Listas de Spotify y de Apple Music"><br><div align="center"><b>Listas de Spotify y de Apple Music</b></div></td>
</tr>
</table>

## 🚀 Instalar

1. Descarga el archivo `.AppImage` en la [página de la última versión](https://github.com/Mendes-Cejota/medusa-player/releases/latest).
2. Haz clic derecho en él, abre **Propiedades** y permite ejecutarlo como programa.
3. Abre el archivo. Medusa se encarga del resto: idioma, colores, carpetas y monitor.

¿Prefieres la terminal?

```bash
curl -fsSL https://raw.githubusercontent.com/Mendes-Cejota/medusa-player/main/instalar.sh -o instalar.sh
bash instalar.sh
```

Necesitas Linux de 64 bits (x86_64). El script verifica la suma del archivo antes de abrir el instalador. No pide contraseña de administrador. Los mensajes del script están en portugués; el instalador habla tu idioma.

La app se actualiza sola desde GitHub, y puedes desactivarlo en **Ajustes > Actualizar solo**.

En el instalador eliges dónde quedan la aplicación y la música. Si prefieres, haz clic en **Solo usar, sin instalar**. Para quitarla, abre **Ajustes > Desinstalar** y elige si quieres conservar la música.

## 🖥️ Dónde funciona

| Escritorio | Estado |
|---|---|
| Hyprland | ✅ Verificado |
| GNOME | ✅ Verificado |
| KDE Plasma | ✅ Verificado |
| Cinnamon | ✅ Verificado |
| Pantheon | ✅ Verificado |
| i3, MATE y otros | 🧪 En prueba |

¿Usas un escritorio en prueba? [Cuenta cómo te fue](https://github.com/Mendes-Cejota/medusa-player/issues).

## 🔒 Privacidad

<img src="docs/icones/privado.svg" width="44" alt="Privacidad">

Tu música, tus listas y tus ajustes quedan en tu computadora. La app usa internet solo para descargar lo que pides, buscar letras y fotos de artistas, sugerir el género de las canciones de una playlist y ver si hay una versión nueva. Para encontrar la letra, solo el nombre, el artista, el álbum y la duración salen de la computadora, y puedes apagarlo en **Ajustes**. Para sugerir el género, solo el nombre del artista va a MusicBrainz. Si pegas el enlace de una imagen, la app abre solo esa dirección. Si pides la foto del artista, solo su nombre y el de una canción o un álbum van a la búsqueda, y la foto se guarda solo en tu computadora. La traducción y la función de escuchar y escribir la letra corren en tu máquina: el audio nunca sale de ella.

## 🔧 Bajo el capó

Medusa Player está escrito en **JavaScript** (módulos ES modernos), con **HTML** y **CSS** en las pantallas. Son cerca de 10 mil líneas de código propio, sin React, sin Vue y sin paso de compilación: el archivo que lees aquí es el mismo que corre. Usa **[Electron](https://www.electronjs.org)**, que une una ventana de Chromium con Node.js. Los nombres y comentarios del código están en portugués.

### Las piezas

| Pieza | Qué hace |
|---|---|
| **JavaScript + Electron 45** | Ventana, burbuja, panel, bandeja e instalador |
| **Web Audio API** | Reproduce la música y hace el Medusa Mixer en tiempo real, sin cambiar el archivo |
| **[FFmpeg](https://ffmpeg.org)** | Convierte a MP3 o M4A y prepara portadas y trozos de video |
| **[yt-dlp](https://github.com/yt-dlp/yt-dlp)** | Descarga el enlace que pegaste |
| **[whisper.cpp](https://github.com/ggml-org/whisper.cpp)** (C++) | Escucha la canción y escribe la letra, en el procesador |
| **[Bergamot](https://github.com/mozilla/translations)** (WebAssembly) | Traduce la letra en la computadora. Es el mismo motor de la traducción de Firefox |
| **[LRCLIB](https://lrclib.net)** | Servicio libre donde se busca la letra primero |
| **[MusicBrainz](https://musicbrainz.org)** | Enciclopedia libre que ayuda a sugerir el género y a encontrar la foto de los artistas |
| **AppImage + electron-updater** | Un solo archivo, que se actualiza desde GitHub |

### Cómo la app encuentra la letra

1. **LRCLIB:** limpia el título ("Official Video", "Remaster", nombre del canal), prueba variaciones y revisa artista y duración. Una respuesta parecida, pero equivocada, se rechaza.
2. **Subtítulos del video:** si la canción vino de un enlace, usa los subtítulos hechos por personas.
3. **Descripción del video:** aprovecha la letra cuando está escrita ahí.
4. **Escuchar y escribir:** separa las partes con voz, transcribe con Whisper y marca el tiempo de cada frase. La pantalla avisa que puede tener errores. El modelo se descarga una vez, solo si quieres (190 MB o 574 MB).

La letra que escribes o corriges nunca se cambia.

**Sincronizar letra** usa el mismo Whisper para una letra que no tiene tiempo: compara las palabras escuchadas con las tuyas, siempre en orden, y guarda solo el tiempo de cada línea. Donde no hay certeza, la línea queda marcada con **Revisa**. Si casi nada coincide, la app no aplica nada.

### Cómo funciona Medusa Mixer

El sonido pasa por cinco filtros (graves, ritmo, cuerpo, voz y brillo), un compresor y un limitador que protege el oído. En **8D**, todo lo que está por encima de los graves gira alrededor de la cabeza con audio espacial HRTF, y los graves quedan en el centro. En **9D**, la voz gira hacia un lado y el brillo hacia el otro. El eco de sala y el crujido de vinilo se generan al momento, con matemática.

El personaje que mueve la cabeza también sigue la canción de verdad: la app mide el ritmo (BPM) de cada pista una vez y guarda el resultado.

### Cómo se guarda la música

```text
Medusa/
├── Generos/        un archivo de audio por canción, en la carpeta del género
│   └── MPB/
├── Geral/          lo que guardaste con "Tengo prisa"
├── Albuns/         accesos directos a las canciones, sin copiar el audio
├── Playlists/      accesos directos a las canciones, sin copiar el audio
└── .medusa/        índice, letras y portadas animadas
```

Son archivos comunes, con nombre, artista y portada dentro. Si un día dejas Medusa Player, tu música se abre en cualquier otro programa. Los discos se reconocen por su número de identificación (UUID), así que la biblioteca se encuentra aunque el disco aparezca en otra ruta.

### Seguridad

- Las pantallas corren aisladas (`contextIsolation` y `sandbox`) y **no acceden a internet ni al disco**. Solo le piden al proceso principal, que revisa cada pedido.
- Los programas externos se llaman con una lista de argumentos, nunca con una línea de comandos armada.
- Toda descarga extra y toda actualización tienen la suma verificada antes de usarse.
- Antes de cambiar de versión, la app prueba la nueva. Si no se abre, vuelve la anterior.
- Nada pide contraseña de administrador. No se recopilan datos.

### Dónde está cada cosa

| Carpeta | Qué tiene |
|---|---|
| `src/principal/` | Proceso principal: biblioteca, discos, ventanas, bandeja, actualización |
| `src/interface/` | Pantallas, temas, mixer, burbuja y textos en los tres idiomas |
| `src/letras/` | Búsqueda, limpieza y escucha de las letras |
| `src/tradutor/` | Traducción en la computadora |
| `src/download/` | Enlaces de YouTube y de SoundCloud, playlists, géneros y cola |
| `src/instalador/` | Instalar, cambiar de lugar y desinstalar, con ventana o por la terminal |
| `testes/` | Pruebas automáticas |

## 🛠️ Ejecutar el código

Necesitas Node.js 22.12 o más nuevo.

```bash
git clone https://github.com/Mendes-Cejota/medusa-player.git
cd medusa-player
npm install
npm start
```

La primera vez, `npm start` descarga los programas auxiliares (cerca de 100 MB) y verifica la suma. `npm run teste` corre las pruebas y `npm run appimage` arma la aplicación en la carpeta `saida/`.

¿Quieres ayudar? Mira cómo [contribuir](CONTRIBUTING.md).

## ⚖️ Uso responsable

Descarga solo música que sea tuya, que tenga licencia libre o que tengas permiso para guardar. Respeta los derechos de los artistas y las reglas de cada sitio. Las letras pertenecen a sus autores. Este proyecto no tiene relación con YouTube, SoundCloud, Spotify ni Apple.

## 💛 Quién lo hizo

Creado por **[Mendes_Cejota](https://github.com/Mendes-Cejota)**. Dibujos y animaciones: **Mendes_Cejota**.

Código con licencia [GPL-3.0](LICENSE). El arte tiene [reglas propias](ARTE.md). [Licencias](CREDITOS.md).

<div align="center">
<br>
<b>¿Te gustó? Deja una ⭐ en el repositorio. Ayuda a otras personas a encontrar a Medusa.</b>
</div>
