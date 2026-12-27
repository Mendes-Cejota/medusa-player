import test from 'node:test';
import assert from 'node:assert/strict';
import { chaveArtista, limparArtista, separarArtistas, convidados, nomesDaMusica, indiceArtistas, numeroDe, letraDe } from '../src/interface/js/artistas.js';

test('o mesmo artista escrito de jeitos diferentes', () => {
  assert.equal(new Set(['BITETTI', 'Bitetti', 'bitetti ', 'Bitettí'].map(chaveArtista)).size, 1);
  assert.notEqual(chaveArtista('!!!'), ''); assert.equal(chaveArtista('  '), '');
});
test('sobras do nome saem, e produtor não vira artista', () => {
  for (const [de, para] of [['BITETTI - Topic', 'BITETTI'], ['LiaPradoVEVO', 'LiaPrado'], ['Lia Prado VEVO', 'Lia Prado'], ['BITETTI prod kold', 'BITETTI'], ['BITETTI (prod. Kold)', 'BITETTI'], ['BITETTI [Prod. by Kold]', 'BITETTI'], ['prod kold', ''], ['Prod. Kold', ''], ['The Prodigy', 'The Prodigy'], ['Prodígio', 'Prodígio'], ['Topic', '']]) assert.equal(limparArtista(de), para, de);
});
test('participações: o principal é o primeiro', () => {
  for (const [s, l] of [['BITETTI feat. Lia Prado', ['BITETTI', 'Lia Prado']], ['Caju Norte ft Nilo Serra', ['Caju Norte', 'Nilo Serra']], ['Caju Norte part. Vera Luz', ['Caju Norte', 'Vera Luz']], ['Caju Norte (feat. A, B & C)', ['Caju Norte', 'A', 'B', 'C']], ['Lia Prado, Vera Luz', ['Lia Prado', 'Vera Luz']], ['Jorge & Mateus', ['Jorge & Mateus']], ['Tyler, The Creator', ['Tyler, The Creator']], ['Lia, The Weeknd', ['Lia', 'The Weeknd']], ['Lia, Tyler, The Creator', ['Lia', 'Tyler, The Creator']], ['Lil Nas X', ['Lil Nas X']], ['Earth, Wind & Fire', ['Earth, Wind & Fire']], ['Lia x Nilo', ['Lia', 'Nilo']], ['AC/DC', ['AC/DC']], ['Lia, LIA', ['Lia']], ['A, prod kold', ['A']], ['', []]]) assert.deepEqual(separarArtistas(s), l, s);
  for (const [s, l] of [['Domingo (feat. Vera Luz)', ['Vera Luz']], ['Domingo (part. Vera Luz) [Ao Vivo]', ['Vera Luz']], ['Domingo ft. Vera Luz - Remix', ['Vera Luz']], ['Domingo (with Nilo)', ['Nilo']], ['Muro, Part. II', []], ['Muro (Part 2)', []], ['Partida', []], ['Domingo (feat. Vera) prod kold', ['Vera']]]) assert.deepEqual(convidados(s), l, s);
  assert.deepEqual(nomesDaMusica({ artista: 'X', artistas: ['A', 'B'], titulo: 'T (feat. C)' }), ['A', 'B', 'C']);
});
test('a lista de artistas: junta as escritas, conta e segue as junções', () => {
  const m = (id, artista, titulo = 'T', x = {}) => [id, { id, artista, titulo, ...x }];
  const d = { musicas: Object.fromEntries([m('1', 'BITETTI'), m('2', 'Bitetti', 'T (feat. Lia)', { ouvidas: 4 }), m('3', 'bitetti ')]), historico: [{ id: '1' }], artistas: { velho: { para: 'lia' }, lia: { foto: 'a.jpg', minha: true } } };
  d.musicas['4'] = { id: '4', artista: 'Velho', titulo: 'Z' };
  const { por, daMusica } = indiceArtistas(d), b = por.get('bitetti'), l = por.get('lia');
  assert.deepEqual([por.size, b.musicas.length, b.nome, b.ouvidas], [2, 3, 'Bitetti', 5]);
  assert.deepEqual([l.musicas, l.participa, l.nome, l.foto, l.minha], [['4'], ['2'], 'Lia', 'a.jpg', true]);
  assert.deepEqual(daMusica.get('2'), ['bitetti', 'lia']);
});
test('20 mil músicas em pouco tempo, e capa genérica sempre igual para o mesmo nome', () => {
  const musicas = Object.fromEntries(Array.from({ length: 20000 }, (_, i) => [`m${i}`, { id: `m${i}`, titulo: `Faixa ${i}`, artista: `Artista ${i % 4000}` }])), t = performance.now();
  assert.equal(indiceArtistas({ musicas }).por.size, 4000); assert.ok(performance.now() - t < 2500);
  assert.equal(numeroDe('BITETTI'), numeroDe('bitetti ')); assert.notEqual(numeroDe('A'), numeroDe('B'));
  assert.deepEqual(['bitetti', '  álvaro', '21 Dias', '(X)', '!!!'].map(letraDe), ['B', 'Á', '2', 'X', '!']);
});
