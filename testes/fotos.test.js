import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Fotos, canalServe } from '../src/download/fotos.js';
import { FotosArtistas } from '../src/principal/fotos-artistas.js';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { pastaTemp, tom } from './apoio.js';
import { esperar } from './apoio-playlist.js';

const cod = (c) => Object.assign(new Error(c), { codigo: c }), JPG = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]), UC = `UC${'a'.repeat(22)}`;
test('canal: só o do próprio artista serve', () => {
  for (const c of ['BITETTI', 'Bitetti Oficial', 'bitettiVEVO', 'Bitetti Music']) assert.ok(canalServe(c, 'Bitetti'), c);
  for (const c of ['Bitetti - Topic', 'Sol Records', 'Bitetti Fã Clube', 'Divulga Bitetti', '', null]) assert.ok(!canalServe(c, 'Bitetti'), String(c));
});
// Sites de mentira: o MusicBrainz responde pelo que foi combinado, e toda imagem é a mesma.
function mesa({ mb = {}, canal = 'Bitetti', cai = null } = {}) {
  const pedidos = [], mbz = { agente: 'Medusa/teste', consultar: async (c, q) => { pedidos.push([c, q.query ?? '']); if (cai) throw cod(cai); const v = mb[c]; return typeof v === 'function' ? v(q) : v ?? {}; } };
  const f = new Fotos({ mb: mbz, youtube: { _ytdlp: async (a) => { pedidos.push(['yt', a.at(-1)]); return { saida: JSON.stringify({ channel: canal, thumbnails: [{ id: 'banner_x', url: 'https://yt3.googleusercontent.com/b' }, { url: 'https://yt3.googleusercontent.com/f=s176-c', width: 176, height: 176 }] }) }; } },
    buscar: async (u) => { pedidos.push(['img', String(u)]); return new Response(JPG, { headers: { 'content-type': 'image/jpeg' } }); } });
  return { f, pedidos };
}
const M = [{ titulo: 'Noite', album: '', videoId: 'abcdefghijk', canal: { id: UC, nome: 'Bitetti' } }];
const artista = (id, n = 'Bitetti', sobre = '') => ({ id, name: n, score: 100, disambiguation: sobre }), rel = { relations: [{ type: 'youtube', url: { resource: 'https://www.youtube.com/@x' } }] };
test('foto: o canal do link vem primeiro, sem perguntar a mais ninguém', async () => {
  const { f, pedidos } = mesa(), r = await f.procurar({ nome: 'Bitetti', musicas: M });
  assert.equal(r.certa.de, 'YouTube'); assert.deepEqual(pedidos.map((p) => p[0]), ['yt', 'img']); assert.match(pedidos[1][1], /=s800-c$/);
});
test('foto: canal de gravadora não serve; a música confirma quem é', async () => {
  const { f, pedidos } = mesa({ mb: { recording: { recordings: [{ title: 'Noite', 'artist-credit': [{ name: 'Bitetti', artist: artista('1') }] }] }, 'artist/1': rel } });
  const r = await f.procurar({ nome: 'Bitetti', musicas: [{ ...M[0], canal: { id: UC, nome: 'Sol Records' } }] });
  assert.ok(r.certa); assert.equal(pedidos[0][0], 'recording');
});
test('foto: só o nome igual não basta, vira pergunta com até quatro', async () => {
  const l = [1, 2, 3, 4, 5].map((i) => artista(String(i), 'Bitetti', `banda ${i}`)), mb = { recording: { recordings: [] }, artist: { artists: l } };
  for (const a of l) mb[`artist/${a.id}`] = rel;
  const r = await mesa({ mb }).f.procurar({ nome: 'Bitetti', musicas: [{ titulo: 'Outra' }] });
  assert.equal(r.certa, undefined); assert.equal(r.opcoes.length, 4); assert.deepEqual([r.opcoes[0].nome, r.opcoes[0].de, r.opcoes[0].sobre], ['Bitetti', 'YouTube', 'banda 1']);
  const um = await mesa({ mb: { ...mb, artist: { artists: [l[0]] } } }).f.procurar({ nome: 'Bitetti', musicas: [] }); assert.equal(um.opcoes.length, 1, 'um só, sem prova, também é pergunta');
});
test('foto: artista que não existe não acha nada, e imagem de site qualquer não entra', async () => {
  assert.deepEqual(await mesa().f.procurar({ nome: 'Ninguém Assim', musicas: [] }), {});
  const { f } = mesa(); assert.equal(await f._imagem('https://example.com/a.jpg'), null); assert.equal(await f._imagem('http://i.ytimg.com/a.jpg'), null);
});

