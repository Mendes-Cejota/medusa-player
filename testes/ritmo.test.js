import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pastaTemp, tom, audio } from './apoio.js';
import { doSom, medirRitmo, corrigir, TAXA } from '../src/principal/ritmo.js';
import { quadroDaBoneca } from '../src/interface/js/motor-ritmo.js';
import { Biblioteca } from '../src/principal/biblioteca.js';

function batidas(bpm, inicio, seg = 40) {
  const a = new Float32Array(TAXA * seg), q = 60 / bpm;
  for (let b = 0; inicio + b * q < seg; b++) for (let k = 0, i0 = Math.round((inicio + b * q) * TAXA); k < 3000 && i0 + k < a.length; k++) a[i0 + k] += (b % 2 ? 0.5 : 0.9) * Math.sin(2 * Math.PI * 70 * k / TAXA) * Math.exp(-k / 700) + (k < 300 ? 0.2 * Math.sin(k * 1.9) * Math.exp(-k / 80) : 0);
  return a;
}
test('acha o ritmo de batidas geradas e soma o deslocamento do trecho', () => {
  for (const [bpm, ini] of [[72, 0.2], [90, 0.31], [120, 0.1], [140, 0.25]]) {
    const r = doSom(batidas(bpm, ini), 100);
    assert.ok(r.claro);
    assert.ok([0.5, 1, 2].some((k) => Math.abs(r.bpm / bpm - k) < 0.02), `${bpm} -> ${r.bpm}`);
    const q = 60 / r.bpm, d = Math.abs((((r.inicio - 100 - ini) % q) + q) % q);
    assert.ok(Math.min(d, q - d) < 0.05 || Math.abs(d - q / 2) < 0.05, `inicio ${r.inicio}`);
  }
});
test('silêncio, chiado e música curta demais usam 90', () => {
  let s = 1; const chiado = Float32Array.from({ length: TAXA * 40 }, () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 0.4);
  for (const a of [new Float32Array(TAXA * 30), new Float32Array(100), chiado]) assert.deepEqual(doSom(a), { bpm: 90, inicio: 0, claro: false });
});
test('mais devagar e mais rápido, com limite', () => {
  assert.equal(corrigir({ bpm: 120, inicio: 1 }, 'devagar').bpm, 60);
  assert.equal(corrigir({ bpm: 120, inicio: 1 }, 'rapido').bpm, 240);
  assert.equal(corrigir({ bpm: 40, inicio: 1 }, 'devagar').bpm, 40);
  assert.equal(corrigir({ bpm: 200, inicio: 1 }, 'rapido').bpm, 200);
});
test('oito quadros valem duas batidas, em qualquer ponto da música', () => {
  const r = { bpm: 120, inicio: 0.5 };
  assert.equal(quadroDaBoneca(0.5, r), 0);
  assert.equal(quadroDaBoneca(1.5, r), 0);
  assert.equal(quadroDaBoneca(1.0, r), 4);
  assert.ok(quadroDaBoneca(0, r) >= 0);
});
test('mede um arquivo de verdade e guarda no índice', async (t) => {
  const p = await pastaTemp(t), arq = await tom(path.join(p, 'a.mp3'), { titulo: 'A' }, { segundos: 8 });
  const r = await medirRitmo({ audio, arquivo: arq, duracao: 8, temporaria: path.join(p, 'tmp') });
  assert.ok(r.bpm > 0);
  const raiz = path.join(p, 'bib'); await (await import('node:fs/promises')).mkdir(raiz);
  const b = await new Biblioteca({ raiz }).abrir();
  const m = await b.adicionarArquivo(arq, { titulo: 'A', artista: 'B', genero: 'C' });
  await b.porRitmo(m.id, { bpm: 101, inicio: 2, claro: true });
  assert.equal((await new Biblioteca({ raiz }).abrir()).dados.musicas[m.id].ritmo.bpm, 101);
});
