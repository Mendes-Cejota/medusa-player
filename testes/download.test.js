import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import { lerLink } from '../src/download/link.js';
import { YouTube, classificar, arrumarInfo } from '../src/download/youtube.js';
import { videoDasEtiquetas } from '../src/principal/biblioteca.js';
import { audio, pastaTemp, tom } from './apoio.js';

test('só aceita YouTube e um vídeo por vez', () => {
  const id = 'aqz-KE-bpKQ';
  for (const l of [`https://www.youtube.com/watch?v=${id}`, `https://youtu.be/${id}?t=3`, `music.youtube.com/watch?v=${id}&list=PLx`, `https://youtube.com/shorts/${id}`]) {
    assert.deepEqual(lerLink(l), { site: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}` });
  }
  assert.equal(lerLink('https://www.youtube.com/playlist?list=PL123').erro, 'link-playlist');
  for (const l of ['https://vimeo.com/1', 'https://youtube.com.mau.io/watch?v=aqz-KE-bpKQ', 'https://mau.io/youtu.be/aqz-KE-bpKQ']) assert.equal(lerLink(l).erro, 'link-outro-site');
  for (const l of ['', 'oi', '--exec=rm', 'https://youtu.be/$(rm -rf)', 'file:///etc/passwd', `https://a@youtube.com/watch?v=${id}`]) assert.ok(lerLink(l).erro, l);
});

test('erros viram mensagens claras', () => {
  assert.equal(classificar('ERROR: Failed to resolve (Temporary failure in name resolution)'), 'sem-internet');
  assert.equal(classificar('ERROR: [youtube] x: Video unavailable'), 'video-indisponivel');
  assert.equal(classificar('ERROR: [youtube] x: Requested format is not available'), 'modulo-desatualizado');
  assert.equal(classificar('ERROR: unable to download video data: HTTP Error 403: Forbidden'), 'modulo-desatualizado');
});

test('separa artista e título', () => {
  const i = arrumarInfo({ id: 'x', title: 'Lia Prado - Maré Alta (Official Video)', channel: 'LiaVEVO' });
  assert.deepEqual([i.artista, i.titulo], ['Lia Prado', 'Maré Alta']);
  const j = arrumarInfo({ id: 'x', title: 'Maré Alta', track: 'Maré Alta', artist: 'Lia Prado', album: 'Mar', channel: 'Lia Prado - Topic' });
  assert.deepEqual([j.artista, j.titulo, j.album], ['Lia Prado', 'Maré Alta', 'Mar']);
});

test('fluxo completo com um yt-dlp de mentira: progresso, conversão, capa e cancelamento', async (t) => {
  const base = await pastaTemp(t);
  const som = await tom(path.join(base, 'fonte.wav'), {}, { segundos: 3 });
  const falso = path.join(base, 'yt-dlp');
  await fsp.writeFile(falso, `#!/bin/bash
for a in "$@"; do [ "$a" = --version ] && { echo 2026.01.01; exit 0; }; done
printf '%s\\n' "$@" > "${base}/args"
[ -f "${base}/trava" ] && sleep 30
while [ $# -gt 0 ]; do [ "$1" = -o ] && saida="$2"; shift; done
echo "MEDUSA 50 100 NA"; echo "MEDUSA 100 NA 100.0"
cp "${som}" "\${saida//%(ext)s/wav}"
`, { mode: 0o755 });
  const y = new YouTube({ embutido: falso, pastaModulo: path.join(base, 'mod'), temporaria: path.join(base, 'tmp'), audio, node: process.execPath });
  const pasta = await y.pastaNova();
  const quadro = path.join(base, 'q.png');
  await audio.ffmpeg(['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=640x360:d=1', '-frames:v', '1', quadro]);
  const capa = await audio.capaQuadrada(quadro, path.join(pasta, 'capa.jpg'));
  const p = [];
  const op = { info: { videoId: 'aqz-KE-bpKQ' }, meta: { titulo: 'T; rm -rf "$HOME"', artista: 'A', album: 'Al', genero: 'G' }, formato: 'mp3', capa, pasta, aoProgresso: (x) => p.push(x) };
  const r = await y.baixar(op);
  assert.ok(p.some((x) => x.fase === 'baixando' && x.parte === 0.5));
  assert.ok(p.some((x) => x.fase === 'convertendo'));
  const m = await parseFile(r.arquivo);
  assert.equal(m.common.title, 'T; rm -rf "$HOME"');
  assert.equal(m.common.picture.length, 1);
  assert.equal(videoDasEtiquetas(m), 'aqz-KE-bpKQ');
  assert.ok(m.format.duration > 2.8);
  const args = (await fsp.readFile(path.join(base, 'args'), 'utf8')).split('\n');
  assert.ok(args.includes('--no-playlist') && args.includes('--ignore-config') && args.includes('--'));
  await fsp.writeFile(path.join(base, 'trava'), '');
  const c = new AbortController();
  setTimeout(() => c.abort(), 200);
  const t0 = Date.now();
  await assert.rejects(y.baixar({ ...op, sinal: c.signal }), { codigo: 'cancelado' });
  assert.ok(Date.now() - t0 < 5000);
});
