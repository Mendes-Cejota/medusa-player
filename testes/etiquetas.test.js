import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import { pastaTemp, tom, audio } from './apoio.js';
import { guardar, gravar } from '../src/principal/etiquetas.js';

const NOVO = { artist: 'Bromelito, Lía 🎤', album_artist: 'Bromelito', album: 'Mar do Plug', producer: 'JotaPlug, Estela' };
const prod = (r) => Object.values(r.native).flat().find((x) => /(^|:)producer$/i.test(x.id))?.value;
test('MP3: troca só o que mudou, e desfazer devolve o arquivo idêntico', async (t) => {
  const p = await pastaTemp(t), f = await tom(path.join(p, 'a.mp3'), { titulo: 'Tantos Mapas', artista: 'JotaPlug', album: 'Velho', genero: 'Trap', comentario: 'https://youtu.be/abcdefghijk' }), antes = await fsp.readFile(f), op = { arquivo: f, tmp: path.join(p, 't.mp3'), audio };
  const volta = await guardar(f);
  await gravar({ ...op, campos: NOVO });
  const r = await parseFile(f);
  assert.deepEqual([r.common.artist, r.common.albumArtist, r.common.album, prod(r), r.common.title, r.common.genres[0], r.common.picture.length], [NOVO.artist, NOVO.album_artist, NOVO.album, NOVO.producer, 'Tantos Mapas', 'Trap', 1]);
  // De novo por cima: não acumula nada.
  await gravar({ ...op, campos: { ...NOVO, producer: '' } });
  assert.equal(prod(await parseFile(f)), undefined);
  await gravar({ ...op, volta });
  assert.ok(antes.equals(await fsp.readFile(f)));
});
test('MP3 sem nenhuma informação dentro', async (t) => {
  const p = await pastaTemp(t), f = path.join(p, 'a.mp3');
  await audio.ffmpeg(['-v', 'error', '-f', 'lavfi', '-i', 'sine=d=1', '-id3v2_version', '0', '-write_xing', '0', f]);
  const antes = await fsp.readFile(f), volta = await guardar(f), op = { arquivo: f, tmp: path.join(p, 't.mp3'), audio };
  await gravar({ ...op, campos: NOVO }); assert.equal((await parseFile(f)).common.artist, NOVO.artist);
  await gravar({ ...op, volta }); assert.ok(antes.equals(await fsp.readFile(f)));
});
for (const ext of ['m4a', 'flac', 'ogg', 'opus', 'wav']) test(`${ext}: o áudio e a capa continuam os mesmos, e dá para voltar`, async (t) => {
  const p = await pastaTemp(t), f = await tom(path.join(p, `a.${ext}`), { titulo: 'T=1; #x', artista: 'JotaPlug', album: 'Velho' }, { capa: ext === 'm4a' }), op = { arquivo: f, tmp: path.join(p, `t.${ext}`), audio }, volta = await guardar(f), n = ext === 'wav' ? { ...NOVO, artist: 'Bromelito' } : NOVO; // o WAV não guarda emoji
  await gravar({ ...op, campos: n });
  let r = await parseFile(f);
  assert.deepEqual([r.common.artist, r.common.album, r.common.title, r.common.picture?.length ?? 0], [n.artist, n.album, 'T=1; #x', ext === 'm4a' ? 1 : 0]);
  await gravar({ ...op, volta });
  r = await parseFile(f); assert.deepEqual([r.common.artist, r.common.album, r.common.title, r.common.albumArtist || undefined], ['JotaPlug', 'Velho', 'T=1; #x', undefined]);
  assert.deepEqual((await fsp.readdir(p)).filter((n) => !n.startsWith('.')), [`a.${ext}`]);
});
test('arquivo só de leitura não é mexido, e nada fica pela metade', async (t) => {
  const p = await pastaTemp(t), f = await tom(path.join(p, 'a.mp3'), { artista: 'X' }), antes = await fsp.readFile(f);
  await fsp.chmod(f, 0o444);
  await assert.rejects(gravar({ arquivo: f, tmp: path.join(p, 't.mp3'), audio, campos: NOVO }), { codigo: 'protegido' });
  assert.ok(antes.equals(await fsp.readFile(f))); assert.deepEqual((await fsp.readdir(p)).filter((n) => n.startsWith('t.')), []);
});
