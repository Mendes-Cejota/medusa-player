import test from 'node:test';
import assert from 'node:assert/strict';
import { tirarProducao, indiceArtistas, convidados, chaveTitulo, mesmosArtistas, musicasRepetidas, nomesDaMusica, nomesParecidos } from '../src/interface/js/artistas.js';

const lib = (l, x = {}) => ({ musicas: Object.fromEntries(l.map(([id, artista, titulo, m = {}]) => [id, { id, artista, titulo, ...m }])), albuns: {}, historico: [], ...x });
const quem = (d, id) => { const q = indiceArtistas(d).quem.get(id); return [q.principal?.nome ?? '', q.convidados.map((a) => a.nome), q.producao.map((a) => a.nome)]; };
const A = ['a', 'Bromelito', '"Alto igual torre" Feat. 10.Marte [Prod.JotaPlug]'], B = ['b', 'Bromelito', 'Tantos Mapas [Prod.Estela & JotaPlug]'], C = ['c', 'Bromelito, JotaPlug, Estela', 'Tantos Mapas'];

test('os três exemplos: o artista é quem canta', () => {
  const d = lib([A, B, C]);
  assert.deepEqual(quem(d, 'a'), ['Bromelito', ['10.Marte'], ['JotaPlug']]);
  assert.deepEqual(quem(d, 'b'), ['Bromelito', [], ['Estela', 'JotaPlug']]);
  assert.deepEqual(quem(d, 'c'), ['Bromelito', [], ['JotaPlug', 'Estela']]);
  assert.deepEqual([...indiceArtistas(d).por.keys()], ['bromelito']);
  // A 1.1.5 guardava os nomes assim. Os cartões errados somem sem mexer em nada.
  const velha = lib([[...A, { artistas: ['Bromelito', '10.Marte [Prod.JotaPlug'] }], B, [...C, { artistas: ['Bromelito', 'JotaPlug', 'Estela'] }]]);
  assert.deepEqual([...indiceArtistas(velha).por.keys()], ['bromelito']); assert.deepEqual(quem(velha, 'a'), ['Bromelito', ['10.Marte'], ['JotaPlug']]);
  // Sem a música B, não há como saber: ficam como convidados, e continuam sem cartão.
  assert.deepEqual(quem(lib([C]), 'c'), ['Bromelito', ['JotaPlug', 'Estela'], []]);
});
test('todas as formas de dizer quem produziu', () => {
  for (const [s, texto, l] of [['X [Prod.Kold]', 'X', ['Kold']], ['X (prod. Kold)', 'X', ['Kold']], ['X prod by Kold', 'X', ['Kold']], ['X Prod Kold & Nilo', 'X', ['Kold', 'Nilo']], ['X beat por Kold', 'X', ['Kold']], ['X (beat by Kold)', 'X', ['Kold']], ['X (Mix Kold)', 'X', ['Kold']], ['X [mix e master: Kold]', 'X', ['Kold']], ['X (Prod. Kold, Mix/Master Nilo)', 'X', ['Kold', 'Nilo']], ['X (prod.Kold e Nilo)', 'X', ['Kold', 'Nilo']], ['X [Produção: Kold]', 'X', ['Kold']], ['X (Produzido por Kold)', 'X', ['Kold']], ['X (prod: Kold) [Ao Vivo]', 'X [Ao Vivo]', ['Kold']], ['X prod.Kold - Remix', 'X - Remix', ['Kold']], ['X prod kold feat. Lia', 'X feat. Lia', ['kold']], ['X | PROD.KOLD', 'X |', ['KOLD']], ['X [Prod.Kold', 'X', ['Kold']], ['X (master by Kold)', 'X', ['Kold']]]) assert.deepEqual(tirarProducao(s), { texto, producao: l }, s);
  for (const s of ['Beat It', 'Master of Puppets', 'Prodígio', 'The Prodigy', 'X (Club Mix)', 'X (Extended Mix)', 'X (Mix Version)', 'Little Mix', 'Master P', 'Produção Independente', 'Minha Produção', 'Beats', 'X (Remix)', 'Produto']) assert.deepEqual(tirarProducao(s), { texto: s, producao: [] }, s);
  for (const [s, l] of [['X Feat.Lia', ['Lia']], ['X (feat. Lia prod. Kold)', ['Lia']], ['X [Prod.Kold] feat. Lia & Nilo, Vera', ['Lia & Nilo', 'Vera']], ['X ft.Lia [Prod.Kold]', ['Lia']], ['Muro Part.2', []]]) assert.deepEqual(convidados(s), l, s);
});
test('dupla, dois cantores, DJ sozinho, DJ com MC e nomes que parecem de gravadora', () => {
  const de = (a, t = 'X', m) => quem(lib([['1', a, t, m]]), '1');
  assert.deepEqual(de('Jorge & Mateus'), ['Jorge & Mateus', [], []]);
  assert.deepEqual(de('Lia, Nilo'), ['Lia', ['Nilo'], []]);
  assert.deepEqual(de('DJ Kold'), ['DJ Kold', [], []]);
  assert.deepEqual(de('DJ Kold, DJ Nilo'), ['DJ Kold', ['DJ Nilo'], []]);
  assert.deepEqual(de('DJ Kold, MC Lia'), ['MC Lia', [], ['DJ Kold']]);
  assert.deepEqual(de('MC Lia, DJ Kold'), ['MC Lia', [], ['DJ Kold']]);
  assert.deepEqual(de('DJ Kold feat. Lia'), ['DJ Kold', ['Lia'], []]);
  assert.deepEqual(de('Kold', 'Beat triste [Prod. Kold]'), ['Kold', [], []]);
  assert.deepEqual(de('Caju Records'), ['Caju Records', [], []]); assert.deepEqual(de('Lia Beats'), ['Lia Beats', [], []]);
});
test('produtor vale só para o cantor dele, e com música própria ganha cartão', () => {
  const d = lib([B, ['2', 'JotaPlug, Bromelito', 'Outra'], ['3', 'Vera, JotaPlug', 'Dela'], ['4', 'JotaPlug', 'Instrumental'], A, ['5', '10.Marte', 'Só minha']]), i = indiceArtistas(d);
  assert.deepEqual(quem(d, '2'), ['Bromelito', [], ['JotaPlug']]);
  assert.deepEqual(quem(d, '3'), ['Vera', ['JotaPlug'], []]);
  assert.deepEqual(i.por.get('jotaplug').musicas, ['4']);
  assert.deepEqual([i.por.get('10 marte').musicas, i.por.get('10 marte').participa], [['5'], ['a']]);
  assert.deepEqual(nomesDaMusica(d.musicas.a), ['Bromelito', '10.Marte']);
  // A escolha da pessoa não é trocada por nada.
  d.musicas['2'].meu = true; d.musicas['2'].artistas = ['JotaPlug', 'Bromelito'];
  assert.equal(quem(d, '2')[0], 'JotaPlug');
});
test('a mesma música com outro título, e as versões que são outras', () => {
  const k = chaveTitulo('Tantos Mapas');
  for (const s of ['Tantos Mapas [Prod.Estela & JotaPlug]', '"Tantos Mapas"', 'TANTOS MAPAS feat. Lia', 'Tantos mapas (feat. Lia) (Clipe Oficial)', 'Tántos Mapas']) assert.equal(chaveTitulo(s), k, s);
  for (const s of ['Tantos Mapas (Ao Vivo)', 'Tantos Mapas - Remix', 'Tantos Mapas (Acústica)', 'Tantos Mapas (sped up)', 'Tantos Mapas (feat. Lia) [Remix]', 'Tantos Mapas ft. Lia - Ao Vivo', 'Tantos Mapas (Acelerada)']) assert.notEqual(chaveTitulo(s), k, s);
  const d = lib([['1', 'Bromelito', 'Tantos Mapas', { duracao: 120 }], ['2', 'Bromelito, JotaPlug', 'Tantos Mapas [Prod.JotaPlug]', { duracao: 121 }], ['3', 'Bromelito', 'Tantos Mapas', { duracao: 160 }], ['4', 'Vera', 'Tantos Mapas', { duracao: 120 }], ['5', 'Bromelito', 'Tantos Mapas (Ao Vivo)', { duracao: 120 }]]);
  assert.deepEqual(musicasRepetidas(d), [['1', '2']]);
  d.diferentes = ['1|2']; assert.deepEqual(musicasRepetidas(d), []);
});
test('sugere só o que parece mesmo o mesmo artista', () => {
  assert.ok(nomesParecidos('Bitetti', 'BITTETTI Oficial')); assert.ok(!nomesParecidos('MC Pedrinho', 'MC Pedrinha')); assert.ok(!nomesParecidos('Lia Prado', 'Lia Prata'));
  const l = [...Array(6)].map((_, n) => [`b${n}`, 'Bromelito', `F${n}`]), d = lib([...l, ['x', 'Plugz', 'Outra'], ['y', 'Vera', 'Dela'], ['z', 'Lia', 'Dela 2']]);
  d.albuns = { 1: { nome: 'Mar do Plug', musicas: ['b0', 'b1'] }, 2: { nome: 'Mar do plug', musicas: ['x'] }, 3: { nome: 'Coletânea', musicas: ['b2', 'y', 'z'] }, 4: { nome: 'Ao Vivo', musicas: ['b3', 'y'] } };
  assert.deepEqual(mesmosArtistas(d), [['bromelito', 'plugz']]);
  d.diferentes = ['bromelito|plugz']; assert.deepEqual(mesmosArtistas(d), []);
});
test('20 mil músicas com produtores, em pouco tempo', () => {
  const d = lib(Array.from({ length: 20000 }, (_, i) => [`m${i}`, `Artista ${i % 3000}, Kold ${i % 50}`, `Faixa ${i} [Prod.Kold ${i % 50} & Nilo] feat. Lia`, { duracao: 100 + (i % 90) }])), t = performance.now(), i = indiceArtistas(d);
  mesmosArtistas(d, i); musicasRepetidas(d, i);
  assert.equal(i.por.size, 3000); assert.ok(performance.now() - t < 3000, `${performance.now() - t}`);
});
