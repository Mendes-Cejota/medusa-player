import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { lerEntrada, lerLink, seguirCurto } from '../src/download/link.js';
import { lerLista, separarDono } from '../src/download/lista.js';
import { classificar, arrumarInfo } from '../src/download/youtube.js';
import { converter, daBiblioteca, lerMusicBrainz, MusicBrainz, sugerir, artistasDe } from '../src/download/generos.js';
import { Playlists, Miniaturas } from '../src/principal/playlists.js';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { pastaTemp } from './apoio.js';
import { amostra, siteFalso, esperar } from './apoio-playlist.js';

const YT = 'https://www.youtube.com/playlist?list=', V = 'dAbCdEfGh12';
test('link: playlist, álbum, música dentro de playlist, Mix e uma música só', () => {
  const l = (x) => lerEntrada(x).lista;
  assert.equal(l('https://www.youtube.com/playlist?list=PLabc123456').url, `${YT}PLabc123456`);
  assert.equal(l('music.youtube.com/playlist?list=PLabc123456&si=x').url, `${YT}PLabc123456`);
  assert.equal(l('https://music.youtube.com/playlist?list=OLAK5uy_abc').album, true);
  assert.equal(l('https://music.youtube.com/browse/MPREb_abcdEFGH').url, 'https://music.youtube.com/browse/MPREb_abcdEFGH');
  assert.equal(l('https://music.youtube.com/browse/VLPLabc123456')?.id, undefined);
  const dentro = lerEntrada(`https://www.youtube.com/watch?v=${V}&list=PLabc123456&index=4`);
  assert.equal(dentro.musica.url, lerLink(`https://youtu.be/${V}`).url); assert.equal(dentro.lista.id, 'PLabc123456'); assert.equal(dentro.lista.mix, false);
  const mix = lerEntrada(`https://youtu.be/${V}?list=RD${V}`);
  assert.equal(mix.lista.mix, true); assert.match(mix.lista.url, /watch\?v=.*&list=RD/);
  assert.equal(l(`https://music.youtube.com/playlist?list=RDCLAK5uy_abcdef`).mix, false);
  const uma = lerEntrada(`https://www.youtube.com/watch?v=${V}`); assert.equal(uma.lista, undefined); assert.equal(uma.musica.site, 'youtube');
  assert.equal(l('https://soundcloud.com/Lia-Prado/sets/Mar?si=1').url, 'https://soundcloud.com/lia-prado/sets/mar');
  assert.equal(l('https://soundcloud.com/lia-prado/sets/mar/s-AbCdEf12345').url, 'https://soundcloud.com/lia-prado/sets/mar/s-AbCdEf12345');
  const sc = lerEntrada('https://soundcloud.com/lia-prado/alta?in=lia-prado/sets/mar'); assert.equal(sc.musica.id, 'sc:lia-prado/alta'); assert.equal(sc.lista.id, 'sc:lia-prado/sets/mar');
});
test('link errado: um código que a tela explica, sem adivinhar', () => {
  assert.equal(lerEntrada('https://soundcloud.com/lia-prado').erro, 'link-varias');
  for (const x of ['', 'oi', 'https://example.com/playlist?list=PLabc123456', 'https://www.youtube.com.mau.io/playlist?list=PLabc123456', 'https://a@www.youtube.com/playlist?list=PLabc123456', 'https://www.youtube.com/playlist?list=$(rm)', 'https://www.youtube.com/playlist', 'javascript:alert(1)', '--exec']) { const r = lerEntrada(x); assert.ok(r.erro && !r.lista && !r.musica, x); }
});
test('link curto pode levar a uma playlist', async () => {
  const c = 'https://on.soundcloud.com/AbCd123', ir = async () => new Response(null, { status: 302, headers: { location: 'https://soundcloud.com/lia-prado/sets/mar?si=x' } });
  assert.equal((await seguirCurto(c, ir, lerEntrada)).lista.id, 'sc:lia-prado/sets/mar');
});
test('mensagens do site: privada, apagada, limite e disco cheio', () => {
  assert.equal(classificar('ERROR: [youtube:tab] WL: YouTube said: The playlist does not exist.'), 'lista-fora');
  assert.equal(classificar('ERROR: [soundcloud:set] lia/sets/x: Unable to download JSON metadata: HTTP Error 404: Not Found (caused by <HTTPError 404: Not Found>)'), 'lista-fora');
  assert.equal(classificar('ERROR: [youtube] abc: HTTP Error 429: Too Many Requests'), 'site-espere');
  assert.equal(classificar('ERROR: unable to write data: [Errno 28] No space left on device'), 'disco-cheio');
});

