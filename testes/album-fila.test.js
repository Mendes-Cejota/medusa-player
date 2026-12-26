import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pastaTemp, tom, audio } from './apoio.js';
import { Biblioteca } from '../src/principal/biblioteca.js';

// O tocador de verdade, com um som de mentira no lugar do navegador.
class Som extends EventTarget { paused = true; ended = false; currentTime = 0; readyState = 4; duration = 200; src = ''; error = null; async play() { this.paused = false; } pause() { this.paused = true; } load() { this.currentTime = 0; } removeAttribute() { this.src = ''; } }
const NO = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : NO), apply: () => NO, construct: () => NO, set: () => true });
let som; const sessoes = [];
Object.defineProperty(globalThis, 'navigator', { value: { mediaSession: { setActionHandler() {}, setPositionState() {} } }, configurable: true });
Object.assign(globalThis, { Audio: class extends Som { constructor() { super(); som = this; } }, AudioContext: NO, MediaMetadata: class {}, matchMedia: () => ({ matches: false, addEventListener() {} }), document: NO, addEventListener() {}, medusa: { sessao: (s) => sessoes.push(structuredClone(s)), tocando() {}, config() {}, biblioteca: { tocou() {} } } });
globalThis.window = globalThis;
// O tocador se redesenha para sempre: esses relógios não podem segurar o teste.
const st = globalThis.setTimeout; globalThis.setTimeout = (...a) => { const x = st(...a); x.unref?.(); return x; };
const { E } = await import('../src/interface/js/nucleo.js');
const { limparMixer } = await import('../src/principal/mixer-dados.js'); E.mixer = limparMixer({});
const P = await import('../src/interface/js/tocador.js');
const F = await import('../src/interface/js/fila-tocador.js');

const ids = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
function cena(listas = { a: 3, b: 3, c: 2 }) {
  const musicas = Object.fromEntries(Object.entries(listas).flatMap(([p, n]) => ids(p, n)).map((id) => [id, { id, titulo: id, artista: 'x', album: id[0], duracao: 100, mtime: 1 }]));
  E.bib = { disponivel: true, dados: { musicas, albuns: {}, playlists: {}, favoritos: [], historico: [] } };
  P.restaurar(null);
}
const fila = () => P.T.fila.join(' ');

test('álbum no fim da fila: a música não para, e Desfazer tira só ele', async () => {
  cena(); await P.tocarLista(ids('a', 3), 1); som.currentTime = 30;
  const src = som.src, m = P.porVarias(ids('b', 3));
  assert.deepEqual([fila(), P.atual().id, P.tocando(), som.src === src, som.currentTime], ['a1 a2 a3 b1 b2 b3', 'a2', true, true, 30]);
  P.desfazerVarias(m); assert.equal(fila(), 'a1 a2 a3');
});
test('Desfazer depois de a fila mudar, com repetidas', async () => {
  cena(); await P.tocarLista(ids('a', 3), 0);
  P.porVarias(['b1', 'b2']); const m = P.porVarias(['b1', 'b2', 'a3']);
  P.moverNaFila(5, -1); P.moverNaFila(4, -1); // b1 da segunda leva sobe
  P.tirarDaFila(P.T.fila.lastIndexOf('b2')); // tirou na mão uma das dela
  P.porNaFila('c1', true); P.irPara(1);
  P.desfazerVarias(m);
  assert.equal([...P.T.fila].sort().join(' '), 'a1 a2 a3 b1 b2 c1'); assert.equal(P.atual().id, 'c1');
  P.desfazerVarias(m); assert.equal(P.T.fila.length, 6, 'desfazer de novo não tira mais nada');
});
test('Desfazer com a música do álbum tocando: ela fica até acabar', async () => {
  cena(); await P.tocarLista(['a1'], 0); const m = P.porVarias(ids('b', 3)); P.irPara(2); await new Promise((r) => setImmediate(r));
  som.currentTime = 5; P.desfazerVarias(m); assert.deepEqual([fila(), P.atual().id, P.tocando()], ['a1 b2', 'b2', true]);
});
test('Desfazer com aleatório ligado e depois desligado', async () => {
  cena(); await P.tocarLista(ids('a', 3), 0); P.aleatorio(true);
  const m = P.porVarias(['b1', 'b2', 'a1']); assert.deepEqual(P.T.fila.slice(-3), ['b1', 'b2', 'a1']);
  P.aleatorio(false); assert.equal(fila(), 'a1 a2 a3 b1 b2 a1'); P.desfazerVarias(m); assert.equal(fila(), 'a1 a2 a3');
  P.aleatorio(true); const n = P.porVarias(['b3']); P.desfazerVarias(n); P.aleatorio(false); assert.equal(fila(), 'a1 a2 a3'); assert.equal(P.T.marcas.length, 3);
});
test('fila vazia: o álbum fica pronto sem tocar; clicar de novo soma; Desfazer esvazia', () => {
  cena(); const m = P.porVarias(ids('b', 3));
  assert.deepEqual([fila(), P.T.indice, P.tocando()], ['b1 b2 b3', 0, false]);
  const n = P.porVarias(ids('b', 3)); assert.equal(P.T.fila.length, 6); P.desfazerVarias(n); P.desfazerVarias(m);
  assert.deepEqual([fila(), P.T.indice], ['', -1]);
});
test('tocar o álbum: desde a primeira, e o que a pessoa pôs na fila vem depois', async () => {
  cena(); await P.tocarLista(ids('a', 3), 0); P.porNaFila('c1'); P.porVarias(['b1']); P.irPara(3); P.porNaFila('c2', true); P.aleatorio(true);
  await P.tocarAlbum(ids('b', 3));
  assert.equal(P.atual().id, 'b1'); assert.equal(P.T.fila.slice(0, 3).join(' '), 'b1 b2 b3');
  assert.ok(P.T.fila.slice(3).includes('c2') && !P.T.fila.slice(3).some((x) => x.startsWith('a')), fila()); assert.ok(P.tocando() && !P.T.aleatorio);
  assert.equal(P.T.fila.length, P.T.marcas.length);
});
test('as marcas são guardadas; sessão da versão anterior abre igual', async () => {
  cena(); await P.tocarLista(ids('a', 3), 0); P.porVarias(['b1']); const s = structuredClone(sessoes.at(-1));
  P.restaurar(s); assert.deepEqual(P.T.marcas.map(Boolean), [false, false, false, true]);
  delete s.marcas; delete s.marcasOriginal; P.restaurar(s); assert.deepEqual([fila(), P.T.marcas], ['a1 a2 a3 b1', [0, 0, 0, 0]]);
  delete E.bib.dados.musicas.a2; P.conferir(); assert.deepEqual([fila(), P.T.marcas.length], ['a1 a3 b1', 3]);
});
test('qual álbum está na vez: uma música solta em uma playlist não conta', () => {
  const b = ids('b', 3);
  assert.equal(F.albumNaVez(['a1', ...b], 2, b), true); assert.equal(F.albumNaVez(['a1', 'b2', 'c1'], 1, b), false);
  assert.equal(F.albumNaVez(['b1', 'c1', 'b2', 'b3'], 0, b), true); assert.equal(F.albumNaVez(['a1', ...b], 0, b), false); assert.equal(F.albumNaVez([], -1, b), false);
});

