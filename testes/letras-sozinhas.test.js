// A letra achada sozinha: nomes, notas, legenda, descrição, escuta e a ordem dos caminhos.
import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { limparTitulo, candidatos, parecido, artistaBate, escolher, nota, confiavel } from '../src/letras/nomes-letra.js';
import { Lrclib } from '../src/letras/lrclib.js';
import { escolherLegendas, lerLegenda, frases, deLegendas, letraNaDescricao } from '../src/letras/video-letra.js';
import { limparEscuta, montarLetra, inventada, arrumarCaixa, repartir } from '../src/letras/limpar-escuta.js';
import { Escuta, verMaquina } from '../src/letras/escuta.js';
import { Procura } from '../src/letras/procura.js';
import { Letras, temMinha } from '../src/letras/letras.js';
import { Biblioteca } from '../src/principal/biblioteca.js';

const LETRA = ['The harbor lights are fading slow', 'I left my worries on the shore', 'A paper boat is all I know', 'And still the water asks for more'];
const OUTRA = ['Meu coração não sabe esperar', 'Você partiu sem avisar', 'A casa inteira quer saber', 'Quando é que você vai voltar'];
const rec = (o = {}) => ({ id: 1, trackName: 'High Tide', artistName: 'Lia Prado', albumName: '', duration: 180, instrumental: false, plainLyrics: (o.linhas ?? LETRA).join('\n'), syncedLyrics: o.semTempo ? null : (o.linhas ?? LETRA).map((x, i) => `[00:${10 + i * 5}.00] ${x}`).join('\n'), ...o });
const json = (x, s = 200) => new Response(JSON.stringify(x), { status: s });
const banco = (lista, pedidos = []) => new Lrclib({ versao: '1', espera: 0, buscar: async (u) => { pedidos.push(u); return u.pathname.endsWith('/get') ? json({}, 404) : json(lista); } });

