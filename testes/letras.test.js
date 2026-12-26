import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { Letras, normalizar } from '../src/letras/letras.js';
import { Lrclib, arrumar } from '../src/letras/lrclib.js';
import * as B from '../src/interface/js/letra-base.js';
import { pastaTemp, tom, audiosReais } from './apoio.js';

const LETRA = ['The harbor lights are fading slow', 'I left my worries on the shore', 'A paper boat is all I know', 'High tide, carry me home'];
async function comMusica(t) {
  const base = await pastaTemp(t), raiz = path.join(base, 'bib');
  await fsp.mkdir(raiz);
  const lixo = [], b = await new Biblioteca({ raiz, lixeira: async (p) => { lixo.push(path.basename(p)); await fsp.rm(p); } }).abrir();
  const m = await b.adicionarArquivo(await tom(path.join(base, 'a.mp3')), { titulo: 'High Tide', artista: 'Lia Prado', genero: 'Pop', duracao: 48 });
  return { base, raiz, b, m, L: new Letras(b), lixo };
}

test('LRC: tempos, refrão com vários tempos, offset e etiquetas', () => {
  const r = B.lerLetra('\ufeff[ar:Lia Prado]\r\n[length: 0:48]\r\n[offset:+500]\r\n[00:12.50][00:30.5]High tide\r\n[00:06.00]The <00:06.50>harbor\r\n[00:20]\r\n[00:24.123]Moon');
  assert.deepEqual(r.linhas, ['The harbor', 'High tide', '', 'Moon', 'High tide']);
  assert.deepEqual(r.tempos, [5.5, 12, 19.5, 23.62, 30]);
  assert.equal(r.duracao, 48);
  assert.equal(r.erros, 0);
});
test('letra sem tempo continua texto normal, com as estrofes', () => {
  const r = B.lerLetra('  Uma frase\n\n\n\nOutra <b>frase</b>\n');
  assert.deepEqual(r, { linhas: ['Uma frase', '', 'Outra <b>frase</b>'], tempos: null, duracao: 0, erros: 0 });
});
test('LRC com erro não derruba a letra', () => {
  const r = B.lerLetra('[00:01.00]Uma\n[00:99.00]Duas\n[00:0x]Três\n[00:09.00]Quatro\nCinco\n[00:12.00]Seis');
  assert.deepEqual(r.linhas, ['Uma', 'Duas', 'Três', 'Quatro', 'Cinco', 'Seis']);
  assert.deepEqual(r.tempos, [1, null, null, 9, null, 12]);
  assert.equal(r.erros, 2);
  assert.equal(B.linhaAtual(r.tempos, 10), 3);
  assert.equal(B.lerLetra('[00:01.00]só uma\n[lixo\n').tempos, null);
  for (const x of ['', null, '[', '[]', '\u0000\u0000', '[99999:99999]a', 'a'.repeat(2e6)]) assert.ok(Array.isArray(B.lerLetra(x).linhas));
});
test('a frase atual segue a posição, o atraso e a velocidade', () => {
  const t = [6, 12, null, 18];
  assert.deepEqual([0, 6, 11.9, 12, 17, 30].map((p) => B.linhaAtual(t, p)), [-1, 0, 0, 1, 1, 3]);
  assert.equal(B.linhaAtual(t, 12, { atraso: 0.5, escala: 1 }), 0);
  assert.equal(B.linhaAtual(t, 11.6, { atraso: -0.5, escala: 1 }), 1);
  assert.equal(B.linhaAtual(t, 14.9, { atraso: 0, escala: 1.25 }), 0);
});
test('reconhece versão modificada, sem confundir títulos normais', () => {
  for (const n of ['High Tide (slowed + reverb)', 'High Tide sped up', 'High Tide - Nightcore', 'High Tide [Remix]', 'High Tide (Ao Vivo)', 'High Tide - Live at Garoa', 'High Tide (slow)', 'High Tide - Reverb', 'High Tide slowed', 'High Tide (acelerada)']) assert.ok(B.versao({ titulo: n, duracao: 48 }, 48).modificada, n);
  for (const n of ['High Tide', 'Live Forever', 'Alive', 'Slowly', 'Cover Me', 'Devagar', 'Slow Signal', 'Take It Slow', 'Acelerada']) assert.ok(!B.versao({ titulo: n, duracao: 48 }, 50.9).modificada, n);
  assert.ok(B.versao({ titulo: 'High Tide', duracao: 52 }, 48).modificada);
  assert.ok(!B.versao({ titulo: 'High Tide', duracao: 48 }, 0).modificada);
  assert.equal(B.escalaPara({ titulo: 'High Tide (slowed)', duracao: 60 }, 48), 1.25);
  assert.equal(B.escalaPara({ titulo: 'High Tide (remix)', duracao: 60 }, 48), null);
  assert.equal(B.escalaPara({ titulo: 'High Tide', duracao: 200 }, 48), null);
});
test('limpa o nome só para procurar', () => {
  for (const [a, b] of [['High Tide (Official Video)', 'High Tide'], ['High Tide slowed + reverb', 'High Tide'], ['High Tide [Slowed & Reverb] (Lyrics)', 'High Tide'], ['High Tide (feat. Duo Garoa) - Remix', 'High Tide'], ['High Tide (Part 2)', 'High Tide (Part 2)'], ['Live Forever', 'Live Forever'], ['Remix', 'Remix'], ['Slow Signal', 'Slow Signal'], ['Slow Signal (slowed + reverb)', 'Slow Signal'], ['Maré Alta (Ao Vivo)', 'Maré Alta'], ['Limujii - Sweet Talks [Free To Use / Creative Commons]', 'Limujii - Sweet Talks']]) assert.equal(B.limparBusca(a), b);
});
test('descobre o idioma, ou diz que não sabe', () => {
  assert.equal(B.idiomaDe(LETRA), 'en');
  assert.equal(B.idiomaDe(['As luzes do porto se apagam devagar', 'Deixei minhas preocupações na praia', 'Maré alta, me leve para casa']), 'pt');
  assert.equal(B.idiomaDe(['Las luces del puerto se apagan despacio', 'Dejé mis preocupaciones en la orilla', 'Marea alta, llévame a casa']), 'es');
  assert.equal(B.idiomaDe(['夜の海', '星が光る']), null);
  assert.equal(B.idiomaDe(['Die Lichter im Hafen verblassen langsam', 'Ich ließ meine Sorgen am Ufer zurück']), null);
});
test('ao editar, cada frase igual leva o tempo dela, e a tradução colada encaixa', () => {
  assert.deepEqual(B.realinhar(['a', 'b', 'c'], [1, 2, 3], ['a', 'x', 'b', 'c']), [1, null, 2, 3]);
  assert.deepEqual(B.realinhar(['a', 'b'], [1, 2], ['a!', 'b']), [1, 2]);
  assert.deepEqual(B.encaixar(['a', '', 'b'], ['x', 'y']), ['x', '', 'y']);
  assert.equal(B.encaixar(['a', 'b'], ['x']), null);
});

