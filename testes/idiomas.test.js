import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './apoio.js';

const achatar = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? achatar(v, `${p}${k}.`) : [[p + k, v]]));
const ler = (n) => new Map(achatar(JSON.parse(fs.readFileSync(path.join(RAIZ, `src/interface/idiomas/${n}.json`), 'utf8'))));

test('os três idiomas têm os mesmos textos e as mesmas variáveis', () => {
  const pt = ler('pt-BR');
  for (const n of ['en', 'es']) {
    const o = ler(n);
    assert.deepEqual([...o.keys()].sort(), [...pt.keys()].sort());
    const vars = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    for (const [k, v] of pt) assert.equal(vars(o.get(k)), vars(v), `${n} ${k}`);
  }
});

test('todo texto usado na interface existe', () => {
  const pt = ler('pt-BR');
  const dir = path.join(RAIZ, 'src/interface/js');
  for (const f of fs.readdirSync(dir)) {
    for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/\bt\('([\w.-]+)'/g)) {
      assert.ok(pt.has(m[1]) || pt.has(`${m[1]}_um`) || pt.has(`${m[1]}.0`) || pt.has(`${m[1]}.0.0`), `${f}: ${m[1]}`);
    }
  }
});
