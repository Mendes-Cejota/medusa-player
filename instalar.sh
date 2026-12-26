#!/bin/sh
# Instala o Medusa Player no seu usuário, sem senha de administrador.
# Baixa a última versão publicada, confere a soma e só então abre o instalador.
# Uso: bash instalar.sh               abre o instalador na tela (ou no terminal, se não houver tela)
#      bash instalar.sh --terminal    pergunta tudo no terminal
#      bash instalar.sh --sim         instala com as escolhas padrão, sem perguntar
set -eu

ENDERECO="https://github.com/Mendes-Cejota/medusa-player/releases/latest/download"
# Só para testar com arquivos deste computador.
case "${MEDUSA_ENDERECO:-}" in http://127.0.0.1:*) ENDERECO="$MEDUSA_ENDERECO";; esac

erro() { printf '%s\n' "$1" >&2; exit 1; }
[ "$(id -u)" -ne 0 ] || erro "Não use sudo. O Medusa Player é instalado só no seu usuário."
[ "$(uname -s)" = Linux ] && [ "$(uname -m)" = x86_64 ] || erro "O Medusa Player é só para Linux de 64 bits (x86_64)."
command -v curl >/dev/null || erro "Preciso do programa curl."
command -v sha256sum >/dev/null || erro "Preciso do programa sha256sum."

PASTA="$(mktemp -d "${TMPDIR:-/tmp}/medusa-baixar-XXXXXX")"
trap 'rm -rf -- "$PASTA"' EXIT
trap 'exit 130' INT TERM

curl -fsSL -o "$PASTA/somas" "$ENDERECO/SHA256SUMS" || erro "Não consegui consultar a última versão. Confira a internet e tente de novo."
LINHA="$(grep -E '^[0-9a-f]{64} [ *]MedusaPlayer-[0-9]+\.[0-9]+\.[0-9]+\.AppImage$' "$PASTA/somas" | head -n1)" || true
[ -n "$LINHA" ] || erro "A lista de arquivos da versão não está como eu esperava. Nada foi instalado."
CERTA="${LINHA%% *}"
ARQUIVO="${LINHA##*[ *]}"

printf 'Baixando %s\n' "$ARQUIVO"
curl -fL --progress-bar -o "$PASTA/$ARQUIVO" "$ENDERECO/$ARQUIVO" || erro "Não consegui baixar. Confira a internet e tente de novo."
[ "$(sha256sum "$PASTA/$ARQUIVO" | cut -d' ' -f1)" = "$CERTA" ] || erro "O arquivo baixado não passou na verificação. Nada foi instalado."
printf 'Arquivo conferido.\n'
chmod +x "$PASTA/$ARQUIVO"
if [ $# -eq 0 ] && [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
  printf 'Abrindo o instalador.\n'
  "$PASTA/$ARQUIVO" --instalador >/dev/null 2>&1
else
  [ "${1:-}" = --terminal ] && shift
  "$PASTA/$ARQUIVO" --terminal "$@"
fi
