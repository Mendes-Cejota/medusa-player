import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { lerEntrada } from '../src/download/link.js';
import { lerNomes, lerListaEscrita, decodificar, lerDuracao } from '../src/download/nomes.js';
import { Achador, avaliar, escolher, tituloLimpo } from '../src/download/achar.js';
import { Playlists, Miniaturas } from '../src/principal/playlists.js';
import { Fila, contar } from '../src/download/fila.js';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { RAIZ, pastaTemp, tom } from './apoio.js';
import { erro, esperar } from './apoio-playlist.js';

const P = path.join(RAIZ, 'testes/playlists'), ID = 'A1b2C3d4E5f6G7h8I9j0K1', SP = `https://open.spotify.com/playlist/${ID}`, AP = 'https://music.apple.com/br/playlist/fim-de-tarde/pl.u-abcDEF123';
const gravado = (n) => fs.readFileSync(path.join(P, n), 'utf8');
// Um site de mentira com as páginas gravadas. Guarda o que foi pedido.
const site = (nome, { status = {} } = {}) => { const b = async (url, op) => { b.pedidos.push([url, op]); const f = `${nome}${url.includes('/embed/') ? '.embed' : ''}.html`; return fs.existsSync(path.join(P, f)) ? new Response(gravado(f), { status: status[f] ?? 200 }) : new Response('', { status: 404 }); }; b.pedidos = []; return b; };
const ler = (link, nome, op) => { const buscar = site(nome, op); return lerNomes({ lista: lerEntrada(link).lista, buscar }).then((r) => ({ ...r, buscar })); };

