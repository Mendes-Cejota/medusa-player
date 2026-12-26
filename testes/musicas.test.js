// Desinstalar apagando ou guardando as músicas. Só músicas de mentira, em pasta temporária.
import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pastaTemp, tom } from './apoio.js';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { levantar, apagarMusicas, acharLixeira } from '../src/instalador/musicas.js';

const ver = async (p) => (await fsp.readdir(p, { recursive: true })).sort();
async function cena(t) {
  const base = await pastaTemp(t), raiz = path.join(base, 'HD/Biblioteca'), env = { HOME: path.join(base, 'casa') };
  await fsp.mkdir(raiz, { recursive: true }); await fsp.mkdir(env.HOME);
  const b = await new Biblioteca({ raiz }).abrir();
  for (const [i, alb] of [['1', 'Um'], ['2', 'Um'], ['3 é%', 'Dois']]) await b.adicionarArquivo(await tom(path.join(base, 'x.mp3'), {}, { capa: false }), { titulo: `T${i}`, artista: 'A', album: alb, genero: 'G', playlists: ['P'] });
  await fsp.mkdir(path.join(raiz, 'minhas/disco'), { recursive: true });
  await tom(path.join(raiz, 'minhas/disco/importada.mp3'), {}, { capa: false });
  await b.importar();
  const reg = { id: 'b1', nome: 'HD Músicas', caminho: raiz, total: 4 };
  return { base, raiz, env, b, reg, regs: [reg], loc: async (r) => ((await fsp.stat(r.caminho).catch(() => null)) ? r.caminho : null), lixo: path.join(env.HOME, '.local/share/Trash') };
}

