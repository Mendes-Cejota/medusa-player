<div align="center">

<img src="docs/banner.png" alt="Medusa Player, your music player, local and made for Linux" width="100%">

<br>

[![Version](https://img.shields.io/github/v/release/Mendes-Cejota/medusa-player?label=version&color=f3d3ae&labelColor=262d39)](https://github.com/Mendes-Cejota/medusa-player/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Mendes-Cejota/medusa-player/total?label=downloads&color=f3d3ae&labelColor=262d39)](https://github.com/Mendes-Cejota/medusa-player/releases)
[![License](https://img.shields.io/badge/license-GPL--3.0-f3d3ae?labelColor=262d39)](LICENSE)
![Linux](https://img.shields.io/badge/made%20for-Linux-f3d3ae?labelColor=262d39&logo=linux&logoColor=white)

**[⬇️ Download](https://github.com/Mendes-Cejota/medusa-player/releases/latest)** &nbsp; **[📸 Screenshots](#-screenshots)** &nbsp; **[🚀 Install](#-install)** &nbsp; **[🔧 Under the hood](#-under-the-hood)** &nbsp; **[💬 Report a bug](https://github.com/Mendes-Cejota/medusa-player/issues)**

[Português](README.md) | English | [Español](README.es.md)

</div>

<br>

**Medusa Player** plays the music on your computer. No account, no ads, and everything stays in folders you choose. Medusa keeps you company from the installer to the last song in the queue.

<div align="center">
<img src="docs/telas/artistas.gif" alt="Artists carousel moving from one artist to another" width="100%">
</div>

## 🔄 What's new in 1.1.7

🎤 **Your lyrics now follow the song, and downloads are steadier** when YouTube limits your internet.

<table>
<tr>
<td width="33%" valign="top"><img src="docs/telas/sincronizar-letra.png" alt="Lyrics without timing, with the Sync lyrics button" width="100%"><br><b>🎤 Sync lyrics</b></td>
<td width="33%" valign="top"><img src="docs/telas/marcar-na-mao.png" alt="Setting the timing by hand, with the current line highlighted" width="100%"><br><b>👆 Set timing by hand</b></td>
<td width="33%" valign="top"><img src="docs/telas/soundcloud.png" alt="SoundCloud options, each one with a sample and a button to use it" width="100%"><br><b>☁️ SoundCloud as a second option</b></td>
</tr>
</table>

- 🎤 **Sync lyrics.** Paste the lyrics, and the app listens to the song on your computer and finds the time of each line. The text does not change.
- 👆 **Set timing by hand.** Press Space when each line starts. You can move each one earlier or later and listen again.
- ☁️ **SoundCloud as a second option.** When YouTube limits your internet, look for the same song on SoundCloud. When in doubt, you listen and choose.
- 🐧 **System icon.** Automatic, from the list or your own image. It is in Settings.
- 📉 **Fewer requests to YouTube:** from up to 6 down to 2 per song.
- ⏳ **Your song is saved** and downloads by itself when YouTube allows it, showing when the next try will be.
- 🔄 **The download module updates itself.** You can turn this off in Settings.
- 💬 **Clearer messages** for each problem: YouTube limit, removed video, no internet and old module.
- 🐛 The desktop environment's icon showed up instead of the system's.

**ℹ️ Good to know**

- YouTube can still limit downloads. The app makes fewer requests and waits for the right time.
- In a chorus that repeats a lot, the lyrics may be off for a few seconds. Use **Set timing by hand**.
- On SoundCloud, many songs only have a preview. In that case, the app does not download them.
- **Sync lyrics** downloads a model just once: 190 MB or 574 MB, depending on the computer. The app shows the size and asks first.

### 🔄 From 1.1.6

<table>
<tr>
<td width="33%" valign="top"><img src="docs/telas/sincronizar.png" alt="Sync: select the ones that are the same" width="100%"><br><b>Sync: select the ones that are the same</b></td>
<td width="33%" valign="top"><img src="docs/telas/sincronizar-confirmar.png" alt="Choose the name that stays" width="100%"><br><b>Choose the name that stays</b></td>
<td width="33%" valign="top"><img src="docs/telas/foto-link.png" alt="Paste an image link" width="100%"><br><b>Paste an image link</b></td>
</tr>
</table>

- **Sync.** In Artists and Albums, click the ones that are the same and bring everything under one name. The files are updated too, and Undo brings everything back.
- **Photo from a link.** In Change photo, use Paste image link. It can come from any site that shows the image without an account.
- **The artist is who sings.** Producers and guests no longer get their own card. Guests show next to the name, and production is in the song's Details.
- **Featured on.** On an artist's page, the songs where they are a guest are listed apart.
- **Check this.** When it is not clear who sings, the app tells you and lets you choose.
- **Repeated songs.** The app tells you before downloading again and shows the ones you already have side by side. Nothing is deleted by itself.
- **Steadier downloads.** If the site refuses for a moment, the app tries once more. Errors are saved on your computer, in Settings.
- Fix: with several artists, the names stay on a single line.

### 🎤 From 1.1.5

🎤 **Your artists now have their own screen**, with photos, albums and songs. And when you download a playlist, you can sort it by album, by artist or both.

<table>
<tr>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: light)" srcset="docs/telas/artista-claro.png"><img src="docs/telas/artista-escuro.png" alt="An artist's page, with the album and its songs inside" width="100%"></picture><br>
<b>🎤 Artists screen with a carousel</b><br>It moves up and down: use the arrows, the mouse wheel, the keyboard, or drag. Two buttons play everything by the artist or add it to the queue. Click the photo to open their page, with the albums and the songs inside.</td>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: light)" srcset="docs/telas/foto-artista-claro.png"><img src="docs/telas/foto-artista-escuro.png" alt="Window for adjusting the artist photo" width="100%"></picture><br>
<b>🖼️ Artist photo</b><br>The app looks for a photo, or you choose one: an image from your computer or an album cover. Adjust it before saving. Changed your mind? <b>Undo</b>.</td>
</tr>
<tr>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: light)" srcset="docs/telas/passo2-claro.png"><img src="docs/telas/passo2-escuro.png" alt="Albums and artists step, with both options on" width="100%"></picture><br>
<b>💿 Sort by album, by artist or both</b><br>Works for a playlist or a whole album. Both options start on, and the app remembers your last choice. The genre still applies too.</td>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: light)" srcset="docs/telas/escolher-claro.png"><img src="docs/telas/escolher-escuro.png" alt="List for choosing or creating an album" width="100%"></picture><br>
<b>➕ Create or choose albums and artists</b><br>Use the small arrow next to each song, or select several and change them all at once.</td>
</tr>
</table>

- 🔗 **Download works by link only.** The options to send a file and paste a list are gone.
- 👀 **Easier to read.** Panels and text are clearer while the Medusas dance.
- 👤 **An artist's name opens their page** from lists, albums and the bottom bar. There you can rename and merge duplicates.

## ✨ What it does

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/icones/artista.svg" width="44" alt="Artists up front"><br>
<b>🎤 Artists up front</b><br>
A carousel of their own, with photos and a page for each artist, with albums and songs.
</td>
<td width="50%" valign="top">
<img src="docs/icones/album.svg" width="44" alt="Albums and artists in order"><br>
<b>💿 Albums and artists in order</b><br>
When you download a playlist, sort it by album, by artist or both.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/icones/letra.svg" width="44" alt="Lyrics and translation"><br>
<b>🎤 Lyrics and translation</b><br>
Finds the lyrics by itself and shows the translation alongside. If there are none, it listens to the song on your computer and writes them.
</td>
<td width="50%" valign="top">
<img src="docs/icones/mixer.svg" width="44" alt="Medusa Mixer"><br>
<b>🎚️ Medusa Mixer</b><br>
Bass, beat, body, voice and brightness, with ready-made mixes. 8D and 9D make the sound spin around your headphones.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/icones/bolinha.svg" width="44" alt="A bubble on your screen"><br>
<b>🫧 A bubble on your screen</b><br>
Minimize and the player becomes a bubble on the edge. Hold Ctrl and drag it to the left, the right or the top.
</td>
<td valign="top">
<img src="docs/icones/temas.svg" width="44" alt="Make it yours"><br>
<b>🎨 Make it yours</b><br>
Dark and light themes, wallpapers, animated flowers, moving covers and a character that nods along to the beat.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/icones/baixar.svg" width="44" alt="Quick organizing"><br>
<b>⚡ Quick organizing</b><br>
Paste the link of a song or a <b>whole playlist</b>: each song goes to the right genre. No time? Click <b>I'm in a hurry</b> and organize later.
</td>
<td valign="top">
<img src="docs/icones/disco.svg" width="44" alt="Your disk, your folders"><br>
<b>💾 Your disk, your folders</b><br>
Works with external drives and USB sticks. Unplug one, and the music comes back when the disk does.
</td>
</tr>
</table>

<details>
<summary><b>See the full list</b></summary>

- **Artists:** photo, albums and songs for each one. You can rename and merge duplicates, with Undo.
- **Albums and artists when downloading:** sort by one, the other or both, and change several songs at once.
- **Lyrics:** they follow the song, with the original and a translation in Portuguese, English or Spanish. You can edit, paste, upload TXT or LRC, minimize them and adjust them for slowed versions.
- **Moving covers:** gentle motion, your own GIF or video, or a piece of the music video.
- **Playlists by link:** from YouTube, YouTube Music and SoundCloud. The app suggests genres, skips what you already have and continues where it stopped.
- **If YouTube limits your internet:** the song is saved and downloads by itself later. If you like, the app looks for the same song on SoundCloud.
- **Spotify and Apple Music playlists:** paste the link and the app only reads the names on the public page, then looks for each song on YouTube. No audio comes from Spotify or Apple. From Spotify, it reads the first 100.
- **Medusa dances:** four dances to the beat, in the background and in Now playing. Choose how many dance and where a single one stays.
- **Formats:** plays and imports MP3, M4A, FLAC, OGG, Opus and WAV. Downloads as MP3 or M4A.
- **Open with:** play any file on your computer without touching the library, or import a copy.
- **Bubble and drawer:** change songs, set the volume and see the cover without opening the window. Works with more than one monitor.
- **Themes:** eight Medusa themes (Night, Nord, Blue, Yellow, Green, Red, Purple and Pink) and classics such as Glass, Black, Dracula, Gruvbox, Everforest and Catppuccin.
- **Someone listening with you:** Miku or the Headphone Boy, with hair in the theme color.
- **Library:** genres, albums, playlists, queue, favorites and search. A song can be in many playlists without using more space.
- **Keyboard:** <kbd>Space</kbd> plays, <kbd>Ctrl</kbd>+<kbd>→</kbd> skips, <kbd>Ctrl</kbd>+<kbd>F</kbd> searches and <kbd>F1</kbd> shows them all.
- **Languages:** Portuguese, English and Spanish.

</details>

## 💃 Medusa dances

💃 **Four dances, on the beat.** Medusa Hakari, Medusa Halloween, Medusa Heart and Medusa Black Tie, or **All together**.

<div align="center">
<img src="docs/telas/dancas.gif" alt="Medusas dancing behind the Albums screen" width="100%">
</div>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/telas/animacoes.png" alt="How many dance"><br>
<b>🎛️ How many dance</b><br>Just one, Few, Medium or Many. Find it in <b>Themes > Animations</b>.</td>
<td width="50%" valign="top"><img src="docs/telas/unica.png" alt="A single Medusa dances where you want"><br>
<b>📍 A single Medusa dances where you want</b><br>Pick her place on the screen. Later, hold <kbd>Ctrl</kbd> to drag her.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/telas/tocando.png" alt="One Medusa in Now playing"><br>
<b>🎵 One Medusa in Now playing</b><br>She dances below the volume when there is room. You can turn her off.</td>
<td width="50%" valign="top"><img src="docs/telas/album-botoes.png" alt="Buttons on the album"><br>
<b>➕ Buttons on the album</b><br>Play the album or add it to the queue with one click. Changed your mind? <b>Undo</b>.</td>
</tr>
</table>

## 📸 Screenshots

<table>
<tr>
<td width="50%"><img src="docs/telas/inicio.png" alt="Home screen"><br><div align="center"><b>Home</b></div></td>
<td width="50%"><img src="docs/telas/albuns.png" alt="Albums as covers"><br><div align="center"><b>Albums</b></div></td>
</tr>
<tr>
<td><img src="docs/telas/letra.png" alt="Lyrics with the translation alongside"><br><div align="center"><b>Lyrics and translation</b></div></td>
<td><img src="docs/telas/mixer.png" alt="Medusa Mixer"><br><div align="center"><b>Medusa Mixer</b></div></td>
</tr>
<tr>
<td><img src="docs/telas/playlist.png" alt="Playlist with a genre for each song"><br><div align="center"><b>Quick organizing</b></div></td>
<td><img src="docs/telas/temas.png" alt="Theme picker"><br><div align="center"><b>Themes</b></div></td>
</tr>
<tr>
<td><img src="docs/telas/bolinha.png" alt="Bubble and drawer on the desktop"><br><div align="center"><b>Bubble and drawer</b></div></td>
<td><img src="docs/telas/spotify.png" alt="Spotify and Apple Music playlists"><br><div align="center"><b>Spotify and Apple Music playlists</b></div></td>
</tr>
</table>

## 🚀 Install

1. Download the `.AppImage` file from the [latest release page](https://github.com/Mendes-Cejota/medusa-player/releases/latest).
2. Right-click it, open **Properties** and allow it to run as a program.
3. Open the file. Medusa takes care of the rest: language, colors, folders and monitor.

Prefer the terminal?

```bash
curl -fsSL https://raw.githubusercontent.com/Mendes-Cejota/medusa-player/main/instalar.sh -o instalar.sh
bash instalar.sh
```

You need 64-bit Linux (x86_64). The script checks the file's checksum before opening the installer. It never asks for an administrator password. The script's own messages are in Portuguese; the installer speaks your language.

The app updates itself from GitHub, and you can turn that off in **Settings > Update by itself**.

In the installer you choose where the app and the music go. If you prefer, click **Use without installing**. To remove it, open **Settings > Uninstall** and choose whether to keep your music.

## 🖥️ Where it works

| Desktop | Status |
|---|---|
| Hyprland | ✅ Verified |
| GNOME | ✅ Verified |
| KDE Plasma | ✅ Verified |
| Cinnamon | ✅ Verified |
| Pantheon | ✅ Verified |
| i3, MATE and others | 🧪 In testing |

Using a desktop in testing? [Tell us how it went](https://github.com/Mendes-Cejota/medusa-player/issues).

## 🔒 Privacy

<img src="docs/icones/privado.svg" width="44" alt="Privacy">

Your music, playlists and settings stay on your computer. The app only uses the internet to download what you ask for, look for lyrics and artist photos, suggest genres for the songs in a playlist and check for a new version. To find lyrics, only the name, artist, album and length leave your computer, and you can turn that off in **Settings**. To suggest a genre, only the artist's name goes to MusicBrainz. If you paste an image link, the app opens only that address. If you ask for an artist's photo, only their name and the name of a song or album go to the search, and the photo is stored only on your computer. Translation and the listen-and-write feature run on your machine: the audio never leaves it.

## 🔧 Under the hood

Medusa Player is written in **JavaScript** (modern ES modules), with **HTML** and **CSS** for the screens. It is about 10 thousand lines of its own code, with no React, no Vue and no build step: the file you read here is the one that runs. It uses **[Electron](https://www.electronjs.org)**, which joins a Chromium window with Node.js. Names and comments in the code are in Portuguese.

### The parts

| Part | What it does |
|---|---|
| **JavaScript + Electron 45** | Window, bubble, drawer, tray and installer |
| **Web Audio API** | Plays the music and runs Medusa Mixer in real time, without changing the file |
| **[FFmpeg](https://ffmpeg.org)** | Converts to MP3 or M4A and prepares covers and video clips |
| **[yt-dlp](https://github.com/yt-dlp/yt-dlp)** | Downloads the link you pasted |
| **[whisper.cpp](https://github.com/ggml-org/whisper.cpp)** (C++) | Listens to the song and writes the lyrics, on the processor |
| **[Bergamot](https://github.com/mozilla/translations)** (WebAssembly) | Translates the lyrics on your computer. It is the same engine Firefox uses to translate pages |
| **[LRCLIB](https://lrclib.net)** | Free service where the lyrics are looked up first |
| **[MusicBrainz](https://musicbrainz.org)** | Free encyclopedia that helps suggest genres and find artist photos |
| **AppImage + electron-updater** | A single file that updates itself from GitHub |

### How the app finds the lyrics

1. **LRCLIB:** cleans the title ("Official Video", "Remaster", channel name), tries variations and checks artist and length. A similar but wrong answer is refused.
2. **Video captions:** if the song came from a link, it uses captions made by people.
3. **Video description:** uses the lyrics when they are written there.
4. **Listen and write:** finds the parts with voice, transcribes them with Whisper and times each line. The screen warns that there may be mistakes. The model is downloaded once, only if you want it (190 MB or 574 MB).

Lyrics you write or fix are never replaced.

**Sync lyrics** uses the same Whisper for lyrics that have no timing: it compares the words it heard with yours, always in order, and stores only the time of each line. Where it is not sure, the line is marked **Check**. If almost nothing matches, the app changes nothing.

### How Medusa Mixer works

Sound goes through five filters (bass, beat, body, voice and brightness), a compressor and a limiter that protects your ears. In **8D**, everything above the bass spins around your head with HRTF spatial audio, while the bass stays in the center. In **9D**, the voice spins one way and the brightness the other. The room echo and the vinyl crackle are generated on the fly, with math.

The nodding character really follows the song too: the app measures the beat (BPM) of each track once and keeps the result.

### How your music is stored

```text
Medusa/
├── Generos/        one audio file per song, in its genre folder
│   └── MPB/
├── Geral/          what you saved with "I'm in a hurry"
├── Albuns/         shortcuts to the songs, without copying audio
├── Playlists/      shortcuts to the songs, without copying audio
└── .medusa/        index, lyrics and animated covers
```

They are ordinary files, with name, artist and cover inside. If you ever leave Medusa Player, your music opens in any other program. Disks are recognized by their identification number (UUID), so the library is found even if the drive shows up in another path.

### Security

- The screens run isolated (`contextIsolation` and `sandbox`) and **cannot reach the internet or the disk**. They only ask the main process, which checks every request.
- External programs are called with a list of arguments, never with an assembled command line.
- Every extra download and every update has its checksum verified before use.
- Before switching versions, the app tests the new one. If it does not open, the previous one comes back.
- Nothing asks for an administrator password. No data is collected.

### Where everything is

| Folder | What is inside |
|---|---|
| `src/principal/` | Main process: library, disks, windows, tray, updates |
| `src/interface/` | Screens, themes, mixer, bubble and texts in three languages |
| `src/letras/` | Finding, cleaning and listening for lyrics |
| `src/tradutor/` | On-device translation |
| `src/download/` | YouTube and SoundCloud links, playlists, genres and queue |
| `src/instalador/` | Install, move and uninstall, with a window or in the terminal |
| `testes/` | Automated tests |

## 🛠️ Run the code

You need Node.js 22.12 or newer.

```bash
git clone https://github.com/Mendes-Cejota/medusa-player.git
cd medusa-player
npm install
npm start
```

The first time, `npm start` downloads the helper programs (about 100 MB) and verifies the checksum. `npm run teste` runs the tests and `npm run appimage` builds the app into `saida/`.

Want to help? See how to [contribute](CONTRIBUTING.md).

## ⚖️ Responsible use

Only download music that is yours, that has a free license or that you have permission to keep. Respect artists' rights and each site's rules. Lyrics belong to their authors. This project is not affiliated with YouTube, SoundCloud, Spotify or Apple.

## 💛 Who made it

Created by **[Mendes_Cejota](https://github.com/Mendes-Cejota)**. Drawings and animations: **Mendes_Cejota**.

Code under the [GPL-3.0](LICENSE) license. The art has [its own rules](ARTE.md). [Licenses](CREDITOS.md).

<div align="center">
<br>
<b>Like it? Leave a ⭐ on the repository. It helps other people find Medusa.</b>
</div>
