// Quando o YouTube limita a internet da pessoa. Respostas gravadas e um yt-dlp de mentira: nada aqui fala com o site.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import { YouTube, classificar } from '../src/download/youtube.js';
import { Controle } from '../src/download/controle.js';
import { Respostas } from '../src/download/respostas.js';
import { Fila, contar } from '../src/download/fila.js';
import { Fotos } from '../src/download/fotos.js';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { segundosPara } from '../src/interface/js/estimativa.js';
import { audio, pastaTemp, tom, audiosReais } from './apoio.js';
import { erro, esperar } from './apoio-playlist.js';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const ROBO = 'ERROR: [youtube] %: Sign in to confirm you’re not a bot. Use --cookies-from-browser or --cookies for the authentication. See  https://github.com/yt-dlp/yt-dlp/wiki/FAQ', CHEIO = 'ERROR: unable to download video data: HTTP Error 429: Too Many Requests';
const vid = (n) => `faixaAAAA${String(n).padStart(2, '0')}`, L = (n) => `https://www.youtube.com/watch?v=${vid(n)}`;

// O app de mentira: o mesmo controle, as mesmas respostas guardadas e a fila, com o módulo trocado por um script.
async function app(t, { minuto = 60000, op = {} } = {}) {
  // Fecha antes de a pasta ser apagada.
  const m = { avisos: [], letras: [], fotos: [], livres: 0 }; t.after(() => m.fila && m.fechar());
  const base = m.base = await pastaTemp(t), p = (n) => path.join(base, n);
  await Promise.all(['casa', 'dados', 'site'].map((n) => fsp.mkdir(p(n))));
  const som = await tom(p('som.mp3'), {}, { segundos: 1 });
  for (let n = 0; n < 12; n++) await fsp.writeFile(p(`site/${vid(n)}.json`), JSON.stringify({ id: vid(n), title: `Lia Prado - Faixa ${n}`, channel: 'Lia Prado', channel_id: `UC${'a'.repeat(22)}`, duration: 1, description: 'A letra está aqui', extractor_key: 'Youtube', formats: [{ format_id: '140', url: `https://x/?expire=${Math.round(Date.now() / 1000) + 20000}` }] }));
  await fsp.writeFile(p('site/nuvem.json'), JSON.stringify({ id: '55', title: 'Nuvem', uploader: 'Davi', duration: 1, extractor_key: 'Soundcloud', formats: [{ format_id: 'http', acodec: 'mp3' }] }));
  // bloqueia: "busca", "baixar" ou "tudo", e quantas vezes.
  await fsp.writeFile(p('yt-dlp'), `#!/bin/bash
case "$*" in *--version*) echo 2026.01.01; exit 0;; esac
u="\${!#}"; tipo=busca; json=
while [ $# -gt 0 ]; do [ "$1" = -o ] && { saida="$2"; tipo=baixar; }; [ "$1" = --load-info-json ] && json="$2"; shift; done
case "$u" in *soundcloud*) id=nuvem;; *watch*) id="\${u##*v=}";; *) id=$(grep -oE 'faixaAAAA[0-9]{2}' "$json" | head -1);; esac
echo "$tipo $id $([ -n "$json" ] && echo guardada || echo consulta)" >> "${base}/log"
if [ $id != nuvem ] && [ -f "${base}/bloqueia" ]; then read qual < "${base}/bloqueia"; if [ $qual = tudo ] || [ $qual = $tipo ] || [ "$qual" = "$tipo:$id" ]; then [ $tipo = baixar ] && { echo "MEDUSA 50 100 NA"; echo parte > "\${saida//%(ext)s/part}"; }; sed "s/%/$id/" "${base}/erro" >&2; exit 1; fi; fi
[ $tipo = busca ] && { cat "${base}/site/$id.json"; exit 0; }
echo "MEDUSA 50 100 NA"; cp "${som}" "\${saida//%(ext)s/mp3}"
`, { mode: 0o755 });
  await fsp.writeFile(p('erro'), ROBO);
  m.bloquear = (qual, texto = ROBO) => Promise.all([fsp.writeFile(p('bloqueia'), `${qual}\n`), fsp.writeFile(p('erro'), texto)]);
  m.liberar = () => fsp.rm(p('bloqueia'), { force: true });
  m.log = async () => (await fsp.readFile(p('log'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean);
  m.abrir = async () => {
    m.controle = new Controle({ pasta: p('dados'), minuto, folga: [0, 1], ocupado: () => m.fila?.temYouTube() ?? false });
    m.controle.ao('livre', () => { m.livres++; });
    m.respostas = new Respostas(p('dados/respostas'));
    m.youtube = new YouTube({ controle: m.controle, respostas: m.respostas, embutido: p('yt-dlp'), pastaModulo: p('dados/modulo'), temporaria: p('dados/tmp'), audio, node: process.execPath, espera: 1 });
    m.youtube.capa = async () => null;
    m.bib = new Biblioteca({ raiz: p('casa'), disponivel: async () => true, lixeira: (x) => fsp.rm(x) }); await m.bib.abrir();
    m.bib.letras = { salvar: async (id, l) => { m.letras.push([id, l]); } };
    m.fila = new Fila({ pasta: p('dados'), youtube: m.youtube, controle: m.controle, mb: { familia: async () => null }, bib: () => m.bib, idBib: () => 'b1', disponivel: () => true, formato: () => 'mp3', idioma: () => 'pt-BR', avisar: (x) => { m.avisos.push(structuredClone(x)); m.controle.talvezLivre(); }, letras: (ids, jeito) => m.letras.push([ids, jeito]), procurarFotos: (l) => m.fotos.push(...l), intervalo: 1, unidade: 1, pausa: [1, 2], pausaLonga: [2, 3], ...op });
  };
  m.fechar = async () => { m.controle.parar(); await m.fila.encerrar(); };
  // O tempo passa sem esperar de verdade.
  m.passar = (min) => { for (const k of ['ultima', 'ate', 'devagarAte']) if (m.controle.d[k]) m.controle.d[k] -= min * minuto; m.controle._marcar(); };
  await m.abrir();
  return m;
}
const musicas = (m) => Object.values(m.bib.dados.musicas).map((x) => x.videoId).sort();
const playlist = (m, n, extra = {}) => m.fila.juntar({ cabeca: { titulo: 'Festa', site: 'youtube', album: false }, itens: Array.from({ length: n }, (_, i) => ({ i, videoId: vid(i), url: L(i), titulo: `Faixa ${i}`, artista: 'Lia Prado', duracao: 1, estado: 'fila' })), modo: 'geral', genero: '', playlist: { nome: 'Festa' }, letras: true, ...extra });
const pedido = (extra = {}) => ({ meta: { titulo: 'Meu nome', artista: 'Lia Prado', artistas: ['Lia Prado'], genero: 'Brega', album: 'Meu álbum' }, playlists: ['Domingo'], deNovo: false, letra: null, procurarLetra: true, foto: null, procurarFoto: true, ...extra });

test('cada problema com o próprio nome', () => {
  assert.equal(classificar(ROBO), 'youtube-bloqueou'); assert.equal(classificar(CHEIO), 'site-espere');
  assert.equal(classificar('ERROR: [youtube] x: Video unavailable. This video has been removed by the uploader'), 'video-indisponivel');
  assert.equal(classificar('ERROR: Failed to resolve (Temporary failure in name resolution)'), 'sem-internet');
  assert.equal(classificar('ERROR: unable to download video data: HTTP Error 403: Forbidden'), 'youtube-recusou');
});

test('espera 5, 15, 30, 60 e depois 120 minutos, e uma música que baixa zera a conta', async (t) => {
  const pasta = await pastaTemp(t), c = new Controle({ pasta }), vistas = [], passa = () => { c.d.ate = 1; }; t.after(() => c.parar());
  for (let i = 0; i < 7; i++) { await assert.rejects(c.usar(async () => { throw erro('youtube-bloqueou'); }), { codigo: 'youtube-bloqueou' }); vistas.push(Math.round(c.falta() / 60000)); passa(); }
  assert.deepEqual(vistas, [5, 15, 30, 60, 120, 120, 120]);
  c.baixou(); assert.ok(c.devagar(), 'depois de liberar, continua devagar'); c.bloqueou(); assert.equal(Math.round(c.falta() / 60000), 5);
});
test('"Tentar agora" só vale alguns minutos depois da última tentativa', async (t) => {
  const c = new Controle({ minuto: 30 }); t.after(() => c.parar()); c.bloqueou();
  const s = c.situacao(); assert.ok(s.tentarEm < s.ate); assert.throws(() => c.tentarAgora(), { codigo: 'pedido-invalido' }); assert.ok(c.bloqueado());
  await dormir(95); c.tentarAgora(); assert.ok(!c.bloqueado());
});
test('um pedido de cada vez, a pessoa na frente, e nenhum durante o bloqueio', async (t) => {
  const c = new Controle({ folga: [0, 1] }), ordem = []; t.after(() => c.parar()); let juntos = 0, maior = 0;
  const f = (n) => async () => { juntos++; maior = Math.max(maior, juntos); await dormir(10); ordem.push(n); juntos--; };
  await Promise.all([c.usar(f('1')), c.usar(f('fila'), { prioridade: 'fila' }), c.usar(f('pessoa'))]);
  assert.deepEqual([ordem, maior], [['1', 'pessoa', 'fila'], 1]);
  let pedidos = 0; const esperam = [c.usar(async () => { await dormir(5); throw erro('youtube-bloqueou'); }), c.usar(async () => { pedidos++; }), c.usar(async () => { pedidos++; }, { prioridade: 'fila' })];
  assert.ok((await Promise.allSettled(esperam)).every((r) => r.reason?.codigo === 'youtube-bloqueou'));
  await assert.rejects(c.usar(async () => { pedidos++; }, { prioridade: 'fundo' }), { codigo: 'youtube-depois' }); assert.equal(pedidos, 0);
});

test('bloqueio na busca: a música fica guardada e baixa sozinha quando libera', async (t) => {
  const m = await app(t); await m.bloquear('busca');
  await assert.rejects(m.youtube.info(L(1), {}), { codigo: 'youtube-bloqueou' });
  const id = await m.fila.juntarUma({ url: L(1), videoId: vid(1) }), s = m.fila.ver();
  assert.ok(s.youtube.ate > Date.now() && s.youtube.tentarEm < s.youtube.ate); assert.deepEqual([s.faltam, s.lotes[0].uma, s.lotes[0].soLink, m.fila.ocupada()], [1, true, true, false]);
  await assert.rejects(m.youtube.info(L(2), {}), { codigo: 'youtube-bloqueou' }); await assert.rejects(m.youtube.textos(vid(3), {}), { codigo: 'youtube-depois' });
  await dormir(40); assert.equal((await m.log()).length, 1, 'nenhum pedido durante o bloqueio');
  await m.liberar(); m.passar(6); await esperar(() => m.avisos.some((a) => a.fim === id));
  assert.deepEqual(musicas(m), [vid(1)]); assert.equal(Object.values(m.bib.dados.musicas)[0].titulo, 'Faixa 1'); assert.ok((await audiosReais(path.join(m.base, 'casa')))[0].startsWith('Geral/'));
  assert.equal(m.controle.d.vezes, 0); assert.ok(m.livres > 0); assert.equal(m.letras.at(-1)[1], 'nova');
});
for (const texto of [ROBO, CHEIO]) test(`bloqueio no meio do download (${classificar(texto)}): vale tudo o que a pessoa respondeu`, async (t) => {
  const m = await app(t), letra = { linhas: ['oi'], tempos: null }, pasta = await m.youtube.pastaNova(), site = path.join(pasta, 's.json'), info = await m.youtube.info(L(2), { guardar: site });
  await m.bloquear('baixar', texto);
  await assert.rejects(m.youtube.baixar({ info, meta: {}, formato: 'mp3', pasta, respostaDoSite: site }), (e) => ['youtube-bloqueou', 'site-espere'].includes(e.codigo));
  const novo = { url: L(2), videoId: vid(2), titulo: 'Meu nome', artista: 'Lia Prado', duracao: 1 }, id = await m.fila.juntarUma({ ...novo, pedido: pedido({ letra, procurarLetra: false }) });
  assert.equal(await m.fila.juntarUma({ ...novo, pedido: pedido({ letra, procurarLetra: false }) }), id, 'pedida duas vezes, baixa uma');
  await m.fechar(); await m.abrir(); m.fila.retomar(); assert.ok(m.controle.bloqueado(), 'a espera continua ao abrir de novo');
  const n = (await m.log()).length; await dormir(40); assert.equal((await m.log()).length, n);
  await m.liberar(); m.passar(4); m.controle.tentarAgora(); await esperar(() => m.avisos.some((a) => a.fim === id));
  const [x] = Object.values(m.bib.dados.musicas); assert.deepEqual([x.titulo, x.genero, x.artista, x.videoId, x.album], ['Meu nome', 'Brega', 'Lia Prado', vid(2), 'Meu álbum']);
  assert.ok(m.bib.acharPlaylist('Domingo').musicas.includes(x.id)); assert.ok(m.bib.acharAlbum('Meu álbum')); assert.deepEqual(m.letras, [[x.id, letra]]); assert.equal(m.fotos[0].nome, 'Lia Prado');
  assert.equal((await audiosReais(path.join(m.base, 'casa'))).length, 1); assert.deepEqual((await m.log()).slice(n), [`baixar ${vid(2)} guardada`], 'a resposta guardada ainda vale: nem consulta de novo');
});
test('a música chegou por outro caminho enquanto esperava: não baixa de novo, mas vai para a playlist pedida', async (t) => {
  const m = await app(t); m.controle.bloqueou();
  const id = await m.fila.juntarUma({ url: L(4), videoId: vid(4), titulo: 'Meu nome', artista: 'Lia Prado', duracao: 1, pedido: pedido() }), ja = await m.bib.adicionarArquivo(await tom(path.join(m.base, 'c.mp3')), { titulo: 'Meu nome', artista: 'Lia Prado', genero: '', duracao: 1, videoId: vid(4) });
  m.passar(6); await esperar(() => m.avisos.some((a) => a.fim === id)); assert.equal((await m.log()).length, 0); assert.deepEqual(m.bib.acharPlaylist('Domingo').musicas, [ja.id]); assert.equal(musicas(m).length, 1);
});

test('bloqueio no meio da playlist, com fechar e abrir: nada se perde, nada baixa duas vezes, e o SoundCloud continua', async (t) => {
  const m = await app(t); await m.bloquear(`baixar:${vid(2)}`);
  const id = await playlist(m, 6), nuvem = await m.fila.juntar({ cabeca: { titulo: 'Nuvem', site: 'soundcloud', album: false }, itens: [{ i: 0, videoId: 'sc-davi/nuvem', url: 'https://soundcloud.com/davi/nuvem', titulo: 'Nuvem', artista: 'Davi', duracao: 1, estado: 'fila' }], modo: 'geral', genero: '', playlist: null, letras: false });
  await esperar(() => m.avisos.some((a) => a.fim === nuvem)); assert.ok(m.controle.bloqueado());
  const s = m.fila.ver(), l = s.lotes.find((x) => x.id === id); assert.deepEqual(l.conta, { total: 6, prontas: 2, tenho: 0, falhas: 0, faltam: 4 }); assert.ok(s.youtube && !s.youtube.outras);
  assert.ok(m.avisos.some((a) => a.youtube?.outras), 'enquanto há SoundCloud, ele avisa que essas continuam');
  const n = (await m.log()).length; await dormir(50); assert.equal((await m.log()).length, n);
  await m.fechar(); await m.abrir(); m.avisos.length = 0; m.fila.retomar(); await dormir(30); assert.equal((await m.log()).length, n); assert.ok(m.fila.ver().youtube);
  // Na volta ainda está bloqueado: uma música só faz o teste, e a espera cresce.
  m.passar(6); await esperar(() => m.controle.d.vezes === 2); assert.equal((await m.log()).length, n + 1, 'uma música só'); assert.equal(Math.round(m.controle.falta() / 60000), 15);
  await m.liberar(); m.passar(16); await esperar(() => m.avisos.some((a) => a.fim === id));
  assert.deepEqual(m.bib.acharPlaylist('Festa').musicas.map((x) => m.bib.dados.musicas[x].videoId), [0, 1, 2, 3, 4, 5].map(vid));
  assert.equal(musicas(m).length, 7); assert.equal((await audiosReais(path.join(m.base, 'casa'))).length, 7);
  const log = await m.log(); for (let i = 0; i < 6; i++) { assert.equal(log.filter((x) => x === `busca ${vid(i)} consulta`).length, 1, 'uma consulta por música'); assert.equal(log.filter((x) => x.startsWith(`baixar ${vid(i)}`)).length, i === 2 ? 3 : 1); }
  assert.ok(m.controle.devagar()); assert.equal(m.controle.d.vezes, 0); assert.equal(m.avisos.filter((a) => a.fim === id).length, 1);
});
test('a espera vence antes de a fila terminar de anotar o bloqueio: ele conta uma vez só', async (t) => {
  const m = await app(t); await m.bloquear(`baixar:${vid(1)}`);
  let pulou = false; m.controle.ao('mudou', () => { if (m.controle.d.vezes === 1 && !pulou) { pulou = true; fs.rmSync(path.join(m.base, 'bloqueia'), { force: true }); queueMicrotask(() => m.passar(6)); } });
  const id = await playlist(m, 3); await esperar(() => m.avisos.some((a) => a.fim === id));
  assert.ok(pulou); assert.equal(m.controle.d.vezes, 0); assert.equal(musicas(m).length, 3);
});
test('cancelar durante a espera tira a música e não deixa nada para trás', async (t) => {
  const m = await app(t); m.controle.bloqueou(); const id = await m.fila.juntarUma({ url: L(1), videoId: vid(1), pedido: pedido() });
  await m.fila.cancelar(id, { apagar: false }); await m.liberar(); m.passar(6); await dormir(40); assert.deepEqual([(await m.log()).length, m.fila.ver().lotes.length, musicas(m).length], [0, 0, 0]);
});

test('letra e foto aproveitam o que já veio, e a busca repetida usa a resposta guardada', async (t) => {
  const m = await app(t); await m.youtube.info(L(5), {}); await m.youtube.info(L(5), {});
  const r = await m.youtube.textos(vid(5), {}); assert.equal(r.descricao, 'A letra está aqui'); assert.equal((await m.youtube.canalDe(vid(5))).nome, 'Lia Prado');
  assert.deepEqual(await m.log(), [`busca ${vid(5)} consulta`]);
  // Com downloads pela frente, a foto espera em vez de desistir.
  m.controle.ocupado = () => true; const f = new Fotos({ youtube: m.youtube, mb: { agente: 'x', consultar: async () => ({}) }, buscar: async () => { throw new Error('sem rede'); } });
  await assert.rejects(f.procurar({ nome: 'Lia Prado', musicas: [{ titulo: 'x', videoId: vid(6) }] }), { codigo: 'youtube-depois' });
  // Vencida, serve para a letra, mas não para baixar.
  const a = m.respostas.arquivo(vid(5)), j = JSON.parse(await fsp.readFile(a)); j.medusa.vence = 1; await fsp.writeFile(a, JSON.stringify(j));
  assert.equal(await m.respostas.viva(vid(5)), null); await m.respostas.limpar(); const c = await m.respostas.ler(vid(5)); assert.ok(c.description && !c.formats);
});
test('tempo estimado: conta a pausa, e playlist grande leva mais', () => {
  const um = (n, x = {}) => segundosPara(n, { total: n, ...x }) / n;
  assert.ok(um(10) > 12 && um(10) < 30); assert.ok(um(60) > um(40)); assert.ok(um(10, { devagar: true }) > um(10)); assert.equal(segundosPara(0, { total: 3 }), 0);
});

/* ---------- módulo de download ---------- */
async function modulo(t, { versao = '2026.05.05', corpo, soma } = {}) {
  const base = await pastaTemp(t), fazer = (v) => `#!/bin/bash\necho ${v}\n`, novo = Buffer.from(corpo ?? fazer(versao)), x = { pedidos: 0, baixou: 0 };
  await fsp.writeFile(path.join(base, 'yt'), fazer('2026.01.01'), { mode: 0o755 });
  x.y = new YouTube({ embutido: path.join(base, 'yt'), pastaModulo: path.join(base, 'mod'), temporaria: base, node: process.execPath, buscar: async (u) => {
    u = String(u); if (u.endsWith('/latest')) { x.pedidos++; return { url: `https://github.com/yt-dlp/yt-dlp/releases/tag/${versao}` }; }
    if (u.endsWith('SHA2-256SUMS')) return new Response(['yt-dlp_linux', 'yt-dlp_linux_aarch64'].map((n) => `${soma ?? crypto.createHash('sha256').update(novo).digest('hex')}  ${n}`).join('\n'));
    x.baixou++; return new Response(novo);
  } });
  x.config = { d: { moduloSozinho: true, modulo: {} }, mudar(p) { Object.assign(this.d, p); } }; x.vez = (o) => x.y.rotina({ config: x.config, ...o }); return x;
}
test('módulo: confere uma vez por dia e atualiza sozinho', async (t) => {
  const x = await modulo(t); assert.equal(await x.vez({ ocupado: () => true }), 'ocupado'); assert.equal(await x.vez(), 'atualizado'); assert.equal((await x.y.modulo()).versao, '2026.05.05');
  assert.equal(await x.vez(), 'conferido'); assert.equal(x.pedidos, 1); x.config.d.modulo.quando -= 864e5 + 1; assert.equal(await x.vez(), 'igual'); assert.deepEqual([x.pedidos, x.baixou], [2, 1]);
  x.config.d.modulo = {}; x.config.d.moduloSozinho = false; assert.equal(await x.vez(), 'desligado'); assert.equal(x.pedidos, 2);
});
test('módulo: soma errada ou versão que não abre não entram, e a que parou de abrir volta para a anterior', async (t) => {
  const a = await modulo(t, { soma: 'a'.repeat(64) }); t.mock.method(console, 'error', () => {}); assert.equal(await a.vez(), 'falhou'); assert.equal((await a.y.modulo()).versao, '2026.01.01');
  const b = await modulo(t, { corpo: '#!/bin/bash\nexit 1\n' }); assert.equal(await b.vez(), 'falhou'); assert.equal(b.config.d.modulo.ruim, '2026.05.05'); b.config.d.modulo.quando = 0; assert.equal(await b.vez(), 'igual'); assert.equal(b.baixou, 1, 'não baixa de novo a que não abriu');
  const c = await modulo(t); await c.vez(); await fsp.writeFile(c.y.anterior, '#!/bin/bash\necho 2026.03.03\n', { mode: 0o755 }); await fsp.rm(c.y.atualizado); await fsp.writeFile(c.y.atualizado, 'quebrado', { mode: 0o755 }); c.y._modulo = null; assert.equal((await c.y.modulo()).versao, '2026.03.03');
});
