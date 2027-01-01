import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { parseFile } from 'music-metadata';
import { audio, tom, audiosReais, pastaTemp } from './apoio.js';

const som = async (p) => (await audio.ffmpeg(['-v', 'error', '-i', p, '-map', '0:a:0', '-c', 'copy', '-f', 'streamhash', '-hash', 'md5', '-'])).saida.trim();
const gravar = (b, op = {}) => b.gravarPendentes({ audio, ...op });
const etiquetas = async (b, id) => (await parseFile(b.abs(b.dados.musicas[id].caminho))).common;
const existe = (p) => fsp.access(p).then(() => true, () => false);
async function nova(t, op = {}) {
  const base = await pastaTemp(t), raiz = path.join(base, 'bib'), lixo = path.join(base, 'lixo');
  await fsp.mkdir(raiz); await fsp.mkdir(lixo);
  let n = 0;
  const b = await new Biblioteca({ raiz, lixeira: (p) => fsp.rename(p, path.join(lixo, `${n++}`)), ...op }).abrir();
  const por = async (titulo, artistas, x = {}, ext = 'mp3', freq = 300 + n++) => {
    const f = await tom(path.join(base, `o${freq}.${ext}`), { titulo, artista: artistas.join(', '), artistas, album: x.album, genero: x.genero ?? 'Funk' }, { freq });
    return b.adicionarArquivo(f, { titulo, genero: 'Funk', duracao: 100 + n++ * 20, ...b.artistasCertos({ artistas, marcados: true }), ...x });
  };
  return { b, raiz, base, por, reabrir: () => new Biblioteca({ raiz, lixeira: async () => {} }).abrir(),
    // Uma cópia: abrir a mesma pasta duas vezes não acontece no app.
    copiar: async () => { const c = path.join(base, 'copia'); await fsp.cp(raiz, c, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true }); return new Biblioteca({ raiz: c, lixeira: async () => {} }).abrir(); } };
}

for (const ext of ['mp3', 'm4a', 'flac', 'ogg']) test(`${ext}: muda tudo, o som é o mesmo, a música é a mesma, e Desfazer devolve tudo`, async (t) => {
  const { b, raiz, por, copiar } = await nova(t);
  let m;
  if (ext === 'mp3' || ext === 'm4a') m = await por('Antiga', ['MC Aurora'], { album: 'Disco A', playlists: ['Festa'], ano: '2001' }, ext);
  else { const f = await tom(path.join(raiz, `x.${ext}`), { titulo: 'Antiga', artista: 'MC Aurora', album: 'Disco A', genero: 'Funk' }); await b.importar(); m = Object.values(b.dados.musicas)[0]; await b.criar('playlists', 'Festa').then((p) => b.juntar('playlists', p.id, [m.id])); assert.ok(f); }
  await b.favoritar(m.id, true); await b.tocou(m.id);
  const hash = await som(b.abs(m.caminho)), antes = structuredClone(b.dados), bytes = await fsp.readFile(b.abs(m.caminho)), capa = await fsp.readFile(await audio.capaQuadrada(await (async () => { const p = path.join(raiz, '..', 'c.png'); await audio.ffmpeg(['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=300x300:d=1', '-frames:v', '1', p]); return p; })(), path.join(raiz, '..', 'c.jpg')));
  const r = await b.modificar([m.id], { titulo: 'Nova: canção / 🎈', artistas: ['MC Brisa', 'MC Aurora'], genero: 'Rap Rock', album: { nome: 'Disco B' }, playlists: { por: [{ nome: 'Treino' }], tirar: [Object.keys(b.dados.playlists)[0]] }, faixa: 7, ano: '1999', capa });
  await gravar(b);
  const n = b.dados.musicas[m.id], c = await etiquetas(b, m.id);
  assert.equal(n.caminho, `Generos/Rap Rock/MC Brisa - Nova canção 🎈.${ext}`);
  assert.deepEqual(await audiosReais(raiz), [n.caminho]);
  assert.equal(await som(b.abs(n.caminho)), hash);
  assert.equal(c.title, 'Nova: canção / 🎈'); assert.equal(c.artist, 'MC Brisa, MC Aurora'); assert.equal(c.album, 'Disco B'); assert.equal((c.genre ?? c.genres)[0], 'Rap Rock'); assert.equal(String(c.year), '1999'); assert.equal(c.track?.no ?? c.trackNumber, 7);
  assert.deepEqual(Buffer.from(c.picture[0].data), capa);
  assert.deepEqual([n.ouvidas, b.dados.favoritos], [1, [m.id]]);
  assert.deepEqual(Object.values(b.dados.playlists).map((p) => [p.nome, p.musicas.length]).sort(), [['Festa', 0], ['Treino', 1]]);
  const i = b.indice();
  assert.ok(i.por.get('mc brisa').musicas.includes(m.id) && i.por.get('mc aurora').musicas.includes(m.id));
  // Reabrir e atualizar a biblioteca: nada volta ao nome antigo e nada aparece duas vezes.
  const b2 = await copiar();
  assert.deepEqual((await b2.importar()).novas, 0);
  assert.equal(b2.dados.musicas[m.id].titulo, 'Nova: canção / 🎈'); assert.equal(Object.keys(b2.dados.musicas).length, 1);

  await b.desfazer(r.volta);
  await gravar(b);
  const v = b.dados.musicas[m.id];
  assert.equal(v.caminho, antes.musicas[m.id].caminho);
  for (const k of ['titulo', 'artista', 'artistas', 'genero', 'album', 'faixa', 'ano', 'capa', 'modificada', 'capaFoto']) assert.deepEqual(v[k], antes.musicas[m.id][k], k);
  assert.deepEqual(Object.values(b.dados.playlists).map((p) => [p.nome, p.musicas.length]), [['Festa', 1]]);
  assert.deepEqual(Object.values(b.dados.albuns).map((a) => a.nome), antes.albuns ? Object.values(antes.albuns).map((a) => a.nome) : []);
  assert.equal(await som(b.abs(v.caminho)), hash);
  if (ext === 'mp3') assert.deepEqual(await fsp.readFile(b.abs(v.caminho)), bytes, 'o arquivo volta idêntico');
  assert.deepEqual(await fsp.readdir(b.abs('.medusa/voltas')), []);
});

