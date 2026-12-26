import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { limparNome } from '../src/principal/nomes.js';
import { pastaTemp, tom, audiosReais, audio } from './apoio.js';

async function nova(t, op = {}) {
  const base = await pastaTemp(t);
  const raiz = path.join(base, 'Musicas');
  await fsp.mkdir(raiz);
  const lixo = path.join(base, 'lixo');
  await fsp.mkdir(lixo);
  const b = new Biblioteca({ raiz, lixeira: (p) => fsp.rename(p, path.join(lixo, path.basename(p))), ...op });
  return { base, raiz, b, lixo };
}

test('não duplica: um arquivo de áudio, com atalhos relativos e m3u8', async (t) => {
  const { base, raiz, b } = await nova(t);
  await b.abrir();
  const f = await tom(path.join(base, 'a.mp3'), { titulo: 'Maré Alta', artista: 'Lia Prado' });
  await b.adicionarArquivo(f, { titulo: 'Maré Alta', artista: 'Lia Prado', album: 'Maré Alta', genero: 'MPB', playlists: ['Treino', 'Dirigir'] });
  assert.deepEqual(await audiosReais(raiz), ['Generos/MPB/Lia Prado - Maré Alta.mp3']);
  for (const p of ['Albuns/Maré Alta', 'Playlists/Treino', 'Playlists/Dirigir']) {
    const link = path.join(raiz, p, 'Lia Prado - Maré Alta.mp3');
    const alvo = await fsp.readlink(link);
    assert.ok(!path.isAbsolute(alvo));
    assert.equal(await fsp.realpath(link), await fsp.realpath(path.join(raiz, 'Generos/MPB/Lia Prado - Maré Alta.mp3')));
    const m3u = await fsp.readFile(path.join(raiz, p, `${path.basename(p)}.m3u8`), 'utf8');
    assert.match(m3u, /^#EXTM3U\n#EXTINF:\d+,Lia Prado - Maré Alta\n\.\.\/\.\.\/Generos\/MPB\/Lia Prado - Maré Alta\.mp3\n$/);
  }
  const g = await tom(path.join(base, 'b.mp3'), {});
  await assert.rejects(b.adicionarArquivo(g, { titulo: 'mare alta', artista: 'LIA PRADO', genero: 'Pop' }), { codigo: 'repetida' });
  assert.equal((await audiosReais(raiz)).length, 1);
});

test('nomes estranhos e repetidos não quebram nem sobrescrevem', async (t) => {
  assert.equal(limparNome('AC/DC: "Live"? <1>|*\\'), 'AC DC Live 1');
  assert.equal(limparNome('../../etc'), 'etc');
  assert.equal(limparNome('...'), 'Sem nome');
  assert.equal(limparNome('CON'), 'CON_');
  assert.equal(limparNome('fim. '), 'fim');
  assert.ok(Buffer.byteLength(limparNome('é🎵'.repeat(300))) <= 120);
  const { base, raiz, b } = await nova(t);
  await b.abrir();
  const x = async (titulo, artista) => b.adicionarArquivo(await tom(path.join(base, 'x.mp3')), { titulo, artista, genero: '../Rock/Metal', album: 'A/B' });
  const m1 = await x('Olá?', 'AC/DC');
  const m2 = await x('Olá*', 'AC\\DC ft. 日本');
  const m3 = await x('Y', 'X');
  const m4 = await x('X - Y', '');
  assert.notEqual(m3?.caminho, m4?.caminho);
  assert.equal(new Set([m1, m2, m3, m4].map((m) => m.caminho)).size, 4);
  assert.equal((await audiosReais(raiz)).length, 4);
  for (const m of [m1, m2, m3, m4]) assert.match(m.caminho, /^Generos\/Rock Metal\/[^/]+\.mp3$/);
});

test('mesmo nome final ganha (2)', async (t) => {
  const { base, raiz, b } = await nova(t);
  await b.abrir();
  await fsp.mkdir(path.join(raiz, 'Generos/Pop'));
  await fsp.writeFile(path.join(raiz, 'Generos/Pop/A - B.mp3'), 'arquivo da pessoa');
  const m = await b.adicionarArquivo(await tom(path.join(base, 'x.mp3')), { titulo: 'B', artista: 'A', genero: 'Pop' });
  assert.equal(m.caminho, 'Generos/Pop/A - B (2).mp3');
  assert.equal(await fsp.readFile(path.join(raiz, 'Generos/Pop/A - B.mp3'), 'utf8'), 'arquivo da pessoa');
});

test('disco sem suporte a atalhos usa só o m3u8', async (t) => {
  const fs = { ...fsp, symlink: async () => { throw Object.assign(new Error('x'), { code: 'EPERM' }); } };
  const { base, raiz, b } = await nova(t, { fs });
  await b.abrir();
  await b.adicionarArquivo(await tom(path.join(base, 'a.mp3')), { titulo: 'T', artista: 'A', album: 'Al', genero: 'G', playlists: ['P'] });
  assert.equal(b.aceitaAtalhos, false);
  assert.deepEqual(await fsp.readdir(path.join(raiz, 'Albuns/Al')), ['Al.m3u8']);
  assert.deepEqual(await fsp.readdir(path.join(raiz, 'Playlists/P')), ['P.m3u8']);
});

test('disco que some: nada é criado no caminho antigo e tudo volta depois', async (t) => {
  let ligado = true;
  const { base, raiz, b } = await nova(t, { disponivel: async () => ligado });
  await b.abrir();
  const m = await b.adicionarArquivo(await tom(path.join(base, 'a.mp3')), { titulo: 'T', artista: 'A', album: 'Al', genero: 'G' });
  // 1. ponto de montagem some
  await fsp.rename(raiz, `${raiz}-fora`);
  await assert.rejects(b.criar('playlists', 'Nova'), { codigo: 'disco-fora' });
  await assert.rejects(b.importar(), { codigo: 'disco-fora' });
  await assert.rejects(b.adicionarArquivo(await tom(path.join(base, 'b.mp3')), { titulo: 'Z', artista: 'Z', genero: 'Z' }), { codigo: 'disco-fora' });
  await assert.rejects(fsp.stat(raiz), { code: 'ENOENT' });
  // 2. ponto de montagem continua como pasta vazia
  await fsp.mkdir(raiz);
  ligado = false;
  await assert.rejects(b.abrir(), { codigo: 'disco-fora' });
  await assert.rejects(b.criar('albuns', 'Novo'), { codigo: 'disco-fora' });
  assert.deepEqual(await fsp.readdir(raiz), []);
  assert.ok(b.dados.musicas[m.id], 'a lista continua na memória');
  // 3. volta em outro caminho
  ligado = true;
  b.raiz = `${raiz}-fora`;
  await b.abrir();
  assert.equal(Object.keys(b.dados.musicas).length, 1);
  await fsp.access(b.abs(m.caminho));
});

test('capa quadrada fica dentro do arquivo, sem imagem solta', async (t) => {
  const { base, raiz, b } = await nova(t);
  await b.abrir();
  for (const [i, ext] of ['mp3', 'm4a'].entries()) {
    const m = await b.adicionarArquivo(await tom(path.join(base, `a.${ext}`), { titulo: `T${i}`, artista: 'A', album: 'Al', genero: 'G' }), { titulo: `T${i}`, artista: 'A', album: 'Al', genero: 'G' });
    const r = await parseFile(b.abs(m.caminho));
    assert.equal(r.common.picture.length, 1);
    assert.equal(r.common.title, `T${i}`);
    assert.equal(r.common.album, 'Al');
    const jpg = path.join(base, 'c.jpg');
    await fsp.writeFile(jpg, r.common.picture[0].data);
    const v = (await audio.sondar(jpg)).streams[0];
    assert.equal(v.width, v.height);
  }
  const imagens = (await fsp.readdir(raiz, { recursive: true })).filter((n) => /\.(jpe?g|png|webp)$/i.test(n));
  assert.deepEqual(imagens, []);
});

test('importar lê sem mover, sem copiar e sem seguir atalhos', async (t) => {
  const { base, raiz, b } = await nova(t);
  await fsp.mkdir(path.join(raiz, 'antigas/disco'), { recursive: true });
  const nomes = ['um.mp3', 'dois.m4a', 'tres.flac', 'quatro.ogg', 'cinco.opus', 'seis.wav'];
  for (const [i, n] of nomes.entries()) await tom(path.join(raiz, 'antigas/disco', n), { titulo: `Faixa ${i}`, artista: 'Banda', album: 'Disco', genero: 'Rock' }, { freq: 300 + i * 50 });
  await tom(path.join(raiz, 'Fulano - Sem Etiqueta.mp3'), {}, { capa: false, freq: 900 });
  await fsp.writeFile(path.join(raiz, 'estragado.mp3'), 'isto não é áudio');
  await fsp.writeFile(path.join(raiz, 'nota.txt'), 'oi');
  const fora = path.join(base, 'fora');
  await fsp.mkdir(fora);
  await tom(path.join(fora, 'secreta.mp3'), {});
  await fsp.symlink(fora, path.join(raiz, 'atalho'));
  await fsp.symlink('antigas/disco/um.mp3', path.join(raiz, 'um-atalho.mp3'));
  const antes = await audiosReais(raiz);
  await b.abrir();
  const r = await b.importar();
  assert.equal(r.novas, 8);
  assert.deepEqual(await audiosReais(raiz), antes);
  const l = Object.values(b.dados.musicas);
  assert.ok(!l.some((m) => /secreta|atalho/.test(m.caminho)));
  const s = l.find((m) => m.caminho === 'Fulano - Sem Etiqueta.mp3');
  assert.deepEqual([s.artista, s.titulo], ['Fulano', 'Sem Etiqueta']);
  assert.equal(Object.values(b.dados.albuns).length, 1);
  const r2 = await b.importar();
  assert.equal(r2.novas, 0);
  assert.equal(r2.total, 8);
  // arquivo movido por fora continua sendo a mesma música
  const id = l.find((m) => m.caminho.endsWith('um.mp3')).id;
  await fsp.rename(path.join(raiz, 'antigas/disco/um.mp3'), path.join(raiz, 'um-novo.mp3'));
  assert.equal((await b.importar()).novas, 0);
  assert.equal(b.dados.musicas[id].caminho, 'um-novo.mp3');
});

test('índice estragado volta pela cópia anterior', async (t) => {
  const { base, raiz, b } = await nova(t);
  await b.abrir();
  await b.adicionarArquivo(await tom(path.join(base, 'a.mp3')), { titulo: 'T', artista: 'A', genero: 'G' });
  await b.criar('playlists', 'P');
  await fsp.writeFile(path.join(raiz, '.medusa/library.json'), '{"musicas": {');
  const c = new Biblioteca({ raiz });
  await c.abrir();
  assert.equal(Object.keys(c.dados.musicas).length, 1);
});

test('remover manda para a lixeira e limpa atalhos; pasta com arquivo da pessoa fica', async (t) => {
  const { base, raiz, b, lixo } = await nova(t);
  await b.abrir();
  const m = await b.adicionarArquivo(await tom(path.join(base, 'a.mp3')), { titulo: 'T', artista: 'A', album: 'Al', genero: 'G', playlists: ['P'] });
  await fsp.writeFile(path.join(raiz, 'Albuns/Al/minha nota.txt'), 'x');
  await b.favoritar(m.id, true);
  await b.remover(m.id);
  assert.deepEqual(await fsp.readdir(lixo), ['A - T.mp3']);
  assert.deepEqual(await fsp.readdir(path.join(raiz, 'Albuns/Al')), ['minha nota.txt']);
  assert.deepEqual(await fsp.readdir(path.join(raiz, 'Playlists/P')), ['P.m3u8']);
  assert.equal(b.dados.favoritos.length, 0);
  const p = b.acharPlaylist('P');
  await b.renomearPlaylist(p.id, 'Q: nova');
  assert.deepEqual(await fsp.readdir(path.join(raiz, 'Playlists')), ['Q nova']);
  await b.apagarPlaylist(p.id);
  assert.deepEqual(await fsp.readdir(path.join(raiz, 'Playlists')), []);
});
