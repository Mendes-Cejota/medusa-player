#!/bin/bash
# Refaz os programas de binarios/whisper a partir do código do whisper.cpp v1.9.6. Precisa de git, cmake, ninja e zig 0.17.1 no PATH.
# Uso: ferramentas/compilar-whisper.sh <pasta de trabalho>
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"; mkdir -p "$1"; cd "$1"; W=$PWD
[ -d fonte ] || git clone -q --depth 1 -b v1.9.6 https://github.com/ggml-org/whisper.cpp fonte
[ "$(git -C fonte rev-parse HEAD)" = 96ec4d9823e9d0211944172da35f9f29134af990 ]
for x in cc c++ ar ranlib; do printf '#!/bin/sh\nexec zig %s "$@"\n' "$x" > "zig-$x"; chmod +x "zig-$x"; done
for v in "novo x86_64_v3 ON" "antigo x86_64 OFF"; do
  set -- $v
  F="-target x86_64-linux-musl -mcpu=$2 -ffile-prefix-map=$W=. -fmacro-prefix-map=$W=. -g0"
  cmake -G Ninja -S fonte -B "$1" -DCMAKE_BUILD_TYPE=Release -DCMAKE_C_COMPILER="$W/zig-cc" -DCMAKE_CXX_COMPILER="$W/zig-c++" -DCMAKE_AR="$W/zig-ar" -DCMAKE_RANLIB="$W/zig-ranlib" \
    -DCMAKE_C_FLAGS="$F" -DCMAKE_CXX_FLAGS="$F" -DCMAKE_EXE_LINKER_FLAGS=-s -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF \
    -DGGML_SSE42="$3" -DGGML_AVX="$3" -DGGML_AVX2="$3" -DGGML_FMA="$3" -DGGML_F16C="$3" -DGGML_BMI2="$3"
  ninja -C "$1" whisper-cli whisper-vad-speech-segments
  install -Dm755 -t "$RAIZ/binarios/whisper/$1" "$1/bin/whisper-cli" "$1/bin/whisper-vad-speech-segments"
done
