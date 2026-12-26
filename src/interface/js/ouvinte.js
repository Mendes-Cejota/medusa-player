// Quem ouve a música: fica em cima da linha de progresso e balança a cabeça na batida.
// Usado no app, na gavetinha e nas miniaturas de Temas. Cada tira tem 8 quadros de 212 x 175, que valem 2 batidas.
import { E, h } from './nucleo.js';
import { quadroDaBoneca, noPasso } from './motor-ritmo.js';
import { pintarCabelo, desenharQuadro } from './pintar-cabelo.js';
import { aoMudarTema } from './temas.js';

export const RITMO_PADRAO = { bpm: 90, inicio: 0 };
const ORIGINAL = { miku: '#7dd0d4', garoto: '#8c6a43' };
const calmo = matchMedia('(prefers-reduced-motion: reduce)');

const artes = {}, prontas = {}, tiras = new Map();
const carregar = (q) => (artes[q] ??= Promise.all(['base', 'cabelo'].map(async (n) => { const i = new Image(); i.src = `arte/personagens/${q}_${n}.webp`; await i.decode(); return i; })).then((l) => (prontas[q] = l)));
// O canvas não entende var(--ac): a cor chega aqui já resolvida.
let doTema = null;
const corDe = (q) => {
  const c = E.config.cabelo;
  if (c === 'original') return ORIGINAL[q];
  if (c?.startsWith('#')) return c;
  return (doTema ??= getComputedStyle(document.documentElement).getPropertyValue('--ac').trim());
};
// Pinta de novo só quando muda a cor ou a personagem.
function tiraDe(q) {
  const cor = corDe(q), k = `${q}|${cor}`;
  if (!tiras.has(k)) {
    if (!prontas[q]) return null;
    if (tiras.size > 5) tiras.delete(tiras.keys().next().value);
    tiras.set(k, pintarCabelo(...prontas[q], cor));
  }
  return tiras.get(k);
}
function boneca(q, alt) {
  const w = Math.round(alt * 212 / 175), c = h('canvas', { 'aria-hidden': 'true', 'data-boneca': q, estilo: { width: `${w}px`, height: `${alt}px` } });
  let quadro = 0, feito = '';
  c.largura = w;
  c.quadro = (n = quadro) => {
    quadro = n;
    const tira = tiraDe(q), k = devicePixelRatio || 1, marca = `${n}|${corDe(q)}|${k}`;
    if (!tira || marca === feito) return;
    feito = marca;
    const lw = Math.round(w * k), la = Math.round(alt * k);
    if (c.width !== lw || c.height !== la) { c.width = lw; c.height = la; }
    c.dataset.quadro = n;
    c.dataset.cor = corDe(q);
    desenharQuadro(c, tira, n);
  };
  carregar(q).then(() => c.quadro(), (e) => console.error('personagem', q, e.message));
  c.quadro();
  return c;
}
aoMudarTema(() => { doTema = null; document.querySelectorAll('canvas[data-boneca]').forEach((c) => c.quadro?.()); });

export function ouvinte(alt) {
  const q = E.config.ouvinte;
  if (!E.personagens?.ouvintes?.includes(q)) return null;
  const c = boneca(q, alt), e = h('span', { class: 'ouvinte', 'aria-hidden': 'true', 'data-quem': q, estilo: { width: `${c.largura}px`, height: `${alt}px`, 'margin-left': `${-Math.floor(c.largura / 2)}px` } }, c);
  // parte: 0 a 1 da linha. segundos: tempo da música que está saindo agora na caixa de som.
  e.pintar = (parte, segundos, ritmo) => {
    e.style.setProperty('--parte', Math.max(0, Math.min(1, parte)));
    c.quadro(calmo.matches ? 0 : quadroDaBoneca(segundos, ritmo ?? RITMO_PADRAO));
  };
  return e;
}
// Miniatura que se mexe enquanto aparece. agora() devolve [segundos, ritmo] da música, ou nada.
export function miniatura(q, alt, agora = () => null) {
  const c = boneca(q, alt);
  const passo = () => {
    if (!c.isConnected) return;
    if (E.visivel !== false && !calmo.matches) { const [s, r] = agora() ?? [performance.now() / 1000, RITMO_PADRAO]; c.quadro(quadroDaBoneca(s, r)); }
    noPasso(passo, E.visivel === false ? 500 : 50);
  };
  setTimeout(passo);
  return c;
}
