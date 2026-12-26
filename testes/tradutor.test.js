import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { Tradutor, MODELOS, caminho } from '../src/tradutor/tradutor.js';
import { pastaTemp, RAIZ } from './apoio.js';

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
test('português e espanhol passam pelo inglês', () => {
  assert.deepEqual(caminho('en', 'pt'), ['enpt']);
  assert.deepEqual(caminho('pt', 'es'), ['pten', 'enes']);
  assert.deepEqual(caminho('es', 'pt'), ['esen', 'enpt']);
  assert.equal(caminho('en', 'en'), null);
  assert.equal(caminho('de', 'pt'), null);
  for (const m of Object.values(MODELOS)) for (const k of ['model', 'lex', 'vocab']) assert.match(m[k].sha256, /^[\da-f]{64}$/);
});
function servidor(trocar = (b) => b) {
  const modelos = {}, arqs = {};
  for (const p of ['enpt', 'pten']) { modelos[p] = {}; for (const k of ['model', 'lex', 'vocab']) { const s = Buffer.from(`${p}${k}`.repeat(200)), z = zlib.zstdCompressSync(s); modelos[p][k] = { local: `${p}.${k}`, sha256: sha(z), bytes: z.length, solto: { sha256: sha(s), bytes: s.length } }; arqs[`${p}.${k}`] = z; } }
  return { modelos, base: 'https://x/', buscar: async (u) => new Response(trocar(arqs[u.slice(10)])) };
}
test('modelo: baixa com porcentagem, confere a soma, sabe o que falta e apaga', async (t) => {
  const pasta = path.join(await pastaTemp(t), 'tradutor'), tr = new Tradutor({ pasta, ...servidor() }), p = [];
  const f = await tr.falta('en', 'pt');
  assert.deepEqual(f.pares, ['enpt']);
  assert.ok(f.bytes > 0);
  await tr.baixar(f.pares, (x) => p.push(x));
  assert.equal(p.at(-1), 1);
  assert.deepEqual((await tr.falta('en', 'pt')).pares, []);
  assert.deepEqual((await tr.estado()).prontos, ['enpt']);
  await assert.rejects(tr.traduzir(['a'], 'pt', 'en'), { codigo: 'sem-modelo' });
  await tr.apagar();
  assert.deepEqual(await tr.estado(), { prontos: [], bytes: 0, baixando: false });
});
test('modelo com soma errada é descartado', async (t) => {
  const pasta = path.join(await pastaTemp(t), 'tradutor'), tr = new Tradutor({ pasta, ...servidor((b) => { const c = Buffer.from(b); c[c.length - 1] ^= 1; return c; }) });
  await assert.rejects(tr.baixar(['enpt']), { codigo: 'soma-errada' });
  assert.deepEqual(await fsp.readdir(pasta), []);
  const sem = new Tradutor({ pasta, ...servidor(), buscar: async () => { throw new Error('fetch failed'); } });
  await assert.rejects(sem.baixar(['enpt']), { codigo: 'sem-internet-modelo' });
});
// Tradução de verdade, quando os modelos já foram baixados nesta máquina.
const GUARDADOS = path.join(RAIZ, '../cache/tradutor');
const tem = await fsp.access(path.join(GUARDADOS, 'esen.model')).then(() => true, () => false);
test('tradução de verdade: mesma quantidade de linhas, nas três línguas', { skip: !tem }, async () => {
  const tr = new Tradutor({ pasta: GUARDADOS }), l = ['High tide, carry me home', '', 'The moon is singing', '♪', '<b>Salt</b>', 'High tide, carry me home'];
  for (const [de, para, x] of [['en', 'pt', l], ['en', 'es', l], ['pt', 'en', ['A lua canta', '', 'Me leve para casa']], ['pt', 'es', ['A lua canta', '', 'Me leve para casa']], ['es', 'pt', ['La luna canta', '', 'Llévame a casa']], ['es', 'en', ['La luna canta', '', 'Llévame a casa']]]) {
    const r = await tr.traduzir(x, de, para);
    assert.equal(r.length, x.length, de + para);
    x.forEach((y, i) => assert.equal(Boolean(r[i]), Boolean(y), `${de}${para} ${i}: ${r[i]}`));
    assert.equal(r[0], x.length === 6 ? r[5] : r[0]);
  }
  await new Promise((r) => setTimeout(r, 1000));
  assert.ok(tr.processo === null, 'o motor fecha sozinho e devolve a memória');
});
