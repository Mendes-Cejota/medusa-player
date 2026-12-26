import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MixerDados, limparMixer } from '../src/principal/mixer-dados.js';
import { Config } from '../src/principal/config.js';
import { lerSaida } from '../src/principal/sistema.js';

test('o mixer começa em Original, com o giro desligado', () => {
  const m = limparMixer(undefined);
  assert.equal(m.ligado, true);
  assert.deepEqual(m.geral, { estilo: 'Original', giro: 0, tempo: 10, grave: 0, batida: 0, corpo: 0, voz: 0, brilho: 0, soco: 0, vinil: 0, ambiente: 0 });
});

test('guarda por identificador da música, limita valores e sobrevive a arquivo estragado', async () => {
  const p = await fs.mkdtemp(path.join(os.tmpdir(), 'mix-'));
  const a = new MixerDados(p);
  a.por({ ligado: false, geral: { grave: 99, giro: 7, tempo: 1 }, musicas: { abc123: { voz: 5, giro: 9, soco: 400 }, '../x': {} }, minhas: [{ id: 'k1', nome: ' Festa ', ajuste: { grave: -40 } }, { id: 'ruim' }] });
  await a.terminar();
  const b = new MixerDados(p).d;
  assert.equal(b.ligado, false);
  assert.deepEqual([b.geral.grave, b.geral.giro, b.geral.tempo], [12, 0, 4]);
  assert.deepEqual(Object.keys(b.musicas), ['abc123']);
  assert.deepEqual([b.musicas.abc123.giro, b.musicas.abc123.soco], [9, 100]);
  assert.deepEqual(b.minhas.map((m) => [m.nome, m.ajuste.grave]), [['Festa', -12]]);
  await fs.writeFile(path.join(p, 'mixer.json'), '{quebrado');
  assert.equal(new MixerDados(p).d.geral.estilo, 'Original');
  await fs.rm(p, { recursive: true });
});

test('configurações do primeiro teste continuam valendo e ganham os lugares novos', async () => {
  const p = await fs.mkdtemp(path.join(os.tmpdir(), 'cfg-'));
  await fs.writeFile(path.join(p, 'config.json'), JSON.stringify({ tema: 'Nord', volume: 0.3, setinhaY: 0.5, bolinha: { lado: 'topo' } }));
  const { d } = new Config(p);
  assert.deepEqual([d.tema, d.volume, d.botoes, d.bolinha], ['Nord', 0.3, null, { lado: 'topo', y: 0.5, lembrar: false }]);
  await fs.rm(p, { recursive: true });
});

test('descobre se o som sai por fone ou caixa', () => {
  const dev = (ff, tipo, nome = 'x') => [{ type: 'PipeWire:Interface:Device', info: { props: { 'device.form-factor': ff }, params: { Route: [{ direction: 'Output', device: 1, name: nome, info: [1, 'port.type', tipo] }] } } }];
  const i = 'card.profile.device = "1"';
  assert.equal(lerSaida(i, dev('headset', 'headset')), 'fone');
  assert.equal(lerSaida(i, dev('internal', 'headphones')), 'fone');
  assert.equal(lerSaida(i, dev('internal', 'speaker')), 'caixa');
  assert.equal(lerSaida(i, dev(undefined, 'hdmi')), 'caixa');
  assert.equal(lerSaida('', []), null);
});
