// Toca as músicas, cuida da fila e conversa com o MPRIS pelo Media Session.
import { noPasso } from './motor-ritmo.js';
import { E, dados, musica, pode, embaralhar, avisar, t, urlCapa } from './nucleo.js';
import { recado } from './pecas.js';
import * as X from './mixer.js';
import { pares, separar, minhas, tirarMarca, albumNaVez } from './fila-tocador.js';

const som = new Audio();
som.preload = 'auto';
// Sem isto, o Web Audio toca silêncio com músicas vindas do protocolo do app.
som.crossOrigin = 'anonymous';
// marcas anda junto com a fila: diz o que a pessoa pôs nela. marcasOriginal, junto com original.
export const T = { marcas: [], marcasOriginal: null, fila: [], indice: -1, original: null, aleatorio: false, repetir: 'nao', volume: 0.7, mudo: false, pos: 0 };
X.ligarSom(som, () => !som.paused && !som.ended);
let ultimaMarca = 0;
const porFila = (l) => { const { ids, marcas } = separar(l); T.fila = ids; T.marcas = marcas; };
let carregada = null, falhasSeguidas = 0, contou = null, esperando = null, ultimoEnvio = 0;

export const atual = () => musica(T.fila[T.indice]);
export const tocando = () => !som.paused && !som.ended;
export const posicao = () => (carregada && carregada === T.fila[T.indice] && som.readyState ? som.currentTime : T.pos);
export const posicaoOuvida = () => Math.max(0, posicao() - (tocando() ? X.atraso() : 0));
export const duracao = () => (carregada === T.fila[T.indice] && Number.isFinite(som.duration) && som.duration > 0 ? som.duration : atual()?.duracao ?? 0);

function carregar(pos = 0) {
  const m = atual();
  T.pos = pos;
  if (!pode(m)) { soltar(); return false; }
  carregada = m.id;
  contou = null;
  som.src = `medusa://som/${m.id}?v=${m.mtime}`;
  if (pos > 0) som.currentTime = pos;
  return true;
}
function soltar() {
  if (!carregada) return;
  carregada = null;
  som.pause();
  som.removeAttribute('src');
  som.load();
}

export async function tocar() {
  if (T.indice < 0 || !atual()) {
    const ids = Object.values(dados().musicas).filter(pode).map((m) => m.id);
    if (!ids.length) return;
    return tocarLista(embaralhar(ids), 0);
  }
  if (carregada !== T.fila[T.indice] && !carregar(T.pos)) { recado(t(E.bib?.disponivel ? 'musica.indisponivel' : 'erros.disco-fora')); mudou(); return; }
  X.pararExemplo();
  try { await X.acordar(); await som.play(); } catch (e) { if (e.name !== 'AbortError' && e.name !== 'NotSupportedError') console.error(e); }
}
export function pausar() { som.pause(); }
export const alternar = () => (tocando() ? pausar() : tocar());

// depois: pares [música, marca] que continuam na fila depois da lista.
export function tocarLista(ids, inicio = 0, depois = []) {
  const lista = ids.filter((id) => musica(id));
  if (!lista.length) return;
  const id = ids[inicio] ?? lista[0];
  T.original = T.marcasOriginal = null;
  porFila([...pares(lista), ...depois]);
  T.indice = Math.max(0, lista.indexOf(id));
  if (T.aleatorio) misturar();
  soltar();
  T.pos = 0;
  falhasSeguidas = 0;
  mudou();
  return tocar();
}
export function irPara(i, tocarJa = true) {
  if (i < 0 || i >= T.fila.length) return;
  T.indice = i;
  soltar();
  T.pos = 0;
  mudou();
  if (tocarJa) tocar();
}

