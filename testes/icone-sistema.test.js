// O ícone do pé do menu é o do sistema operacional, nunca o de um ambiente gráfico.
import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { distro } from '../src/principal/sistema.js';
import { LOGOS, PINGUIM, arteDe, iconeValido } from '../src/interface/js/distros.js';
import { pastaTemp } from './apoio.js';

const INTERFACE = path.resolve('src/interface'), logos = path.join(INTERFACE, 'arte/distros'), svg = (nome = 'x') => `<svg xmlns="http://www.w3.org/2000/svg" docname="${nome}"/>`;
// Um computador de mentira: o os-release e os arquivos de ícone. "->" faz um atalho.
async function pc(t, os, arquivos = {}) {
  const raiz = await pastaTemp(t), por = async (p, f) => { const d = path.join(raiz, p); await fsp.mkdir(path.dirname(d), { recursive: true }); await f(d); };
  if (os) await por('etc/os-release', (d) => fsp.writeFile(d, os));
  for (const [p, v] of Object.entries(arquivos)) await por(`usr/share/${p}`, (d) => (v.startsWith('->') ? fsp.symlink(v.slice(2), d) : fsp.writeFile(d, v)));
  const r = await distro({ raiz, logos });
  return { nome: r.nome, icone: path.relative(r.icone.startsWith(logos) ? logos : path.join(raiz, 'usr/share'), r.icone) };
}
const CALC = 'NAME="Calculate"\nID="calculate"\nID_LIKE="gentoo calculate"\n', RATO = 'icons/elementary-xfce/places/64/distributor-logo.svg';

test('Calculate com um tema que traz o ratinho do XFCE: vale a logo do Calculate', async (t) => {
  assert.deepEqual(await pc(t, CALC, { [RATO]: svg(), 'icons/elementaryXubuntu-dark/places/48/distributor-logo.svg': svg() }), { nome: 'Calculate', icone: 'calculate.svg' });
});
test('distro com ícone próprio, na hicolor, em pixmaps ou em um tema', async (t) => {
  for (const f of ['icons/hicolor/scalable/apps/distributor-logo-calculate.svg', 'pixmaps/calculate-logo.png', 'pixmaps/calculate.svg', 'icons/Tema/places/scalable/distributor-logo-calculate.svg']) assert.equal((await pc(t, CALC, { [f]: svg(), [RATO]: svg() })).icone, f);
  // O ID sozinho é uma palavra comum: em um tema pode ser outra coisa.
  assert.equal((await pc(t, CALC, { 'icons/Tema/apps/scalable/calculate.svg': svg() })).icone, 'calculate.svg');
});
test('LOGO do os-release vem primeiro', async (t) => {
  const os = 'NAME=Fedora\nID=fedora\nLOGO=fedora-logo-icon\n', f = 'icons/hicolor/48x48/apps/fedora-logo-icon.png';
  assert.equal((await pc(t, os, { [f]: 'png', 'icons/hicolor/scalable/places/distributor-logo.svg': svg(), [RATO]: svg() })).icone, f);
  assert.equal((await pc(t, 'ID=neon\nLOGO=start-here-kde-neon\n', { 'icons/hicolor/scalable/places/start-here-kde-neon.svg': svg() })).icone, 'icons/hicolor/scalable/places/start-here-kde-neon.svg');
  assert.equal((await pc(t, 'ID=nova\nLOGO=../../etc/segredo\n')).icone, 'pinguim.svg');
});
test('distro desconhecida: genérico da própria distro, ou o pinguim. ID_LIKE não escolhe a logo', async (t) => {
  const os = 'NAME=Nova\nID=nova\nID_LIKE="gentoo debian"\n', casa = 'icons/hicolor/scalable/apps/distributor-logo.svg';
  assert.equal((await pc(t, os, { [RATO]: svg() })).icone, 'pinguim.svg');
  assert.equal((await pc(t, os, { [RATO]: svg(), [casa]: svg() })).icone, casa);
  assert.equal((await pc(t, os, { 'pixmaps/distributor-logo.png': 'png' })).icone, 'pixmaps/distributor-logo.png');
});
test('ícone de ambiente gráfico é recusado, mesmo por atalho ou cópia', async (t) => {
  const os = 'NAME=Nova\nID=nova\n', casa = 'icons/hicolor/scalable/places/distributor-logo.svg';
  for (const a of ['xfce4-logo', 'gnome-logo', 'start-here-kde', 'cinnamon', 'mate-desktop', 'lxqt-logo', 'hyprland']) assert.equal((await pc(t, os, { [casa]: `->${a}.svg`, [`icons/hicolor/scalable/places/${a}.svg`]: svg() })).icone, 'pinguim.svg', a);
  // O atalho sai da hicolor e cai em um tema.
  assert.equal((await pc(t, os, { [casa]: '->../../../elementary-xfce/places/64/distributor-logo.svg', [RATO]: svg() })).icone, 'pinguim.svg');
  // O nome é o da distro, mas o atalho leva ao ratinho.
  assert.equal((await pc(t, CALC, { 'icons/elementary-xfce/places/64/distributor-logo-calculate.svg': '->distributor-logo.svg', [RATO]: svg() })).icone, 'calculate.svg');
  assert.equal((await pc(t, os, { [casa]: svg('xfce-mouse.svg') })).icone, 'pinguim.svg');
  assert.equal((await pc(t, 'ID=nova\nLOGO=xfce4-logo\n', { 'pixmaps/xfce4-logo.svg': svg() })).icone, 'pinguim.svg');
  assert.equal((await pc(t, os, { [casa]: '->sumiu.svg' })).icone, 'pinguim.svg');
});
test('sem nenhum ícone e sem os-release', async (t) => {
  assert.deepEqual(await pc(t, null), { nome: 'Linux', icone: 'pinguim.svg' });
  assert.equal((await pc(t, 'ID=debian\n')).icone, 'debian.svg');
});
test('as logos do app existem, são leves, não buscam nada fora e estão no arquivo de licenças', async () => {
  const creditos = await fsp.readFile('CREDITOS.md', 'utf8'), nomes = [...Object.keys(LOGOS), PINGUIM];
  assert.deepEqual((await fsp.readdir(logos)).filter((f) => f.endsWith('.svg')).sort(), nomes.map((n) => `${n}.svg`).sort());
  for (const n of nomes) { const s = await fsp.readFile(path.join(INTERFACE, arteDe(n)), 'utf8'); assert.ok(s.length < 100000 && !/<script|<image|href="(?!#)|url\((?!['"]?#)/i.test(s), n); }
  for (const n of Object.values(LOGOS)) assert.ok(creditos.includes(`| ${n} |`), n);
  for (const v of ['auto', 'minha', 'calculate', 'pinguim']) assert.ok(iconeValido(v)); for (const v of ['ubuntu', '../x', 'toString', null, 3]) assert.ok(!iconeValido(v));
});