const ler = async (url, respostas) => { const a = [], y = siteFalso(respostas), r = await lerLista({ youtube: y, lista: lerEntrada(url).lista, aoChegar: (p) => a.push(structuredClone(p)) }); return { ...r, avisos: a, y }; };
test('playlist comum: chega aos poucos, com removidas, ao vivo, privada e repetida', async () => {
  const { cabeca, itens, avisos, y } = await ler(`${YT}PLchurrasco00`, { [`${YT}PLchurrasco00`]: amostra('comum') });
  assert.deepEqual([cabeca.titulo, cabeca.album, cabeca.mix, itens.length], ['Churrasco de domingo', false, false, 16]);
  assert.ok(avisos[0].cabeca && avisos.filter((p) => p.itens).length === 16);
  assert.deepEqual([itens[0].titulo, itens[0].artista, itens[0].motivo], ['Domingo', 'Caju Norte', null]);
  assert.deepEqual([itens[3].motivo, itens[4].motivo, itens[8].motivo, itens[15].motivo], ['privada', 'ao-vivo', 'removida', 'repetida']);
  assert.ok(itens.every((x, i) => x.i === i) && itens.every((x) => !x.album));
  assert.ok(!y.pedidos[0].includes('-J') && y.pedidos.length === 1);
});
test('álbum: nome sem "Album -", número de cada faixa e o artista certo', async () => {
  const { cabeca, itens } = await ler('https://music.youtube.com/playlist?list=OLAK5uy_mareAlta', { [`${YT}OLAK5uy_mareAlta`]: amostra('album') });
  assert.deepEqual([cabeca.titulo, cabeca.album], ['Maré Alta', true]);
  assert.deepEqual(itens.slice(0, 3).map((x) => [x.titulo, x.artista, x.album, x.faixa]), [['Domingo', 'Caju Norte', 'Maré Alta', 1], ['Quilômetro 40', 'Caju Norte', 'Maré Alta', 2], ['Maré Alta', 'Caju Norte', 'Maré Alta', 3]]);
});
test('Mix do YouTube: só as primeiras 50', async () => {
  const u = 'https://www.youtube.com/watch?v=m000AbCdEfG&list=RDm000AbCdEfG', { cabeca, itens } = await ler(u, { [u]: amostra('mix') });
  assert.deepEqual([cabeca.mix, cabeca.total, itens.length], [true, null, 50]);
});
test('SoundCloud: a segunda leitura dá nome, duração e gênero, e marca o que não está liberado', async () => {
  const u = 'https://soundcloud.com/lia-prado/sets/vento-leste', { cabeca, itens, avisos } = await ler(u, { [u]: { plana: amostra('nuvem'), detalhes: amostra('nuvem-detalhes'), erros: ['ERROR: [soundcloud] 903: This video is not available from your location due to geo restriction'] } });
  assert.deepEqual([cabeca.album, itens.length], [true, 6]);
  assert.ok(avisos.find((p) => p.itens).itens[0].lendo, 'a linha aparece antes do nome');
  assert.deepEqual([itens[0].titulo, itens[0].artista, itens[0].genero, itens[0].motivo], ['Maré Alta', 'Lia Prado', 'Indie', null]);
  assert.deepEqual([itens[1].motivo, itens[3].motivo], ['previa', 'regiao']);
  assert.ok(itens.every((x) => !x.lendo && x.videoId === null || x.videoId.startsWith('sc:')));
});
test('privada, vazia e só com removidas', async () => {
  const u = `${YT}PLabc123456`;
  await assert.rejects(ler(u, { [u]: 'ERROR: [youtube:tab] PLabc: YouTube said: The playlist does not exist.' }), { codigo: 'lista-fora' });
  await assert.rejects(ler(u, { [u]: [] }), { codigo: 'lista-vazia' });
  await assert.rejects(ler(u, { [u]: amostra('comum').filter((l) => JSON.parse(l).title === null) }), { codigo: 'lista-sem-musica' });
});
test('nomes estranhos não quebram nada', async () => {
  const { itens, cabeca } = await ler(`${YT}PLestranhos00`, { [`${YT}PLestranhos00`]: amostra('estranhos') });
  assert.equal(itens.length, 9);
  for (const x of itens) { assert.ok(x.titulo.length <= 300 && x.artista.length <= 300 && !/[\u0000-\u001f]/.test(x.titulo + x.artista)); }
  assert.equal(separarDono('Artista X - Canção - Parte 2', 'Artista X'), 'Canção - Parte 2');
  assert.equal(cabeca.titulo, 'Nomes <b>estranhos</b>/..');
});

