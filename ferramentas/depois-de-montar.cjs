// Troca o executável por um lançador que liga o Xwayland, guarda os caches de vídeo no lugar certo e atende o terminal.
// A opção precisa vir na linha de comando: ligada dentro do código, derruba a aceleração em placas NVIDIA.
const fs = require('node:fs'); const path = require('node:path');
exports.default = async ({ appOutDir, packager }) => {
  const nome = packager.executableName; const exe = path.join(appOutDir, nome);
  fs.renameSync(exe, `${exe}-bin`);
  fs.writeFileSync(exe, `#!/bin/sh
AQUI="$(dirname "$(readlink -f "$0")")"
if [ "$1" = "--terminal" ]; then
  shift
  ELECTRON_RUN_AS_NODE=1 exec "$AQUI/${nome}-bin" "$AQUI/resources/app.asar/src/instalador/terminal.js" "$@"
fi
if [ -n "$APPIMAGE" ]; then
  P="$(dirname "$(readlink -f "$APPIMAGE")")"
  I="$(readlink -f "\${XDG_DATA_HOME:-$HOME/.local/share}/medusa-player")"
  C=""
  if [ -n "$MEDUSA_DADOS" ]; then C="$MEDUSA_DADOS"
  elif [ "$P" = "$I" ] || grep -qsF "\"app\": \"$P\"" "$I/instalacao.json"; then C="\${XDG_CONFIG_HOME:-$HOME/.config}/medusa-player"
  else case " $* " in *" --so-usar "*) C="$P/medusa-dados";; esac
  fi
  if [ -n "$C" ]; then C="$C/electron/cache-video"; mkdir -p "$C" 2>/dev/null; else C="$(mktemp -d)"; fi
  export MESA_SHADER_CACHE_DIR="$C" __GL_SHADER_DISK_CACHE_PATH="$C"
fi
exec "$AQUI/${nome}-bin" --ozone-platform=x11 "$@"
`, { mode: 0o755 });
};
