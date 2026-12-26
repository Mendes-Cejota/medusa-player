import test from 'node:test';
import assert from 'node:assert/strict';
import * as Mo from '../src/principal/monitores.js';
import { posicao, LADOS } from '../src/principal/lugar.js';

// Electron no GNOME: sem nome nenhum.
const D = (id, x, y, width = 1920, height = 1080) => ({ id, label: '', bounds: { x, y, width, height }, workArea: { x, y, width, height } });
const M = (fabricante, conexao, x, y, o = {}) => ({ fabricante, modelo: `${fabricante}-1`, serie: `s-${conexao}`, conexao, principal: false, x, y, largura: 1920, altura: 1080, ...o });
const AOC = { fabricante: 'AOC', modelo: 'AG323FWG3R3', serie: '0x00000001' }, SAM = { fabricante: 'Samsung', modelo: 'LF24T35', serie: 'SERIE00002' };
const dentro = (r, a) => r.x >= a.x && r.y >= a.y && r.x + r.width <= a.x + a.width && r.y + r.height <= a.y + a.height;
const usa = (ts, e = 'principal', o) => Mo.telaCerta(ts, e, o);

test('o caso do erro: AOC principal à direita, sem nomes no Electron', () => {
  const ds = [D(33, 1920, 0), D(35, 0, 0)], ms = [M('AOC', 'DP-2', 1920, 0, { ...AOC, principal: true }), M('Samsung', 'HDMI-1', 0, 0, SAM)];
  const ts = Mo.ligar(ds, ms, 33);
  assert.deepEqual(ts.map((t) => [t.nome, t.detalhe, t.principal, t.id]), [['Samsung', '', false, 35], ['AOC', '', true, 33]]);
  // Pergunta várias vezes: antes, da segunda em diante vinha o Samsung.
  for (let i = 0; i < 5; i++) assert.equal(usa(ts).nome, 'AOC');
  assert.equal(usa(ts, null).nome, 'AOC', 'sem escolha também é o principal');
  assert.equal(usa(ts, { nome: 'DP-2', x: 1920, y: 0 }).nome, 'AOC', 'um valor salvo no formato antigo não atrapalha');
});

test('principal à direita, à esquerda, em cima e em posição negativa', () => {
  const casos = { direita: [1920, 0], esquerda: [-1920, 0], cima: [0, -1080], 'baixo e torto': [300, 1080] };
  for (const [nome, [x, y]] of Object.entries(casos)) for (const principal of ['P', 'O']) {
    const ms = [M('AOC', 'DP-1', x, y, { principal: principal === 'P' }), M('Samsung', 'HDMI-1', 0, 0, { principal: principal === 'O' })];
    const ts = Mo.ligar([D(1, 0, 0), D(2, x, y)], ms, 1), t = usa(ts);
    assert.equal(t.nome, principal === 'P' ? 'AOC' : 'Samsung', nome);
    assert.equal(t.id, principal === 'P' ? 2 : 1, nome);
    for (const lado of LADOS) for (const aberta of [true, false]) assert.ok(dentro(posicao({ lado, y: 1 }, aberta, true, t.area), t.bounds), nome);
  }
});

test('escalas diferentes: o Xwayland usa outra medida e o nome continua certo', () => {
  // 4K com escala 2 à esquerda e Full HD à direita: o ambiente conta em pontos, o Xwayland em pixels.
  const ms = [M('Dell', 'DP-1', 0, 0, { largura: 1920, altura: 1080 }), M('AOC', 'DP-2', 1920, 0, { principal: true })];
  assert.deepEqual(Mo.ligar([D(1, 0, 0, 3840, 2160), D(2, 3840, 0, 3840, 2160)], ms, 1).map((t) => t.nome), ['Dell', 'AOC']);
  assert.deepEqual(Mo.ligar([D(1, 0, 0, 3840, 2160), D(2, 3840, 0)], ms, 1).map((t) => t.nome), ['Dell', 'AOC']);
  // Em pé, 1,25 e um em cima.
  const tres = [M('LG', 'DP-1', 0, 864, { largura: 1536, altura: 864 }), M('AOC', 'DP-2', 1536, 0, { largura: 1080, altura: 1920 }), M('Samsung', 'HDMI-1', 0, 0, { largura: 1536, altura: 864 })];
  const ts = Mo.ligar([D(3, 1920, 0, 1350, 2400), D(2, 0, 0), D(1, 0, 1080)], tres, 1);
  assert.deepEqual(Object.fromEntries(ts.map((t) => [t.id, t.nome])), { 1: 'LG', 2: 'Samsung', 3: 'AOC' });
});

