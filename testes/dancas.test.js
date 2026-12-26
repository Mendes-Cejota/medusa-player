import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './apoio.js';
import * as D from '../src/interface/js/dancas.js';

const perto = (a, b, n = D.QUADROS) => { const d = Math.abs(a - b) % n; return Math.min(d, n - d); };

test('o quadro segue a batida em 60, 100, 128 e 174 batidas por minuto', () => {
  // 144 quadros valem 4 batidas; em 60 a dança dobra, em 174 cai pela metade.
  for (const [bpm, porBatida] of [[60, 72], [100, 36], [128, 36], [174, 18]]) {
    const r = { bpm, inicio: 0.37 }, b = 60 / bpm;
    for (let n = 0; n < 40; n++) assert.equal(D.quadroDe(D.pontoDaDanca(0.37 + n * b, r)), (n * porBatida) % 144, `${bpm} batida ${n}`);
    assert.equal(D.quadroDe(D.pontoDaDanca(0.37 + b / 2, r)), porBatida / 2);
    assert.ok(D.pontoDaDanca(0, r) >= 0, 'antes da primeira batida');
  }
  assert.deepEqual([84, 85, 170, 171].map(D.passoDa), [2, 1, 1, 0.5]);
});
test('a volta do último quadro para o primeiro não pula', () => {
  for (const bpm of [60, 100, 128, 174]) {
    const r = { bpm, inicio: 0 };
    let e = D.andar(null, 0, r, 0), q = D.quadroDe(e.ponto), voltas = 0;
    for (let s = 0.005; s < 30; s += 0.005) {
      e = D.andar(e, s, r, 0.005);
      const n = D.quadroDe(e.ponto), d = (n - q + 144) % 144;
      assert.ok(d <= 1, `${bpm}: ${q} -> ${n}`);
      if (n < q) voltas++;
      q = n;
      assert.ok(perto(e.ponto, D.pontoDaDanca(s, r)) < 0.05);
    }
    assert.ok(voltas > 2);
  }
});
test('troca de ritmo: alcança a batida nova sem pulo e sem andar para trás', () => {
  let s = 0, e = null, antes = null;
  const ir = (r, seg, pulo = 0) => {
    s += pulo;
    for (let t = 0; t < seg; t += 0.02) {
      s += 0.02;
      e = D.andar(e, s, r, 0.02);
      if (antes !== null) { const d = (e.ponto - antes + 144) % 144; assert.ok(d < 3.6, `andou ${d}`); }
      antes = e.ponto;
    }
    assert.ok(perto(e.ponto, D.pontoDaDanca(s, r), 36) < 0.6, `fora da batida: ${e.ponto} ${D.pontoDaDanca(s, r)}`);
  };
  ir(D.SEM_RITMO, 5); ir({ bpm: 128, inicio: 0.21 }, 5); ir({ bpm: 174, inicio: 0.4 }, 5); ir({ bpm: 60, inicio: 0 }, 5);
  ir({ bpm: 128, inicio: 0.21 }, 5, 73.3); ir({ bpm: 90, inicio: 1 }, 5, -60); // avançou e voltou a música
});
test('três, cinco e oito bonecas; em Todas juntas, vizinhas são diferentes', () => {
  assert.deepEqual(Object.values(D.QUAIS).map((l) => l.length), [3, 5, 8]);
  for (const [q, l] of Object.entries(D.QUAIS)) {
    const quem = l.map((_, i) => D.quemDanca(D.TODAS, q, i));
    assert.ok(quem.every((d) => D.DANCAS.includes(d)));
    if (q === 'poucas') assert.equal(new Set(quem).size, 3); else assert.equal(new Set(quem).size, 4);
    // Lado a lado, na mesma linha da tela: dança e pose diferentes.
    const linha = (i) => Math.round(D.PONTOS[i][1] / 45);
    const o = l.map((i, k) => ({ i, quem: quem[k] })).sort((a, b) => linha(a.i) - linha(b.i) || D.PONTOS[a.i][0] - D.PONTOS[b.i][0]);
    for (let k = 1; k < o.length; k++) if (linha(o[k].i) === linha(o[k - 1].i)) { assert.notEqual(o[k].quem, o[k - 1].quem, q); assert.notEqual(D.BATIDAS[o[k].i], D.BATIDAS[o[k - 1].i], q); }
  }
  assert.equal(D.quemDanca('medusa-coracao', 'muitas', 5), 'medusa-coracao');
});
test('única: nunca sai da janela, e o canto continua canto em qualquer tamanho', () => {
  for (const [w, a] of [[1360, 850], [900, 560], [2560, 1440], [1080, 1920], [420, 900]]) for (const f of [0.6, 1.1, 3]) for (const x of [0, 0.4, 1]) for (const y of [0, 0.7, 1]) for (const alt of [0.05, 0.36, 0.9]) {
    const c = D.caixaDa({ x, y, alt }, w, a, f);
    assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= w + 1e-6 && c.y + c.h <= a + 1e-6 && c.w > 0);
    if (x === 1) assert.ok(Math.abs(c.x + c.w - w) < 1e-6);
    const v = D.deCaixa(c.x, c.y, alt, w, a, f), d = D.caixaDa(v, w, a, f);
    assert.ok(Math.abs(d.x - c.x) < 1e-6 && Math.abs(d.y - c.y) < 1e-6 && D.unicaValida(v));
  }
  assert.deepEqual(D.deCaixa(-500, 9999, 0.3, 1000, 800, 1), { x: 0, y: 1, alt: 0.3 });
  const u = { x: 0.5, y: 0.5, alt: 0.3 }, m = D.comAltura(u, 0.5, 1000, 800, 0.8);
  assert.ok(Math.abs(m.x - 0.5) < 1e-9 && m.alt === 0.5, 'cresce sem sair do lugar');
  assert.equal(D.comAltura(u, 9, 1000, 800, 0.8).alt, D.ALT.max);
  for (const r of [null, {}, { x: 2, y: 0, alt: 0.3 }, { x: 0, y: 0, alt: 0.01 }, { x: 'a', y: 0, alt: 0.3 }]) assert.equal(D.unicaValida(r), false);
  assert.ok(D.unicaValida(D.UNICA));
});
test('as quatro danças estão no projeto: três folhas de 48 quadros, e nenhuma antiga', () => {
  const pasta = path.join(RAIZ, 'src/interface/arte/dancas');
  assert.deepEqual(fs.readdirSync(pasta).sort(), D.DANCAS.flatMap((d) => ['1', '2', '3', 'parada'].map((n) => `${d}-${n}.webp`)).sort());
  for (const d of D.DANCAS) for (const n of [1, 2, 3]) {
    const b = fs.readFileSync(path.join(RAIZ, 'src/interface', D.folhaDe(d, n)));
    assert.equal(b.toString('latin1', 8, 12), 'WEBP');
    const vp8x = b.indexOf('VP8X') + 8, lado = (i) => b.readUIntLE(vp8x + i, 3) + 1;
    assert.deepEqual([lado(4), lado(7)], [D.COLUNAS * D.LADO, D.POR_FOLHA / D.COLUNAS * D.LADO]);
  }
  assert.equal(D.QUADROS, 3 * D.POR_FOLHA); assert.equal(D.QUADROS, 4 * D.POR_BATIDA);
});
test('o pedaço guardado: números inteiros, a boneca e a sombra dentro, e menos memória', () => {
  for (const d of D.DANCAS) for (const lado of [120, 185, 299, 356, 480]) {
    const m = D.medidaDe(d, lado), [a, b, c, e] = D.CAIXAS[d].map((n) => n * lado / D.LADO);
    for (const n of [m.ox, m.oy, m.w, m.h]) assert.ok(Number.isInteger(n));
    assert.ok(m.ox < a && m.oy < b && m.ox + m.w > c && m.oy + m.h > e, `${d} ${lado}`);
    assert.ok(D.pesoDe(d, lado) < lado * lado * 4 * D.QUADROS && D.pesoDe(d, lado, 2) === D.pesoDe(d, lado) / 2);
  }
});