test('links do Spotify e do Apple Music: playlist, álbum e música', () => {
  const l = (x) => { const r = lerEntrada(x); return r.lista ? [r.lista.site, r.lista.tipo, r.lista.id, r.lista.nomes] : r; };
  assert.deepEqual(l(`${SP}?si=abc`), ['spotify', 'playlist', `sp:${ID}`, true]);
  assert.deepEqual(l(`open.spotify.com/intl-pt/album/${ID}`), ['spotify', 'album', `sp:${ID}`, true]);
  assert.deepEqual(l(`spotify:track:${ID}`), ['spotify', 'musica', `sp:${ID}`, true]);
  assert.deepEqual(l(AP), ['apple', 'playlist', 'ap:pl.u-abcDEF123', true]);
  assert.deepEqual(l('https://music.apple.com/us/album/mare-alta/1234567'), ['apple', 'album', 'ap:1234567', true]);
  assert.deepEqual(l('https://music.apple.com/us/album/mare-alta/1234567?i=900002'), ['apple', 'musica', 'ap:900002', true]);
  assert.deepEqual(l('https://music.apple.com/us/song/domingo/900001'), ['apple', 'musica', 'ap:900001', true]);
  assert.ok(lerEntrada('https://spotify.link/AbCd1234').curto);
  for (const x of [`https://open.spotify.com/artist/${ID}`, 'https://music.apple.com/br/artist/x/123456', 'https://open.spotify.com/playlist/curto', 'https://music.apple.com/']) assert.equal(lerEntrada(x).erro, 'nomes-tipo', x);
  for (const x of [`https://open.spotify.com.mau.io/playlist/${ID}`, `https://a@open.spotify.com/playlist/${ID}`, 'https://music.apple.com/br/playlist/%E0%A4%A/pl.u-abcDEF123']) assert.ok(lerEntrada(x).erro, x);
});
test('Spotify pequena: ordem, artistas, álbum e duração, só com páginas públicas', async () => {
  const r = await ler(SP, 'spotify-pequena');
  assert.deepEqual([r.titulo, r.total, r.itens.length], ['Churrasco de domingo', 5, 5]);
  assert.deepEqual([r.itens[1].titulo, r.itens[1].artistas, r.itens[1].album, r.itens[1].duracao], ['Coração & Pão (feat. Vera Luz)', ['Lia Prado', 'Vera Luz'], 'Avenida', 204]);
  for (const [url, op] of r.buscar.pedidos) { assert.ok(new URL(url).hostname === 'open.spotify.com'); assert.deepEqual(Object.keys(op.headers), ['Accept']); }
});
test('Spotify com mais de 100: diz quantas leu e quantas existem', async () => {
  const r = await ler(SP, 'spotify-grande');
  assert.deepEqual([r.itens.length, r.total, r.itens[99].titulo, r.itens[29].album, r.itens[30].album], [100, 240, 'Faixa número 100', 'Disco 5', '']);
  // Sem a página que diz o total, ninguém finge que veio tudo.
  assert.equal((await ler(SP, 'spotify-grande', { status: { 'spotify-grande.html': 500 } })).total, null);
});
test('Apple Music: playlist, álbum, uma música do álbum e lista sem total', async () => {
  const p = await ler(AP, 'apple-playlist'); assert.deepEqual([p.titulo, p.total, p.itens.length, p.itens[0].album, p.itens[1].artistas], ['Fim de tarde', 5, 5, 'Maré Alta', ['Lia Prado', 'Vera Luz']]);
  const a = await ler('https://music.apple.com/us/album/mare-alta/1234567', 'apple-album'); assert.deepEqual([a.titulo, a.artista, a.itens[2].album, a.itens[2].faixa], ['Maré Alta', 'Caju Norte', 'Maré Alta', 3]);
  const m = await ler('https://music.apple.com/us/album/mare-alta/1234567?i=900002', 'apple-album'); assert.deepEqual([m.itens.length, m.itens[0].faixa], [1, 2]);
  assert.equal((await ler(AP, 'apple-sem-total')).total, null);
});
test('privada, vazia, limite e site que mudou: um motivo para cada', async () => {
  const da = (p) => p.then(() => 'ok', (e) => e.codigo), com = (b) => da(lerNomes({ lista: lerEntrada(AP).lista, buscar: async () => b() }));
  assert.equal(await da(ler(SP, 'spotify-privada')), 'nomes-fora'); assert.equal(await da(ler(AP, 'nao-existe')), 'nomes-fora'); assert.equal(await da(ler(SP, 'spotify-vazia')), 'lista-vazia');
  assert.equal(await com(() => new Response('<html>outra coisa</html>')), 'nomes-mudou'); assert.equal(await com(() => new Response('', { status: 429 })), 'site-espere'); assert.equal(await com(() => { throw new TypeError('rede'); }), 'sem-internet');
});
test('arquivo com a lista: CSV de programas conhecidos, TXT e texto colado', () => {
  const e = lerListaEscrita(decodificar(fs.readFileSync(path.join(P, 'exportify.csv'))), 'Minha_lista.csv');
  assert.deepEqual([e.titulo, e.itens.length, e.itens[0].titulo, e.itens[0].artistas, e.itens[0].duracao], ['Minha lista', 2, 'Coração, Pão e "Mel"', ['Lia Prado', 'Vera Luz'], 204]);
  const s = lerListaEscrita(gravado('soundiiz.csv'), 'x.csv'); assert.deepEqual([s.itens.length, s.itens[0].isrc, s.itens[1].artistas], [2, 'BRXXX2100001', ['Nilo Serra']]);
  assert.deepEqual(lerListaEscrita(gravado('lista.txt')).itens.map((x) => [x.artistas[0] ?? '', x.titulo, x.duracao]), [['Caju Norte', 'Domingo', 0], ['Lia Prado', 'Coração & Pão', 204], ['Nilo Serra', 'Raio Seco - Remix', 0], ['Banda Mormaço', 'Quilômetro 40', 256], ['', 'Só o nome', 0]]);
  assert.deepEqual(lerListaEscrita('Caju Norte,Domingo\nLia Prado,Avenida\n', 'a.csv').itens.map((x) => x.titulo), ['Domingo', 'Avenida']);
  assert.equal(decodificar(Buffer.from('Cora\xe7\xe3o', 'latin1')), 'Coração'); assert.equal(decodificar(Buffer.from('\ufeffMaré', 'utf16le')), 'Maré');
  assert.deepEqual([lerDuracao('3:24'), lerDuracao('204000', 'duration ms'), lerDuracao('204'), lerDuracao('')], [204, 204, 204, 0]);
  assert.throws(() => lerListaEscrita(' \n\n'), { codigo: 'nomes-arquivo' });
});

