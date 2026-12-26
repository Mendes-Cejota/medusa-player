import test from 'node:test';
import assert from 'node:assert/strict';
import { posicao, encaixe, zonas, tamanho, lugarDaJanela, LADOS } from '../src/principal/lugar.js';
import { ligar, lerHyprland, guardavel, telaCerta } from '../src/principal/monitores.js';

const telasDe = (ds, ms) => ligar(ds, ms && lerHyprland(ms), ds[0].id);

const D = (id, x, y, width, height) => ({ id, label: '', bounds: { x, y, width, height }, workArea: { x, y, width, height } });
const Mo = (name, x, y, width, height, scale = 1, reserved = [0, 32, 0, 58], transform = 0) => ({ name, x, y, width, height, scale, reserved, transform });
const dentro = (r, a) => r.x >= a.x && r.y >= a.y && r.x + r.width <= a.x + a.width && r.y + r.height <= a.y + a.height;

test('respeita a barra e fica na borda certa, nos três lugares, fechada e aberta', () => {
  const [t] = telasDe([D(1, 0, 0, 1920, 1080)], [Mo('A', 0, 0, 1920, 1080)]);
  assert.deepEqual(t.area, { x: 0, y: 32, width: 1920, height: 990 });
  for (const lado of LADOS) for (const aberta of [false, true]) for (const y of [0, 0.5, 1]) for (const fone of [false, true]) {
    const r = posicao({ lado, y }, aberta, fone, t.area);
    assert.ok(dentro(r, t.area), `${lado} ${aberta} ${y}`);
    if (lado === 'esq') assert.equal(r.x, 12);
    if (lado === 'dir') assert.equal(r.x + r.width, 1908);
    if (lado === 'topo') { assert.equal(r.y, 32); assert.ok(Math.abs(r.x + r.width / 2 - 960) <= 1); }
  }
});

test('monitores com posição negativa, em pé e com escalas diferentes', () => {
  const ds = [D(7, 0, 0, 2560, 1440), D(8, -1080, -200, 1080, 1920), D(9, 2560, 0, 3840, 2160)];
  const ts = telasDe(ds, [Mo('MEIO', 0, 0, 2560, 1440), Mo('PE', -1080, -200, 1920, 1080, 1, [0, 30, 0, 0], 1), Mo('4K', 2560, 0, 3840, 2160, 2, [0, 32, 0, 0])]);
  const de = (n) => ts.find((t) => t.conexao === n);
  assert.equal(de('PE').id, 8);
  assert.equal(de('PE').area.y, -170);
  assert.equal(de('4K').area.y, 64, 'a reserva acompanha a escala');
  for (const t of ts) for (const lado of LADOS) {
    const z = zonas(t.area)[lado], e = encaixe(ts, { x: z.x + z.width / 2, y: z.y + z.height / 2 });
    assert.equal(e.tela.nome, t.nome);
    assert.equal(e.lado, lado);
    assert.ok(dentro(posicao(e, false, true, t.area), t.area));
  }
});

test('lembra o monitor, volta para o principal se ele sumir e retorna quando ele volta', () => {
  const dois = telasDe([D(1, 0, 0, 1920, 1080), D(2, 1920, 0, 1920, 1080)], [Mo('A', 0, 0, 1920, 1080), Mo('B', 1920, 0, 1920, 1080)]);
  const salvo = guardavel(dois[1]);
  assert.equal(telaCerta(dois, salvo).conexao, 'B');
  const um = telasDe([D(1, 0, 0, 1920, 1080)], [Mo('A', 0, 0, 1920, 1080)]);
  assert.equal(telaCerta(um, salvo).conexao, 'A');
  assert.equal(telaCerta(dois, salvo).conexao, 'B');
});

test('fora do Hyprland usa a área útil do Electron', () => {
  const d = { ...D(1, 0, 0, 1366, 768), workArea: { x: 0, y: 40, width: 1366, height: 728 } };
  assert.equal(posicao({ lado: 'topo' }, true, true, telasDe([d], null)[0].area).y, 40);
  assert.ok(tamanho('topo', true, true, { width: 700 }).w <= 676);
});

test('sem personagem a gavetinha fica mais baixa; dos lados nada muda', () => {
  const a = { x: 0, y: 0, width: 1920, height: 1080 };
  assert.equal(tamanho('topo', true, true, a, true).h - tamanho('topo', true, true, a, false).h, 32);
  assert.equal(tamanho('topo', false, true, a, false).h, 30);
  assert.deepEqual(tamanho('dir', true, true, a, false), tamanho('dir', true, true, a, true));
});

test('a janela do app abre no centro do monitor escolhido e depois volta para onde ficou', () => {
  const ts = ligar([D(1, 0, 0, 1920, 1080), D(2, 1920, 0, 1920, 1080)], null, 2), t = telaCerta(ts, 'principal');
  assert.deepEqual(lugarDaJanela({ width: 1360, height: 850 }, ts, t), { x: 2200, y: 115, width: 1360, height: 850 });
  const deixada = { x: 100, y: 90, width: 1000, height: 700 };
  assert.deepEqual(lugarDaJanela(deixada, ts, t), deixada);
  assert.equal(lugarDaJanela(deixada, [t], t).x >= 1920, true, 'o monitor dela saiu: vai para o escolhido');
  assert.equal(lugarDaJanela({ width: 3000, height: 2000 }, ts, t).width, 1920);
});
