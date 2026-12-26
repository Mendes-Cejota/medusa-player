// Mudança dos arquivos do app para a pasta oculta .medusa.
import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pastaTemp, tom } from './apoio.js';
import { Biblioteca, indiceDe } from '../src/principal/biblioteca.js';

const ver = async (p) => (await fsp.readdir(p)).sort();
const ler = async (p) => JSON.parse(await fsp.readFile(p, 'utf8'));
// Uma biblioteca como a 1.0 deixava: índices à vista.
async function antiga(t, n = 3) {
  const base = await pastaTemp(t), raiz = path.join(base, 'Biblioteca');
  await fsp.mkdir(raiz);
  const b = new Biblioteca({ raiz });
  await b.abrir();
  for (let i = 0; i < n; i++) await b.adicionarArquivo(await tom(path.join(base, `${i}.mp3`), {}, { capa: false }), { titulo: `T${i}`, artista: 'A', album: 'Al', genero: 'G', playlists: ['P'] });
  await b.favoritar(Object.keys(b.dados.musicas)[0], true);
  await fsp.rename(path.join(raiz, '.medusa/library.json'), path.join(raiz, '_library.json'));
  await fsp.rename(path.join(raiz, '.medusa/library.anterior.json'), path.join(raiz, '_library.anterior.json'));
  await fsp.rm(path.join(raiz, '.medusa'), { recursive: true });
  return { base, raiz, dados: structuredClone(b.dados) };
}
const quando = (p, s) => fsp.utimes(p, s, s);

