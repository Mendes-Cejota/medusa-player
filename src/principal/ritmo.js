// Descobre o ritmo de uma música: 60 segundos do meio, com o ffmpeg embutido, em outro processo.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { acharRitmo } from '../interface/js/motor-ritmo.js';

export const PADRAO = 90, TAXA = 22050, CLARO = 0.04;
export async function medirRitmo({ audio, arquivo, duracao, temporaria }) {
  await fsp.mkdir(temporaria, { recursive: true });
  const pasta = await fsp.mkdtemp(path.join(temporaria, 'ritmo-')), bruto = path.join(pasta, 'som.f32');
  try {
    const comeco = Math.max(0, (duracao || 0) / 2 - 30);
    await audio.ffmpeg(['-v', 'error', '-ss', comeco.toFixed(3), '-t', '60', '-i', arquivo, '-vn', '-ac', '1', '-ar', String(TAXA), '-f', 'f32le', bruto], { tempo: 60000 });
    const b = await fsp.readFile(bruto);
    return doSom(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length - (b.length % 4))), comeco);
  } finally { await fsp.rm(pasta, { recursive: true, force: true }); }
}
export function doSom(amostras, comeco = 0) {
  const r = amostras.length > TAXA * 5 ? acharRitmo(amostras, TAXA) : null;
  if (!r || !(r.clareza >= CLARO)) return { bpm: PADRAO, inicio: 0, claro: false };
  return { bpm: r.bpm, inicio: Math.round((comeco + r.inicio) * 1000) / 1000, claro: true };
}
// Correção na mão. Fora de 30 a 300 BPM não faz sentido.
export function corrigir(r, jeito) {
  const bpm = jeito === 'devagar' ? r.bpm / 2 : r.bpm * 2;
  return bpm < 30 || bpm > 300 ? r : { ...r, bpm, namao: true };
}