const v = (titulo, canal, duracao, mais = {}) => ({ videoId: 'dAbCdEfGh12', titulo, canal, duracao, vistas: 100, verificado: false, aoVivo: false, ...mais }), m = (titulo, artistas, duracao, mais = {}) => ({ titulo, artistas: [artistas].flat(), duracao, album: '', ...mais });
test('comparar: o áudio do artista ganha, e outra versão nunca entra no lugar', () => {
  const x = m('Domingo', 'Caju Norte', 192), certo = v('Domingo', 'Caju Norte - Topic', 192);
  for (const ruim of ['Domingo (Ao Vivo)', 'Domingo - Live', 'Domingo (Nilo Remix)', 'Domingo cover', 'Domingo (sped up)', 'Domingo slowed + reverb', 'Domingo karaokê', 'Domingo 8D']) {
    assert.equal(avaliar(x, v(`Caju Norte - ${ruim}`, 'Outro', 192)).serve, false, ruim);
    assert.equal(escolher(x, [v(`Caju Norte - ${ruim}`, 'Caju Norte', 192), certo]).melhor, certo, ruim); assert.equal(escolher(x, [v(`Caju Norte - ${ruim}`, 'Caju Norte', 192)]).certeza, 'nao', ruim);
  }
  const da = (y, c) => escolher(y, [c]).certeza;
  assert.equal(da(x, certo), 'certeza'); assert.equal(da(x, v('Caju Norte - Domingo (Clipe Oficial)', 'Caju Norte', 240)), 'confira'); assert.equal(da(x, v('Domingo', 'Outra Banda', 192)), 'nao'); assert.equal(da(x, v('Segunda-feira', 'Caju Norte', 192)), 'nao');
  // O nome original pede a versão: a comum não serve.
  assert.equal(da(m('Raio Seco - Remix', 'Nilo Serra', 215), v('Raio Seco (Remix)', 'Nilo Serra', 215)), 'certeza'); assert.equal(da(m('Raio Seco - Remix', 'Nilo Serra', 215), v('Raio Seco', 'Nilo Serra', 215)), 'nao');
  assert.equal(da(m('Quilômetro 40 - Ao Vivo', 'Banda Mormaço', 256), v('Quilômetro 40 (Ao Vivo)', 'Banda Mormaço', 256)), 'certeza'); assert.equal(da(m('Quilômetro 40 - Ao Vivo', 'Banda Mormaço', 256), v('Quilômetro 40', 'Banda Mormaço', 256)), 'nao');
  assert.equal(da(m('Coração & Pão (feat. Vera Luz)', ['Lia Prado', 'Vera Luz'], 204), v('CORACAO E PAO', 'Lia Prado', 204)), 'certeza');
  assert.equal(escolher({ ...m('Caju Norte', 'Domingo', 0), incerto: true }, [certo]).virado, true);
  assert.equal(tituloLimpo('Domingo (feat. Vera) - Remastered 2011'), 'Domingo');
});