test('cada campo sozinho: só ele muda', async (t) => {
  const { b, por } = await nova(t), m = await por('Canção', ['MC Aurora'], { album: 'Disco A' }), outro = b.dados.musicas[m.id];
  const caminho = m.caminho;
  await b.modificar([m.id], { ano: '2005' }); assert.equal(outro.caminho, caminho); assert.equal(outro.ano, '2005'); assert.equal(outro.titulo, 'Canção');
  await b.modificar([m.id], { faixa: 3 }); assert.equal(outro.faixa, 3); assert.equal(outro.caminho, caminho);
  await b.modificar([m.id], { artistas: ['MC Aurora', 'MC Brisa'] }); assert.equal(outro.caminho, caminho, 'o principal é o mesmo: o arquivo não muda de nome');
  await b.modificar([m.id], { genero: 'Trap' }); assert.equal(outro.caminho, 'Generos/Trap/MC Aurora - Canção.mp3');
  await b.modificar([m.id], { titulo: 'Outra' }); assert.equal(outro.caminho, 'Generos/Trap/MC Aurora - Outra.mp3');
  await b.modificar([m.id], { artistas: ['MC Brisa', 'MC Aurora'] }); assert.equal(outro.caminho, 'Generos/Trap/MC Brisa - Outra.mp3');
  await b.modificar([m.id], { album: null }); assert.equal(outro.album, '');
  await gravar(b);
  const c = await etiquetas(b, m.id);
  assert.deepEqual([c.title, c.artist, c.year, c.album], ['Outra', 'MC Brisa, MC Aurora', 2005, undefined]);
});

test('nomes difíceis: barra, emoji, comprido, só maiúsculas, e o nome de outro arquivo vira (2)', async (t) => {
  const { b, raiz, por } = await nova(t), a = await por('Alfa', ['MC Aurora']), z = await por('Beta', ['MC Aurora']), M = b.dados.musicas;
  await b.modificar([z.id], { titulo: 'Alfa' });
  assert.equal(M[z.id].caminho, 'Generos/Funk/MC Aurora - Alfa (2).mp3');
  await b.modificar([a.id], { titulo: 'ALFA' });
  assert.equal(M[a.id].caminho, 'Generos/Funk/MC Aurora - ALFA.mp3');
  await b.modificar([a.id], { titulo: '🎈'.repeat(120) });
  assert.ok(Buffer.byteLength(path.basename(M[a.id].caminho)) < 255);
  await assert.rejects(b.modificar([a.id], { titulo: ' \n ' }), { codigo: 'nome-vazio' });
  assert.equal((await audiosReais(raiz)).length, 2);
});