const comDisco = async (arq, faixa, disco, titulo) => { const t = `${arq}.sem.mp3`; await tom(t, {}, { capa: false, segundos: 0.3 }); await audio.ffmpeg(['-v', 'error', '-i', t, '-c', 'copy', '-metadata', `title=${titulo}`, '-metadata', 'artist=Lia', '-metadata', 'album_artist=Lia', '-metadata', 'album=Duplo', '-metadata', `track=${faixa}`, '-metadata', `disc=${disco}`, arq]); await fsp.rm(t); };
test('álbum de dois discos: ordem certa ao importar, e na biblioteca feita antes', async (t) => {
  const p = await pastaTemp(t);
  for (const d of [1, 2]) for (const f of [1, 2]) await comDisco(path.join(p, `f${f} d${d}.mp3`), f, d, `D${d}F${f}`);
  let b = await new Biblioteca({ raiz: p }).abrir(); await b.importar();
  const nomes = () => Object.values(b.dados.albuns)[0].musicas.map((id) => b.dados.musicas[id].titulo).join(' ');
  assert.equal(nomes(), 'D1F1 D1F2 D2F1 D2F2');
  // Como a 1.1.3 guardava: sem os números e fora de ordem.
  const a = Object.values(b.dados.albuns)[0], ms = Object.values(b.dados.musicas); for (const m of ms) { delete m.disco; m.faixa = 0; }
  a.musicas.reverse(); assert.notEqual(nomes(), 'D1F1 D1F2 D2F1 D2F2');
  assert.equal(F.precisaNumerar(a, ms), true);
  const l = await b.numerarDiscos(a.id); assert.equal(nomes(), 'D1F1 D1F2 D2F1 D2F2'); assert.deepEqual(l, a.musicas); assert.equal(F.precisaNumerar(a, ms), false);
  b = await new Biblioteca({ raiz: p }).abrir(); assert.equal(nomes(), 'D1F1 D1F2 D2F1 D2F2');
  // Um álbum montado à mão, com músicas de outros, não é reordenado.
  assert.equal(F.precisaNumerar({ nome: 'Minha mistura' }, ms.map((m) => ({ ...m, disco: undefined }))), false);
  // Faixa faltando: o arquivo sumiu, e as outras continuam na ordem.
  await fsp.rm(path.join(p, 'f1 d1.mp3')); await b.importar(); const x = Object.values(b.dados.albuns)[0];
  assert.equal(x.musicas.filter((id) => !b.dados.musicas[id].ausente).map((id) => b.dados.musicas[id].titulo).join(' '), 'D1F2 D2F1 D2F2');
});
