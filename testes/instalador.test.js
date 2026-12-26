import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pastaTemp, audio, RAIZ, tom } from './apoio.js';
import { instalar, desinstalar, detectar, ETAPAS, LINHA_LUA, falarComHyprland, VERIFICADOS } from '../src/instalador/nucleo.js';
import { olharApp } from '../src/instalador/lugar-app.js';
import { Discos } from '../src/principal/discos.js';
import { rodar } from '../src/principal/processos.js';
import { lugares, modo, pastaDados, lerRegistro } from '../src/principal/onde.js';

const ICONES = path.join(RAIZ, 'src/interface/arte/icone');
const escolhas = { idioma: 'es', tema: 'Dracula', claro: false, botoes: 'app', ambiente: 'Hyprland', inicio: true, trazer: true };
const LUA = '-- minha configuração\nrequire("env")\nlocal ok = pcall(require, "plugins")\n';
async function casa(t, { lua = true } = {}) {
  const p = await pastaTemp(t), env = { HOME: path.join(p, 'casa'), XDG_CONFIG_HOME: path.join(p, 'casa/conf'), XDG_DATA_HOME: path.join(p, 'casa/dados'), PATH: process.env.PATH };
  const l = lugares(env);
  await fs.mkdir(l.hypr, { recursive: true });
  await fs.writeFile(path.join(l.hypr, lua ? 'hyprland.lua' : 'hyprland.conf'), lua ? LUA : 'monitor=,preferred,auto,1\n');
  await fs.mkdir(l.teste, { recursive: true });
  await fs.writeFile(path.join(l.teste, 'config.json'), JSON.stringify({ tema: 'Nord', volume: 0.33, atual: 'b1', bibliotecas: [{ id: 'b1', caminho: '/mnt/x/Musica' }, { id: 'b2', caminho: path.join(l.teste, 'demo'), demo: true }], sessoes: { b1: { fila: [] }, b2: {} } }));
  await fs.writeFile(path.join(l.teste, 'mixer.json'), '{"ligado":true}');
  const origem = path.join(p, 'baixado.AppImage');
  await fs.writeFile(origem, Buffer.alloc(300000, 7));
  const musica = path.join(env.HOME, 'Musicas/Generos/a.mp3');
  await fs.mkdir(path.dirname(musica), { recursive: true });
  await tom(musica, { titulo: 'A' });
  const erros = { lista: [] }, hyprland = { recarregar: async () => {}, erros: async () => erros.lista.join('\n') };
  const por = (extra = {}) => instalar({ origem, versao: '1.0.0', icones: ICONES, audio, youtube: null, escolhas, env, hyprland, ...extra });
  return { env, l, por, musica, hyprland, erros, origem, foto: () => foto(env.HOME) };
}
async function foto(raiz) {
  const r = {};
  for (const d of await fs.readdir(raiz, { recursive: true, withFileTypes: true })) { const p = path.join(d.parentPath, d.name); r[path.relative(raiz, p)] = d.isFile() ? (await fs.readFile(p)).toString('base64').slice(0, 4000) : 'pasta'; }
  return r;
}