function seguinte(passo) {
  const n = T.fila.length;
  for (let k = 1; k <= n; k++) {
    let i = T.indice + passo * k;
    if (i < 0 || i >= n) { if (T.repetir !== 'todas') return -1; i = (i % n + n) % n; }
    if (pode(musica(T.fila[i]))) return i;
  }
  return -1;
}
export function proxima(sozinha = false) {
  if (sozinha && T.repetir === 'uma') { som.currentTime = 0; return tocar(); }
  const i = seguinte(1);
  const tocava = tocando() || sozinha;
  if (i < 0) {
    if (sozinha) { soltar(); T.pos = 0; mudou(); }
    return;
  }
  irPara(i, tocava);
}
export function anterior() {
  if (posicao() > 4) return mover(0);
  const i = seguinte(-1);
  if (i < 0) return mover(0);
  irPara(i, tocando());
}
export function mover(s) {
  s = Math.max(0, Math.min(duracao() || 0, s));
  T.pos = s;
  if (carregada === T.fila[T.indice] && carregada) som.currentTime = s;
  avisar('posicao');
  estadoSistema();
  guardar();
}

function misturar() {
  T.original = [...T.fila];
  T.marcasOriginal = [...T.marcas];
  const l = pares(T.fila, T.marcas), a = l[T.indice];
  porFila([a, ...embaralhar(l.filter((_, i) => i !== T.indice))]);
  T.indice = 0;
}
export function aleatorio(v = !T.aleatorio) {
  if (v === T.aleatorio) return;
  T.aleatorio = v;
  if (v && T.fila.length) misturar();
  else if (T.original) {
    const a = T.fila[T.indice], ma = T.marcas[T.indice], tem = new Set(T.fila), eram = new Set(T.original);
    // Volta à ordem original sem perder o que entrou depois na fila.
    const novas = pares(T.fila, T.marcas).filter(([id]) => !eram.has(id));
    porFila([...pares(T.original, T.marcasOriginal).filter(([id]) => tem.has(id)), ...novas]);
    const certa = T.fila.findIndex((id, i) => id === a && T.marcas[i] === ma);
    T.indice = Math.max(0, certa < 0 ? T.fila.indexOf(a) : certa);
    T.original = T.marcasOriginal = null;
  }
  mudou();
}
export function repetir() { T.repetir = { nao: 'todas', todas: 'uma', uma: 'nao' }[T.repetir]; mudou(); }
export function volume(v, gravar = true) {
  T.volume = Math.max(0, Math.min(1, v));
  T.mudo = false;
  X.volumeSaida(T.volume ** 2);
  avisar('volume');
  contar();
  if (gravar) { clearTimeout(volume.t); volume.t = setTimeout(() => medusa.config({ volume: T.volume }), 500); }
}

export function mudo() { T.mudo = !T.mudo; X.volumeSaida(T.mudo ? 0 : T.volume ** 2); avisar('volume'); contar(); }

/* fila */
export function porNaFila(id, logo) {
  const m = ++ultimaMarca;
  if (!T.fila.length) { T.fila = [id]; T.marcas = [m]; T.indice = 0; T.pos = 0; } else { const i = logo ? T.indice + 1 : T.fila.length; T.fila.splice(i, 0, id); T.marcas.splice(i, 0, m); }
  mudou();
}
// Um álbum inteiro no fim da fila. Devolve a marca, para poder desfazer.
export function porVarias(ids) {
  const m = ++ultimaMarca, vazia = !T.fila.length;
  T.fila.push(...ids);
  T.marcas.push(...ids.map(() => m));
  if (T.original) { T.original.push(...ids); T.marcasOriginal.push(...ids.map(() => m)); }
  if (vazia) { T.indice = 0; T.pos = 0; }
  mudou();
  return m;
}
export function desfazerVarias(m) {
  const r = tirarMarca(T, m, !tocando() && posicao() === 0);
  if (T.original) { const l = pares(T.original, T.marcasOriginal).filter(([id, x]) => x !== m || id === r.fila[r.indice]); T.original = l.map(([id]) => id); T.marcasOriginal = l.map(([, x]) => x); }
  Object.assign(T, { fila: r.fila, marcas: r.marcas, indice: r.indice });
  if (r.trocou) { soltar(); T.pos = 0; }
  if (!T.fila.length) T.original = T.marcasOriginal = null;
  mudou();
}
// Toca o álbum desde a primeira. O que a pessoa tinha posto na fila continua depois dele.
export function tocarAlbum(ids) {
  const depois = minhas(T.fila, T.marcas, T.indice);
  T.aleatorio = false;
  return tocarLista(ids, 0, depois);
}
export const naVez = (ids) => albumNaVez(T.fila, T.indice, ids);
export function tirarDaFila(i) {
  if (i === T.indice) return;
  T.fila.splice(i, 1);
  T.marcas.splice(i, 1);
  if (i < T.indice) T.indice--;
  mudou();
}
export function moverNaFila(i, d) {
  const j = i + d;
  if (i <= T.indice || j <= T.indice || j >= T.fila.length) return;
  for (const l of [T.fila, T.marcas]) [l[i], l[j]] = [l[j], l[i]];
  mudou();
}
export function limparFila() { T.fila = T.fila.slice(0, T.indice + 1); T.marcas = T.marcas.slice(0, T.indice + 1); mudou(); }