// Um YouTube de mentira para a busca.
const linha = (id, title, channel, duration) => JSON.stringify({ id, title, channel, duration, view_count: 5000 });
const ACERVO = { domingo: ['aaaaaaaaaa1', 'Domingo', 'Caju Norte - Topic', 192], cora: ['aaaaaaaaaa2', 'Coração & Pão', 'Lia Prado', 205], raio: ['aaaaaaaaaa3', 'Raio Seco (Remix)', 'Nilo Serra', 215], quil: ['aaaaaaaaaa4', 'Banda Mormaço - Quilômetro 40 ao vivo na praça', 'Fã da Banda', 259] };
const youtube = (falhas = []) => { const y = { pedidos: [], _ytdlp: async (args, { aoLinha, sinal }) => { const q = args.at(-1); y.pedidos.push(q); await new Promise((r) => setTimeout(r, 2)); if (sinal?.aborted) throw erro('cancelado'); const f = falhas.shift(); if (f) throw erro(f); for (const [k, l] of Object.entries(ACERVO)) if (q.toLowerCase().includes(k)) aoLinha(linha(...l)); } }; return y; };
const lista = () => [m('Domingo', 'Caju Norte', 192), m('Nunca Gravada', 'Ninguém Conhece', 180), m('Raio Seco - Remix', 'Nilo Serra', 215)];
test('busca: espera quando o site pede, continua sozinha e guarda o que achou', async (t) => {
  const pasta = await pastaTemp(t), y = youtube(['site-espere']), a = new Achador({ youtube: y, pasta, intervalo: 1, unidade: 1 }), achou = [], esperas = [];
  const b = a.procurar(lista(), { aoAchar: (x, r) => achou.push([x.titulo, r.certeza]), aoMudar: () => esperas.push(b.estado().espera) });
  await b.fim;
  assert.deepEqual(new Map(achou), new Map([['Domingo', 'certeza'], ['Nunca Gravada', 'nao'], ['Raio Seco - Remix', 'certeza']])); assert.ok(esperas.includes('site') && esperas.at(-1) === null);
  a.lembrar(lista()[1], v('Nunca Gravada mesmo', 'Ninguém', 181)); await a.parar();
  const y2 = youtube(), c = new Achador({ youtube: y2, pasta, intervalo: 1, unidade: 1 }), de = []; await c.procurar(lista(), { aoAchar: (x, r) => de.push(r.certeza) }).fim;
  assert.deepEqual([y2.pedidos.length, de], [0, ['certeza', 'sua', 'certeza']]);
});
test('busca: o pedido de espera que chega no meio do intervalo não deixa a busca parada', async (t) => {
  const pasta = await pastaTemp(t);
  await Promise.all([0, 1, 2, 3, 4, 5, 6].map(async (intervalo) => {
    const a = new Achador({ youtube: youtube(['site-espere', 'site-espere']), pasta: path.join(pasta, String(intervalo)), intervalo, unidade: 1 }), achou = []; await fsp.mkdir(a.pasta);
    const b = a.procurar(lista(), { aoAchar: (x) => achou.push(x.titulo) }); await esperar(() => achou.length === 3, 3000, `intervalo ${intervalo}`); await b.fim; await a.parar();
  }));
});
test('busca: pausar, continuar e cancelar', async (t) => {
  const y = youtube(), a = new Achador({ youtube: y, pasta: await pastaTemp(t), intervalo: 3, juntas: 1, unidade: 1 }), c = new AbortController(), achou = [], muitas = Array.from({ length: 12 }, (_, i) => m(`Domingo ${i}`, 'Caju Norte', 192));
  const b = a.procurar(muitas, { sinal: c.signal, aoAchar: () => achou.push(1) });
  await esperar(() => achou.length >= 2); b.pausar(); await new Promise((r) => setTimeout(r, 30)); const n = achou.length; await new Promise((r) => setTimeout(r, 40)); assert.equal(achou.length, n);
  b.continuar(); await esperar(() => achou.length > n + 1); c.abort(); await b.fim; const f = y.pedidos.length; await new Promise((r) => setTimeout(r, 40)); assert.equal(y.pedidos.length, f); assert.ok(f < 12); await a.parar();
});

