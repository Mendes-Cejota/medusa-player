import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import { pastaTemp, tom, audio, audiosReais } from './apoio.js';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { indiceArtistas, musicasRepetidas, mesmosArtistas } from '../src/interface/js/artistas.js';
import { quemCanta } from '../src/download/quem-canta.js';
import { doConjunto } from '../src/interface/js/artistas.js';

const abrir = async (raiz, op = {}) => { const b = new Biblioteca({ raiz, lixeira: async (p) => fsp.rename(p, path.join(raiz, '..', `lixo-${path.basename(p)}`)), ...op }); await b.abrir(); return b; };
// Parecida com a de verdade: um cantor com 6 músicas, um cartão errado com 1, o mesmo álbum nos dois e uma repetida.
async function casa(t) {
  const base = await pastaTemp(t), raiz = path.join(base, 'bib'); await fsp.mkdir(raiz);
  const b = await abrir(raiz), ids = {};
  const por = async (k, titulo, artista, album, segundos = 1) => { const f = await tom(path.join(base, 'n.mp3'), { titulo, artista, album, genero: 'Trap' }, { segundos }); ids[k] = (await b.adicionarArquivo(f, { titulo, artista, album, genero: 'Trap', duracao: segundos, deNovo: true })).id; };
  for (const [k, ti, ar, al, s] of [['a', '"Alto igual torre" Feat. 10.Marte [Prod.JotaPlug]', 'Bromelito', 'Mar do Plug'], ['b', 'Tantos Mapas [Prod.Estela & JotaPlug]', 'Bromelito', '', 5], ['c', 'Tantos Mapas', 'Bromelito, JotaPlug, Estela', '', 5], ['d', 'Muro', 'Bromelito', 'Mar do Plug'], ['e', 'Vento', 'Bromelito', ''], ['f', 'Rua', 'Bromelito', ''], ['g', 'Plug Song', 'JotaPlug', 'Mar do Plug'], ['h', 'Dela', 'Vera Luz, JotaPlug', '']]) await por(k, ti, ar, al, s);
  const foto = async () => { const l = {}; for (const p of await audiosReais(raiz)) l[p] = (await fsp.readFile(path.join(raiz, p))).toString('base64'); return l; };
  return { base, raiz, b, ids, foto, i: () => indiceArtistas(b.dados) };
}
test('clico nos dois e sobra um artista, com um álbum só; Desfazer devolve cada arquivo idêntico', async (t) => {
  const { b, ids, foto, raiz, i } = await casa(t), d = b.dados;
  assert.deepEqual([...i().por.keys()].sort(), ['bromelito', 'jotaplug', 'vera luz']);
  assert.equal(Object.values(d.albuns).length, 2); assert.deepEqual(mesmosArtistas(d), [['bromelito', 'jotaplug']]);
  const pl = await b.criar('playlists', 'Rolê'); await b.juntar('playlists', pl.id, [ids.g, ids.a]); await b.favoritar(ids.g, true); await b.tocou(ids.g);
  const antes = await foto(), nomes = Object.keys(antes), texto = JSON.stringify(d.musicas[ids.g]);
  const todas = [...i().por.get('bromelito').musicas, ...i().por.get('jotaplug').musicas];
  assert.equal(todas.length, 7);
  assert.deepEqual(await b.sincronizar({ ids: todas, nome: 'bromelito', papeis: { jotaplug: 'producao' } }), { nome: 'Bromelito', k: 'bromelito', n: 7 });
  assert.deepEqual([...i().por.keys()].sort(), ['bromelito', 'vera luz']);
  assert.equal(Object.values(d.albuns).length, 1); assert.equal(Object.values(d.albuns)[0].musicas.length, 3); assert.equal(Object.values(d.albuns)[0].artista, 'Bromelito');
  const q = i().quem.get(ids.g); assert.deepEqual([q.principal.nome, q.producao.map((a) => a.nome)], ['Bromelito', ['JotaPlug']]);
  assert.deepEqual(i().quem.get(ids.a).convidados.map((a) => a.nome), ['10.Marte']);
  // A música que toca espera a vez; as outras são gravadas. A Vera, do mesmo produtor, não muda.
  assert.equal(await b.gravarPendentes({ audio, tocando: () => ids.g }), 6); assert.deepEqual(Object.keys(d.gravar), [ids.g]);
  assert.equal(await b.gravarPendentes({ audio }), 1); assert.deepEqual(d.gravar, {});
  const r = await parseFile(path.join(raiz, d.musicas[ids.g].caminho)); assert.deepEqual([r.common.artist, r.common.albumArtist, r.common.picture.length], ['Bromelito', 'Bromelito', 1]);
  assert.deepEqual(d.playlists[pl.id].musicas, [ids.g, ids.a]); assert.deepEqual([d.favoritos, d.musicas[ids.g].ouvidas], [[ids.g], 1]);
  const meio = await foto(); assert.deepEqual(Object.keys(meio), nomes, 'nenhum arquivo muda de pasta, some ou se repete');
  assert.equal(meio[d.musicas[ids.h].caminho], antes[d.musicas[ids.h].caminho]);
  for (const n of nomes) await audio.ffmpeg(['-v', 'error', '-xerror', '-i', path.join(raiz, n), '-f', 'null', '-']);
  // Lembrar: vale para as próximas dele, e só para ele.
  assert.deepEqual(b.artistasCertos({ artista: 'JotaPlug, Bromelito', titulo: 'Nova' }).artistas, ['Bromelito']); assert.deepEqual(b.artistasCertos({ artista: 'JotaPlug, Lia', titulo: 'Outra' }).artistas, ['JotaPlug', 'Lia']);
  // Em Ajustes, mesmo depois de fechar e abrir.
  const n = await abrir(raiz); assert.equal(n.dados.sincronia.nome, 'Bromelito');
  assert.equal((await n.importar()).novas, 0);
  await n.desfazerSincronia(); assert.equal(Object.values(n.dados.albuns).length, 2); assert.deepEqual(n.dados.regras, {});
  await n.gravarPendentes({ audio });
  assert.deepEqual(await foto(), antes, 'cada arquivo volta byte por byte'); assert.equal(n.dados.sincronia, undefined);
  const { mtime, tamanho, ouvidas, ...m } = n.dados.musicas[ids.g], { mtime: _a, tamanho: _b, ouvidas: _c, ...e } = JSON.parse(texto); assert.deepEqual(m, e);
  await assert.rejects(n.desfazerSincronia(), { codigo: 'nao-existe' });
});
test('o app fecha no meio: o que falta continua, e desfazer também', async (t) => {
  const { b, ids, foto, raiz } = await casa(t), antes = await foto(), todas = Object.values(ids).filter((x) => x !== ids.h);
  await b.sincronizar({ ids: todas, nome: 'Bromelito', papeis: { jotaplug: 'producao' } });
  let n = 0; await b.gravarPendentes({ audio, tocando: () => (++n > 9 ? null : null), vale: () => false });
  const outra = await abrir(raiz); assert.equal(Object.keys(outra.dados.gravar).length, 7);
  // Só uma foi gravada quando ele fechou de novo.
  outra.dados.gravar = Object.fromEntries(Object.entries(outra.dados.gravar).map(([k, p], x) => [k, x ? { ...p, falha: 'erro' } : p])); await outra.gravarPendentes({ audio });
  const fim = await abrir(raiz); await fim.desfazerSincronia(); assert.equal(Object.keys(fim.dados.gravar).length, 1); await fim.gravarPendentes({ audio });
  assert.deepEqual(await foto(), antes);
});
test('arquivo protegido é pulado e dito; dá para tentar de novo; disco desconectado não perde nada', async (t) => {
  const { b, ids, raiz } = await casa(t), p = path.join(raiz, b.dados.musicas[ids.g].caminho); let tem = true; b.disponivel = async () => tem;
  await fsp.chmod(p, 0o444); await b.sincronizar({ ids: [ids.d, ids.g], nome: 'Bromelito', papeis: { jotaplug: 'producao' } });
  assert.equal(await b.gravarPendentes({ audio }), 1); assert.deepEqual(b.dados.gravar[ids.g], { q: 'novo', falha: 'protegido' });
  await fsp.chmod(p, 0o644); tem = false; await assert.rejects(b.gravarPendentes({ audio, denovo: true }), { codigo: 'disco-fora' }); await assert.rejects(b.sincronizar({ ids: [ids.d], nome: 'X' }), { codigo: 'disco-fora' }); await assert.rejects(b.desfazerSincronia(), { codigo: 'disco-fora' });
  tem = true; assert.equal(await b.gravarPendentes({ audio, denovo: true }), 1); assert.deepEqual(b.dados.gravar, {});
});
test('sincronizar álbuns: separados ou um só, com nome e capa; nome vazio não muda nada', async (t) => {
  const { b, ids } = await casa(t), d = () => b.dados, antes = structuredClone(b.dados), al = Object.values(b.dados.albuns), x = al.flatMap((a) => a.musicas);
  await assert.rejects(b.sincronizar({ ids: x, nome: 'Bromelito', juntarAlbuns: { ids: al.map((a) => a.id), nome: ' ' } }), { codigo: 'nome-vazio' }); assert.deepEqual(b.dados, antes);
  const outro = await b.criar('albuns', 'Rua 10'); await b.juntar('albuns', outro.id, [ids.h]);
  await b.sincronizar({ ids: [ids.h, ids.d], nome: 'Vera Luz', papeis: { bromelito: 'convidado' } });
  assert.equal(d().albuns[outro.id].nome, 'Rua 10'); assert.deepEqual(indiceArtistas(d()).quem.get(ids.d).convidados.map((a) => a.nome), ['Bromelito']);
  await b.sincronizar({ ids: [ids.h, ids.g], nome: 'Vera Luz', papeis: { jotaplug: 'producao' }, juntarAlbuns: { ids: [outro.id, al.find((a) => a.musicas.includes(ids.g)).id], nome: 'Juntos', capaDe: outro.id } });
  const j = Object.values(d().albuns).find((a) => a.nome === 'Juntos'); assert.deepEqual([...j.musicas].sort(), [ids.g, ids.h].sort()); assert.equal(j.capaDe, ids.h); assert.equal(d().musicas[ids.g].album, 'Juntos');
  assert.equal(await b.gravarPendentes({ audio }), 3);
});
test('dois jeitos de escrever o mesmo nome: o que sai aponta para o que fica, com a foto; a regra pode ser apagada', async (t) => {
  const { b, ids } = await casa(t); await b.porFoto('vera luz', Buffer.from([255, 216, 1]), { minha: true });
  const r = await b.sincronizar({ ids: [ids.h], nome: 'Vera Lúz Oficial', papeis: { 'vera luz': 'mesmo' } });
  assert.equal(b.dados.artistas[r.k].minha, true); assert.equal(b.artistasCertos({ artista: 'Vera Luz', titulo: 'N' }).artista, 'Vera Lúz Oficial');
  const [regra] = Object.keys(b.dados.regras); await b.apagarRegra(regra); assert.equal(b.artistasCertos({ artista: 'Vera Luz', titulo: 'N' }).artista, 'Vera Luz'); assert.equal(indiceArtistas(b.dados).quem.get(ids.h).principal.nome, 'Vera Lúz Oficial');
});
test('repetida: a que sai vai para a lixeira, e a que fica herda playlist, favorito, letra e vezes ouvidas', async (t) => {
  const { b, ids, raiz } = await casa(t), d = b.dados;
  const [[x, y]] = musicasRepetidas(d); assert.deepEqual([x, y].sort(), [ids.b, ids.c].sort());
  const p = await b.criar('playlists', 'P'); await b.juntar('playlists', p.id, [ids.d, ids.b]); await b.favoritar(ids.b, true); await b.tocou(ids.b); await b.tocou(ids.c); await b.tocou(ids.b);
  await b.pastaOculta('letras'); await fsp.writeFile(path.join(raiz, `.medusa/letras/${ids.b}.json`), '{"x":1}');
  const guardada = b.lixeira; b.lixeira = async () => { throw new Error('sem lixeira'); }; await assert.rejects(b.resolverRepetida(ids.c, ids.b)); assert.ok(d.musicas[ids.b]); assert.deepEqual(d.playlists[p.id].musicas, [ids.d, ids.b]); b.lixeira = guardada;
  await b.resolverRepetida(ids.c, ids.b);
  assert.equal(d.musicas[ids.b], undefined); assert.deepEqual(d.playlists[p.id].musicas, [ids.d, ids.c]); assert.deepEqual([d.favoritos, d.musicas[ids.c].ouvidas], [[ids.c], 3]); assert.equal(await fsp.readFile(path.join(raiz, `.medusa/letras/${ids.c}.json`), 'utf8'), '{"x":1}');
  assert.equal((await audiosReais(raiz)).length, 7); assert.deepEqual(musicasRepetidas(d), []);
});
test('ao baixar: reconhece a repetida e aceita baixar mesmo assim', async (t) => {
  const { b, base } = await casa(t), novo = async (m, x = {}) => b.adicionarArquivo(await tom(path.join(base, 'z.mp3'), {}, { segundos: 1 }), { titulo: 'Tantos mapas (feat. Lia)', artista: 'Bromelito', genero: 'Trap', duracao: 5.5, ...m, ...x });
  await assert.rejects(novo({}), { codigo: 'repetida' }); await assert.rejects(novo({ lote: true }), { codigo: 'repetida' }); assert.ok(await novo({ titulo: 'Tantos Mapas (Ao Vivo)' })); assert.ok(await novo({ duracao: 90 })); assert.ok(await novo({}, { deNovo: true }));
});
test('da 1.1.5: os cartões errados somem ao abrir, a foto da pessoa fica com o nome certo, e nenhum arquivo muda', async (t) => {
  const { b, raiz, ids, foto } = await casa(t), d = b.dados, antes = await foto();
  d.musicas[ids.a].artistas = ['Bromelito', '10.Marte [Prod.JotaPlug']; delete d.quem; d.artistas = { '10 marte prod jotaplug': { foto: 'aabbccddeeff.jpg', minha: true } }; Object.values(d.albuns).forEach((a) => { a.artista = '*'; }); await b._salvar();
  const n = await abrir(raiz), i = indiceArtistas(n.dados); assert.deepEqual([...i.por.keys()].sort(), ['bromelito', 'jotaplug', 'vera luz']); assert.equal(i.todos.get('10 marte').foto, 'aabbccddeeff.jpg'); assert.ok(Object.values(n.dados.albuns).every((a) => a.artista !== '*')); assert.deepEqual(await foto(), antes);
});
test('quem canta, ao baixar', async (t) => {
  const { b, ids } = await casa(t), de = (pistas, titulo = 'X') => { const r = b.quemCanta({ titulo, artista: '', pistas: { doSite: null, lados: null, canal: '', tudo: titulo, texto: '', ...pistas } }); return [r.artista, r.titulo, Boolean(r.confira), r.producao ?? []]; };
  assert.deepEqual(de({ doSite: ['Bromelito', 'JotaPlug'] }), ['Bromelito', 'X', false, ['JotaPlug']]);
  assert.deepEqual(de({ doSite: ['Estela'], texto: 'Voz: Bromelito\nBeat: Estela' }), ['Bromelito', 'X', true, ['Estela']]);
  assert.deepEqual(de({ lados: ['Bromelito', 'Música'] }), ['Bromelito', 'Música', false, []]); assert.deepEqual(de({ lados: ['Música', 'Bromelito'] }), ['Bromelito', 'Música', false, []]);
  assert.deepEqual(de({ lados: ['Nilo Serra', 'Praia (Clipe) [Prod. Kold]'], canal: 'Trap Letras' }).slice(0, 3), ['Nilo Serra', 'Praia (Clipe) [Prod. Kold]', false]);
  assert.equal(de({ lados: ['Praia', 'Nilo Serra'], canal: 'Nilo Serra' })[0], 'Nilo Serra'); assert.equal(de({ lados: ['Um', 'Dois'], canal: 'Zap' })[2], true);
  assert.deepEqual(de({ canal: 'Trap Letras', tudo: 'bromelito tipo assim' }), ['Bromelito', 'X', true, []]); assert.deepEqual(de({ canal: 'Canal Qualquer' }), ['Canal Qualquer', 'X', true, []]); assert.deepEqual(de({ canal: 'Nilo Serra', oficial: true }), ['Nilo Serra', 'X', false, []]);
  assert.deepEqual(de({ doSite: ['Caju Records'] }), ['Caju Records', 'X', false, []]); assert.deepEqual(de({ doSite: ['DJ Kold', 'MC Lia'] }), ['MC Lia', 'X', false, ['DJ Kold']]);
  await b.escolherArtista(ids.g, 'Bromelito'); assert.equal(indiceArtistas(b.dados).quem.get(ids.g).principal.k, 'bromelito'); assert.equal(b.dados.gravar[ids.g].q, 'novo');
  assert.deepEqual(doConjunto([...'aaaaaab'].map((a, i) => ({ i, artista: a }))), { nome: 'a', i: [6] }); assert.equal(doConjunto([...'aabb'].map((a, i) => ({ i, artista: a }))), null);
  assert.equal(typeof quemCanta, 'function');
});

