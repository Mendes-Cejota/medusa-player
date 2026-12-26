// Etapa "Lugares": tudo em pasta temporária. Nenhum arquivo pode sumir nem mudar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pastaTemp, audio, RAIZ, tom } from './apoio.js';
import { instalar, ETAPAS } from '../src/instalador/nucleo.js';
import { lugares } from '../src/principal/onde.js';
import { Discos } from '../src/principal/discos.js';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { olhar, sugerida, contar, daConfig } from '../src/principal/pasta-musicas.js';

const discos = new Discos();
async function casa(t) {
  const p = await pastaTemp(t), env = { HOME: path.join(p, 'casa'), XDG_CONFIG_HOME: path.join(p, 'casa/.config'), XDG_DATA_HOME: path.join(p, 'casa/.local/share'), PATH: process.env.PATH }, l = lugares(env);
  await fs.mkdir(path.join(env.HOME, 'Músicas'), { recursive: true });
  await fs.mkdir(env.XDG_CONFIG_HOME, { recursive: true });
  await fs.writeFile(path.join(env.XDG_CONFIG_HOME, 'user-dirs.dirs'), 'XDG_MUSIC_DIR="$HOME/Músicas"\n');
  const origem = path.join(p, 'baixado.AppImage');
  await fs.writeFile(origem, Buffer.alloc(200000, 7));
  const por = (e = {}, extra = {}) => instalar({ origem, versao: '1.1.1', icones: path.join(RAIZ, 'src/interface/arte/icone'), audio, youtube: null, env, hyprland: null, escolhas: { idioma: 'pt-BR', tema: 'Nord', claro: false, botoes: 'app', ambiente: 'GNOME', inicio: false, trazer: false, ...e }, ...extra });
  return { p, env, l, por, conf: async () => JSON.parse(await fs.readFile(path.join(l.ajustes, 'config.json'), 'utf8')) };
}
async function biblioteca(raiz, n) {
  await fs.mkdir(raiz, { recursive: true });
  for (let i = 0; i < n; i++) await tom(path.join(raiz, `m${i}.mp3`), { titulo: `M${i}`, artista: 'X' });
  const b = new Biblioteca({ raiz, disponivel: async () => true });
  await b.abrir(); await b.importar(); await b._vez;
}
async function foto(raiz) {
  const r = {};
  for (const d of await fs.readdir(raiz, { recursive: true, withFileTypes: true })) if (d.isFile()) { const f = path.join(d.parentPath, d.name), s = await fs.stat(f); r[path.relative(raiz, f)] = `${s.mtimeMs} ${(await fs.readFile(f)).toString('base64')}`; }
  return r;
}
const ha = (p) => fs.stat(p).then(() => true, () => false);

test('pasta padrão: Medusa dentro da pasta de músicas do sistema, criada só ao instalar', async (t) => {
  const c = await casa(t), s = await sugerida(c.env.HOME, c.env);
  assert.equal(s, path.join(c.env.HOME, 'Músicas/Medusa'));
  const o = await olhar(s, discos);
  assert.deepEqual([o.existe, o.grava, o.biblioteca, o.arquivos], [false, true, null, 0]);
  assert.ok(o.livre > 0);
  assert.equal(await ha(s), false, 'olhar não cria nada');
  await c.por({ pasta: s, monitor: 'principal', lado: 'topo' });
  assert.equal(await ha(s), true);
  const f = await c.conf(), b = f.bibliotecas.find((x) => x.id === f.atual);
  assert.equal(b.caminho, await fs.realpath(s));
  assert.deepEqual([f.monitor, f.bolinha.lado, f.bolinha.lembrar], ['principal', 'topo', true]);
  assert.equal(await discos.localizar(b), await fs.realpath(s));
});

test('sem pasta de músicas no sistema, sugere na pasta pessoal', async (t) => {
  const c = await casa(t);
  await fs.rm(path.join(c.env.XDG_CONFIG_HOME, 'user-dirs.dirs'));
  assert.equal(path.basename(await sugerida(c.env.HOME, c.env)), 'Medusa');
});

