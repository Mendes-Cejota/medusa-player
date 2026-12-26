import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import { lerLink, seguirCurto } from '../src/download/link.js';
import { YouTube, classificar, arrumarFaixa, faixaSoTemPrevia, pareceCortada } from '../src/download/youtube.js';
import { videoDasEtiquetas } from '../src/principal/biblioteca.js';
import { audio, pastaTemp, tom } from './apoio.js';

const CERTO = { site: 'soundcloud', id: 'sc:lia-prado/high-tide', url: 'https://soundcloud.com/lia-prado/high-tide' };
test('aceita os endereços oficiais e tira o que sobra do link', () => {
  for (const l of ['https://soundcloud.com/lia-prado/high-tide', 'soundcloud.com/lia-prado/high-tide', 'https://www.soundcloud.com/lia-prado/high-tide/', 'http://m.soundcloud.com/lia-prado/high-tide?in=x/sets/y&utm_source=z', 'https://SoundCloud.com/lia-prado/high-tide?si=abc123#t=0:30']) assert.deepEqual(lerLink(l), CERTO, l);
  for (const l of ['https://soundcloud.com/lia-prado/high-tide/s-BTWu1pcT0VX', 'https://soundcloud.com/lia-prado/high-tide?secret_token=s-BTWu1pcT0VX']) assert.deepEqual(lerLink(l), { ...CERTO, url: `${CERTO.url}/s-BTWu1pcT0VX` });
  assert.equal(lerLink('https://on.soundcloud.com/AbCd123').curto, 'https://on.soundcloud.com/AbCd123');
});
test('recusa endereços falsos parecidos', () => {
  for (const l of ['https://soundcloud.com.mau.io/a/b', 'https://soundcIoud.com/a/b', 'https://xsoundcloud.com/a/b', 'https://soundcloud.co/a/b', 'https://soundcloud.com-a.io/a/b', 'https://mau.io/soundcloud.com/a/b', 'https://api.soundcloud.com/tracks/1', 'https://on.soundcloud.com.mau.io/x123', 'https://off.soundcloud.com/x123', 'https://sоundcloud.com/a/b', 'https://soundcloud.com.:443x/a/b']) assert.ok(['link-outro-site', 'link-invalido'].includes(lerLink(l).erro), l);
  for (const l of ['https://soundcloud.com@mau.io/a/b', 'https://a:b@soundcloud.com/a/b', 'https://soundcloud.com:8080/a/b', 'https://soundcloud.com/a/b%2f..%2fc', 'https://soundcloud.com/a/$(rm)', 'https://soundcloud.com/a/b/c/d', 'ftp://soundcloud.com/a/b', 'https://on.soundcloud.com/']) assert.ok(lerLink(l).erro, l);
});
test('playlist e perfil pedem o link de uma música', () => {
  for (const l of ['https://soundcloud.com/lia-prado', 'https://soundcloud.com/lia-prado/sets/mar', 'https://soundcloud.com/lia-prado/tracks', 'https://soundcloud.com/lia-prado/likes', 'https://soundcloud.com/discover', 'https://soundcloud.com/search/sounds']) assert.equal(lerLink(l).erro, 'link-varias', l);
});
test('link curto: confere cada endereço depois de redirecionar', async () => {
  const ir = (mapa) => async (u) => new Response(null, mapa[u] ? { status: 302, headers: { location: mapa[u] } } : { status: 404 });
  const c = 'https://on.soundcloud.com/AbCd123';
  assert.deepEqual(await seguirCurto(c, ir({ [c]: 'https://soundcloud.com/lia-prado/high-tide?si=x' })), CERTO);
  assert.deepEqual(await seguirCurto(c, ir({ [c]: 'https://on.soundcloud.com/Outro99', 'https://on.soundcloud.com/Outro99': 'https://m.soundcloud.com/lia-prado/high-tide' })), CERTO);
  assert.equal((await seguirCurto(c, ir({ [c]: 'https://soundcloud.com.mau.io/a/b' }))).erro, 'link-outro-site');
  assert.ok((await seguirCurto(c, ir({ [c]: 'file:///etc/passwd' }))).erro);
  assert.equal((await seguirCurto(c, ir({ [c]: 'https://soundcloud.com/lia/sets/x' }))).erro, 'link-varias');
  assert.equal((await seguirCurto(c, ir({}))).erro, 'sc-removida');
  assert.equal((await seguirCurto(c, ir({ [c]: c }))).erro, 'link-invalido');
  assert.equal((await seguirCurto(c, async () => { throw new Error('x'); })).erro, 'sem-internet');
});
test('mensagens próprias do SoundCloud', () => {
  const e = (s) => classificar(`ERROR: [soundcloud] lia/high: ${s}`);
  assert.equal(e('Unable to download JSON metadata: HTTP Error 404: Not Found'), 'sc-removida');
  assert.equal(e('Unable to download JSON metadata: HTTP Error 403: Forbidden'), 'sc-privada');
  assert.equal(e('This video is not available from your location due to geo restriction'), 'sc-regiao');
  assert.equal(e('This video is DRM protected'), 'sc-assinantes');
  assert.equal(e('Failed to resolve (Temporary failure in name resolution)'), 'sem-internet');
  assert.equal(classificar('ERROR: unable to download video data: HTTP Error 403: Forbidden'), 'modulo-desatualizado');
});
test('sugere separar artista e música, sem trocar sozinho', () => {
  const f = arrumarFaixa({ title: 'Lia Prado - High Tide (Official Audio)', uploader: 'Selo Garoa', duration: 48 }, CERTO);
  assert.deepEqual([f.titulo, f.artista, f.sugestao], ['Lia Prado - High Tide (Official Audio)', 'Selo Garoa', { artista: 'Lia Prado', titulo: 'High Tide' }]);
  assert.equal(arrumarFaixa({ title: 'High Tide', uploader: 'Lia Prado' }, CERTO).sugestao, null);
});

