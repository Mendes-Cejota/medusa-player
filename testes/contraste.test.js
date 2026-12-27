import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
// O pior caso: painel com a boneca (preta ou branca) atrás dele. Texto comum precisa de 4,5 para 1.
const cor = (s) => (s.startsWith('#') ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : s.match(/[\d.]+/g).slice(0, 3).map(Number));
const mist = (a, b, p) => a.map((x, i) => x * p + b[i] * (1 - p)), luz = (c) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const conta = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
test('contraste: textos dos painéis em todos os temas, com a boneca atrás', async () => {
  const { temas } = JSON.parse(await fsp.readFile('src/interface/cores.json', 'utf8')), ruins = [];
  for (const [n, t] of Object.entries(temas)) for (const [modo, { variaveis: v }] of Object.entries(t)) {
    if (!v?.br) continue;
    const c = Object.fromEntries(['br', 'tx', 'tx2', 'ac', 'at', 'sel', 'selt'].map((k) => [k, cor(v[k])]));
    for (const atras of [[0, 0, 0], [255, 255, 255]]) {
      const p = mist(c.br, atras, 0.95), claro = modo === 'claro', hv = mist(claro ? [20, 16, 28] : [255, 255, 255], p, claro ? 0.08 : 0.13);
      for (const [nome, a, b] of [['texto', c.tx, p], ['texto menor', c.tx2, p], ['setinha', c.tx, hv], ['texto do modo ligado', c.tx2, mist(c.ac, p, 0.14)], ['botão', c.at, c.ac], ['item do menu', c.selt, mist(c.sel, p, Number(/,\s*([\d.]+)\)$/.exec(v.sel.startsWith('rgba') ? v.sel : '')?.[1] ?? 1))]]) if (conta(a, b) < 4.5) ruins.push(`${n} ${modo}: ${nome} ${conta(a, b).toFixed(2)}`);
    }
  }
  assert.deepEqual([...new Set(ruins)], []);
});