async function casa(t, procurar) {
  const base = await pastaTemp(t), raiz = path.join(base, 'M'); await fsp.mkdir(raiz);
  const b = new Biblioteca({ raiz, lixeira: (p) => fsp.rm(p) }); await b.abrir();
  for (const [i, a] of ['Bitetti', 'Lia Prado', 'Nilo Serra'].entries()) await b.adicionarArquivo(await tom(path.join(base, `${i}.mp3`), { titulo: `F${i}` }), { titulo: `F${i}`, artista: a, album: '', genero: 'Pop' });
  const avisos = [], x = new FotosArtistas({ fotos: { procurar }, bib: () => b, reduzir: (z) => z, avisar: (p) => avisos.push(p), lembrar: (l) => { x.guardados = l; } });
  return { b, x, raiz, avisos, fim: () => esperar(() => avisos.some((p) => p.fim)) };
}
const todos = [{ nome: 'Bitetti' }, { nome: 'Lia Prado' }, { nome: 'Nilo Serra' }];
test('busca: um por vez, com andamento; a foto que a pessoa pôs não é trocada', async (t) => {
  let juntas = 0, maior = 0; const m = await casa(t, async ({ nome }) => { maior = Math.max(maior, ++juntas); await new Promise((r) => setTimeout(r, 5)); juntas--; return nome === 'Nilo Serra' ? {} : { certa: { nome, de: 'YouTube', imagem: JPG } }; });
  const minha = (await m.b.porFoto('lia prado', Buffer.concat([JPG, JPG]), { minha: true })).foto;
  m.x.procurar(todos); await m.fim();
  assert.equal(maior, 1); assert.deepEqual(m.x.ver().map((i) => [i.nome, i.estado]), [['Bitetti', 'achei'], ['Nilo Serra', 'nao']]);
  assert.equal(m.b.dados.artistas['lia prado'].foto, minha); assert.ok((await fsp.stat(m.b.caminhoFoto(m.b.dados.artistas.bitetti.foto))).size);
});
test('busca: foto posta pela pessoa no meio da procura fica', async (t) => {
  let m; m = await casa(t, async () => { await m.b.porFoto('bitetti', Buffer.concat([JPG, JPG]), { minha: true }); return { certa: { nome: 'x', de: 'y', imagem: JPG } }; });
  m.x.procurar([todos[0]]); await m.fim(); assert.equal(m.b.dados.artistas.bitetti.minha, true); assert.equal(m.x.ver()[0].estado, 'pulou');
});
test('busca: dúvida só vale depois de escolher; sem internet, todos ficam para depois; cancelar no meio para tudo', async (t) => {
  const d = await casa(t, async () => ({ opcoes: [{ nome: 'A', de: 'YouTube', sobre: '', imagem: JPG }, { nome: 'B', de: 'SoundCloud', sobre: '', imagem: JPG }] }));
  d.x.procurar([todos[0]]); await d.fim(); assert.equal(d.b.dados.artistas?.bitetti?.foto, undefined); assert.equal(d.x.ver()[0].opcoes.length, 2); await d.x.usar('bitetti', 1); assert.ok(d.b.dados.artistas.bitetti.foto);
  const s = await casa(t, async () => { throw cod('sem-internet'); });
  s.x.procurar(todos); await s.fim(); assert.ok(s.x.ver().every((i) => i.estado === 'depois')); s.x.depois(); assert.equal(s.x.guardados.length, 3); assert.equal(s.x.ver().length, 0);
  const o = await casa(t, async ({ nome }) => { if (nome === 'Bitetti') throw cod('mb-ocupado'); return { certa: { nome, de: 'YouTube', imagem: JPG } }; });
  o.x.procurar(todos); await o.fim(); assert.deepEqual(o.x.ver().map((i) => i.estado), ['depois', 'achei', 'achei'], 'serviço cheio só adia quem precisa dele');
  const c = await casa(t, (a, { sinal }) => new Promise((ok, n) => sinal.addEventListener('abort', () => n(cod('cancelado')))));
  c.x.procurar(todos); await new Promise((r) => setTimeout(r, 10)); c.x.cancelar(); await c.fim(); assert.ok(c.x.ver().every((i) => i.estado === 'pulou')); assert.deepEqual(Object.values(c.b.dados.artistas ?? {}).filter((a) => a.foto), []);
});
test('biblioteca: a foto continua ao renomear, a de quem fica vale ao juntar, tudo com desfazer', async (t) => {
  const { b, raiz } = await casa(t, async () => ({}));
  const f1 = (await b.porFoto('bitetti', JPG, { minha: true })).foto, f2 = (await b.porFoto('lia prado', Buffer.concat([JPG, JPG]), { minha: true })).foto;
  const antes = (await fsp.readdir(raiz, { recursive: true })).filter((p) => p.endsWith('.mp3')).sort();
  const r = await b.renomearArtista('bitetti', 'Bitetti Novo'); assert.equal(b.dados.artistas[r.k].foto, f1); await b.desfazer(r.volta); assert.equal(b.dados.artistas.bitetti.foto, f1);
  const dele = Object.values(b.dados.musicas).map((m) => m.id); const j = await b.sincronizar({ ids: dele, nome: 'Lia Prado', papeis: { bitetti: 'mesmo' } }); assert.equal(b.dados.artistas[j.k].foto, f2); assert.equal(b.dados.artistas.bitetti.para, j.k); await b.desfazerSincronia(); assert.equal(b.dados.artistas.bitetti.foto, f1);
  assert.deepEqual((await fsp.readdir(raiz, { recursive: true })).filter((p) => p.endsWith('.mp3')).sort(), antes, 'nenhum arquivo muda de lugar');
  const n = new Biblioteca({ raiz, lixeira: async () => {} }); await n.abrir(); assert.equal(n.dados.artistas.bitetti.foto, f1, 'continua depois de abrir de novo');
});