test('várias de uma vez: acrescentar artista, trocar gênero; o que não mexi fica como está em cada uma', async (t) => {
  const { b, raiz, por } = await nova(t), a = await por('Alfa', ['MC Aurora'], { ano: '2001' }), z = await por('Beta', ['MC Brisa'], { ano: '2002' }, 'm4a'), M = b.dados.musicas;
  const r = await b.modificar([a.id, z.id], { titulo: 'não vale', faixa: 9, artistas: ['MC Cometa'], acrescentar: true, genero: 'Trap' });
  assert.deepEqual([M[a.id].titulo, M[z.id].titulo, M[a.id].ano, M[z.id].ano, M[a.id].faixa], ['Alfa', 'Beta', '2001', '2002', 0]);
  assert.deepEqual([M[a.id].artista, M[z.id].artista], ['MC Aurora, MC Cometa', 'MC Brisa, MC Cometa']);
  assert.deepEqual(r.vazias, [{ pasta: 'Generos/Funk', nome: 'Funk' }]);
  await b.tirarPastaVazia('Generos/Funk');
  assert.equal(await existe(path.join(raiz, 'Generos/Funk')), false);
  await b.tirarPastaVazia('Generos/Trap'); assert.ok(await existe(path.join(raiz, 'Generos/Trap')), 'pasta com música nunca sai');
  await assert.rejects(b.tirarPastaVazia('Generos/../Albuns'), { codigo: 'pedido-invalido' });
  await b.desfazer(r.volta);
  assert.deepEqual(await audiosReais(raiz), ['Generos/Funk/MC Aurora - Alfa.mp3', 'Generos/Funk/MC Brisa - Beta.m4a']);
});

test('acrescentar não dá página a quem o app só achou, e 11 artistas não cabem', async (t) => {
  const { b, por } = await nova(t), m = await por('Alfa', ['MC Aurora']), x = b.dados.musicas[m.id];
  delete x.marcados; delete x.meu; x.artistas = ['MC Aurora', 'MC Convidado']; x.artista = 'MC Aurora, MC Convidado';
  await b.modificar([m.id], { artistas: ['MC Brisa'], acrescentar: true });
  const i = b.indice();
  assert.deepEqual([...i.por.keys()].sort(), ['mc aurora', 'mc brisa']);
  assert.deepEqual(i.todos.get('mc convidado').participa, [m.id]);
  await assert.rejects(b.modificar([m.id], { artistas: Array.from({ length: 9 }, (_, n) => `MC N${n}`), acrescentar: true }), { codigo: 'muitos-artistas' });
});

test('seis e dez MCs: um arquivo só, na página de todos, uma vez no álbum e na playlist; tirar e apagar', async (t) => {
  for (const n of [4, 5, 6, 10]) {
    const { b, raiz, por } = await nova(t), nomes = Array.from({ length: n }, (_, k) => `MC Número ${k + 1}`), m = await por('Cypher', nomes, { album: 'Juntos', playlists: ['Festa'] });
    assert.deepEqual(await audiosReais(raiz), ['Generos/Funk/MC Número 1 - Cypher.mp3']);
    let i = b.indice();
    for (const x of nomes) assert.deepEqual(i.por.get(x.toLowerCase().replace('ú', 'u')).musicas, [m.id]);
    const [al] = Object.values(b.dados.albuns), [pl] = Object.values(b.dados.playlists);
    assert.deepEqual([al.musicas, pl.musicas, al.artista], [[m.id], [m.id], 'MC Número 1']);
    await b.modificar([m.id], { tirar: ['MC Número 2'] });
    i = b.indice();
    assert.equal(i.por.has('mc numero 2'), false); assert.equal(i.por.size, n - 1);
    await b.modificar([m.id], { tirar: ['MC Número 1'] });
    assert.equal(b.dados.musicas[m.id].caminho, 'Generos/Funk/MC Número 3 - Cypher.mp3');
    assert.deepEqual(await audiosReais(raiz), ['Generos/Funk/MC Número 3 - Cypher.mp3']);
    await b.remover(m.id);
    assert.equal(b.indice().por.size, 0);
  }
});