test('mudança normal: tudo vai para .medusa e a pasta mostra só as três pastas', async (t) => {
  const { raiz, dados, base } = await antiga(t);
  await fsp.writeFile(path.join(raiz, '_library.estragado-123.json'), '{');
  const b = await new Biblioteca({ raiz }).abrir();
  assert.deepEqual(b.dados, dados);
  assert.deepEqual(await ver(raiz), ['.medusa', 'Albuns', 'Generos', 'Playlists']);
  assert.deepEqual(await ver(path.join(raiz, '.medusa')), ['library.anterior.json', 'library.estragado-123.json', 'library.json', 'tmp']);
  await b.adicionarArquivo(await tom(path.join(base, 'n.mp3'), {}, { capa: false }), { titulo: 'N', artista: 'A', genero: 'G', playlists: ['P'] });
  const todos = await fsp.readdir(raiz, { recursive: true });
  assert.ok(!todos.some((x) => /\.(tmp|parcial)$/.test(x)), 'nenhum temporário sobrando');
  assert.deepEqual(await ver(path.join(raiz, '.medusa/tmp')), []);
  assert.equal((await b.importar()).novas, 0);
});
test('importar ignora áudio dentro de .medusa', async (t) => {
  const { raiz, base } = await antiga(t, 1);
  const b = await new Biblioteca({ raiz }).abrir();
  await fsp.copyFile(await tom(path.join(base, 'x.mp3'), {}, { capa: false }), path.join(raiz, '.medusa/x.mp3'));
  assert.equal((await b.importar()).novas, 0);
});
test('falha no meio da cópia: continua com os antigos e muda na próxima vez', async (t) => {
  const { raiz, dados } = await antiga(t);
  for (const ruim of ['open', 'readFile']) {
    const fs = { ...fsp, [ruim]: async (p, ...a) => { if (String(p).includes('.medusa/library.json')) { if (ruim === 'open') throw Object.assign(new Error('cheio'), { code: 'ENOSPC' }); const s = await fsp.readFile(p, ...a); return s.slice(0, 40); } return fsp[ruim](p, ...a); } };
    const b = await new Biblioteca({ raiz, fs }).abrir();
    assert.deepEqual(b.dados, dados);
    assert.ok((await ver(raiz)).includes('_library.json'), 'o antigo continua');
    assert.deepEqual(await ler(path.join(raiz, '_library.json')), dados);
    await b.favoritar(Object.keys(dados.musicas)[1], true);
    dados.favoritos = [...b.dados.favoritos];
    assert.deepEqual(await ler(path.join(raiz, '_library.json')), dados, 'e continua sendo gravado');
  }
  const b = await new Biblioteca({ raiz }).abrir();
  assert.deepEqual(b.dados, dados);
  assert.ok(!(await ver(raiz)).includes('_library.json'));
});
test('interrompida depois de copiar: os dois iguais, e os antigos saem', async (t) => {
  const { raiz, dados } = await antiga(t);
  await fsp.mkdir(path.join(raiz, '.medusa'));
  await fsp.copyFile(path.join(raiz, '_library.json'), path.join(raiz, '.medusa/library.json'));
  const b = await new Biblioteca({ raiz }).abrir();
  assert.deepEqual(b.dados, dados);
  assert.deepEqual(await ver(raiz), ['.medusa', 'Albuns', 'Generos', 'Playlists']);
  assert.ok(!(await ver(path.join(raiz, '.medusa'))).some((x) => x.includes('outra')));
});
test('interrompida com a cópia pela metade: valem os antigos', async (t) => {
  const { raiz, dados } = await antiga(t);
  await fsp.mkdir(path.join(raiz, '.medusa'));
  await fsp.writeFile(path.join(raiz, '.medusa/library.json'), JSON.stringify(dados).slice(0, 200));
  assert.deepEqual((await new Biblioteca({ raiz }).abrir()).dados, dados);
});
for (const [nome, novoMaisNovo] of [['o novo é mais novo', true], ['o antigo é mais novo', false]]) {
  test(`os dois lugares diferentes, ${nome}: vale o mais novo e nada se perde`, async (t) => {
    const { raiz, base } = await antiga(t);
    const v = path.join(raiz, '_library.json'), n = path.join(raiz, '.medusa/library.json'), a = await ler(v), b = structuredClone(a);
    // Cada lado tem uma música e uma playlist que o outro não tem; o nome da playlist em comum mudou.
    const ids = Object.keys(a.musicas);
    delete a.musicas[ids[1]]; delete b.musicas[ids[2]];
    for (const [d, x, k] of [[a, ids[1], 'soA'], [b, ids[2], 'soB']]) { for (const tipo of ['albuns', 'playlists']) for (const e of Object.values(d[tipo])) e.musicas = e.musicas.filter((y) => y !== x); d.playlists[k] = { id: k, nome: k, pasta: `Playlists/${k}`, musicas: [ids[0]], atalhos: [], criada: 1 }; }
    await fsp.mkdir(path.join(raiz, '.medusa'));
    await fsp.writeFile(v, JSON.stringify(a)); await fsp.writeFile(n, JSON.stringify(b));
    await quando(novoMaisNovo ? v : n, 1000); await quando(novoMaisNovo ? n : v, 2000);
    assert.deepEqual(Object.keys((await indiceDe(raiz)).playlists).includes(novoMaisNovo ? 'soB' : 'soA'), true);
    const r = await new Biblioteca({ raiz }).abrir();
    assert.deepEqual(Object.keys(r.dados.musicas).sort(), [...ids].sort());
    assert.ok(r.dados.playlists.soA && r.dados.playlists.soB);
    assert.equal(Object.values(r.dados.playlists).find((p) => p.nome === 'P').musicas.length, 3);
    assert.equal((await ver(path.join(raiz, 'Playlists/P'))).length, 4);
    assert.ok((await ver(path.join(raiz, '.medusa'))).some((x) => x.startsWith('library.outra-')), 'o outro índice fica guardado');
    assert.ok(!(await ver(raiz)).includes('_library.json'));
    void base;
  });
}
test('nome .medusa ocupado por um atalho: não entra nele e continua à vista', async (t) => {
  const { raiz, base, dados } = await antiga(t);
  await fsp.mkdir(path.join(base, 'fora'));
  await fsp.symlink(path.join(base, 'fora'), path.join(raiz, '.medusa'));
  assert.deepEqual((await new Biblioteca({ raiz }).abrir()).dados, dados);
  assert.deepEqual(await ver(path.join(base, 'fora')), []);
  assert.ok((await ver(raiz)).includes('_library.json'));
});