test('títulos difíceis: sai o enfeite, fica o que muda a letra', () => {
  for (const [a, b] of [
    ['High Tide (Official Video)', 'High Tide'], ['High Tide [Clipe Oficial] HD 4K', 'High Tide'], ['High Tide (Lyric Video)', 'High Tide'], ['High Tide - Remastered 2011', 'High Tide'], ['High Tide (2011 Remaster)', 'High Tide'], ['High Tide prod. Fulano', 'High Tide'], ['High Tide feat. Duo Garoa', 'High Tide'], ['High Tide (feat. Duo Garoa) [Official Music Video]', 'High Tide'],
    ['Evidências (Ao Vivo)', 'Evidências (Ao Vivo)'], ['Faded (Remix)', 'Faded (Remix)'], ['Faísca (Acústico) [HD]', 'Faísca (Acústico)'], ['Live Forever', 'Live Forever'], ['Video Killed the Radio Star', 'Video Killed the Radio Star'], ['Official Girl', 'Official Girl'], ['(Official Video)', 'Official Video'], ['Oceano | Clipe Oficial', 'Oceano'], ['', '']
  ]) assert.equal(limparTitulo(a), b, a);
});
test('"Artista - Música" vale nos dois sentidos', () => {
  const c = candidatos({ titulo: 'Lia Prado - High Tide (Clipe Oficial)', artista: 'Canal Qualquer' }).map((x) => `${x.titulo}/${x.artista}`);
  assert.ok(c.includes('High Tide/Lia Prado') && c.includes('Lia Prado/High Tide'));
  assert.deepEqual(candidatos({ titulo: 'High Tide - Lia Prado', artista: 'Lia Prado' })[0], { titulo: 'High Tide', artista: 'Lia Prado', certeza: 3 });
  assert.equal(candidatos({ titulo: 'Canção (Ao Vivo)', artista: 'Lia & Duo Garoa' }).some((x) => x.titulo === 'Canção' && x.artista === 'Lia'), true);
});
test('semelhança ignora acento e pontuação, e não confunde nomes', () => {
  assert.equal(parecido('Evidências', 'EVIDENCIAS!'), 1);
  assert.ok(parecido('High Tide', 'High Time') < 0.86);
  assert.equal(artistaBate('Chitãozinho & Xororó', 'chitaozinho e xororo'), 1);
  assert.ok(artistaBate('Lia Prado', 'Ana Prado') < 0.8);
});
test('LRCLIB: artista trocado, duração diferente e resposta errada', async () => {
  let r = await banco([rec()]).procurar({ titulo: 'High Tide - Lia Prado (Official Video)', artista: 'Vídeos Legais', duracao: 180 });
  assert.equal(r.achada.titulo, 'High Tide');
  r = await banco([rec()]).procurar({ titulo: 'High Tide', artista: 'Lia Prado', duracao: 260 });
  assert.equal(r.achada.duracao, 180, 'entra com a duração dela, para o aviso de versão modificada');
  for (const errada of [rec({ trackName: 'Outra Coisa' }), rec({ artistName: 'Banda Diferente' }), rec({ trackName: 'High Tide Tomorrow Again', artistName: 'Lia Prado' })]) {
    r = await banco([errada]).procurar({ titulo: 'High Tide', artista: 'Lia Prado', duracao: 180 });
    assert.equal(r.achada, null, errada.trackName + errada.artistName);
  }
  assert.deepEqual(await banco([]).procurar({ titulo: 'Nada', artista: 'Ninguém', duracao: 10 }), { achada: null, opcoes: [] });
});
test('LRCLIB: duas letras diferentes para o mesmo nome viram opções; cópias iguais, não', async () => {
  let r = await banco([rec(), rec({ id: 2, linhas: OUTRA })]).procurar({ titulo: 'High Tide', artista: 'Lia Prado', duracao: 180 });
  assert.equal(r.achada, null);
  assert.equal(r.opcoes.length, 2);
  r = await banco([rec({ semTempo: true, duration: 180 }), rec({ id: 2, duration: 182 })]).procurar({ titulo: 'High Tide', artista: 'Lia Prado', duracao: 180 });
  assert.equal(r.achada.fonte, 2, 'prefere a que tem tempo');
});
test('LRCLIB: sem artista, só com nome de mais de uma palavra, tempo igual e um dono só', async () => {
  const q = { titulo: 'High Tide', artista: '', duracao: 180 };
  assert.equal((await banco([rec()]).procurar(q)).achada?.fonte, 1);
  assert.equal((await banco([rec({ duration: 200 })]).procurar(q)).achada, null);
  assert.equal((await banco([rec(), rec({ id: 2, artistName: 'Outro' })]).procurar(q)).achada, null);
  assert.equal((await banco([rec({ trackName: 'Hello (Live)', artistName: 'Tributo' })]).procurar({ titulo: 'Hello', artista: '', duracao: 180 })).achada, null);
});
test('LRCLIB: "Outro nome" sempre mostra opções, e a mesma pergunta não sai duas vezes', async () => {
  const p = [], l = banco([rec()], p), q = { titulo: 'High Tide', artista: 'Lia Prado', duracao: 180 };
  const r = await l.procurar(q, { sempreEscolher: true });
  assert.equal(r.achada, null);
  assert.equal(r.opcoes.length, 1);
  const n = p.length;
  await l.procurar(q, { sempreEscolher: true });
  assert.equal(p.length, n);
});