test('dois iguais: mostra a conexão, e cada um é reconhecido', () => {
  const igual = { modelo: 'X27', fabricante: 'AOC' }, ms = [M('AOC', 'HDMI-1', 0, 0, { ...igual, serie: '' }), M('AOC', 'DP-1', 1920, 0, { ...igual, serie: '', principal: true })];
  const ts = Mo.ligar([D(1, 0, 0), D(2, 1920, 0)], ms, 2);
  assert.deepEqual(ts.map((t) => `${t.nome} ${t.detalhe}`), ['AOC HDMI-1', 'AOC DP-1']);
  for (const t of ts) assert.equal(usa(ts, Mo.guardavel(t)).id, t.id);
  // Com série, trocar os cabos não troca o monitor.
  const cs = [M('AOC', 'HDMI-1', 0, 0, { ...igual, serie: 'A' }), M('AOC', 'DP-1', 1920, 0, { ...igual, serie: 'B' })], antes = Mo.ligar([D(1, 0, 0), D(2, 1920, 0)], cs, 1);
  const trocados = Mo.ligar([D(1, 0, 0), D(2, 1920, 0)], [{ ...cs[0], conexao: 'DP-1' }, { ...cs[1], conexao: 'HDMI-1' }], 1);
  assert.equal(usa(trocados, Mo.guardavel(antes[1])).serie, 'B');
  assert.deepEqual(Mo.nomear([M('AOC', 'DP-1', 0, 0, { modelo: 'A' }), M('AOC', 'DP-2', 0, 0, { modelo: 'B' })]).map((t) => t.detalhe), ['A', 'B'], 'marca igual, modelo diferente');
});

test('escolhido desligado: usa o principal, guarda a escolha e volta quando ele volta', () => {
  const ms = [M('Samsung', 'HDMI-1', 0, 0, SAM), M('AOC', 'DP-2', 1920, 0, { ...AOC, principal: true })], dois = Mo.ligar([D(1, 0, 0), D(2, 1920, 0)], ms, 2);
  const escolha = Mo.guardavel(dois[0]), copia = structuredClone(escolha);
  assert.equal(usa(dois, escolha).nome, 'Samsung');
  assert.equal(usa(Mo.ligar([D(2, 0, 0)], [{ ...ms[1], x: 0 }], 2), escolha).nome, 'AOC');
  assert.deepEqual(escolha, copia);
  // Volta com outro número do Electron, em outra posição e em outra entrada.
  const volta = Mo.ligar([D(77, 1920, 0), D(2, 0, 0)], [{ ...ms[1], x: 0 }, { ...ms[0], x: 1920, conexao: 'HDMI-2' }], 2);
  assert.equal(usa(volta, escolha).id, 77);
  // Outro monitor na mesma entrada não é o escolhido.
  const outro = Mo.ligar([D(1, 0, 0), D(2, 1920, 0)], [M('LG', 'HDMI-1', 0, 0), ms[1]], 2);
  assert.equal(usa(outro, escolha).nome, 'AOC');
});

test('a ordem das listas e os números do Electron não importam', () => {
  const ms = [M('Samsung', 'HDMI-1', 0, 0, SAM), M('AOC', 'DP-2', 1920, 0, { ...AOC, principal: true }), M('LG', 'DP-3', 3840, 0)], ds = [D(1, 0, 0), D(2, 1920, 0), D(3, 3840, 0)];
  const e = Mo.guardavel(Mo.ligar(ds, ms, 2)[2]);
  for (const o of [[0, 1, 2], [2, 1, 0], [1, 0, 2], [2, 0, 1]]) {
    const ts = Mo.ligar(o.map((i) => ({ ...ds[i], id: 100 + i })), [...o].reverse().map((i) => ms[i]), 101);
    assert.deepEqual(ts.map((t) => t.nome), ['Samsung', 'AOC', 'LG']);
    assert.equal(usa(ts).id, 101);
    assert.equal(usa(ts, e).id, 102);
  }
});