test('sincronizar dois que estavam na mesma música deixa um nome só, e os outros continuam com página', async (t) => {
  const { b, por } = await nova(t), m = await por('Cypher', ['MC Aurora', 'MC Brisa', 'MC Briza Oficial', 'MC Cometa']);
  await b.sincronizar({ ids: [m.id], nome: 'MC Aurora', papeis: {} });
  assert.deepEqual(b.dados.musicas[m.id].artistas, ['MC Aurora', 'MC Brisa', 'MC Briza Oficial', 'MC Cometa']);
  await b.renomearArtista('mc briza oficial', 'MC Brisa');
  assert.deepEqual(b.dados.musicas[m.id].artistas, ['MC Aurora', 'MC Brisa', 'MC Cometa']);
  assert.deepEqual([...b.indice().por.keys()].sort(), ['mc aurora', 'mc brisa', 'mc cometa']);
  await b.sincronizar({ ids: [m.id], nome: 'MC Aurora', papeis: { 'mc brisa': 'mesmo', 'mc cometa': 'convidado' } });
  assert.deepEqual(b.dados.musicas[m.id].artistas, ['MC Aurora', 'MC Cometa']);
  assert.deepEqual([...b.indice().por.keys()], ['mc aurora']);
  await b.desfazerSincronia();
  assert.deepEqual([...b.indice().por.keys()].sort(), ['mc aurora', 'mc brisa', 'mc cometa']);
});

test('a que está tocando não é mexida por dentro até a vez dela, e desfazer antes disso não toca no arquivo', async (t) => {
  const { b, por } = await nova(t), m = await por('Alfa', ['MC Aurora']), bytes = await fsp.readFile(b.abs(m.caminho));
  const r = await b.modificar([m.id], { titulo: 'Beta' });
  await gravar(b, { tocando: () => m.id });
  assert.deepEqual(await fsp.readFile(b.abs(b.dados.musicas[m.id].caminho)), bytes);
  await b.desfazer(r.volta);
  assert.deepEqual(b.dados.gravar, {});
  assert.deepEqual(await fsp.readFile(b.abs(m.caminho)), bytes);
});

test('fechar no meio: antes e depois de mudar o arquivo de lugar, a próxima abertura termina', async (t) => {
  const { b, raiz, por, reabrir } = await nova(t), m = await por('Alfa', ['MC Aurora'], { album: 'Disco' });
  const fs = { ...fsp, rename: async (de, para) => { if (String(de).endsWith('.mp3') && String(para).includes('Beta')) throw Object.assign(new Error('luz'), { code: 'EIO' }); return fsp.rename(de, para); } };
  let ligado = true;
  b.fs = { ...fs, rename: async (...a) => { try { return await fs.rename(...a); } catch (e) { if (e.code === 'EIO') ligado = false; throw e; } } };
  b.disponivel = async () => ligado;
  await assert.rejects(b.modificar([m.id], { titulo: 'Beta', genero: 'Trap' }), { codigo: 'modificar-depois' });
  assert.deepEqual(await audiosReais(raiz), ['Generos/Funk/MC Aurora - Alfa.mp3'], 'o arquivo antigo continua inteiro');
  const b2 = await reabrir();
  assert.deepEqual(await audiosReais(raiz), ['Generos/Trap/MC Aurora - Beta.mp3']);
  assert.equal(b2.dados.musicas[m.id].caminho, 'Generos/Trap/MC Aurora - Beta.mp3');
  assert.equal(await existe(path.join(raiz, '.medusa/mudanca.json')), false);
  await gravar(b2);
  assert.equal((await etiquetas(b2, m.id)).title, 'Beta');
  const [al] = Object.values(b2.dados.albuns);
  assert.equal(await fsp.readFile(b2.abs(`${al.pasta}/${al.atalhos[0]}`)).then((x) => x.length > 0), true, 'o atalho do álbum leva ao arquivo novo');
});

test('disco desconectado, arquivo protegido ou sumido: explica e nada muda pela metade', async (t) => {
  let ligado = true;
  const { b, raiz, por } = await nova(t, { disponivel: async () => ligado }), a = await por('Alfa', ['MC Aurora']), z = await por('Beta', ['MC Aurora']), antes = JSON.stringify(b.dados), x = { titulo: 'Gama', genero: 'Trap' };
  ligado = false;
  await assert.rejects(b.modificar([a.id], x), { codigo: 'disco-fora' });
  ligado = true;
  await fsp.chmod(b.abs(z.caminho), 0o444);
  await assert.rejects(b.modificar([a.id, z.id], { genero: 'Trap' }), { codigo: 'arquivo-protegido', detalhe: 'Beta' });
  await fsp.chmod(b.abs(z.caminho), 0o644); await fsp.rm(b.abs(z.caminho));
  await assert.rejects(b.modificar([a.id, z.id], { genero: 'Trap' }), { codigo: 'arquivo-sumiu' });
  assert.equal(JSON.stringify(b.dados), antes);
  assert.deepEqual(await audiosReais(raiz), ['Generos/Funk/MC Aurora - Alfa.mp3']);
});