test('guarda um arquivo por música e nunca troca o que a pessoa escreveu sem perguntar', async (t) => {
  const { b, m, L, raiz, lixo } = await comMusica(t);
  assert.equal(await L.ler(m.id), null);
  const da = { linhas: LETRA, tempos: [6, 12, 18, 24], origem: 'lrclib', duracao: 48 };
  let l = await L.salvar(m.id, da);
  assert.equal(l.idioma, 'en');
  assert.equal(l.minha, false);
  assert.deepEqual(await fsp.readdir(path.join(raiz, '.medusa/letras')), [`${m.id}.json`]);
  l = await L.porTraducao(m.id, 'pt', ['1', '2', '3', '4'], LETRA);
  assert.equal(l.traducoes.pt.linhas.length, l.linhas.length);
  // Corrige uma frase da tradução: uma nova tradução automática não mexe nela.
  l = await L.corrigir(m.id, { linhas: LETRA, tempos: l.tempos, para: 'pt', traducao: ['1', 'minha', '3', '4'] });
  assert.deepEqual(l.traducoes.pt.corrigidas, [1]);
  l = await L.porTraducao(m.id, 'pt', ['a', 'b', 'c', 'd'], LETRA);
  assert.deepEqual(l.traducoes.pt.linhas, ['a', 'minha', 'c', 'd']);
  await assert.rejects(L.salvar(m.id, da), { codigo: 'letra-sua' });
  // Uma frase nova no meio: tempos e traduções acompanham as outras.
  const nova = [LETRA[0], 'Nova', ...LETRA.slice(1)];
  l = await L.corrigir(m.id, { linhas: nova, tempos: B.realinhar(LETRA, l.tempos, nova) });
  assert.equal(l.minha, true);
  assert.deepEqual(l.tempos, [6, null, 12, 18, 24]);
  assert.deepEqual(l.traducoes.pt.linhas, ['a', '', 'minha', 'c', 'd']);
  assert.deepEqual(l.traducoes.pt.corrigidas, [2]);
  await assert.rejects(L.porTraducao(m.id, 'pt', ['a'], ['outra']), { codigo: 'letra-mudou' });
  await assert.rejects(L.salvar(m.id, da), { codigo: 'letra-sua' });
  l = await L.ajustar(m.id, { atraso: 0.5, escala: 1.25, acompanhar: true });
  assert.deepEqual((await L.ler(m.id)).ajuste, { atraso: 0.5, escala: 1.25, acompanhar: true });
  l = await L.salvar(m.id, da, { trocar: true });
  assert.deepEqual([l.linhas, l.traducoes, l.ajuste.escala], [LETRA, {}, 1]);
  await b.remover(m.id);
  assert.ok(lixo.includes(`${m.id}.json`));
});
test('duas mudanças ao mesmo tempo não se perdem, e caminho falso não passa', async (t) => {
  const { m, L } = await comMusica(t);
  await L.salvar(m.id, { linhas: LETRA, tempos: null, origem: 'colada' });
  await Promise.all([L.ajustar(m.id, { atraso: 1 }), L.porTraducao(m.id, 'pt', ['1', '2', '3', '4'], LETRA), L.porTraducao(m.id, 'es', ['5', '6', '7', '8'], LETRA)]);
  const l = await L.ler(m.id);
  assert.deepEqual([l.ajuste.atraso, Object.keys(l.traducoes).sort()], [1, ['es', 'pt']]);
  for (const x of ['../library', '..', 'nada', '']) await assert.rejects(L.ler(x), { codigo: 'nao-existe' });
});
test('biblioteca antiga sem letras abre igual, e arquivo estragado não derruba', async (t) => {
  const { raiz, b, m, L } = await comMusica(t), antes = await audiosReais(raiz);
  await fsp.rm(path.join(raiz, '.medusa/letras'), { recursive: true, force: true });
  const outra = await new Biblioteca({ raiz }).abrir();
  assert.equal(Object.keys(outra.dados.musicas).length, 1);
  assert.equal(await new Letras(outra).ler(m.id), null);
  await L.salvar(m.id, { linhas: LETRA, tempos: null, origem: 'colada' });
  await fsp.writeFile(path.join(raiz, `.medusa/letras/${m.id}.json`), '{"linhas": [1, {"a":');
  assert.equal(await L.ler(m.id), null);
  assert.equal(normalizar({ linhas: [1, null] }), null);
  assert.deepEqual(normalizar({ linhas: ['a', 'b'], tempos: [1], traducoes: { pt: { linhas: ['x'] }, xx: {} }, idioma: 'zz' }).traducoes, {});
  await b.importar();
  assert.deepEqual(await audiosReais(raiz), antes);
});