test('instala, instala de novo sem repetir nada e desinstala deixando a música', async (t) => {
  const c = await casa(t), antes = await c.foto(), pcts = [];
  const r = await c.por({ aoProgresso: (p) => pcts.push(p.pct) });
  assert.deepEqual(r.avisos, []);
  assert.equal(pcts.at(-1), 100);
  assert.ok(pcts.every((x, i) => !i || x >= pcts[i - 1]), 'porcentagem só cresce');
  const conf = JSON.parse(await fs.readFile(path.join(c.l.ajustes, 'config.json'), 'utf8'));
  assert.deepEqual([conf.idioma, conf.tema, conf.volume, conf.bibliotecas.length], ['es', 'Dracula', 0.33, 1]);
  assert.ok(await fs.stat(path.join(c.l.ajustes, 'mixer.json')));
  const desk = await fs.readFile(c.l.desktop, 'utf8');
  assert.match(desk, /StartupWMClass=medusa-player\n/);
  assert.ok(desk.includes(`Exec="${c.l.appimage}"`));
  assert.ok(((await fs.stat(c.l.comando)).mode & 0o111) && ((await fs.stat(c.l.appimage)).mode & 0o111));
  const principal = path.join(c.l.hypr, 'hyprland.lua');
  assert.equal(await fs.readFile(principal, 'utf8'), `${LUA}${LINHA_LUA}\n`);
  assert.match(await fs.readFile(path.join(c.l.hypr, 'medusa-player.lua'), 'utf8'), /--bolinha/);
  assert.equal((await fs.readdir(c.l.hypr)).filter((n) => n.includes('.antes-medusa-')).length, 1);

  await fs.writeFile(path.join(c.l.ajustes, 'config.json'), JSON.stringify({ ...conf, volume: 0.9 }));
  const um = Object.keys(await c.foto()).sort();
  await c.por();
  assert.deepEqual(Object.keys(await c.foto()).sort(), um, 'nenhum arquivo a mais');
  assert.equal((await fs.readFile(principal, 'utf8')).split(LINHA_LUA).length, 2);
  assert.equal(JSON.parse(await fs.readFile(path.join(c.l.ajustes, 'config.json'), 'utf8')).volume, 0.9);

  await fs.appendFile(principal, '-- escrevi isto depois\n');
  await desinstalar({ guardar: false, env: c.env, hyprland: c.hyprland });
  assert.equal(await fs.readFile(principal, 'utf8'), `${LUA}-- escrevi isto depois\n`);
  await fs.writeFile(principal, LUA);
  const depois = await c.foto();
  for (const k of Object.keys(antes)) assert.equal(depois[k], antes[k], k);
  assert.deepEqual(Object.entries(depois).filter(([k, v]) => !(k in antes) && v !== 'pasta'), []);
  assert.ok(await fs.stat(c.musica));
});

test('falha em cada etapa desfaz tudo', async (t) => {
  const c = await casa(t), antes = await c.foto();
  for (const e of ETAPAS) {
    await assert.rejects(c.por({ aoFalhar: (n) => { if (n === e) throw Object.assign(new Error('quebrei'), { codigo: 'erro' }); } }), (x) => x.etapa === e && x.sobras.length === 0);
    assert.deepEqual(await c.foto(), antes, e);
  }
  await assert.rejects(c.por({ testar: async () => ({ abriu: false, detalhe: 'x' }) }), { codigo: 'nao-abriu' });
  assert.deepEqual(await c.foto(), antes);
});

test('falha ao atualizar volta para a versão instalada', async (t) => {
  const c = await casa(t);
  await c.por();
  const antes = await c.foto();
  await fs.writeFile(c.origem, Buffer.alloc(200000, 9));
  await assert.rejects(c.por({ testar: async () => ({ abriu: false }) }));
  const depois = await c.foto();
  delete antes['../baixado.AppImage'];
  assert.deepEqual(depois, antes);
});

test('erro novo no Hyprland desfaz; erro antigo não atrapalha', async (t) => {
  const c = await casa(t), antes = await c.foto();
  let vez = 0;
  await assert.rejects(c.por({ hyprland: { recarregar: async () => {}, erros: async () => (vez++ ? 'erro antigo\nerro novo' : 'erro antigo') } }), { codigo: 'hyprland-erro' });
  assert.deepEqual(await c.foto(), antes);
  c.erros.lista = ['erro antigo'];
  await c.por();
});

