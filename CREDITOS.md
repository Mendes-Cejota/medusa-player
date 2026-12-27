# Créditos

Criado por Mendes_Cejota. Desenhos e animações: Mendes_Cejota.

# Licenças

O Medusa Player leva dentro programas livres. As licenças deles pedem que os nomes e os endereços fiquem aqui. A arte tem [regras próprias](ARTE.md).

## Programas que vão dentro do aplicativo

| Programa | Para que serve | Licença | Código-fonte |
|---|---|---|---|
| [Electron](https://www.electronjs.org) 45.8.2 | Janela do aplicativo (traz Chromium e Node.js) | MIT | [electron/electron](https://github.com/electron/electron) |
| [FFmpeg](https://ffmpeg.org) n9.1-58-gdc3fa0e87b | Converter áudio, preparar capas e trechos de vídeo | LGPL 3.0 | [veja abaixo](#ffmpeg) |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) 2026.12.12 | Baixar o que você pedir | Unlicense (o executável traz Python e outras partes, com [estas licenças](https://github.com/yt-dlp/yt-dlp/blob/master/THIRD_PARTY_LICENSES.txt)) | [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) |
| [whisper.cpp](https://github.com/ggml-org/whisper.cpp) 1.9.6 | Ouvir a música e escrever a letra | MIT | [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) |
| [Silero VAD](https://github.com/snakers4/silero-vad) 6.2.0 | Perceber onde há voz | MIT | [snakers4/silero-vad](https://github.com/snakers4/silero-vad) |
| [Bergamot](https://browser.mt) (motor v0.6.0+eea6e5a8, da Mozilla) | Traduzir a letra no computador | MPL 2.0 | [mozilla/translations](https://github.com/mozilla/translations) |
| [electron-updater](https://www.electron.build) 6.8.11 | Buscar a versão nova no GitHub | MIT | [electron-userland/electron-builder](https://github.com/electron-userland/electron-builder) |
| [music-metadata](https://github.com/Borewit/music-metadata) 13.7.0 | Ler nome, artista e capa dos arquivos | MIT | [Borewit/music-metadata](https://github.com/Borewit/music-metadata) |
| [Onest](https://github.com/simpals/onest) | Letra usada nas telas | SIL OFL 1.1 | [simpals/onest](https://github.com/simpals/onest) |

O aplicativo é montado com o [electron-builder](https://www.electron.build) (MIT).

## O que o app baixa só quando você pede

| Item | De onde vem | Licença |
|---|---|---|
| Modelos para ouvir a letra (Whisper, da OpenAI) | [ggerganov/whisper.cpp](https://huggingface.co/ggerganov/whisper.cpp) no Hugging Face | MIT |
| Modelos de tradução | [Firefox Translations](https://github.com/mozilla/translations), da Mozilla | MPL 2.0 |

As letras são procuradas no [LRCLIB](https://lrclib.net), um serviço livre e gratuito.

O gênero dos artistas de uma playlist é sugerido com a ajuda do [MusicBrainz](https://musicbrainz.org), uma enciclopédia de música livre e gratuita. Ele também ajuda a confirmar quem é o artista na hora de procurar a foto.

Quando você pede, a foto do artista vem do canal oficial dele no YouTube ou no SoundCloud, ou do [Wikimedia Commons](https://commons.wikimedia.org), que reúne fotos com licença livre. Ela fica só no seu computador, e nenhuma acompanha o aplicativo.

## FFmpeg

O Medusa Player usa o FFmpeg pela licença **LGPL 3.0**, como programa separado e com bibliotecas dinâmicas. Nada nele foi modificado. Ele fica em `resources/binarios/ffmpeg/` e você pode trocar os arquivos pelos seus.

- Versão exata: [`dc3fa0e87b48589707bc623570a95329e43e1021`](https://github.com/FFmpeg/FFmpeg/tree/dc3fa0e87b48589707bc623570a95329e43e1021).
- O código-fonte dessa versão acompanha cada publicação, no arquivo `ffmpeg-dc3fa0e87b-fonte.tar.gz`.
- A montagem vem do [BtbN/FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds), variante `linux64-lgpl-shared`, sem x264, x265 nem outras partes GPL. As receitas de cada biblioteca usada estão nesse endereço.
- Se algum desses endereços sair do ar, abra um [pedido](https://github.com/Mendes-Cejota/medusa-player/issues) e o código será enviado.

## whisper.cpp

Foi compilado sem mudanças a partir da versão 1.9.6. O passo a passo está em [`ferramentas/compilar-whisper.sh`](ferramentas/compilar-whisper.sh).

## Textos das licenças

Dentro do aplicativo, as licenças ficam em `resources/licencas/`, ao lado de cada programa em `resources/binarios/` e em `LICENSES.chromium.html`. YouTube, SoundCloud e as outras marcas citadas pertencem aos seus donos.