const resposta = (corpo, status = 200, h = {}) => new Response(JSON.stringify(corpo), { status, headers: h });
const RECORD = { id: 7, trackName: 'High Tide', artistName: 'Lia Prado', albumName: 'Mar', duration: 48, instrumental: false, plainLyrics: LETRA.join('\n'), syncedLyrics: LETRA.map((x, i) => `[00:${String(6 * i + 6).padStart(2, '0')}.00] ${x}`).join('\n') };
test('LRCLIB: acha pelo nome certo, limpa o nome e só envia o necessário', async () => {
  const pedidos = [];
  const l = new Lrclib({ versao: '9.9.9', espera: 0, buscar: async (u, o) => { pedidos.push([u, o]); return u.searchParams.get('track_name') === 'High Tide' ? resposta(RECORD) : resposta({}, 404); } });
  const r = await l.procurar({ titulo: 'High Tide (Official Video)', artista: 'Lia Prado', album: '', duracao: 48.3, caminho: '/home/x' });
  assert.deepEqual(r.achada.tempos, [6, 12, 18, 24]);
  assert.equal(r.achada.idioma, 'en');
  assert.equal(pedidos.length, 1);
  for (const [u, o] of pedidos) {
    assert.equal(u.origin, 'https://lrclib.net');
    assert.ok([...u.searchParams.keys()].every((k) => ['track_name', 'artist_name', 'album_name', 'duration'].includes(k)));
    assert.equal(o.headers['User-Agent'], 'MedusaPlayer/9.9.9 (https://github.com/Mendes-Cejota/medusa-player)');
  }
});
test('LRCLIB: a mesma letra em outra duração entra com o aviso; prefere a que tem tempo', async () => {
  const l = new Lrclib({ versao: '1', espera: 0, buscar: async (u) => (u.pathname.endsWith('/get') ? resposta({}, 404) : resposta([{ ...RECORD, id: 1, syncedLyrics: null, duration: 200 }, RECORD, { ...RECORD, id: 9 }, { trackName: 'vazia' }])) });
  const r = await l.procurar({ titulo: 'High Tide (slowed)', artista: 'Lia Prado', duracao: 60 });
  assert.equal(r.achada.fonte, 7);
  assert.equal(r.achada.duracao, 48);
  assert.equal(arrumar({ ...RECORD, plainLyrics: '', syncedLyrics: '', instrumental: true }).instrumental, true);
});
test('LRCLIB: sem internet, serviço cheio e resposta estranha viram avisos', async () => {
  const q = { titulo: 'a', artista: 'b', duracao: 9 }, com = (f) => new Lrclib({ versao: '1', espera: 0, buscar: f });
  await assert.rejects(com(async () => { throw new TypeError('fetch failed'); }).procurar(q), { codigo: 'letra-sem-internet' });
  const cheio = com(async () => resposta({}, 429, { 'retry-after': '120' }));
  await assert.rejects(cheio.procurar(q), { codigo: 'letra-espere' });
  let foi = 0;
  cheio.buscar = async () => { foi++; return resposta({}); };
  await assert.rejects(cheio.procurar(q), { codigo: 'letra-espere' });
  assert.equal(foi, 0);
  await assert.rejects(com(async () => new Response('<html>')).procurar(q), { codigo: 'letra-servico' });
  assert.deepEqual(await com(async (u) => (u.pathname.endsWith('/get') ? resposta({}, 404) : resposta({ x: 1 }))).procurar(q), { achada: null, opcoes: [] });
});