test('formato antigo do Hyprland, atalho para outra pasta e ambiente sem Hyprland', async (t) => {
  const c = await casa(t, { lua: false }), conf = path.join(c.l.hypr, 'hyprland.conf'), fora = path.join(c.env.HOME, 'dots.conf');
  await fs.rename(conf, fora); await fs.symlink(fora, conf);
  await c.por();
  assert.ok((await fs.lstat(conf)).isSymbolicLink());
  assert.match(await fs.readFile(fora, 'utf8'), /\nsource = .*medusa-player\.conf # Medusa/);
  assert.match(await fs.readFile(path.join(c.l.hypr, 'medusa-player.conf'), 'utf8'), /exec-once = '.*' --bolinha/);
  await desinstalar({ guardar: true, env: c.env, hyprland: c.hyprland });
  assert.equal(await fs.readFile(fora, 'utf8'), 'monitor=,preferred,auto,1\n');
  assert.ok(await fs.stat(path.join(c.l.ajustes, 'config.json')), 'guardou os ajustes');
  await c.por({ escolhas: { ...escolhas, ambiente: 'KDE' } });
  assert.match(await fs.readFile(c.l.inicio, 'utf8'), /--bolinha/);
  assert.equal(await fs.readFile(fora, 'utf8'), 'monitor=,preferred,auto,1\n');
  await c.por({ escolhas: { ...escolhas, ambiente: 'KDE', inicio: false } });
  await assert.rejects(fs.stat(c.l.inicio));
});

test('comando de outra pessoa fica, e música dentro da pasta de ajustes também', async (t) => {
  const c = await casa(t);
  await fs.mkdir(path.dirname(c.l.comando), { recursive: true });
  await fs.writeFile(c.l.comando, '#!/bin/sh\necho outro\n');
  assert.deepEqual((await c.por()).avisos, ['comando']);
  const minha = path.join(c.l.ajustes, 'demo/Generos/minha.mp3');
  await fs.mkdir(path.dirname(minha), { recursive: true });
  await fs.copyFile(c.musica, minha);
  await desinstalar({ guardar: false, env: c.env, hyprland: c.hyprland });
  assert.match(await fs.readFile(c.l.comando, 'utf8'), /echo outro/);
  assert.ok(await fs.stat(minha));
  await assert.rejects(fs.stat(path.join(c.l.ajustes, 'config.json')));
});

test('sabe onde está e onde guarda os dados', () => {
  const env = { HOME: '/h', APPIMAGE: '/h/Downloads/M.AppImage' };
  assert.equal(modo(env), 'solto');
  assert.equal(pastaDados(env, '/p'), '/h/Downloads/medusa-dados');
  assert.equal(pastaDados({ ...env, APPIMAGE: '/h/.local/share/medusa-player/MedusaPlayer.AppImage' }, '/p'), '/h/.config/medusa-player');
  assert.equal(modo({ HOME: '/h' }), 'projeto');
  assert.equal(lugares({ HOME: '/h', XDG_DATA_HOME: 'relativo' }).app, '/h/.local/share/medusa-player');
  assert.equal(lerRegistro({ HOME: '/nada' }), null);
  assert.deepEqual([detectar({ HYPRLAND_INSTANCE_SIGNATURE: 'x' }), detectar({ XDG_CURRENT_DESKTOP: 'ubuntu:GNOME' }), detectar({ XDG_CURRENT_DESKTOP: 'KDE' }), detectar({ DESKTOP_SESSION: 'i3' }), detectar({ XDG_CURRENT_DESKTOP: 'MATE' }), detectar({})], ['Hyprland', 'GNOME', 'KDE', 'i3', 'MATE', null]);
  assert.equal(falarComHyprland(lugares({ HOME: '/outra' }), { HYPRLAND_INSTANCE_SIGNATURE: 'x' }), null);
});

test('outro lugar para o aplicativo: usa, atualiza lá, muda de volta e desinstala só o que é nosso', async (t) => {
  const c = await casa(t), fora = path.join(c.env.HOME, 'Programas'), alvo = path.join(fora, 'medusa-player'), le = (p) => fs.readFile(p, 'utf8');
  await fs.mkdir(fora); await fs.writeFile(path.join(fora, 'meu.txt'), 'meu');
  const d = new Discos(), v = await olharApp(fora, { discos: d, tamanho: 300000, env: c.env });
  assert.deepEqual([v.caminho, v.dentro, v.problema, v.muda], [alvo, true, '', false]);
  await c.por({ escolhas: { ...escolhas, app: alvo } });
  let l = lugares(c.env);
  assert.deepEqual([l.app, modo({ ...c.env, APPIMAGE: l.appimage }), pastaDados({ ...c.env, APPIMAGE: l.appimage }, '/p')], [alvo, 'instalado', l.ajustes]);
  assert.ok((await le(l.desktop)).includes(`Exec="${l.appimage}" %F`) && /\nMimeType=audio\/mpeg;/.test(await le(l.desktop)));
  assert.ok((await le(l.comando)).includes(l.appimage) && (await le(path.join(l.hypr, 'medusa-player.lua'))).includes(l.appimage));
  // Atualizar sem escolher nada: continua no mesmo lugar.
  await c.por();
  assert.equal(lugares(c.env).app, alvo);
  // Mudar para o padrão e falhar: o antigo continua valendo.
  await assert.rejects(c.por({ escolhas: { ...escolhas, app: l.padrao }, testar: async () => ({ abriu: false }) }));
  assert.equal(lugares(c.env).app, alvo); assert.ok(await fs.stat(l.appimage));
  await c.por({ escolhas: { ...escolhas, app: l.padrao }, testar: async () => { assert.ok(await fs.stat(l.appimage), 'o antigo só sai depois do teste'); return { abriu: true, som: true, bolinha: true }; } });
  assert.equal(lugares(c.env).app, l.padrao);
  assert.deepEqual(await fs.readdir(fora), ['meu.txt']);
  // De novo fora, e desinstala: fica só o que é da pessoa.
  await c.por({ escolhas: { ...escolhas, app: alvo } });
  await fs.writeFile(path.join(alvo, 'nota-minha.txt'), 'x');
  await desinstalar({ guardar: false, env: c.env, hyprland: c.hyprland });
  assert.deepEqual([await fs.readdir(fora), await fs.readdir(alvo)], [['medusa-player', 'meu.txt'], ['nota-minha.txt']]);
  await assert.rejects(fs.stat(l.padrao));
  assert.ok(await fs.stat(c.musica));
  // Pasta vazia que já era da pessoa: usada, e continua lá no fim.
  const vazia = path.join(c.env.HOME, 'Vazia'); await fs.mkdir(vazia);
  assert.equal((await olharApp(vazia, { discos: d, tamanho: 1, env: c.env })).caminho, vazia);
  await c.por({ escolhas: { ...escolhas, app: vazia } });
  await desinstalar({ guardar: false, env: c.env, hyprland: c.hyprland });
  assert.deepEqual(await fs.readdir(vazia), []);
});
test('lugar ruim é recusado antes de copiar: sem permissão e sem espaço', async (t) => {
  const c = await casa(t), preso = path.join(c.env.HOME, 'preso'), d = new Discos();
  await fs.mkdir(preso, { mode: 0o500 });
  assert.equal((await olharApp(path.join(preso, 'x'), { discos: d, tamanho: 1, env: c.env })).problema, 'grava');
  assert.equal((await olharApp(c.env.HOME, { discos: d, tamanho: 1e18, env: c.env })).problema, 'cabe');
  const antes = await c.foto();
  await assert.rejects(c.por({ escolhas: { ...escolhas, app: path.join(preso, 'medusa-player') } }), { codigo: 'sem-permissao' });
  assert.deepEqual(await c.foto(), antes);
});
test('"Abrir com": aparece na lista, não vira o padrão e sai limpo', async (t) => {
  const c = await casa(t), apps = path.dirname(c.l.desktop), sis = path.join(c.env.HOME, '../sistema');
  await fs.mkdir(path.join(sis, 'applications'), { recursive: true });
  await fs.writeFile(path.join(sis, 'applications/outro.desktop'), '[Desktop Entry]\nType=Application\nName=Outro\nExec=true %F\nMimeType=audio/mpeg;audio/flac;\n');
  await rodar('update-desktop-database', [path.join(sis, 'applications')]);
  c.env.XDG_DATA_DIRS = `${sis}:/usr/share`;
  const env = { ...c.env, LC_ALL: 'C' }, gio = async (x) => (await rodar('gio', ['mime', x], { env })).saida;
  await fs.mkdir(apps, { recursive: true });
  await fs.writeFile(path.join(apps, 'mimeapps.list'), '[Added Associations]\ntext/plain=x.desktop;\n');
  assert.match(await gio('audio/mpeg'), /Default application.*outro\.desktop/);
  const antes = await c.foto();
  await c.por();
  const s = await gio('audio/mpeg');
  assert.match(s, /Default application.*outro\.desktop/, 'o padrão continua o mesmo');
  assert.match(s, /medusa-player\.desktop/, 'mas o Medusa aparece');
  await c.por();
  assert.match(await gio('audio/flac'), /Default application.*outro\.desktop/);
  await desinstalar({ guardar: false, env: c.env, hyprland: c.hyprland });
  assert.equal(await fs.readFile(path.join(apps, 'mimeapps.list'), 'utf8'), '[Added Associations]\ntext/plain=x.desktop;\n');
  assert.doesNotMatch(await gio('audio/mpeg'), /medusa/);
  const depois = await c.foto();
  assert.deepEqual(Object.keys(depois).filter((k) => !(k in antes) && depois[k] !== 'pasta'), []);
});
test('ambientes: os verificados, os em teste e um que ninguém listou', () => {
  const d = (x) => detectar({ XDG_CURRENT_DESKTOP: x });
  assert.deepEqual(['X-Cinnamon', 'Pantheon', 'pop:GNOME', 'Budgie:GNOME', 'XFCE', 'LXQt', 'sway', 'MeuAmbiente'].map(d), ['Cinnamon', 'Pantheon', 'GNOME', 'Budgie', 'Xfce', 'LXQt', 'sway', 'MeuAmbiente']);
  assert.equal(detectar({}), null);
  assert.deepEqual(VERIFICADOS, ['Hyprland', 'GNOME', 'KDE', 'Cinnamon', 'Pantheon']);
});