test('outra pasta com arquivos: nada some nem muda, e importar fica para depois', async (t) => {
  const c = await casa(t), outra = path.join(c.p, 'HD/minhas coisas');
  await fs.mkdir(path.join(outra, 'sub'), { recursive: true });
  await tom(path.join(outra, 'sub/a.mp3'), { titulo: 'A' });
  await fs.writeFile(path.join(outra, 'notas.txt'), 'não mexa');
  const antes = await foto(outra), o = await olhar(outra, discos);
  assert.deepEqual([o.grava, o.biblioteca, o.arquivos, o.audios], [true, null, 2, 1]);
  await c.por({ pasta: outra, importar: true });
  assert.deepEqual(await foto(outra), antes);
  const f = await c.conf();
  assert.equal(f.importarDepois, f.atual);
});

test('pasta sem permissão: avisa e não instala nada', async (t) => {
  const c = await casa(t), presa = path.join(c.p, 'presa');
  await fs.mkdir(presa); await fs.writeFile(path.join(presa, 'x.mp3'), 'x'); await fs.chmod(presa, 0o500);
  try {
  for (const p of [presa, path.join(presa, 'nova')]) {
    assert.equal((await olhar(p, discos)).grava, false);
    await assert.rejects(c.por({ pasta: p }), (e) => e.codigo === 'pasta-sem-permissao' && e.sobras.length === 0);
  }
  assert.equal(await ha(c.l.app), false);
  assert.equal((await olhar(path.join(presa, 'x.mp3'), discos)).grava, false, 'arquivo não é pasta');
  } finally { await fs.chmod(presa, 0o700); }
});

test('biblioteca que já existe vem com a contagem de verdade, e a de antes continua', async (t) => {
  const c = await casa(t), velha = path.join(c.p, 'velha'), nova = path.join(c.p, 'nova');
  await biblioteca(velha, 5);
  assert.equal(await contar(velha), 5);
  await fs.rm(path.join(velha, 'm4.mp3'));
  assert.equal(await contar(velha), 4, 'conta só o que está no disco');
  assert.equal((await olhar(velha, discos)).biblioteca, 4);
  await c.por({ pasta: velha });
  const antes = await foto(velha), f1 = await c.conf();
  assert.deepEqual(await daConfig(f1, discos), { ligada: true, caminho: await fs.realpath(velha), total: 4 });
  // Atualizar sem trocar: igual. Trocar: a velha fica inteira, na lista.
  await c.por({ pasta: velha });
  assert.equal((await c.conf()).bibliotecas.length, 1);
  await c.por({ pasta: nova });
  const f2 = await c.conf();
  assert.equal(f2.bibliotecas.length, 2);
  assert.notEqual(f2.atual, f1.atual);
  assert.deepEqual(await foto(velha), antes);
});

test('biblioteca em HD desligado: continua escolhida', async (t) => {
  const c = await casa(t);
  await fs.mkdir(c.l.ajustes, { recursive: true });
  const b = { id: 'b1', uuid: 'nao-esta-aqui', rel: 'Musica', caminho: '/run/media/x/HD/Musica', nome: 'HD', total: 9 };
  await fs.writeFile(path.join(c.l.ajustes, 'config.json'), JSON.stringify({ atual: 'b1', bibliotecas: [b] }));
  assert.deepEqual(await daConfig(await c.conf(), discos), { ligada: false, caminho: b.caminho, nome: 'HD', total: 9 });
  await c.por({ pasta: null, monitor: 'principal' });
  const f = await c.conf();
  assert.equal(f.atual, 'b1');
  assert.deepEqual(f.bibliotecas, [b]);
});

test('se a instalação falha, a pasta criada sai e a que já tinha arquivos fica', async (t) => {
  const c = await casa(t), nova = path.join(c.env.HOME, 'Músicas/Medusa'), cheia = path.join(c.p, 'cheia');
  await fs.mkdir(cheia); await fs.writeFile(path.join(cheia, 'a.txt'), 'a');
  const falhar = { aoFalhar: (n) => { if (n === ETAPAS.at(-1)) throw Object.assign(new Error('x'), { codigo: 'erro' }); } };
  await assert.rejects(c.por({ pasta: nova }, falhar));
  await assert.rejects(c.por({ pasta: cheia }, falhar));
  assert.equal(await ha(nova), false);
  assert.equal(await ha(path.join(cheia, 'a.txt')), true);
});