export function restaurar(s) {
  soltar();
  Object.assign(T, { fila: [], marcas: [], indice: -1, original: null, marcasOriginal: null, pos: 0 });
  if (s?.fila?.length) {
    const alvo = s.fila[s.indice];
    const marcasDe = (l, ids) => (Array.isArray(l) && l.length === ids.length ? l.map((x) => (Number.isInteger(x) && x > 0 ? x : 0)) : ids.map(() => 0));
    porFila(pares(s.fila, marcasDe(s.marcas, s.fila)).filter(([id]) => musica(id)));
    T.original = Array.isArray(s.original) ? [...s.original] : null;
    T.marcasOriginal = T.original && marcasDe(s.marcasOriginal, T.original);
    for (const x of T.marcas) ultimaMarca = Math.max(ultimaMarca, x);
    T.aleatorio = Boolean(s.aleatorio);
    T.repetir = ['nao', 'todas', 'uma'].includes(s.repetir) ? s.repetir : 'nao';
    T.indice = T.fila.length ? Math.max(0, T.fila.indexOf(alvo)) : -1;
    T.pos = T.fila[T.indice] === alvo ? Number(s.pos) || 0 : 0;
  }
  mudou();
}
// A biblioteca mudou: tira da fila o que não existe mais.
export function conferir() {
  // A biblioteca nova chega antes da resposta do pedido: a troca combinada vale já aqui.
  for (const [sai, fica] of trocas) if (!musica(sai) && musica(fica)) trocarMusica(sai, fica);
  const a = T.fila[T.indice];
  if (T.fila.some((id) => !musica(id))) {
    const antes = T.fila.slice(0, T.indice).filter((id) => musica(id)).length;
    const existe = Boolean(musica(a));
    porFila(pares(T.fila, T.marcas).filter(([id]) => musica(id)));
    T.indice = T.fila.length ? Math.min(antes, T.fila.length - 1) : -1;
    if (!existe) { soltar(); T.pos = 0; }
  }
  mudou();
}
// Uma repetida saiu: a que ficou entra no lugar dela na fila. Se era a da vez, continua do mesmo ponto.
export const trocas = new Map();
export function trocarMusica(sai, fica) {
  if (!T.fila.includes(sai) && !T.original?.includes(sai)) return;
  const eraEla = T.fila[T.indice] === sai, tocava = eraEla && tocando(), onde = posicao();
  T.fila = T.fila.map((id) => (id === sai ? fica : id));
  if (T.original) T.original = T.original.map((id) => (id === sai ? fica : id));
  if (eraEla) { soltar(); T.pos = onde; }
  mudou();
  if (tocava) tocar();
}
export function discoSaiu() {
  esperando = tocando();
  T.pos = posicao();
  soltar();
  mudou();
  return esperando;
}