test('"Música - Artista" ao contrário: quem publicou diz qual é o artista', () => {
  const f = (title, channel) => { const { titulo, artista } = arrumarInfo({ id: 'x', title, channel }); return [titulo, artista]; };
  assert.deepEqual(f('Maré Alta [CC-BY] - Lia Prado', 'Lia Prado'), ['Maré Alta [CC-BY]', 'Lia Prado']);
  assert.deepEqual(f('Lado B - Parte 2 - Lia Prado', 'Lia Prado - Topic'), ['Lado B - Parte 2', 'Lia Prado']);
  assert.deepEqual(f('Lia Prado - Maré Alta (Official Video)', 'Lia Prado'), ['Maré Alta', 'Lia Prado']);
  assert.deepEqual(f('Lia Prado - Maré Alta', 'Selo Qualquer'), ['Maré Alta', 'Lia Prado']);
  assert.deepEqual(f('Lia Prado - Lia Prado', 'Lia Prado'), ['Lia Prado', 'Lia Prado']);
});
test('SoundCloud: dá para começar antes de os nomes chegarem, e eles seguem para a fila', async (t) => {
  const u = 'https://soundcloud.com/lia-prado/sets/vento-leste', plana = amostra('nuvem').map((l) => { const j = JSON.parse(l); return JSON.stringify({ ...j, url: `https://api-v2.soundcloud.com/tracks/${j.id}`, webpage_url: `https://api-v2.soundcloud.com/tracks/${j.id}` }); });
  const seguiu = [], { p, chegou, lotes, y } = await mesa(t, { [u]: { plana, detalhes: amostra('nuvem-detalhes') } }, { fila: { juntar: async (l) => { lotes.push(l); return 'lote1'; }, completar: (id, l) => seguiu.push(...l.filter((x) => !x.lendo)), completou: (id) => seguiu.push(id) } });
  let solta; const de = y._ytdlp; y._ytdlp = async (a, o) => { if (!a.includes('--flat-playlist')) await new Promise((r) => { solta = r; }); return de(a, o); };
  const { id } = await p.ler(u); await esperar(() => chegou.lido && solta); assert.equal(chegou.completa, undefined);
  await p.comecar(id, { marcadas: [0, 1, 2, 3, 4, 5], modo: 'auto' });
  assert.deepEqual(lotes[0].itens.map((x) => x.url), [900, 901, 902, 903, 904, 905].map((n) => `sc-numero:${n}`));
  solta(); await esperar(() => seguiu.at(-1) === 'lote1');
  assert.deepEqual([seguiu[0].titulo, seguiu[0].videoId, seguiu[1].motivo], ['Maré Alta', 'sc:lia-prado/alta', 'previa']);
});
test('a leitura que acaba enquanto a fila é gravada também completa, e a gravação que falha não perde a escolha', async (t) => {
  const u = 'https://soundcloud.com/lia-prado/sets/vento-leste', seguiu = [];
  let gravar, solta, falha = true;
  const { p, chegou, y } = await mesa(t, { [u]: { plana: amostra('nuvem'), detalhes: amostra('nuvem-detalhes') } }, { fila: { juntar: async () => { if (falha) throw new Error('disco'); await new Promise((r) => { gravar = r; }); return 'lote1'; }, completar: (id, l) => seguiu.push(l.length), completou: (id) => seguiu.push(id) } });
  const de = y._ytdlp; y._ytdlp = async (a, o) => { if (!a.includes('--flat-playlist')) await new Promise((r) => { solta = r; }); return de(a, o); };
  const { id } = await p.ler(u), r = { marcadas: [0, 1, 2, 3, 4, 5], modo: 'auto' }; await esperar(() => chegou.lido && solta);
  await assert.rejects(p.comecar(id, r)); falha = false;
  const vai = p.comecar(id, r); await esperar(() => gravar); const a = [...p.seguindo]; assert.equal(a.length, 0);
  solta(); await new Promise((ok) => setTimeout(ok, 150)); gravar(); await vai;
  assert.equal(seguiu.at(-1), 'lote1'); assert.ok(seguiu[0] >= 6); assert.equal(p.seguindo.size, 0);
});
test('gênero: usa o que a pessoa já tem e não cria nomes parecidos', () => {
  assert.equal(converter('Hip-Hop', ['Rap', 'Rock']), 'Rap');
  assert.equal(converter('hip hop', ['Hip-Hop']), 'Hip-Hop');
  assert.equal(converter('Eletronica', ['Eletrônica']), 'Eletrônica');
  assert.equal(converter('Electronic', [], 'en'), 'Electronic');
  for (const x of ['', 'Music', 'Other', 'Coisa que não existe', 'Geral', '2024']) assert.equal(converter(x, ['Rock']), null, x);
});
test('gênero: o que já uso para o artista, só com maioria', () => {
  const m = [['Caju Norte', 'Samba'], ['caju norte', 'Samba'], ['Caju Norte feat. Lia', 'Pop'], ['Lia Prado', 'MPB'], ['Lia Prado', 'Pop']].map(([artista, genero]) => ({ artista, genero })), f = daBiblioteca(m);
  assert.deepEqual([f('CAJU NORTE'), f('Caju Norte ft. Alguém'), f('Lia Prado'), f('Ninguém'), f('')], ['Samba', 'Samba', null, null, null]);
  assert.deepEqual(artistasDe('Zé & Tião'), ['Zé & Tião']);
});
const mb = (...l) => ({ artists: l.map(([name, score, tags, aliases = []]) => ({ name, score, aliases: aliases.map((n) => ({ name: n })), tags: Object.entries(tags).map(([n, count]) => ({ name: n, count })) })) });
test('MusicBrainz: só responde com certeza', () => {
  assert.equal(lerMusicBrainz(mb(['Caju Norte', 100, { samba: 6, brazilian: 4, pagode: 1 }]), 'Caju Norte'), 'samba');
  assert.equal(lerMusicBrainz(mb(['Outro Nome', 100, { samba: 6 }]), 'Caju Norte'), null, 'artista parecido não vale');
  assert.equal(lerMusicBrainz(mb(['CN', 100, { rock: 6 }, ['Caju Norte']]), 'Caju Norte'), 'rock');
  assert.equal(lerMusicBrainz(mb(['Caju Norte', 100, { rock: 3, samba: 3 }]), 'Caju Norte'), null, 'empate');
  assert.equal(lerMusicBrainz(mb(['Caju Norte', 100, { funk: 9 }]), 'Caju Norte'), null, 'palavra com dois sentidos');
  assert.equal(lerMusicBrainz(mb(['Lia', 100, { rock: 2 }], ['Lia', 98, { samba: 2 }]), 'Lia'), null, 'dois artistas com o mesmo nome');
  assert.equal(lerMusicBrainz({ error: 'busy' }, 'Lia'), null);
});
test('MusicBrainz: um pedido por vez, identificado, com espera, memória e sem e-mail', async (t) => {
  const pasta = await pastaTemp(t), horas = [], agentes = [];
  let ocupado = 1;
  const buscar = async (u, o) => { horas.push(Date.now()); agentes.push(o.headers['User-Agent']); if (ocupado-- > 0) return Response.json({ error: 'The MusicBrainz web server is currently busy.' }, { status: 503 }); return Response.json(mb([/artist:"([^"]+)"/.exec(u.searchParams.get('query'))[1], 100, { samba: 5 }])); };
  const m = new MusicBrainz({ versao: '1.1.3', pasta, buscar, espera: 40, recuo: 60 });
  assert.deepEqual(await Promise.all([m.familia('A'), m.familia('B'), m.familia('A'), m.familia('C')]), ['samba', 'samba', 'samba', 'samba']);
  assert.equal(horas.length, 4);
  for (let i = 1; i < horas.length; i++) assert.ok(horas[i] - horas[i - 1] >= 38, `${horas[i] - horas[i - 1]}`);
  assert.equal(agentes[0], 'MedusaPlayer/1.1.3 ( https://github.com/Mendes-Cejota/medusa-player )');
  await esperar(() => fsp.stat(path.join(pasta, 'musicbrainz.json')).then(() => true, () => false));
  const n = new MusicBrainz({ versao: '1.1.3', pasta, buscar: async () => { throw new Error('não devia perguntar'); } });
  assert.equal(await n.familia('a'), 'samba');
  const fora = new MusicBrainz({ versao: '1', pasta: path.join(pasta, 'x'), buscar: async () => { throw new Error('x'); }, espera: 1, recuo: 1 });
  await assert.rejects(fora.familia('Z'), { codigo: 'mb-ocupado' });
});
test('ordem das sugestões: biblioteca, site, MusicBrainz e, na dúvida, Geral', async () => {
  const r = {}, perguntou = [];
  await sugerir({ itens: [['Caju Norte', 'Rock'], ['Lia Prado', 'Hip-hop & Rap'], ['Nilo Serra', 'Music'], ['Vera Luz', ''], ['', '']].map(([artista, genero], i) => ({ i, artista, genero })), musicas: [{ artista: 'Caju Norte', genero: 'Samba' }, { artista: 'X', genero: 'Rap' }], meus: ['Samba', 'Rap'], idioma: 'pt-BR',
    mb: { familia: async (a) => { perguntou.push(a); if (a === 'Vera Luz') throw new Error('fora'); return 'forro'; } }, aoAchar: (l) => { for (const x of l) r[x.i] = x.genero; } });
  assert.deepEqual(r, { 0: 'Samba', 1: 'Rap', 2: 'Forró', 3: '', 4: '' });
  assert.deepEqual(perguntou, ['Nilo Serra', 'Vera Luz']);
});

async function mesa(t, respostas, op = {}) {
  const raiz = await pastaTemp(t), b = new Biblioteca({ raiz, disponivel: async () => true, lixeira: (p) => fsp.rm(p) });
  await b.abrir();
  const chegou = {}, lotes = [], y = siteFalso(respostas);
  const p = new Playlists({ youtube: y, bib: () => b, idioma: () => 'pt-BR', formato: () => 'mp3', miniaturas: new Miniaturas({ buscar: async () => new Response('x') }), mb: { familia: async () => null }, fila: { juntar: async (l) => { lotes.push(l); return 'lote1'; } }, ...op,
    mandar: (m) => { for (const [k, v] of Object.entries(m)) chegou[k] = Array.isArray(v) ? [...(chegou[k] ?? []), ...v] : v; } });
  return { b, p, chegou, lotes, y };
}
const poe = (b, x) => { const id = `m${Object.keys(b.dados.musicas).length}`; b.dados.musicas[id] = { id, caminho: `Generos/${x.genero || 'X'}/${id}.mp3`, genero: '', album: '', ...x }; return id; };
test('já está no Medusa: primeiro o endereço, depois artista, título e duração', async (t) => {
  const { b } = await mesa(t, {});
  const a = poe(b, { titulo: 'Outro nome', artista: 'Z', videoId: 'abc', duracao: 100 }), d = poe(b, { titulo: 'Domingo', artista: 'Caju Norte', duracao: 200 });
  assert.equal(b.acharIgual({ videoId: 'abc', titulo: 'q', artista: 'q', duracao: 9 }).id, a);
  assert.equal(b.acharIgual({ videoId: 'n', titulo: 'domingo', artista: 'CAJU NORTE', duracao: 202 }).id, d);
  for (const x of [{ titulo: 'Domingo (Remix)', duracao: 200 }, { titulo: 'Domingo ao vivo', duracao: 201 }, { titulo: 'Domingo', duracao: 260 }, { titulo: 'Domingo', duracao: 0 }]) assert.equal(b.acharIgual({ videoId: 'n', artista: 'Caju Norte', ...x }), null, x.titulo);
});
test('escolher: 500 músicas em pouco tempo, e a escolha da pessoa vale mais que a sugestão', async (t) => {
  const base = JSON.parse(amostra('comum')[0]), muitas = Array.from({ length: 520 }, (_, i) => JSON.stringify({ ...base, id: `x${String(i).padStart(10, '0')}`, title: `Faixa ${i}`, channel: `Artista ${i % 40}`, playlist_index: i + 1 })), u = `${YT}PLgrande00000`;
  const { b, p, chegou, lotes } = await mesa(t, { [u]: muitas });
  for (let i = 0; i < 4000; i++) poe(b, { titulo: `Velha ${i}`, artista: `Artista ${i % 900}`, duracao: 200, genero: i % 2 ? 'Rock' : 'Samba' });
  const ja = poe(b, { titulo: 'x', artista: 'y', videoId: 'x0000000007', duracao: 10 }), antes = Date.now();
  const { id } = await p.ler(u);
  await esperar(() => chegou.generosProntos);
  assert.ok(Date.now() - antes < 3000, `${Date.now() - antes} ms`);
  assert.equal(chegou.itens.length, 520); assert.equal(chegou.itens[7].tenho, ja);
  assert.ok(chegou.itens.every((x) => !('url' in x) && x.baixavel));
  await assert.rejects(p.comecar(id, { marcadas: [], modo: 'auto' }), { codigo: 'lista-nada-marcado' });
  await assert.rejects(p.comecar(id + 1, { marcadas: [1], modo: 'auto' }), { codigo: 'pedido-invalido' });
  const r = await p.comecar(id, { marcadas: [0, 1, 2], modo: 'auto', generos: { 1: 'Samba', 2: '' }, letras: true, playlist: { nome: 'Churrasco' } });
  assert.equal(r.lote, 'lote1');
  const l = lotes[0];
  assert.deepEqual(l.itens.map((x) => [x.i, x.estado, x.genero ?? null, x.de ?? null]), [[0, 'fila', 'Samba', 'sugestao'], [1, 'fila', 'Samba', 'pessoa'], [2, 'fila', '', 'pessoa'], [7, 'tenho', 'Rock', 'sugestao']]);
  assert.deepEqual([l.playlist, l.letras], [{ nome: 'Churrasco' }, true]);
});
test('nome que já existe: pergunta, junta ou cria outra; sem espaço: avisa antes', async (t) => {
  const u = `${YT}PLchurrasco00`, { b, p, chegou, lotes } = await mesa(t, { [u]: amostra('comum') });
  await b.criar('playlists', 'Churrasco de domingo');
  const de = async () => { delete chegou.lido; const { id } = await p.ler(u); await esperar(() => chegou.lido); return id; };
  const r = { marcadas: [0], modo: 'geral', playlist: { nome: 'Churrasco de domingo' } };
  let id = await de();
  assert.deepEqual(await p.comecar(id, r), { existe: { nome: 'Churrasco de domingo', total: 0 } });
  await p.comecar(id, { ...r, playlist: { ...r.playlist, se: 'juntar' } });
  assert.ok(lotes[0].playlist.id);
  id = await de(); await p.comecar(id, { ...r, playlist: { ...r.playlist, se: 'outra' } });
  assert.deepEqual(lotes[1].playlist, { nome: 'Churrasco de domingo 2' });
  const antigo = fsp.statfs; t.after(() => { fsp.statfs = antigo; }); fsp.statfs = async () => ({ bavail: 10, bsize: 1000 });
  id = await de(); const s = await p.comecar(id, { ...r, playlist: null });
  assert.ok(s.falta && s.livre === 10000 && s.precisa > s.livre && lotes.length === 2);
});
test('capinhas: só dos sites certos', async () => {
  const pedidos = [], m = new Miniaturas({ buscar: async (u) => { pedidos.push(String(u)); return new Response('abc', { headers: { 'content-type': 'image/jpeg' } }); } });
  m.lembrar([{ videoId: 'sc:a/b', capa: 'https://mau.io/x.jpg' }, { videoId: 'sc:a/c', capa: 'https://i1.sndcdn.com/x.jpg' }, { videoId: 'sc:a/d', capa: 'file:///etc/passwd' }]);
  assert.deepEqual([await m.de('sc:a/b'), await m.de('sc:a/d'), await m.de('../x')], [null, null, null]);
  assert.equal((await m.de('sc:a/c')).tipo, 'image/jpeg'); assert.equal((await m.de('dAbCdEfGh12')).tipo, 'image/jpeg');
  assert.deepEqual(pedidos, ['https://i1.sndcdn.com/x.jpg', 'https://i.ytimg.com/vi/dAbCdEfGh12/mqdefault.jpg']);
});
