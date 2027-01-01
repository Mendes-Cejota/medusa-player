// O YouTube bloqueou e a música é procurada no SoundCloud. Respostas inventadas e um yt-dlp de mentira: nada aqui fala com os sites.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { YouTube } from '../src/download/youtube.js';
import { Controle } from '../src/download/controle.js';
import { Fila } from '../src/download/fila.js';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { comparar, escolher, despir, pergunta, resultado, folga } from '../src/download/nuvem.js';
import { audio, pastaTemp, tom } from './apoio.js';
import { esperar } from './apoio-playlist.js';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const P = (titulo, artista, duracao, mais = []) => ({ titulo, artistas: [artista, ...mais], duracao }), C = (titulo, quem, duracao, extra = {}) => ({ id: '1', videoId: 'sc:a/b', url: 'https://soundcloud.com/a/b', titulo, quem, artistas: [], duracao, vistas: 10, ...extra });
const certa = (x, c) => comparar(x, c).certeza;

test('comparar: o mesmo nome, sem contar acento, maiúscula, feat., prod. e oficial', () => {
  for (const [x, c] of [
    [P('"Alto feito torre" Feat. 10.Nilo [Prod.JotaBeat]', 'Caique', 193), C('Caique - "Alto feito Torre" Feat. 10.Nilo [prod.JotaBeat]', 'Caique', 193.4)],
    [P('Trote', 'Léo Zú', 110), C('trote', 'Léo Zú', 110)], [P('Recado de K20', 'Noturno', 131), C('recado de k20 (Official Audio)', 'noturno', 131.2)],
    [P('Garoa (Nilo Remix)', 'SOl RUa', 176), C('SOl RUa - Garoa (Nilo Remix)', 'SOl RUa', 176.5)], [P('Lost On My Way', 'RUA Nelma', 277), C('LOST ON MY WAY (Explicit)', 'RUA Nelma', 276)],
    [P('Vitrine Prod Kael', 'VELUTO', 126), C('Veluto-Vitrine', 'veluto', 126)], [P('Ensaio', 'Ana Luz', 200), C('Ana Luz - Ensaio (Clipe Oficial)', 'Ana Luz Oficial', 201)]
  ]) assert.ok(certa(x, c), `${x.titulo} | ${c.titulo}`);
});
test('comparar: qualquer diferença tira a certeza', () => {
  const x = P('Rua Velha', 'Ana Luz', 200);
  for (const [c, por] of [
    [C('Ana Luz - Rua Velha', 'outra pessoa', 200), 'cópia publicada por outra pessoa'], [C('Rua Velha 2', 'Ana Luz', 200), 'outra música'], [C('Rua Velha', 'Ana Luz', 204), 'duração'], [C('Rua Velha', 'Ana Luz', 30), 'só um pedaço'],
    [C('Rua Velha', 'Ana Luz', 200, { previa: true }), 'prévia'], [C('Rua Velha', 'Beto', 200), 'outro artista'], [C('Rua Velha (prod. Zeca)', 'Ana Luz', 200), null],
    ...['Remix', 'Ao Vivo', 'Live', 'Cover', 'Sped Up', 'Slowed + Reverb', 'Karaokê', '8D', 'Instrumental', 'Acústico', 'Demo', 'DJ Leo Edit'].map((v) => [C(`Rua Velha (${v})`, 'Ana Luz', 200), v])
  ]) assert.equal(certa(x, c), por === null, por ?? c.titulo);
  assert.ok(!certa(P('Rua Velha (Ao Vivo)', 'Ana Luz', 200), C('Rua Velha', 'Ana Luz', 200)), 'pediu ao vivo e veio a de estúdio');
  assert.ok(certa(P('Rua Velha (Ao Vivo)', 'Ana Luz', 200), C('Rua Velha - Ao Vivo', 'Ana Luz', 200)));
  assert.ok(!certa(P('Rua Velha prod. Zeca', 'Ana Luz', 200), C('Rua Velha (prod. Outro)', 'Ana Luz', 200)), 'outra produção');
  assert.ok(!certa(P('Rua Velha', 'Ana Luz', 0), C('Rua Velha', 'Ana Luz', 200)), 'sem duração não há certeza');
  assert.deepEqual([folga(200), folga(600)], [3, 12]);
});
test('escolher: dúvida mostra até quatro, prévia e nada achado têm nome próprio', () => {
  const x = P('Rua Velha', 'Ana Luz', 200), d = escolher(x, Array.from({ length: 7 }, (_, n) => C(`Ana Luz - Rua Velha ${n}`, 'fã', 200)));
  assert.deepEqual([d.certeza, d.opcoes.length, d.certos.length], ['duvida', 4, 0]);
  assert.equal(escolher(x, [C('Rua Velha', 'Ana Luz', 30)]).certeza, 'previa'); assert.equal(escolher(x, [C('Outra coisa', 'Beto', 100)]).certeza, 'nao'); assert.equal(escolher(x, []).certeza, 'nao');
  assert.equal(despir('1. Você (feat. Bia) [prod. Leo]').nome, 'Você'); assert.equal(pergunta(P('Você (feat. Bia)', 'Ana Luz', 1)), 'Ana Luz Você');
  assert.equal(resultado({ id: '5', title: 'x', webpage_url: 'https://outro.com/a/b' }), null); assert.equal(resultado({ id: '5', title: 'x', webpage_url: 'https://soundcloud.com/ana/x', duration: 3 }).videoId, 'sc:ana/x');
});

