import test from 'node:test'; import assert from 'node:assert/strict'; import os from 'node:os'; import fs from 'node:fs'; import path from 'node:path';
import { personagensEm } from '../src/principal/onde.js';
const REAL = new URL('../src/interface/arte/personagens', import.meta.url).pathname;
test('a Miku e o Garoto vêm no projeto; os GIFs sem autorização, não', () => { assert.deepEqual(personagensEm(REAL), { ouvintes: ['miku', 'garoto'], gifs: [] }); assert.ok(!fs.readdirSync(REAL).some((n) => n.startsWith('gif'))); });
test('sem a pasta personagens, nenhuma é oferecida e nada quebra', () => assert.deepEqual(personagensEm('/nao/existe'), { ouvintes: [], gifs: [] }));
test('os GIFs aparecem se estiverem na pasta de dados; faltando um arquivo, some só aquele', () => {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'medusa-p-')); for (const n of [1, 2, 3]) for (const x of ['', '_parado']) fs.writeFileSync(path.join(t, `gif${n}${x}.webp`), 'x'); fs.rmSync(path.join(t, 'gif2_parado.webp'));
  assert.deepEqual(personagensEm(REAL, t), { ouvintes: ['miku', 'garoto'], gifs: [1, 3] }); fs.rmSync(t, { recursive: true });
});
import { Config } from '../src/principal/config.js';
test('quem usava o GIF 7 ou o GIF 8 passa para Parado; as outras escolhas ficam', () => {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'medusa-p-'));
  for (const [a, b] of [['gif7', 'parado'], ['gif8', 'parado'], ['gif6', 'gif6'], ['flores', 'flores'], ['meu', 'meu']]) { fs.writeFileSync(path.join(t, 'config.json'), JSON.stringify({ animacao: a, ouvinte: 'garoto' })); const c = new Config(t); assert.deepEqual([c.d.animacao, c.d.ouvinte], [b, 'garoto']); }
  fs.rmSync(t, { recursive: true });
});