test('reconhece a repetida pelo nome antigo e pelo novo, e avisa de outra igual', async (t) => {
  const { b, por } = await nova(t), a = await por('Alfa', ['MC Aurora'], { duracao: 180 }), z = await por('Beta', ['MC Aurora'], { duracao: 181 });
  await b.modificar([a.id], { titulo: 'Gama', artistas: ['MC Brisa'] });
  assert.equal(b.acharIgual({ titulo: 'Alfa', artista: 'MC Aurora', duracao: 180 })?.id, a.id);
  assert.equal(b.acharIgual({ titulo: 'Gama', artista: 'MC Brisa', duracao: 180 })?.id, a.id);
  assert.equal(b.acharIgual({ menos: a.id, titulo: 'Beta', artista: 'MC Aurora', duracao: 180 })?.id, z.id);
  assert.equal(b.acharIgual({ menos: a.id, titulo: 'Gama', artista: 'MC Brisa', duracao: 180 }), null);
});

test('a letra .lrc ao lado acompanha o nome; capa: a do álbum e a original', async (t) => {
  const { b, raiz, por } = await nova(t), a = await por('Alfa', ['MC Aurora'], { album: 'Disco' }, 'mp3', 500), z = await por('Beta', ['MC Aurora'], { album: 'Disco' }, 'mp3', 600);
  await fsp.writeFile(b.abs('Generos/Funk/MC Aurora - Alfa.lrc'), '[00:01.00]oi');
  await b.modificar([a.id], { titulo: 'Gama' });
  assert.ok(await existe(path.join(raiz, 'Generos/Funk/MC Aurora - Gama.lrc')));
  const antiga = (await etiquetas(b, a.id)).picture[0].data, M = b.dados.musicas;
  await b.modificar([a.id], { capa: 'album' }); await gravar(b);
  assert.deepEqual((await etiquetas(b, a.id)).picture[0].data, (await etiquetas(b, z.id)).picture[0].data);
  await b.modificar([a.id], { capa: 'original' }); await gravar(b);
  assert.deepEqual((await etiquetas(b, a.id)).picture[0].data, antiga);
  assert.ok(M[a.id].capa);
});

test('sincronizar playlists: uma só, na ordem, sem repetir, com nome e capa; desfazer volta as três', async (t) => {
  const { b, raiz, por } = await nova(t), ids = [];
  for (const n of [1, 2, 3, 4, 5]) ids.push((await por(`T${n}`, ['MC Aurora'])).id);
  const P = [];
  for (const [n, l] of [['Festa', [0, 1, 2]], ['Treino', [2, 3]], ['Carro', [1, 4]]]) { const p = await b.criar('playlists', n); await b.juntar('playlists', p.id, l.map((x) => ids[x])); P.push(p.id); }
  const arquivos = await audiosReais(raiz), antes = Object.values(b.dados.playlists).map((p) => [p.nome, p.musicas]);
  const r = await b.juntarPlaylists({ ids: P, nome: 'Tudo', capaDe: P[1] });
  assert.deepEqual(Object.values(b.dados.playlists).map((p) => [p.id, p.nome, p.musicas]), [[P[0], 'Tudo', ids]]);
  assert.equal(b.dados.playlists[P[0]].capaDe, ids[2]);
  assert.deepEqual(await fsp.readdir(path.join(raiz, 'Playlists')), ['Tudo']);
  assert.deepEqual(await audiosReais(raiz), arquivos);
  await b.desfazer(r.volta);
  assert.deepEqual(Object.values(b.dados.playlists).map((p) => [p.nome, p.musicas]).sort(), antes.sort());
  assert.deepEqual((await fsp.readdir(path.join(raiz, 'Playlists'))).sort(), ['Carro', 'Festa', 'Treino']);
  const o = await b.criar('playlists', 'Outra');
  await assert.rejects(b.juntarPlaylists({ ids: P, nome: 'outra' }), { codigo: 'nome-ocupado' });
  await assert.rejects(b.juntarPlaylists({ ids: [o.id], nome: 'x' }), { codigo: 'nao-existe' });
});

test('o que criei ou usei por último fica anotado, também depois de reabrir', async (t) => {
  const { b, por, reabrir } = await nova(t);
  await por('Alfa', ['MC Aurora', 'MC Brisa'], { genero: 'Gênero Novo', album: 'Disco Novo', playlists: ['Lista Nova'] });
  const u = (await reabrir()).dados.usados;
  assert.deepEqual([Object.keys(u.generos), Object.keys(u.artistas), Object.keys(u.albuns).length, Object.keys(u.playlists).length], [['genero novo'], ['mc aurora', 'mc brisa'], 1, 1]);
});