const vid = (n) => `faixaAAAA${String(n).padStart(2, '0')}`, faixa = (slug, title, uploader, duration = 1, extra = {}) => ({ id: String(900 + slug.length * 7 + title.length), title, uploader, duration, webpage_url: `https://soundcloud.com/${slug}`, url: 'x', ...extra });
async function app(t, { faixas = {}, modo = 'perguntar', bloqueado = true } = {}) {
  // Fecha antes de a pasta ser apagada.
  const m = { avisos: [], modo }; t.after(() => m.fechar?.());
  const base = m.base = await pastaTemp(t), p = (n) => path.join(base, n);
  await Promise.all(['casa', 'dados'].map((n) => fsp.mkdir(p(n))));
  const som = await tom(p('som.mp3'), {}, { segundos: 1 }); await tom(p('curto.mp3'), {}, { segundos: 1 });
  // faixas: o que a busca por cada nome devolve.
  await fsp.writeFile(p('faixas.json'), JSON.stringify(faixas));
  await fsp.writeFile(p('yt-dlp'), `#!${process.execPath}
const fs = require('fs'), a = process.argv.slice(2), b = ${JSON.stringify(base)}, g = a.indexOf('--load-info-json'), j = g >= 0 && JSON.parse(fs.readFileSync(a[g + 1])), u = j ? j.webpage_url ?? 'https://www.youtube.com/watch?v=' + j.id : a.at(-1); if (a.includes('--version')) { console.log('2026.01.01'); process.exit(0); }
const o = a.indexOf('-o'), F = JSON.parse(fs.readFileSync(b + '/faixas.json')), tipo = u.startsWith('scsearch') ? 'procura' : o >= 0 ? 'baixar' : 'busca';
fs.appendFileSync(b + '/log', tipo + ' ' + u + '\\n'); const cai = (s) => { console.error(s); process.exit(1); };
if (fs.existsSync(b + '/espere') && /^scsearch|soundcloud/.test(u)) cai('ERROR: [soundcloud:search] HTTP Error 429: Too Many Requests');
if (tipo === 'procura') { const q = u.split(':').slice(1).join(':'); for (const x of F[q] ?? []) console.log(JSON.stringify(x)); process.exit(0); }
if (/youtube/.test(u) || !/soundcloud/.test(u)) { if (fs.existsSync(b + '/preso')) cai('ERROR: [youtube] x: Sign in to confirm you’re not a bot.'); if (tipo === 'busca') { const id = u.split('v=')[1]; console.log(JSON.stringify({ id, title: 'Ana Luz - Faixa ' + Number(id.slice(-2)), channel: 'Ana Luz', duration: 1, extractor_key: 'Youtube', formats: [] })); process.exit(0); } fs.copyFileSync(${JSON.stringify(som)}, a[o + 1].replace('%(ext)s', 'mp3')); process.exit(0); }
const f = Object.values(F).flat().find((x) => x.webpage_url === u); if (!f) cai('ERROR: [soundcloud] x: HTTP Error 404: Not Found');
if (tipo === 'busca') { console.log(JSON.stringify({ ...f, duration: f.real ?? f.duration, extractor_key: 'Soundcloud', genre: 'Gênero de lá', album: 'Álbum de lá', formats: [{ format_id: f.so30 ? 'hls_preview' : 'hls', acodec: 'mp3' }] })); process.exit(0); }
fs.copyFileSync(${JSON.stringify(som)}, a[o + 1].replace('%(ext)s', 'mp3'));
`, { mode: 0o755 });
  m.preso = (sim) => (sim ? fsp.writeFile(p('preso'), '') : fsp.rm(p('preso'), { force: true }));
  m.log = () => (fs.existsSync(p('log')) ? fs.readFileSync(p('log'), 'utf8').trim().split('\n') : []);
  m.abrir = async () => {
    m.controle = new Controle({ pasta: p('dados'), folga: [0, 1], ocupado: () => m.fila?.temYouTube() ?? false });
    m.youtube = new YouTube({ controle: m.controle, embutido: p('yt-dlp'), pastaModulo: p('dados/modulo'), temporaria: p('dados/tmp'), audio, node: process.execPath, espera: 1 });
    m.capas = []; m.youtube.capa = async (i) => { m.capas.push(i.capas); return null; };
    const baixar = m.youtube.baixar.bind(m.youtube); m.baixadas = []; m.youtube.baixar = (x) => { m.baixadas.push(x); return baixar({ ...x, capa: null }); };
    m.bib = new Biblioteca({ raiz: p('casa'), disponivel: async () => true, lixeira: (x) => fsp.rm(x) }); await m.bib.abrir();
    m.letras = []; m.bib.letras = { salvar: async (id, l) => { m.letras.push([id, l]); } };
    m.fila = new Fila({ pasta: p('dados'), youtube: m.youtube, controle: m.controle, seBloquear: () => m.modo, mb: { familia: async () => null }, bib: () => m.bib, idBib: () => 'b1', disponivel: () => true, formato: () => 'mp3', idioma: () => 'pt-BR', avisar: (x) => m.avisos.push(structuredClone(x)), intervalo: 1, unidade: 1, pausa: [1, 2], pausaLonga: [2, 3] });
  };
  m.fechar = async () => { m.controle.parar(); await m.fila.encerrar(); };
  await m.abrir();
  if (bloqueado) { await m.preso(true); m.controle.bloqueou(); }
  m.item = (id, i = 0) => m.fila.achar(id).itens[i]; m.sc = (id, i = 0) => m.fila.ver().lotes.find((l) => l.id === id)?.itens[i].sc;
  m.todas = () => Object.values(m.bib.dados.musicas);
  return m;
}
const lista = (m, n, extra = {}) => m.fila.juntar({ cabeca: { titulo: 'Festa', site: 'youtube', album: false }, itens: Array.from({ length: n }, (_, i) => ({ i, videoId: vid(i), url: `https://www.youtube.com/watch?v=${vid(i)}`, titulo: `Faixa ${i}`, artista: 'Ana Luz', duracao: 1, estado: 'fila' })), modo: 'geral', genero: '', playlist: { nome: 'Festa' }, letras: true, ...extra });
const semYouTube = (m) => m.log().every((l) => !/youtube/.test(l));