test('a que ensinava quem é produtor sai: o produtor não volta a ser artista nem convidado', async (t) => {
  for (const jeito of ['repetida', 'lixeira']) {
    const { b, ids, i } = await casa(t);
    if (jeito === 'repetida') await b.resolverRepetida(ids.c, ids.b); else await b.remover(ids.b);
    const q = i().quem.get(ids.c); assert.deepEqual([q.principal.nome, q.convidados.length, q.producao.map((a) => a.nome).sort()], ['Bromelito', 0, ['Estela', 'JotaPlug']], jeito); assert.ok(!i().por.has('estela'));
  }
});

test('repetida: o convidado que só a outra tinha passa para a que fica, também dentro do arquivo', async (t) => {
  const { b, base, raiz, i } = await casa(t), por = async (titulo, freq) => (await b.adicionarArquivo(await tom(path.join(base, 'r.mp3'), { titulo, artista: 'Vera Luz', genero: 'Trap' }, { freq })
    , { titulo, artista: 'Vera Luz', genero: 'Trap', duracao: 1, deNovo: true, lote: true })).id;
  const fica = await por('Mapa', 500), sai = await por('Mapa (feat. Lia Prado) [Prod.Stela]', 520), n = Object.keys(b.dados.musicas).length;
  await b.resolverRepetida(fica, sai); const q = i().quem.get(fica);
  assert.deepEqual([q.principal.nome, q.convidados.map((a) => a.nome), q.producao.map((a) => a.nome)], ['Vera Luz', ['Lia Prado'], ['Stela']]);
  assert.equal(Object.keys(b.dados.musicas).length, n - 1); assert.equal(b.dados.musicas[fica].meu, undefined);
  await b.gravarPendentes({ audio }); assert.equal((await parseFile(path.join(raiz, b.dados.musicas[fica].caminho))).common.artist, 'Vera Luz, Lia Prado');
});