function guardar() {
  ultimoEnvio = Date.now();
  // Com música de fora na fila, a sessão guardada continua sendo a da biblioteca.
  if (T.fila.some((id) => E.deFora[id])) return;
  medusa.sessao({ fila: [...T.fila], indice: T.indice, pos: posicao(), aleatorio: T.aleatorio, repetir: T.repetir, original: T.original ? [...T.original] : null, marcas: [...T.marcas], marcasOriginal: T.marcasOriginal ? [...T.marcasOriginal] : null });
}
function estadoSistema() {
  const m = atual();
  const s = navigator.mediaSession;
  s.playbackState = !m ? 'none' : tocando() ? 'playing' : 'paused';
  const d = duracao();
  if (m && d > 0) try { s.setPositionState({ duration: d, position: Math.min(posicao(), d), playbackRate: 1 }); } catch { /* duração ainda desconhecida */ }
}
// O sistema só aceita capa em blob ou data.
let blobCapa = null;
async function capaSistema(m) {
  try {
    const b = await (await fetch(urlCapa(m))).blob();
    if (atual()?.id !== m.id || !b.size) return;
    if (blobCapa) URL.revokeObjectURL(blobCapa);
    blobCapa = URL.createObjectURL(b);
    navigator.mediaSession.metadata = new MediaMetadata({ title: m.titulo, artist: m.artista, album: m.album, artwork: [{ src: blobCapa, sizes: '640x640', type: 'image/jpeg' }] });
  } catch { /* fica sem capa no sistema */ }
}
// O que a bolinha precisa saber.
export function contar() {
  const m = atual();
  medusa.tocando(m ? { id: m.id, carregada: carregada === m.id, mtime: m.capaFoto ?? m.mtime, titulo: m.titulo, artista: m.artista, capa: m.capa, tocando: tocando(), pos: posicao(), duracao: duracao(), quando: Date.now(), volume: T.volume, mudo: T.mudo, ritmo: m.ritmo, atraso: X.atraso() } : null);
}
export function mudou() {
  const m = atual();
  const s = navigator.mediaSession;
  if (m && mudou.meta !== m.id + urlCapa(m) + m.titulo + m.artista) {
    mudou.meta = m.id + urlCapa(m) + m.titulo + m.artista;
    s.metadata = new MediaMetadata({ title: m.titulo, artist: m.artista, album: m.album, artwork: [] });
    if (m.capa) capaSistema(m);
  }
  estadoSistema();
  X.trocarMusica(m?.deFora ? null : m?.id);
  contar();
  avisar('tocador');
  guardar();
}

som.addEventListener('playing', () => { falhasSeguidas = 0; mudou(); });
som.addEventListener('pause', () => { T.pos = posicao(); X.descansar(); mudou(); });
som.addEventListener('ended', X.descansar);
som.addEventListener('seeked', () => { contar(); estadoSistema(); avisar('posicao'); });
som.addEventListener('loadedmetadata', () => { contar(); estadoSistema(); avisar('posicao'); });
som.addEventListener('ended', () => proxima(true));
som.addEventListener('timeupdate', () => {
  if (!carregada) return;
  avisar('posicao');
  if (contou !== carregada && som.currentTime > 2 && tocando()) { contou = carregada; if (!E.deFora[carregada]) medusa.biblioteca.tocou(carregada); }
  if (Date.now() - ultimoEnvio > 5000) { guardar(); estadoSistema(); }
});
som.addEventListener('error', () => {
  if (!carregada || !som.error) return;
  const m = atual();
  carregada = null;
  // Se o disco acabou de sair, o aviso dele já explica.
  setTimeout(() => {
    if (!E.bib?.disponivel && !m?.deFora) return mudou();
    recado(t('musica.naoToca', { titulo: m?.titulo ?? '' }));
    if (++falhasSeguidas < 5) proxima(true); else mudou();
  }, 2500);
});
// Barra fluida enquanto a janela aparece.
(function quadro() { if (tocando() && !document.hidden) avisar('posicao'); noPasso(quadro); })();

for (const [a, f] of Object.entries({ play: () => tocar(), pause: pausar, stop: pausar, previoustrack: anterior, nexttrack: () => proxima(), seekto: (d) => mover(d.seekTime), seekbackward: (d) => mover(posicao() - (d.seekOffset || 10)), seekforward: (d) => mover(posicao() + (d.seekOffset || 10)) })) navigator.mediaSession.setActionHandler(a, f);
