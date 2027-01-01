import test from 'node:test';
import assert from 'node:assert/strict';
import { cantoresDe, nomesDigitados, MAXIMO } from '../src/interface/js/cantores.js';
import { indiceArtistas } from '../src/interface/js/artistas.js';

test('os cantores que o título e o site dizem vêm marcados', () => {
  const c = (x, e) => cantoresDe(x, e).certos;
  assert.deepEqual(c({ titulo: 'Baile da Serra', artista: 'MC Aurora, MC Brisa e MC Cometa' }), ['MC Aurora', 'MC Brisa', 'MC Cometa']);
  assert.deepEqual(c({ titulo: 'Baile (feat. MC Brisa)', artista: 'MC Aurora' }), ['MC Aurora', 'MC Brisa']);
  assert.deepEqual(c({ titulo: 'Baile part. MC Brisa', artista: 'MC Aurora' }), ['MC Aurora', 'MC Brisa']);
  assert.deepEqual(c({ titulo: 'Baile com MC Brisa', artista: 'MC Aurora' }), ['MC Aurora', 'MC Brisa']);
  assert.deepEqual(c({ titulo: 'Baile', artista: 'MC Aurora & MC Brisa' }), ['MC Aurora', 'MC Brisa']);
  assert.deepEqual(c({ titulo: 'Baile', artista: 'MC Aurora x MC Brisa' }), ['MC Aurora', 'MC Brisa']);
  assert.deepEqual(c({ titulo: 'Baile', artista: 'DJ Duna e MC Brisa' }), ['DJ Duna', 'MC Brisa']);
  assert.equal(c({ titulo: 'Baile', artista: Array.from({ length: 14 }, (_, n) => `MC N${n}`).join(', ') }).length, MAXIMO);
});
test('dupla é um artista só, "com leite" não é ninguém, e na dúvida a ficha vem sem marcar', () => {
  assert.deepEqual(cantoresDe({ titulo: 'Canção', artista: 'Jorge & Mateus' }), { certos: ['Jorge & Mateus'], talvez: [] });
  assert.deepEqual(cantoresDe({ titulo: 'Café com leite', artista: 'Aurora' }), { certos: ['Aurora'], talvez: [] });
  assert.deepEqual(cantoresDe({ titulo: 'Canção (com letra)', artista: 'Aurora' }), { certos: ['Aurora'], talvez: [] });
  assert.deepEqual(cantoresDe({ titulo: 'Canção', artista: 'Aurora & Brisa' }), { certos: ['Aurora & Brisa'], talvez: ['Aurora', 'Brisa'] });
  assert.deepEqual(cantoresDe({ titulo: 'Canção', artista: 'Aurora & Brisa' }, (n) => ['Aurora', 'Brisa'].includes(n)).certos, ['Aurora', 'Brisa']);
  assert.deepEqual(cantoresDe({ titulo: 'Canção', artista: 'Canal Qualquer', confira: true }), { certos: [], talvez: ['Canal Qualquer'] });
  assert.deepEqual(cantoresDe({ titulo: 'Canção', artista: 'Lua, Sol e Mar', confira: true, lados: true }).certos, ['Lua', 'Sol', 'Mar']);
});
test('produtor aparece sem marcar, e o nome com [Prod.] não vira artista', () => {
  const r = cantoresDe({ titulo: 'Canção', artista: '10.Marck', producao: ['JayPluggz'] });
  assert.deepEqual(r, { certos: ['10.Marck'], talvez: ['JayPluggz'] });
  assert.deepEqual(cantoresDe({ titulo: 'Canção', artista: '10.Marck [Prod.JayPluggz]' }).certos, ['10.Marck']);
});
test('digitar vários de uma vez', () => {
  assert.deepEqual(nomesDigitados('MC Aurora, MC Brisa, MC Cometa'), ['MC Aurora', 'MC Brisa', 'MC Cometa']);
  assert.deepEqual(nomesDigitados('Lua, Sol e Mar'), ['Lua', 'Sol', 'Mar']);
  assert.deepEqual(nomesDigitados('Jorge & Mateus'), ['Jorge & Mateus']);
  assert.deepEqual(nomesDigitados('mc aurora, MC Aurora'), ['mc aurora']);
  assert.deepEqual(nomesDigitados('   '), []);
});
test('só quem a pessoa marcou ganha página; convidado antigo continua convidado', () => {
  const m = (id, x) => ({ id, titulo: `T${id}`, artista: '', duracao: 100, ...x });
  const i = indiceArtistas({ albuns: {}, playlists: {}, favoritos: [], historico: [], musicas: {
    a: m('a', { artista: 'MC Aurora, MC Brisa', artistas: ['MC Aurora', 'MC Brisa'] }),
    b: m('b', { artista: 'MC Aurora, MC Cometa', artistas: ['MC Aurora', 'MC Cometa'], meu: true, marcados: true }),
    c: m('c', { artista: 'MC Aurora, MC Duna, MC Eco', artistas: ['MC Aurora', 'MC Duna', 'MC Eco'], meu: true, marcados: ['mc aurora', 'mc eco'] }),
    d: m('d', { artista: 'MC Aurora, MC Brisa', artistas: ['MC Aurora', 'MC Brisa'], meu: true }) } });
  assert.deepEqual([...i.por.keys()].sort(), ['mc aurora', 'mc cometa', 'mc eco']);
  assert.deepEqual(i.por.get('mc aurora').musicas, ['a', 'b', 'c', 'd']);
  assert.deepEqual(i.todos.get('mc duna').participa, ['c']);
});
test('a letra maiúscula no fim do nome não separa; tudo em maiúsculas separa', () => {
  assert.deepEqual(nomesDigitados('MC Seis D, MC Seis E e MC Seis F'), ['MC Seis D', 'MC Seis E', 'MC Seis F']);
  assert.equal(nomesDigitados('MC AURORA E MC BRISA').length, 2);
});