const vtt = (l) => `WEBVTT\n\n${l.map(([a, b, t]) => `00:00:${String(a).padStart(2, '0')}.000 --> 00:00:${String(b).padStart(2, '0')}.000\n${t}`).join('\n\n')}`;
test('legenda: só a feita por uma pessoa', () => {
  const f = [{ ext: 'json3' }];
  assert.equal(escolherLegendas({ automatic_captions: { en: f, pt: f }, subtitles: {} }), null);
  assert.equal(escolherLegendas({ subtitles: { live_chat: f } }), null);
  assert.deepEqual(escolherLegendas({ language: 'en', subtitles: { 'pt-BR': f, en: f, fr: f } }), { original: 'en', traducao: 'pt-BR' });
  assert.deepEqual(escolherLegendas({ language: 'pt', subtitles: { 'pt-BR': f, en: f } }), { original: 'pt-BR', traducao: null });
});
test('legenda: tira sons, notas e repetição de rolagem; o refrão fica; o tempo vira acompanhamento', () => {
  const v = vtt([[1, 4, '[Música]'], [5, 8, '♪ The harbor lights ♪'], [8, 11, 'The harbor lights\nare fading slow tonight'], [12, 15, '<i>I left my worries</i>'], [20, 24, 'High tide, carry me home'], [24, 28, 'And still the water asks'], [30, 34, 'High tide, carry me home'], [35, 38, '(applause)']]);
  const l = frases(lerLegenda(v));
  assert.deepEqual(l.map((x) => x.texto), ['The harbor lights', 'are fading slow tonight', 'I left my worries', 'High tide, carry me home', 'And still the water asks', 'High tide, carry me home']);
  assert.deepEqual([l[0].t, l[2].t, l[5].t], [5, 12, 30]);
  const r = deLegendas(v, vtt([[5, 8, 'As luzes do porto'], [9, 11, 'se apagam devagar'], [12, 15, 'Deixei as preocupações'], [20, 24, 'Maré alta, me leve'], [24, 28, 'E a água ainda pede'], [30, 34, 'Maré alta, me leve']]), { codigo: 'en-US' });
  assert.equal(r.idioma, 'en');
  assert.equal(r.traducoes.pt.linhas[2], 'Deixei as preocupações');
  assert.equal(r.linhas.length, r.tempos.length);
  assert.equal(deLegendas(vtt([[1, 2, '[Music]'], [3, 4, 'oi']]), null), null);
  const j = JSON.stringify({ events: [{ tStartMs: 1500, dDurationMs: 2000, segs: [{ utf8: 'olá ' }, { utf8: 'mundo' }] }, { tStartMs: 9 }] });
  assert.deepEqual(lerLegenda(j), [{ t: 1.5, fim: 3.5, linhas: ['olá mundo'] }]);
});
test('descrição: só um trecho claro de letra, sem links, créditos nem redes', () => {
  const versos = [...LETRA, 'High tide, carry me home', 'Salt on my hands, sun in my bones', 'High tide, I am not alone'];
  const d = `Ouça em https://exemplo.com\nSiga no Instagram: @lia\n\nLETRA:\n\n${versos.slice(0, 4).join('\n')}\n\n${versos.slice(4).join('\n')}\n\nFicha técnica\nProduzido por Fulano: https://x.com\n#musica`;
  const r = letraNaDescricao(d);
  assert.equal(r.linhas.filter(Boolean).length >= 7, true);
  assert.ok(r.linhas.every((x) => !/http|@|#/.test(x)));
  assert.equal(r.origem, 'descricao');
  for (const sem of ['', 'Clipe oficial de High Tide.\nInscreva-se no canal!\nInstagram: @lia\nhttps://a.com', `Letra: Fulano\nMúsica: Beltrano\nProdução: Ciclano\nMixagem: Fulana\nGravadora: Mar\nDireção: Alguém\nSiga: @lia`, `Lyrics\nhttps://site.com/letra`, 'Letra\n0:00 Intro\n1:20 High Tide\n4:10 Paper Boat\n7:00 Harbor\n9:00 Moon\n12:00 Fim da lista de faixas do disco inteiro', versos.join('\n')]) assert.equal(letraNaDescricao(sem), null, sem.slice(0, 40));
});

const tr = (ini, fim, texto, p = 0.95) => ({ ini, fim, texto, p });
test('escuta: descarta frase inventada, laço, trecho vago e confiança baixa', () => {
  for (const x of ['Legenda por Sônia Ruberti', 'Legendas pela comunidade Amara.org', 'Thanks for watching!', 'Obrigado por assistir.', 'A CIDADE NO BRASIL', 'Subtítulos realizados por la comunidad de Amara.org', 'Inscreva-se no canal']) assert.ok(inventada(x), x);
  for (const x of ['Obrigado por tudo que você me deu', 'Legendas do nosso amor', 'Thank you for the music', 'Música pra dançar com você']) assert.ok(!inventada(x), x);
  const l = limparEscuta([tr(0, 30, 'A CIDADE NO BRASIL'), tr(30, 59, 'Oh my dear'), tr(60, 63, 'Eu quero um samba'), tr(63, 66, '[Música]'), tr(66, 69, 'coisa sem certeza', 0.3), ...Array.from({ length: 30 }, (_, i) => tr(70 + i, 71 + i, 'Esse é o reino')), tr(110, 114, 'Quero algo pra beber')], { duracao: 120 });
  assert.deepEqual([...new Set(l.map((x) => x.texto))], ['Eu quero um samba', 'Esse é o reino', 'Quero algo pra beber']);
  assert.equal(l.filter((x) => x.texto === 'Esse é o reino').length, 8);
  assert.ok(limparEscuta([tr(0, 29, 'Nem parece que foi ontem que o acontecido aconteceu')], { duracao: 60 })[0].t > 18, 'o começo vai para perto da voz');
  assert.equal(limparEscuta([tr(50, 53, 'Frase onde ninguém canta', 0.7)], { duracao: 60, voz: [[0, 30]] }).length, 0);
  assert.equal(arrumarCaixa('COLD MONKEY LIKE YOU, I THINK'), 'Cold monkey like you, I think');
  assert.ok(repartir('Maybe manager wanna write login page himself, Code Monkey not saying it out loud anyway').every((x) => x.length <= 64));
});
test('escuta: sem voz é música instrumental, e não um erro', () => {
  assert.equal(montarLetra(limparEscuta([tr(0, 30, 'Música'), tr(30, 33, 'Obrigado.')], { duracao: 60 }), {}).instrumental, true);
  const l = montarLetra(limparEscuta(LETRA.map((x, i) => tr(i * 5 + 5, i * 5 + 9, x)), { duracao: 60 }), { idioma: 'en', duracao: 60 });
  assert.equal(l.idioma, 'en');
  assert.equal(l.origem, 'escrita');
  assert.equal(l.tempos.length, 4);
});
test('escuta: escolhe o programa e o modelo pelo computador', () => {
  const novo = 'flags\t\t: fpu avx avx2 fma f16c bmi2';
  assert.deepEqual([verMaquina({ cpu: novo, memoria: 16e9, nucleos: 12 }).modelo, verMaquina({ cpu: novo, memoria: 4e9, nucleos: 12 }).modelo, verMaquina({ cpu: 'flags : fpu sse2', memoria: 16e9, nucleos: 4 }).programa], ['maior', 'menor', 'antigo']);
});
test('modelo: confere a soma, cancela, continua de onde parou e não deixa lixo valer', async () => {
  const pasta = await fsp.mkdtemp(path.join(os.tmpdir(), 'escuta-')), corpo = crypto.randomBytes(300000), pedidos = [];
  const modelos = { base: 'http://x/', menor: { arquivo: 'm.bin', bytes: corpo.length, sha256: crypto.createHash('sha256').update(corpo).digest('hex') } };
  let corta = 100000, estraga = false;
  const buscar = async (_u, o) => {
    const ini = Number(/bytes=(\d+)-/.exec(o.headers.Range ?? '')?.[1] ?? 0), b = Buffer.from(corpo.subarray(ini));
    pedidos.push(ini);
    if (estraga) b[5] ^= 1;
    return new Response(new ReadableStream({ start(c) { const n = corta || b.length; for (let i = 0; i < n; i += 50000) c.enqueue(b.subarray(i, Math.min(n, i + 50000))); if (corta) c.error(new Error('caiu')); else c.close(); } }), { status: ini ? 206 : 200 });
  };
  const e = new Escuta({ programas: '/x', pasta, temporaria: pasta, audio: null, buscar, modelos, maquina: { programa: 'novo', modelo: 'menor', linhas: 1 } });
  await assert.rejects(e.baixar(), { codigo: 'sem-internet-modelo' });
  assert.equal(await e.pronta(), false);
  const { guardado } = await e.estado();
  corta = 0;
  if (guardado) { await e.baixar(); assert.equal(pedidos.at(-1), guardado); } else await e.baixar();
  assert.equal(await e.pronta(), true);
  await fsp.rm(path.join(pasta, 'm.bin'));
  estraga = true;
  await assert.rejects(e.baixar(), { codigo: 'soma-errada' });
  assert.deepEqual(await fsp.readdir(pasta), []);
  await fsp.rm(pasta, { recursive: true });
});

async function cena(op = {}) {
  const raiz = await fsp.mkdtemp(path.join(os.tmpdir(), 'procura-')), b = new Biblioteca({ raiz, lixeira: (p) => fsp.rm(p) });
  await b.abrir();
  b.letras = new Letras(b);
  const ids = (op.musicas ?? ['dQw4w9WgXcQ']).map((videoId, i) => { const id = `m${i}`; b.dados.musicas[id] = { id, caminho: `Generos/x/${i}.mp3`, titulo: `Música ${i}`, artista: 'Lia', album: '', duracao: 60, videoId }; return id; });
  const passos = [], avisos = [], config = { letraBusca: true, ouvirLetra: true };
  const nada = { achada: null, opcoes: [] }, letra = (origem, linhas = LETRA) => ({ linhas, tempos: null, instrumental: !linhas.length, idioma: 'en', origem });
  const p = new Procura({
    bib: () => b, disponivel: () => true, config: () => config, avisar: (x) => avisos.push(x),
    lrclib: { procurar: async (q, o) => { passos.push('lrclib'); return op.lrclib ? op.lrclib(q, o) : nada; } },
    youtube: { textos: async () => { passos.push('youtube'); return op.youtube ? op.youtube() : { descricao: '', legenda: null, duracao: 60 }; } },
    escuta: { temPrograma: async () => true, pronta: async () => op.modelo !== false, escrever: async (o) => { passos.push('ouvir'); return op.ouvir ? op.ouvir(o) : letra('escrita'); } }
  });
  return { b, p, ids, passos, avisos, config, letra, raiz, fim: async () => { await p._vez; await b._vez; await fsp.rm(raiz, { recursive: true, force: true }); } };
}
const falha = (codigo) => async () => { throw Object.assign(new Error(codigo), { codigo }); };
test('ordem dos caminhos: para no primeiro que der certo', async () => {
  let c = await cena({ lrclib: async () => ({ achada: { linhas: LETRA, tempos: null, idioma: 'en', origem: 'lrclib', fonte: 3 }, opcoes: [] }) });
  assert.equal(await c.p.comecar('m0'), 'achou');
  assert.deepEqual(c.passos, ['lrclib']);
  assert.equal((await c.b.letras.ler('m0')).origem, 'lrclib');
  await c.fim();
  c = await cena({ youtube: async () => ({ descricao: `Lyrics:\n${LETRA.join('\n')}\n${OUTRA.join('\n')}`, legenda: null, duracao: 61 }) });
  assert.equal(await c.p.comecar('m0'), 'achou');
  assert.deepEqual(c.passos, ['lrclib', 'youtube']);
  assert.equal((await c.b.letras.ler('m0')).origem, 'descricao');
  await c.fim();
  c = await cena({ musicas: ['sc:lia/high-tide'] });
  assert.equal(await c.p.comecar('m0'), 'escreveu');
  assert.deepEqual(c.passos, ['lrclib', 'ouvir']);
  const l = await c.b.letras.ler('m0');
  assert.deepEqual([l.origem, l.minha, temMinha(l)], ['escrita', false, false]);
  await c.fim();
});
test('sem internet vai direto ouvir, e um serviço fora do ar não impede os outros', async () => {
  let c = await cena({ lrclib: falha('letra-sem-internet') });
  assert.equal(await c.p.comecar('m0'), 'escreveu');
  assert.deepEqual(c.passos, ['lrclib', 'ouvir']);
  await c.fim();
  c = await cena({ lrclib: falha('letra-servico') });
  await c.p.comecar('m0');
  assert.deepEqual(c.passos, ['lrclib', 'youtube', 'ouvir']);
  await c.fim();
});
test('"não achei" fica guardado; sem o modelo aceito, não ouve sozinho; "Outro nome" tenta na hora', async () => {
  const c = await cena({ modelo: false });
  const { trabalho } = await c.p.abrir('m0');
  assert.ok(trabalho);
  await c.p.trabalhos.get('m0')?.fim;
  assert.deepEqual(c.passos, ['lrclib', 'youtube']);
  const x = await c.p.abrir('m0');
  assert.equal(x.trabalho, null);
  assert.equal(x.ultimo.fim, 'nada');
  assert.equal(c.passos.length, 2);
  await c.p._vez;
  c.p._dados = null;
  assert.equal((await c.p.abrir('m0')).ultimo.fim, 'nada', 'continua valendo depois de reabrir');
  await c.p.comecar('m0', { jeito: 'nome', nome: { titulo: 'X', artista: 'Y' } });
  assert.equal(c.passos.length, 4);
  c.b.dados.musicas.m0.titulo = 'Nome corrigido';
  assert.ok((await c.p.abrir('m0')).trabalho, 'nome novo, procura nova');
  await c.p.trabalhos.get('m0')?.fim;
  await c.p._vez; await c.fim();
});
test('letra minha nunca é trocada, nem se eu colar no meio da procura', async () => {
  let solta;
  const c = await cena({ ouvir: () => new Promise((r) => { solta = () => r({ linhas: LETRA, tempos: null, instrumental: false, idioma: 'en', origem: 'escrita' }); }) });
  const f = c.p.comecar('m0');
  while (!solta) await new Promise((r) => setTimeout(r, 2));
  await c.b.letras.salvar('m0', { linhas: OUTRA, tempos: null, instrumental: false, origem: 'colada' });
  solta(); await f;
  assert.deepEqual((await c.b.letras.ler('m0')).linhas, OUTRA);
  await c.p.comecar('m0');
  await assert.rejects(c.b.letras.salvar('m0', c.letra('escrita')), { codigo: 'letra-sua' });
  await c.b.letras.apagar('m0');
  await c.b.letras.salvar('m0', c.letra('escrita'));
  await c.b.letras.corrigir('m0', { linhas: ['Corrigida', ...LETRA.slice(1)], tempos: null });
  await assert.rejects(c.b.letras.salvar('m0', c.letra('lrclib')), { codigo: 'letra-sua' });
  await c.fim();
});
test('dúvida guarda as opções; parar não vira "não achei"; instrumental pode ser corrigida', async () => {
  let c = await cena({ lrclib: async () => ({ achada: null, opcoes: [{ titulo: 'A' }, { titulo: 'B' }] }) });
  assert.equal(await c.p.comecar('m0'), 'duvida');
  assert.equal((await c.p.abrir('m0')).ultimo.opcoes.length, 2);
  await c.p._vez; await c.fim();
  c = await cena({ ouvir: (o) => new Promise((_, n) => o.sinal.addEventListener('abort', () => n(Object.assign(new Error('x'), { codigo: 'cancelado' })))) });
  const f = c.p.comecar('m0');
  while (!c.p.ouvindo) await new Promise((r) => setTimeout(r, 2));
  c.p.parar('m0');
  assert.equal(await f, 'parada');
  const x = await c.p.abrir('m0');
  assert.deepEqual([x.trabalho, x.ultimo.fim], [null, 'parada']);
  await c.p._vez; await c.fim();
  c = await cena({ ouvir: async () => ({ linhas: [], tempos: null, instrumental: true, idioma: null, origem: 'escrita' }) });
  assert.equal(await c.p.comecar('m0'), 'instrumental');
  assert.equal((await c.b.letras.ler('m0')).instrumental, true);
  await c.b.letras.salvar('m0', { linhas: OUTRA, tempos: null, instrumental: false, origem: 'colada' });
  assert.equal((await c.b.letras.ler('m0')).minha, true);
  await c.p._vez; await c.fim();
});
test('biblioteca inteira: uma por vez, pausa, continua depois de fechar e conta no fim', async () => {
  const c = await cena({ musicas: [null, null, null, null, null], lrclib: async (q) => (q.titulo === 'Música 0' ? { achada: { linhas: LETRA, tempos: null, origem: 'lrclib' }, opcoes: [] } : { achada: null, opcoes: q.titulo === 'Música 4' ? [{ titulo: 'x' }] : [] }), ouvir: async (o) => { await new Promise((r) => setTimeout(r, 15)); if (o.titulo === 'Música 2') return { linhas: [], tempos: null, instrumental: true, origem: 'escrita' }; if (o.titulo === 'Música 3') throw Object.assign(new Error('x'), { codigo: 'escuta-falhou' }); return { linhas: LETRA, tempos: null, instrumental: false, origem: 'escrita' }; } });
  const erros = console.error; console.error = () => {};
  await c.p.todas({ ouvir: true });
  while (!c.avisos.some((x) => x.tipo === 'letras' && x.feitas >= 1)) await new Promise((r) => setTimeout(r, 2));
  await c.p.pausar(); await c.p.laco;
  const meio = await c.p.resumo();
  assert.equal(meio.estado, 'pausada');
  assert.ok(meio.feitas >= 1 && meio.feitas < 5);
  await c.p.continuar();
  // Fecha o app no meio e abre de novo.
  await new Promise((r) => setTimeout(r, 10));
  c.p.encerrar(); await c.p._vez;
  const p2 = new Procura({ bib: () => c.b, disponivel: () => true, config: () => c.config, avisar: () => {}, lrclib: c.p.lrclib, youtube: c.p.youtube, escuta: c.p.escuta });
  await p2.retomar(); await p2.laco;
  const r = await p2.resumo();
  console.error = erros;
  assert.deepEqual([r.estado, r.feitas, r.total, r.achou, r.escreveu, r.instrumental, r.duvida, r.faltou], ['fim', 5, 5, 1, 1, 1, 1, 1]);
  await p2._vez; await c.fim();
});
test('a música que eu abri passa na frente da biblioteca', async () => {
  const ordem = [], c = await cena({ musicas: [null, null, null], ouvir: (o) => new Promise((ok, n) => { const t = setTimeout(() => { ordem.push(o.titulo); ok({ linhas: LETRA, tempos: null, instrumental: false, origem: 'escrita' }); }, 40); o.sinal.addEventListener('abort', () => { clearTimeout(t); n(new Error('x')); }); }) });
  await c.p.todas({ ouvir: true });
  while (!c.p.ouvindo) await new Promise((r) => setTimeout(r, 2));
  await c.p.comecar('m2');
  assert.equal(ordem[0], 'Música 2');
  await c.p.laco;
  assert.deepEqual(ordem.sort(), ['Música 0', 'Música 1', 'Música 2']);
  await c.p._vez; await c.fim();
});

test('linhas de pouca certeza saem marcadas, e conferir uma tira só a marca dela', async () => {
  const l = montarLetra(limparEscuta(LETRA.map((x, i) => tr(i * 5 + 5, i * 5 + 9, x, i === 1 || i === 2 ? 0.7 : 0.95)), { duracao: 60 }), { idioma: 'en', duracao: 60 });
  assert.deepEqual(l.conferir?.map((i) => l.linhas[i]), [LETRA[1], LETRA[2]]);
  assert.equal('conferir' in montarLetra(limparEscuta(LETRA.map((x, i) => tr(i * 5 + 5, i * 5 + 9, x)), { duracao: 60 }), {}), false);
  const c = await cena(), s = await c.b.letras.salvar('m0', l), [a, b] = l.conferir;
  assert.deepEqual(s.conferir, l.conferir);
  // Estava certa: o texto fica igual e a marca sai.
  let n = await c.b.letras.corrigir('m0', { linhas: s.linhas, tempos: s.tempos, certa: a });
  assert.deepEqual([n.conferir, n.linhas, n.tempos], [[b], s.linhas, s.tempos]);
  n = await c.b.letras.corrigir('m0', { linhas: s.linhas.map((x, i) => (i === b ? 'Corrigida' : x)), tempos: s.tempos, certa: b });
  assert.equal(n.conferir, undefined); assert.equal(n.linhas[b], 'Corrigida'); assert.deepEqual(n.tempos, s.tempos);
  await c.fim();
});

test('mais rápida ou mais precisa: só onde o maior cabe, e sincronizar usa o melhor que já está baixado', async () => {
  const pasta = await fsp.mkdtemp(path.join(os.tmpdir(), 'escuta-')), modelos = { base: 'http://x/', menor: { arquivo: 'a.bin', bytes: 3, alinhar: 'small' }, maior: { arquivo: 'b.bin', bytes: 5, alinhar: 'large' } };
  let escolha = null; const usados = [];
  const nova = (modelo) => { const e = new Escuta({ programas: '/x', pasta, temporaria: pasta, modelos, escolha: () => escolha, maquina: { programa: 'novo', modelo, linhas: 1 }, audio: { ffmpeg: (a) => fsp.writeFile(a.at(-1), Buffer.alloc(44 + 64000)) } }); e.temPrograma = async () => true; e._voz = async () => []; e._idioma = async () => ({ idioma: 'pt', certeza: 1 }); e._ouvir = async () => { usados.push(e.modelo.arquivo); return []; }; return e; };
  await fsp.writeFile(path.join(pasta, 'a.bin'), 'abc');
  const e = nova('maior');
  assert.equal(e.qual, 'maior'); assert.equal(await e.pronta(), false);
  escolha = 'menor'; assert.equal(await e.pronta(), true);
  assert.deepEqual((await e.estado()).opcoes.map((o) => [o.qual, o.pronta]), [['maior', false], ['menor', true]]);
  await e.palavras({ arquivo: 'x' }); await fsp.writeFile(path.join(pasta, 'b.bin'), 'abcde'); await e.palavras({ arquivo: 'x' }); await e.escrever({ arquivo: 'x' });
  assert.deepEqual(usados, ['a.bin', 'b.bin', 'a.bin']);
  // Trocar no meio não mistura os dois.
  e._idioma = async () => { escolha = 'maior'; return { idioma: 'pt', certeza: 1 }; }; await e.escrever({ arquivo: 'x' }); assert.equal(usados.at(-1), 'a.bin'); assert.equal(e.qual, 'maior');
  const fraca = nova('menor'); escolha = 'maior'; assert.equal(fraca.qual, 'menor'); assert.equal((await fraca.estado()).opcoes, null);
  await fsp.rm(pasta, { recursive: true, force: true });
});