test('uma música: certeza baixa do SoundCloud e mantém tudo o que a pessoa escolheu', async (t) => {
  const m = await app(t, { faixas: { 'Ana Luz Rua Velha': [faixa('fa/copia', 'Ana Luz - Rua Velha', 'fã'), faixa('analuz/rua-velha', 'Rua Velha', 'Ana Luz')] } });
  const letra = { linhas: ['oi'], tempos: null }, id = await m.fila.juntarUma({ url: `https://www.youtube.com/watch?v=${vid(1)}`, videoId: vid(1), titulo: 'Rua Velha', artista: 'Ana Luz', duracao: 1, pedido: { capa: Buffer.from('capa'), meta: { titulo: 'Rua Velha', artista: 'Ana Luz', artistas: ['Ana Luz'], genero: 'Brega', album: 'Meu álbum' }, playlists: ['Domingo'], deNovo: false, letra, procurarLetra: false, foto: null, procurarFoto: false } });
  await dormir(30); assert.deepEqual([m.log().length, m.fila.ver().lotes[0].procuraveis, m.fila.ocupada()], [0, 1, false], 'só procura quando a pessoa pede');
  assert.equal(m.fila.procurarNuvem(id), 1); await esperar(() => m.avisos.some((a) => a.fim === id));
  const [x] = m.todas(); assert.deepEqual([m.todas().length, x.titulo, x.genero, x.album, x.videoId, x.noLugarDe, x.publicou], [1, 'Rua Velha', 'Brega', 'Meu álbum', 'sc:analuz/rua-velha', vid(1), 'Ana Luz']);
  assert.equal(Object.values(m.bib.dados.playlists)[0].nome, 'Domingo'); assert.equal(m.letras[0][1], letra); assert.match(m.baixadas[0].capa, /fotos/, 'a capa que a pessoa viu'); assert.ok(semYouTube(m)); assert.ok(m.controle.bloqueado());
  assert.equal(m.bib.procurarRepetida({ videoId: vid(1), titulo: 'x', artista: 'y' })?.id, x.id, 'o link do YouTube já é desta música');
});
test('dúvida nunca baixa sozinha: a pessoa escolhe, e só entre as mostradas', async (t) => {
  const m = await app(t, { modo: 'sozinho', faixas: { 'Ana Luz Faixa 0': [faixa('fa/um', 'Ana Luz - Faixa 0', 'fã'), faixa('fa/dois', 'Ana Luz - Faixa 0 (Ao Vivo)', 'fã 2')] } });
  const id = await lista(m, 1); await esperar(() => m.sc(id) === 'duvida'); await dormir(40);
  assert.equal(m.todas().length, 0); assert.equal(m.fila.ver().lotes[0].duvidas, 1); assert.ok(m.log().every((l) => l.startsWith('procura')));
  assert.equal(m.fila.usarDaNuvem(id, 0, 'sc:fa/outra'), false); const o = m.fila.opcoesDaNuvem(id, 0).opcoes; assert.equal(o[0].videoId, 'sc:fa/um');
  await m.fechar(); await m.abrir(); assert.equal(m.fila.opcoesDaNuvem(id, 0).opcoes.length, 2, 'as opções continuam depois de fechar');
  assert.equal(m.fila.usarDaNuvem(id, 0, 'sc:fa/um'), true); await esperar(() => m.todas().length === 1); assert.equal(m.todas()[0].publicou, 'fã');
});
test('playlist: cada uma tem o seu resultado, a ordem fica, e o que não foi achado espera o YouTube', async (t) => {
  const m = await app(t, { faixas: { 'Ana Luz Faixa 0': [faixa('analuz/f0', 'Faixa 0', 'Ana Luz')], 'Ana Luz Faixa 1': [], 'Ana Luz Faixa 2': [faixa('fa/f2', 'Ana Luz - Faixa 2', 'fã')], 'Ana Luz Faixa 3': [faixa('analuz/f3', 'Faixa 3', 'Ana Luz')] } });
  const id = await lista(m, 4, { modo: 'um', genero: 'Forró' }); m.fila.procurarNuvem(id); await esperar(() => m.todas().length === 2 && m.sc(id, 2) === 'duvida' && m.sc(id, 1) === 'nao');
  await dormir(30); assert.ok(semYouTube(m)); assert.deepEqual(m.todas().map((x) => x.genero), ['Forró', 'Forró'], 'o gênero de lá não troca o escolhido'); assert.ok(m.todas().every((x) => !x.album));
  assert.equal(m.log().filter((l) => l.startsWith('procura')).length, 4);
  await m.preso(false); m.controle.d.ate = 1; m.controle._marcar(); m.fila.andar(); await esperar(() => m.avisos.some((a) => a.fim === id));
  const pl = Object.values(m.bib.dados.playlists)[0]; assert.deepEqual(pl.musicas.map((i) => m.bib.dados.musicas[i].titulo), ['Faixa 0', 'Faixa 1', 'Faixa 2', 'Faixa 3']); assert.equal(m.todas().length, 4);
  assert.deepEqual(pl.musicas.map((i) => m.bib.dados.musicas[i].videoId), ['sc:analuz/f0', vid(1), vid(2), 'sc:analuz/f3']);
});
test('veio cortada ou só a prévia: descarta, some das opções e volta a esperar', async (t) => {
  for (const extra of [{ real: 200 }, { so30: true }]) {
    const m = await app(t, { faixas: { 'Ana Luz Faixa 0': [faixa('analuz/f0', 'Faixa 0', 'Ana Luz', 1, extra)] } }), id = await lista(m, 1);
    m.fila.procurarNuvem(id); await esperar(() => m.sc(id) === 'nao'); await dormir(30);
    assert.deepEqual([m.todas().length, m.item(id).estado, m.item(id).outra], [0, 'fila', null]); assert.deepEqual(m.fila.opcoesDaNuvem(id, 0).opcoes, []);
    const n = m.log().length; m.fila.procurarNuvem(id); await esperar(() => m.sc(id) === 'nao' && m.log().length > n); await dormir(20); assert.equal(m.log().length, n + 1, 'a que não serviu não é tentada outra vez');
  }
});
test('"Só esperar" e "Perguntar" não procuram; "sozinho" procura assim que é ligado', async (t) => {
  const m = await app(t, { modo: 'esperar', faixas: { 'Ana Luz Faixa 0': [faixa('analuz/f0', 'Faixa 0', 'Ana Luz')] } }), id = await lista(m, 1);
  await dormir(30); m.modo = 'perguntar'; m.fila.mudouSeBloquear(); await dormir(30); assert.equal(m.log().length, 0);
  m.modo = 'sozinho'; m.fila.mudouSeBloquear(); await esperar(() => m.avisos.some((a) => a.fim === id)); assert.equal(m.todas().length, 1);
});
test('o SoundCloud pediu para esperar: para, espera e continua de onde estava', async (t) => {
  const m = await app(t, { faixas: { 'Ana Luz Faixa 0': [faixa('analuz/f0', 'Faixa 0', 'Ana Luz')] } }), id = await lista(m, 1); await fsp.writeFile(path.join(m.base, 'espere'), '');
  m.fila.procurarNuvem(id); await esperar(() => m.avisos.some((a) => a.espera?.motivo === 'site')); assert.equal(m.item(id).estado, 'fila'); assert.ok(['procurar', 'procurando'].includes(m.sc(id)));
  await fsp.rm(path.join(m.base, 'espere')); await esperar(() => m.avisos.some((x) => x.fim === id)); assert.equal(m.todas().length, 1);
});
test('o link bloqueado antes do nome: a pessoa escreve, e sem duração é sempre dúvida', async (t) => {
  const m = await app(t, { faixas: { 'Ana Luz Rua Velha': [faixa('analuz/rua', 'Rua Velha', 'Ana Luz')] } }), id = await m.fila.juntarUma({ url: `https://www.youtube.com/watch?v=${vid(3)}`, videoId: vid(3) });
  assert.equal(m.fila.procurarNuvem(id), 0, 'sem nome não há o que procurar'); m.fila.procurarNuvem(id, { titulo: 'Rua Velha', artista: 'Ana Luz' });
  await esperar(() => m.sc(id) === 'duvida'); await dormir(30); assert.equal(m.todas().length, 0);
  m.fila.usarDaNuvem(id, 0, 'sc:analuz/rua'); await esperar(() => m.todas().length === 1); assert.deepEqual([m.todas()[0].titulo, m.todas()[0].artista, m.todas()[0].noLugarDe], ['Rua Velha', 'Ana Luz', vid(3)]);
});
test('a mesma música não entra duas vezes', async (t) => {
  const m = await app(t, { faixas: { 'Ana Luz Faixa 0': [faixa('analuz/f0', 'Faixa 0', 'Ana Luz')] } }), a = await lista(m, 1), b = await lista(m, 1, { playlist: { nome: 'Outra' } });
  m.fila.procurarNuvem(a); m.fila.procurarNuvem(b); await esperar(() => [a, b].every((id) => m.avisos.some((x) => x.fim === id)));
  assert.equal(m.todas().length, 1); assert.deepEqual(Object.values(m.bib.dados.playlists).map((p) => p.musicas.length), [1, 1]);
});
test('a frase do robô não aparece em nenhum idioma', () => {
  for (const i of ['pt-BR', 'en', 'es']) assert.doesNotMatch(fs.readFileSync(new URL(`../src/interface/idiomas/${i}.json`, import.meta.url), 'utf8'), /rob[oôó]t?s?\b|not a bot/i);
});
