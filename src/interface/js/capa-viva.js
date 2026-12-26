// A capa que se mexe: só em Tocando agora e na tela de escolher a capa. Nas listas e na bolinha ela fica parada.
import { noPasso } from './motor-ritmo.js';
import { E, h } from './nucleo.js';
import * as P from './tocador.js';
import { ritmoAtual } from './ritmo.js';
import { capa } from './pecas.js';

export const calmo = matchMedia('(prefers-reduced-motion: reduce)');
const PARADA = { modo: 'parada', arquivo: null, clipe: null };
export const videoDe = (e) => (e?.modo === 'clipe' ? e.clipe : e?.arquivo) ?? null;
export const propriaDe = (id) => E.bib?.capas?.musicas[id] ?? null;
export const deTodas = () => E.bib?.capas?.todas ?? PARADA;
export const escolhaDe = (id) => propriaDe(id) ?? deTodas();
// O vídeo segue a escolha de Ajustes para quando a música pausa; o movimento depende da batida.
const passa = () => (P.tocando() || E.config.aoPausar === 'fundo') && E.visivel !== false && !document.hidden && !calmo.matches;
const anda = () => P.tocando() && E.visivel !== false && !document.hidden && !calmo.matches;

const vivas = new Set();
let rodando = false, relogio = 0, antes = 0;
function volta() {
  for (const e of vivas) if (!e.isConnected) vivas.delete(e);
  if (![...vivas].some((e) => e.mexer) || !anda()) { rodando = false; return; }
  const t = performance.now();
  relogio += Math.min(200, t - antes) / 1000;
  antes = t;
  // Passeio de 14 segundos e um pulso leve em cada batida, no ritmo já medido.
  const v = (1 - Math.cos(relogio / 14 * 2 * Math.PI)) / 2, r = ritmoAtual(), b = (((P.posicaoOuvida() - r.inicio) * r.bpm / 60) % 1 + 1) % 1;
  const passeio = `scale(${(1.07 + 0.06 * v).toFixed(4)}) translate(${(-1.6 + 3.2 * v).toFixed(3)}%,${(-1.2 + 2.4 * v).toFixed(3)}%)`, pulso = `scale(${(1 + (b < 0.45 ? 0.022 * (1 - b / 0.45) ** 2 : 0)).toFixed(4)})`;
  for (const e of vivas) if (e.mexer) { e.firstChild.style.transform = passeio; e.style.transform = pulso; }
  noPasso(volta);
}
// Chamado quando a música toca, pausa ou a janela some.
export function conferirCapas() {
  for (const e of vivas) { const v = e.isConnected && e.querySelector('video'); if (v) { if (passa()) v.play().catch(() => {}); else v.pause(); } }
  if (!rodando && anda() && [...vivas].some((e) => e.mexer && e.isConnected)) { rodando = true; antes = performance.now(); volta(); }
}
calmo.addEventListener('change', conferirCapas);
document.addEventListener('visibilitychange', conferirCapas);

export function capaViva(m, escolha = PARADA, alt = '') {
  const { modo } = escolha, arquivo = videoDe(escolha);
  const e = h('div', { class: 'capa-viva', 'data-modo': modo });
  const parada = () => e.replaceChildren(capa(m, 'cheia', alt));
  if ((modo === 'video' || modo === 'clipe') && arquivo) {
    const v = h('video', { class: 'cheia', src: `medusa://capaviva/${arquivo}`, loop: true, playsinline: true, disablepictureinpicture: true, 'aria-label': alt || null, 'aria-hidden': alt ? null : 'true', tabindex: '-1' });
    v.muted = true;
    v.addEventListener('error', () => { console.error('capa em vídeo', arquivo); parada(); }, { once: true });
    e.append(v);
  } else parada();
  e.mexer = modo === 'movimento';
  vivas.add(e);
  setTimeout(conferirCapas);
  return e;
}