async function falso(t, { info, segundos }) {
  const base = await pastaTemp(t), som = await tom(path.join(base, 'fonte.wav'), {}, { segundos }), bin = path.join(base, 'yt-dlp');
  await fsp.writeFile(path.join(base, 'info.json'), JSON.stringify(info));
  await fsp.writeFile(bin, `#!/bin/bash
for a in "$@"; do [ "$a" = --version ] && { echo 2026.01.01; exit 0; }; [ "$a" = -J ] && { cat "${base}/info.json"; exit 0; }; done
printf '%s\\n' "$@" > "${base}/args"
while [ $# -gt 0 ]; do [ "$1" = -o ] && saida="$2"; shift; done
cp "${som}" "\${saida//%(ext)s/wav}"
`, { mode: 0o755 });
  return { base, y: new YouTube({ embutido: bin, pastaModulo: path.join(base, 'mod'), temporaria: path.join(base, 'tmp'), audio, node: process.execPath }) };
}
const INFO = { extractor_key: 'Soundcloud', title: 'High Tide', uploader: 'Lia Prado', duration: 180, thumbnails: [], formats: [{ format_id: 'hls_mp3_128', acodec: 'mp3' }] };
test('prévia de 30 segundos não é salva como música inteira', async (t) => {
  assert.ok(faixaSoTemPrevia({ formats: [{ format_id: 'hls_mp3_preview' }, { format_id: 'http_aac_160k_preview' }] }));
  assert.ok(!faixaSoTemPrevia({ formats: [{ format_id: 'hls_mp3_preview' }, { format_id: 'hls_aac_160k' }] }));
  assert.ok(pareceCortada(30, 180) && !pareceCortada(179.4, 180) && !pareceCortada(30, 30) && !pareceCortada(12, 0));
  const { y } = await falso(t, { info: INFO, segundos: 30 });
  const info = await y.info('https://soundcloud.com/lia-prado/high-tide'), pasta = await y.pastaNova();
  await assert.rejects(y.baixar({ info, meta: { titulo: 'x' }, formato: 'mp3', capa: null, pasta }), { codigo: 'sc-previa' });
  assert.ok(!(await fsp.readdir(pasta)).includes('pronto.mp3'));
  const p = await falso(t, { info: { ...INFO, duration: 30, formats: [{ format_id: 'hls_mp3_preview' }] }, segundos: 30 });
  await assert.rejects(p.y.info('https://soundcloud.com/lia-prado/high-tide'), { codigo: 'sc-previa' });
});
test('baixa do próprio link, sem guardar o código de compartilhamento no arquivo', async (t) => {
  const { base, y } = await falso(t, { info: { ...INFO, duration: 4 }, segundos: 4 });
  const info = await y.info('https://soundcloud.com/lia-prado/high-tide/s-BTWu1pcT0VX');
  const r = await y.baixar({ info, meta: { titulo: 'High Tide', artista: 'Lia Prado' }, formato: 'mp3', capa: null, pasta: await y.pastaNova() });
  const args = (await fsp.readFile(path.join(base, 'args'), 'utf8')).trim().split('\n');
  assert.equal(args.at(-1), 'https://soundcloud.com/lia-prado/high-tide/s-BTWu1pcT0VX');
  assert.ok(!args.some((a) => /youtube|ytsearch|cookies/.test(a)) && args.some((a) => a.includes('!*=preview')));
  const m = await parseFile(r.arquivo);
  assert.equal(videoDasEtiquetas(m), 'sc:lia-prado/high-tide');
  assert.ok(!JSON.stringify(m.native).includes('BTWu1pcT0VX'));
  assert.ok(Math.abs(r.duracao - 4) < 0.2);
});
test('playlist que passou pela porta é recusada', async (t) => {
  const { y } = await falso(t, { info: { _type: 'playlist', entries: [] }, segundos: 1 });
  await assert.rejects(y.info('https://soundcloud.com/lia-prado/high-tide'), { codigo: 'link-varias' });
});
