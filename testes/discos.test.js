import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Discos, lerMontagens } from '../src/principal/discos.js';
import { lerFone, lerOsRelease } from '../src/principal/sistema.js';
import { pastaTemp } from './apoio.js';

test('acha a biblioteca pelo UUID mesmo com outro caminho de montagem', async (t) => {
  const base = await fsp.realpath(await pastaTemp(t));
  const uuids = path.join(base, 'by-uuid');
  await fsp.mkdir(uuids);
  await fsp.writeFile(path.join(base, 'sdx1'), '');
  await fsp.symlink('../sdx1', path.join(uuids, 'AAAA-1111'));
  const mi = path.join(base, 'mountinfo');
  const linha = (ponto) => `30 1 8:1 / ${ponto.replaceAll(' ', '\\040')} rw - ext4 ${base}/sdx1 rw\n1 0 8:0 / / rw - tmpfs none rw\n`;
  const p1 = path.join(base, 'media/HD Musicas'), p2 = path.join(base, 'media/HD Musicas1');
  await fsp.mkdir(path.join(p1, 'Biblioteca'), { recursive: true });
  await fsp.writeFile(mi, linha(p1));
  const d = new Discos({ montagens: mi, uuids });
  await d.verificar();
  const b = await d.descrever(path.join(p1, 'Biblioteca'));
  assert.equal(b.uuid, 'AAAA-1111');
  assert.equal(b.rel, 'Biblioteca');
  // saiu, mas a pasta vazia continua no caminho antigo
  await fsp.writeFile(mi, '1 0 8:0 / / rw - tmpfs none rw\n');
  assert.equal(await d.localizar(b), null);
  let avisos = 0;
  d.on('mudou', () => avisos++);
  await d.verificar();
  await d.verificar();
  assert.equal(avisos, 1);
  // voltou em outro ponto
  await fsp.mkdir(path.join(p2, 'Biblioteca'), { recursive: true });
  await fsp.writeFile(mi, linha(p2));
  assert.equal(await d.localizar(b), path.join(p2, 'Biblioteca'));
});

test('lsblk de verdade responde', async () => {
  const l = await new Discos().listar();
  assert.ok(l.some((d) => d.sistema && d.livre > 0));
  assert.ok(!l.some((d) => ['swap', 'squashfs'].includes(d.tipo)));
});

test('mountinfo com espaço no nome', () => {
  assert.equal(lerMontagens('1 2 8:1 / /mnt/a\\040b rw shared:1 - ext4 /dev/x rw')[0].ponto, '/mnt/a b');
});

test('fone: lê a porcentagem real e não inventa', () => {
  const base = 'Device X\n\tAlias: Meu Fone\n\tIcon: audio-headset\n\tConnected: yes\n';
  assert.deepEqual(lerFone(`${base}\tBattery Percentage: 0x52 (82)\n`), { nome: 'Meu Fone', bateria: 82 });
  assert.deepEqual(lerFone(base), { nome: 'Meu Fone', bateria: null });
  assert.equal(lerFone('\tIcon: input-mouse\n\tConnected: yes\n'), null);
  assert.equal(lerFone(base.replace('Connected: yes', 'Connected: no')), null);
});

test('os-release', () => {
  assert.deepEqual(lerOsRelease('NAME="Solus"\nLOGO=\'x\'\n'), { NAME: 'Solus', LOGO: 'x' });
});
