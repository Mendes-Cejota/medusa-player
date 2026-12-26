import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Audio } from '../src/principal/audio.js';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const audio = new Audio(path.join(RAIZ, 'binarios/ffmpeg'));

export async function pastaTemp(t) {
  const p = await fsp.mkdtemp(path.join(os.tmpdir(), 'medusa-teste-'));
  t.after(() => fsp.rm(p, { recursive: true, force: true }));
  return p;
}

export async function tom(destino, meta = {}, { capa = true, freq = 440, segundos = 1 } = {}) {
  const dir = path.dirname(destino);
  const jpg = path.join(dir, `.capa-${freq}.jpg`);
  if (capa) await audio.ffmpeg(['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=640x360:d=1', '-frames:v', '1', `${jpg}.png`]).then(() => audio.capaQuadrada(`${jpg}.png`, jpg));
  const ext = path.extname(destino).slice(1);
  const wav = path.join(dir, `.tom-${freq}.wav`);
  await audio.ffmpeg(['-v', 'error', '-f', 'lavfi', '-i', `sine=f=${freq}:d=${segundos}`, wav]);
  if (ext === 'mp3' || ext === 'm4a') await audio.converter({ entrada: wav, capa: capa ? jpg : null, meta, formato: ext, saida: destino });
  else {
    const m = Object.entries({ title: meta.titulo, artist: meta.artista, album: meta.album, genre: meta.genero }).filter(([, v]) => v).flatMap(([k, v]) => ['-metadata', `${k}=${v}`]);
    await audio.ffmpeg(['-v', 'error', '-i', wav, ...m, destino]);
  }
  await Promise.all([jpg, `${jpg}.png`, wav].map((f) => fsp.rm(f, { force: true })));
  return destino;
}

// Todos os arquivos de áudio de verdade, sem contar atalhos.
export async function audiosReais(raiz) {
  const l = [];
  for (const d of await fsp.readdir(raiz, { withFileTypes: true, recursive: true })) {
    if (d.isFile() && /\.(mp3|m4a|flac|ogg|opus|wav)$/.test(d.name)) l.push(path.relative(raiz, path.join(d.parentPath, d.name)));
  }
  return l.sort();
}
