// "Estou com pressa": a pasta Geral, e organizar depois.
import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { Letras } from '../src/letras/letras.js';
import { pastaTemp, tom, audiosReais } from './apoio.js';
async function nova(t, antes) {
  const base = await pastaTemp(t), raiz = path.join(base, 'Musicas');
  await fsp.mkdir(raiz); await antes?.(raiz);
  const b = new Biblioteca({ raiz }); await b.abrir(); b.letras = new Letras(b);
  const por = async (titulo, extra = {}) => b.adicionarArquivo(await tom(path.join(base, `${Math.random()}.mp3`), { titulo, artista: 'Lia "Prado"' }), { titulo, artista: 'Lia "Prado"', ...extra });
  return { base, raiz, b, por };
}
test('pressa: vai para Geral, ignora as respostas e não cria gênero nem álbum', async (t) => {
  const { raiz, b, por } = await nova(t);
  const m = await por('Maré: Alta?', { geral: true, genero: 'MPB', album: 'Disco', playlists: ['Treino'] });
  assert.deepEqual(await audiosReais(raiz), ['Geral/Lia Prado - Maré Alta.mp3']);
  assert.deepEqual([m.titulo, m.artista, m.genero, m.album, b.dados.geral, b.naGeral(m)], ['Maré: Alta?', 'Lia "Prado"', '', '', 'Geral', true]);
  assert.deepEqual([Object.keys(b.dados.albuns).length, Object.keys(b.dados.playlists).length], [0, 0]);
  assert.deepEqual(await fsp.readdir(path.join(raiz, 'Generos')), []);
});
test('organizar move o mesmo arquivo, e mantém id, letra, favorito e playlists', async (t) => {
  const { raiz, b, por } = await nova(t);
  const m = await por('Um', { geral: true }), n = await por('Dois', { geral: true }), fica = await por('Três', { geral: true });
  const p = await b.criar('playlists', 'Dirigir');
  await b.juntar('playlists', p.id, [m.id]); await b.favoritar(m.id, true);
  await b.letras.salvar(m.id, { linhas: ['minha letra'], tempos: null, instrumental: false, origem: 'colada' });
  const { ino } = await fsp.stat(b.abs(m.caminho));
  assert.equal(await b.organizar([m.id, n.id, 'nao-existe'], { genero: 'MPB', album: 'Disco', playlists: ['Treino'] }), 2);
  assert.deepEqual((await audiosReais(raiz)).sort(), ['Generos/MPB/Lia Prado - Dois.mp3', 'Generos/MPB/Lia Prado - Um.mp3', 'Geral/Lia Prado - Três.mp3']);
  assert.equal((await fsp.stat(b.abs(b.dados.musicas[m.id].caminho))).ino, ino, 'mesmo arquivo, sem cópia');
  assert.deepEqual((await b.letras.ler(m.id)).linhas, ['minha letra']);
  assert.deepEqual([b.dados.favoritos, b.dados.playlists[p.id].musicas, b.acharPlaylist('Treino').musicas, b.acharAlbum('Disco').musicas], [[m.id], [m.id], [m.id, n.id], [m.id, n.id]]);
  assert.equal(await fsp.realpath(path.join(raiz, 'Playlists/Dirigir/Lia Prado - Um.mp3')), await fsp.realpath(b.abs(b.dados.musicas[m.id].caminho)));
  assert.ok(b.naGeral(b.dados.musicas[fica.id]));
  // Depois de reabrir e reler, continua tudo igual e nada aparece duas vezes.
  const c = new Biblioteca({ raiz }); await c.abrir(); const r = await c.importar();
  assert.deepEqual([r.novas, r.total, c.dados.musicas[m.id].genero, c.dados.geral], [0, 3, 'MPB', 'Geral']);
});
test('nome ocupado no destino vira outro nome, sem sobrescrever', async (t) => {
  const { raiz, b, por } = await nova(t);
  await fsp.mkdir(path.join(raiz, 'Generos/Rap'), { recursive: true });
  await fsp.writeFile(path.join(raiz, 'Generos/Rap/Lia Prado - Um.mp3'), 'meu');
  const m = await por('Um', { geral: true });
  await b.organizar([m.id], { genero: 'Rap' });
  assert.equal(b.dados.musicas[m.id].caminho, 'Generos/Rap/Lia Prado - Um (2).mp3');
  assert.equal(await fsp.readFile(path.join(raiz, 'Generos/Rap/Lia Prado - Um.mp3'), 'utf8'), 'meu');
});
test('uma pasta "Geral" que já era da pessoa não é misturada; vazia, é usada', async (t) => {
  let c = await nova(t, async (raiz) => { await fsp.mkdir(path.join(raiz, 'geral')); await fsp.writeFile(path.join(raiz, 'geral/minha.txt'), 'x'); });
  let m = await c.por('Um', { geral: true });
  assert.equal(m.caminho.split('/')[0], 'Geral do Medusa');
  assert.deepEqual(await fsp.readdir(path.join(c.raiz, 'geral')), ['minha.txt']);
  c = await nova(t, (raiz) => fsp.mkdir(path.join(raiz, 'Geral')));
  m = await c.por('Um', { geral: true });
  assert.equal(m.caminho.split('/')[0], 'Geral');
  // Um gênero chamado Geral continua sendo um gênero.
  const g = await c.por('Dois', { genero: 'Geral' });
  assert.deepEqual([g.caminho.split('/').slice(0, 2).join('/'), c.b.naGeral(g)], ['Generos/Geral', false]);
});
test('copiar deixa o original; disco cheio não deixa pedaço', async (t) => {
  const { base, raiz, b } = await nova(t);
  const f = await tom(path.join(base, "it's “um” – ção.mp3"), { titulo: 'X', artista: 'Y' });
  await b.adicionarArquivo(f, { titulo: 'X', artista: 'Y', geral: true }, { copiar: true });
  assert.ok((await fsp.stat(f)).size);
  const cheio = new Biblioteca({ raiz, dados: b.dados, fs: { ...fsp, copyFile: async (a, d) => { if (!/tmp|parcial/.test(d)) return fsp.copyFile(a, d); await fsp.writeFile(d, 'meio'); throw Object.assign(new Error('cheio'), { code: 'ENOSPC' }); } } });
  await assert.rejects(cheio.adicionarArquivo(f, { titulo: 'Z', artista: 'Y', geral: true }, { copiar: true }), { code: 'ENOSPC' });
  assert.deepEqual(await fsp.readdir(path.join(raiz, '.medusa/tmp')), []);
  assert.equal((await audiosReais(raiz)).length, 1);
});