test('apagar: músicas na lixeira com o caminho certo, e a pasta escolhida fica vazia', async (t) => {
  const c = await cena(t);
  const [x] = await levantar(c.regs, c.loc, { env: c.env });
  assert.deepEqual([x.n, x.ligado, x.lixeira, x.fora.length, x.raiz], [4, true, true, 0, c.raiz]);
  assert.ok(x.bytes > 5000);
  const r = await apagarMusicas(c.regs, c.loc, { env: c.env });
  assert.deepEqual([r.lixeira, r.definitivas, r.falhas, r.atalhos, r.listas], [4, 0, [], 6, 3]);
  assert.deepEqual(await ver(c.raiz), []);
  assert.equal((await fsp.readdir(path.join(c.lixo, 'files'))).length, 4);
  const info = await fsp.readFile(path.join(c.lixo, 'info/A - T3 é%.mp3.trashinfo'), 'utf8');
  assert.equal(decodeURIComponent(/^Path=(.+)$/m.exec(info)[1]), path.join(c.raiz, 'Generos/G/A - T3 é%.mp3'));
  assert.match(info, /^\[Trash Info\]\n[\s\S]*DeletionDate=\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\n$/);
});
test('arquivos meus no meio da biblioteca ficam, com as pastas deles', async (t) => {
  const c = await cena(t), meus = ['nota.txt', 'Generos/G/capa.jpg', 'Albuns/Um/letra.txt', 'minhas/disco/foto.png', 'Generos/G/nao-indexada.mp3'];
  for (const p of meus) await fsp.writeFile(path.join(c.raiz, p), p);
  const r = await apagarMusicas(c.regs, c.loc, { env: c.env });
  assert.equal(r.lixeira, 4);
  for (const p of meus) assert.equal(await fsp.readFile(path.join(c.raiz, p), 'utf8'), p);
  assert.deepEqual(await ver(c.raiz), ['Albuns', 'Albuns/Um', 'Generos', 'Generos/G', 'minhas', 'minhas/disco', ...meus].sort());
});
test('atalho que aponta para fora: nada do outro lado é apagado', async (t) => {
  const c = await cena(t), fora = path.join(c.base, 'fora');
  await fsp.mkdir(path.join(fora, 'Um'), { recursive: true });
  await tom(path.join(fora, 'minha.mp3'), {}, { capa: false }); await fsp.writeFile(path.join(fora, 'Um/lista.m3u8'), 'x');
  // Índice mexido: música por pasta que é atalho, arquivo que é atalho, caminho com .. e caminho absoluto.
  await fsp.symlink(fora, path.join(c.raiz, 'ligada')); await fsp.symlink(path.join(fora, 'minha.mp3'), path.join(c.raiz, 'solta.mp3'));
  const m = Object.values(c.b.dados.musicas)[0];
  for (const [i, caminho] of ['ligada/minha.mp3', 'solta.mp3', '../../fora/minha.mp3', path.join(fora, 'minha.mp3')].entries()) c.b.dados.musicas[`z${i}`] = { ...m, id: `z${i}`, caminho };
  c.b.dados.albuns.z = { id: 'z', nome: 'z', pasta: 'Albuns/../../../fora/Um', lista: 'lista.m3u8', atalhos: ['lista.m3u8'], musicas: [] };
  await c.b._salvar();
  assert.equal((await levantar(c.regs, c.loc, { env: c.env }))[0].fora.length, 3);
  const antes = await ver(fora), r = await apagarMusicas(c.regs, c.loc, { env: c.env, definitivo: true });
  assert.deepEqual([r.lixeira, r.fora.length, r.falhas], [4, 4, []]);
  assert.deepEqual(await ver(fora), antes);
  assert.deepEqual((await fsp.readdir(c.raiz)).sort(), ['ligada', 'solta.mp3']);
});
test('a pasta do gênero virou atalho: o que está do outro lado fica', async (t) => {
  const c = await cena(t), fora = path.join(c.base, 'G-fora');
  await fsp.rename(path.join(c.raiz, 'Generos/G'), fora); await fsp.symlink(fora, path.join(c.raiz, 'Generos/G'));
  const r = await apagarMusicas(c.regs, c.loc, { env: c.env, definitivo: true });
  assert.deepEqual([r.lixeira, r.fora.length], [1, 3]);
  assert.equal((await fsp.readdir(fora)).length, 3);
});
test('HD desconectado: avisa e não apaga; os outros discos seguem', async (t) => {
  const c = await cena(t), longe = { id: 'b2', nome: 'HD Longe', caminho: '/nao/existe', total: 31 };
  const l = await levantar([longe, ...c.regs], c.loc, { env: c.env });
  assert.deepEqual([l[0].ligado, l[0].total, l[1].n], [false, 31, 4]);
  const r = await apagarMusicas([longe, ...c.regs], c.loc, { env: c.env });
  assert.deepEqual([r.desligadas, r.lixeira], [[{ nome: 'HD Longe', total: 31 }], 4]);
});
test('disco sem lixeira: não apaga sem a segunda pergunta', async (t) => {
  const c = await cena(t), op = { env: c.env, pontos: [], dev: async (p) => (p.startsWith(path.join(c.base, 'HD')) ? 2 : 1) };
  assert.equal((await levantar(c.regs, c.loc, op))[0].lixeira, false);
  const r = await apagarMusicas(c.regs, c.loc, op);
  assert.deepEqual([r.lixeira, r.definitivas, r.falhas.length, r.falhas[0].motivo], [0, 0, 4, 'sem-lixeira']);
  assert.ok((await fsp.readdir(c.raiz)).includes('.medusa'), 'com falha, o índice fica');
  const s = await apagarMusicas(c.regs, c.loc, { ...op, definitivo: true });
  assert.deepEqual([s.definitivas, s.falhas], [4, []]);
  assert.deepEqual(await ver(c.raiz), []);
});
test('outro disco com lixeira: usa a dele, com caminho relativo', async (t) => {
  const c = await cena(t), hd = path.join(c.base, 'HD'), op = { env: c.env, pontos: [hd], dev: async (p) => (p.startsWith(hd) ? 2 : 1) };
  assert.equal((await acharLixeira(c.raiz, op)).pasta, path.join(hd, `.Trash-${process.getuid()}`));
  const r = await apagarMusicas(c.regs, c.loc, op);
  assert.equal(r.lixeira, 4);
  assert.match(await fsp.readFile(path.join(hd, `.Trash-${process.getuid()}`, 'info/importada.mp3.trashinfo'), 'utf8'), /Path=Biblioteca\/minhas\/disco\/importada\.mp3\n/);
});
test('biblioteca de exemplo não conta como música da pessoa', async (t) => {
  const c = await cena(t);
  assert.deepEqual(await levantar([{ ...c.reg, demo: true }], c.loc, { env: c.env }), []);
});