test('ambiente sem principal: vale a escolha; sem escolha, o monitor em uso', () => {
  const hypr = Mo.lerHyprland([{ name: 'HDMI-A-1', make: 'Samsung Electric Company', model: 'LF24T35', serial: 'SERIE00002', x: 0, y: 0, width: 1920, height: 1080, scale: 1, transform: 0, reserved: [0, 32, 0, 0] }, { name: 'DP-2', make: 'AOC', model: 'AG323FWG3R3', serial: '0x00000001', x: 1920, y: 0, width: 1920, height: 1080, scale: 1, transform: 0 }]);
  const ts = Mo.ligar([D(1, 0, 0), D(2, 1920, 0)], hypr, 1), o = { semPrincipal: true };
  assert.equal(hypr.some((m) => m.principal), false);
  assert.equal(ts[0].area.y, 32);
  assert.equal(Mo.telaCerta(ts, null, { ...o, emUso: Mo.guardavel(ts[1]) }).nome, 'AOC');
  assert.ok(Mo.paraTela(ts, true).flat().every((m) => !m.principal));
  // Escolhido no GNOME, reconhecido no Hyprland, que escreve a marca e a entrada de outro jeito.
  const doGnome = { ...SAM, conexao: 'HDMI-1', nome: 'Samsung', x: 0, y: 0 };
  assert.equal(Mo.telaCerta(ts, doGnome, o).nome, 'Samsung');
});

test('lê a resposta de cada ambiente', () => {
  const modo = (w, h) => ['id', w, h, 60, 1, [1], { 'is-current': { type: 'b', data: true } }];
  const mutter = JSON.stringify({ type: '', data: [1, [[['DP-2', 'AOC', 'AG323FWG3R3', '0x00000001'], [modo(1920, 1080)], {}], [['HDMI-1', 'SAM', 'LF24T35', 'SERIE00002'], [modo(3840, 2160)], {}]], [[1080, 0, 1, 0, true, [['DP-2', 'AOC', 'AG323FWG3R3', '0x00000001']], {}], [0, 0, 2, 1, false, [['HDMI-1', 'SAM', 'LF24T35', 'SERIE00002']], {}]], { 'layout-mode': { type: 'u', data: 1 } }] });
  assert.deepEqual(Mo.lerMutter(mutter).map((m) => [m.fabricante, m.principal, m.x, m.largura, m.altura]), [['AOC', true, 1080, 1920, 1080], ['Samsung', false, 0, 1080, 1920]]);
  const kde = JSON.stringify({ outputs: [{ name: 'HDMI-A-1', connected: true, enabled: true, priority: 2, pos: { x: 0, y: 0 }, scale: 1, rotation: 1, currentModeId: '1', modes: [{ id: '1', size: { width: 1920, height: 1080 } }] }, { name: 'DP-2', connected: true, enabled: true, priority: 1, pos: { x: 1920, y: 0 }, scale: 1.5, rotation: 2, currentModeId: '4', modes: [{ id: '4', size: { width: 3840, height: 2160 } }] }, { name: 'DP-3', connected: false, enabled: false }] });
  assert.deepEqual(Mo.lerKscreen(kde).map((m) => [m.conexao, m.principal, m.largura, m.altura]), [['HDMI-1', false, 1920, 1080], ['DP-2', true, 1440, 2560]]);
  const x = 'DP-2 connected primary 1920x1080+1920+0 (normal) 1mm x 1mm\nHDMI-1 connected 1080x1920+-1080+-200 left\nDP-3 disconnected (normal)\n';
  assert.deepEqual(Mo.lerXrandr(x).map((m) => [m.conexao, m.principal, m.x, m.y]), [['DP-2', true, 1920, 0], ['HDMI-1', false, -1080, -200]]);
  const e = Buffer.alloc(128); e.writeUInt32BE(0x00ffffff, 0); e.writeUInt32BE(0xffffff00, 4); e.writeUInt16BE((1 << 10) | (15 << 5) | 3, 8); e.writeUInt32LE(0x1, 12);
  e.set([0, 0, 0, 0xfc, 0], 54); e.write('AG323FWG3R3\n', 59, 'latin1');
  assert.deepEqual(Mo.lerEdid(e), { fabricante: 'AOC', modelo: 'AG323FWG3R3', serie: '0x00000001' });
});

test('a mesa mostra os monitores no lugar de verdade', () => {
  const ts = Mo.ligar([D(1, 0, 0), D(2, 1920, 0), D(3, 1900, -1080)], [M('A', 'DP-1', 0, 0), M('B', 'DP-2', 1920, 0), M('C', 'DP-3', 1900, -1080)], 1);
  assert.deepEqual(Mo.mesa(ts).map((c) => c.map((t) => t.nome)), [['A'], ['C', 'B']]);
});

test('sem leitura do ambiente, o Electron resolve', () => {
  const ts = Mo.ligar([{ ...D(5, 0, 0), label: 'eDP-1' }, D(6, 1920, 0)], null, 6);
  assert.equal(usa(ts).id, 6);
  assert.equal(ts[0].interno, true);
  assert.equal(usa(ts, Mo.guardavel(ts[0])).id, 5);
});