test('do link ao fim: só as certas entram, com o nome da lista, e o resumo diz o que faltou', async (t) => {
  // Fecha tudo antes de a pasta temporária sair.
  let fila, achador, p; t.after(async () => { p?.parar(); await achador?.parar(); await fila?.encerrar(); });
  const base = await pastaTemp(t), casa = path.join(base, 'b'), dados = path.join(base, 'd'); await Promise.all([casa, dados].map((p) => fsp.mkdir(p)));
  const bib = new Biblioteca({ raiz: casa, disponivel: async () => true, lixeira: (p) => fsp.rm(p) }); await bib.abrir();
  const som = await tom(path.join(base, 's.mp3'), { titulo: 'x' }), metas = [], y = youtube(), avisos = [];
  Object.assign(y, { pastaNova: () => fsp.mkdtemp(path.join(base, 'p-')), capa: async () => null, info: async (url) => ({ site: 'youtube', videoId: url.slice(-11), url, titulo: 'TÍTULO DO VÍDEO', artista: 'Canal Qualquer', album: '', ano: '', genero: '', duracao: 200, capas: [] }), baixar: async ({ pasta, meta }) => { metas.push(meta); const arquivo = path.join(pasta, 'f.mp3'); await fsp.copyFile(som, arquivo); return { arquivo, duracao: 200 }; } });
  const mb = { familia: async () => null }; fila = new Fila({ pasta: dados, youtube: y, mb, bib: () => bib, idBib: () => 'b', disponivel: () => true, formato: () => 'mp3', idioma: () => 'pt-BR', avisar: (p) => avisos.push(p), letras: () => {}, intervalo: 1, unidade: 1 });
  const tela = [], itens = []; achador = new Achador({ youtube: y, pasta: dados, intervalo: 1, unidade: 1 });
  p = new Playlists({ youtube: y, achador, fila, mb, miniaturas: new Miniaturas(), bib: () => bib, idioma: () => 'pt-BR', formato: () => 'mp3', buscar: site('spotify-pequena'), mandar: (z) => { tela.push(z); for (const x of [...z.itens ?? [], ...z.mudou ?? []]) itens[x.i] = structuredClone(x); } });
  const { id } = await p.ler(SP); await esperar(() => tela.some((z) => z.busca?.fim));
  assert.deepEqual(itens.map((x) => x.certeza), ['certeza', 'certeza', 'certeza', 'confira', 'nao']); assert.deepEqual(tela.find((z) => z.leitura).leitura, { lidas: 5, total: 5 }); assert.ok(itens.every((x) => x.url === undefined));
  assert.equal(p.opcoes(id, 3).opcoes.length, 1);
  await p.comecar(id, { modo: 'geral', marcadas: [0, 1, 2], generos: {}, playlist: { nome: '' }, letras: false });
  const l = await esperar(() => fila.d.lotes.find((x) => x.estado === 'fim'));
  assert.deepEqual(metas.map((x) => [x.titulo, x.artista]).sort(), [['Coração & Pão (feat. Vera Luz)', 'Lia Prado, Vera Luz'], ['Domingo', 'Caju Norte'], ['Raio Seco - Remix', 'Nilo Serra']]);
  assert.deepEqual([contar(l).prontas, contar(l).fora, l.itens.filter((x) => x.estado === 'fora').map((x) => x.motivo)], [3, 2, ['confira', 'nao-achei']]);
  assert.deepEqual(bib.acharPlaylist('Churrasco de domingo').musicas.map((x) => bib.dados.musicas[x].titulo), ['Domingo', 'Coração & Pão (feat. Vera Luz)', 'Raio Seco - Remix']);
  // De novo: reconhece as que já tem e só procura as outras.
  tela.length = 0; await p.ler(SP); await esperar(() => tela.some((z) => z.busca?.fim)); assert.deepEqual(itens.map((x) => Boolean(x.tenho)), [true, true, true, false, false]);
});
