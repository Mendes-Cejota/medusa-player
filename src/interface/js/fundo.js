// Fundo animado: flores que giram já embaçadas, ou personagens que dançam na batida em um único canvas.
import { noPasso } from './motor-ritmo.js';
import { E, h } from './nucleo.js';
import * as P from './tocador.js';
import { ritmoAtual } from './ritmo.js';
import { FLORES, animacao, temGif } from './flores.js';
import { ligarFundo } from './temas.js';

const calmo = matchMedia('(prefers-reduced-motion: reduce)');
// x, y e altura em % da janela; lado -1 espelha; fase 1 começa na metade da dança. Os 8 primeiros são do layout.
const PONTOS = [[21.5, 18, 21, 1, 0], [35.5, 20, 14, -1, 1], [70, 17, 17, 1, 1], [86, 14, 25, -1, 0], [27, 65, 24, -1, 1], [40.5, 72, 16, 1, 0], [65, 71, 17, -1, 0], [80.5, 64, 25, 1, 1],
  [53, 14, 13, 1, 0], [54.5, 77, 13, -1, 1], [91.500, 43, 15, 1, 1], [19.5, 44, 15, -1, 0], [77.5, 42, 13, 1, 0], [47.5, 44, 12, -1, 1]];
const QUAIS = { poucas: [0, 3, 4, 7], medio: [0, 1, 2, 3, 4, 5, 6, 7], muitas: PONTOS.map((_, i) => i) };
const GIRO = [[26, 1], [14, -1], [16, 1], [34, -1], [15, 1], [18, -1], [24, 1], [19, -1], [15, 1]];
const MARGEM = 14;
const SOMBRA = 'drop-shadow(0 8px 14px rgba(6,8,12,.35))';

let tela = null, ctx = null, danca = null, qual = '', visivel = true, relogio = 0, antes = 0, rodando = false, desenhado = '', carregando = 0;

/* ---------- flores ---------- */
// Cada flor vira uma camada própria: o embaçado é feito uma vez, e a placa de vídeo só gira o resultado.
function girando() {
  const caixa = h('div', { class: 'giro' });
  [...FLORES.matchAll(/<g class="f-po">.*?class="f-pc"\/>/gs)].forEach(([s]) => {
    const c = [...s.matchAll(/cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
    const [cx, cy] = c.at(-1), r = Math.ceil(Math.max(...c.map(([x, y, k]) => Math.hypot(x - cx, y - cy) + k)) + 40);
    const f = h('div', { class: 'flor', estilo: { left: `${cx - r}px`, top: `${cy - r}px`, width: `${2 * r}px`, height: `${2 * r}px` } });
    f.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${cx - r} ${cy - r} ${2 * r} ${2 * r}" aria-hidden="true">${s}</svg>`;
    caixa.append(f);
  });
  return caixa;
}
function encaixarFlores() {
  const g = document.querySelector('.giro');
  if (!g) return;
  const { clientWidth: w, clientHeight: a } = g.parentElement, k = Math.max(w / 1600, a / 1000);
  g.style.transform = `translate(${(w - 1600 * k) / 2}px,${(a - 1000 * k) / 2}px) scale(${k})`;
  g.style.setProperty('--desfoque', `${E.config.embacado / k}px`);
}

/* ---------- personagens ---------- */
export async function lerQuadros(url, { filtro = null, tirar = false, limite = Infinity } = {}) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('sem arquivo');
  const d = new ImageDecoder({ data: await r.arrayBuffer(), type: r.headers.get('content-type') });
  await d.tracks.ready;
  await d.completed;
  const total = d.tracks.selectedTrack.frameCount, n = Math.min(total, limite, 400), quadros = [], fins = [];
  let soma = 0, w = 0, a = 0, m = 0;
  for (let i = 0; i < n; i++) {
    const { image } = await d.decode({ frameIndex: i });
    const { displayWidth: lw, displayHeight: la } = image;
    if (!i) {
      // Teto de memória: perto de 100 MB, mesmo em um GIF grande e longo.
      const k = Math.min(1, 360 / la, Math.sqrt(24e6 / (n * lw * la)));
      w = Math.max(1, Math.round(lw * k)); a = Math.max(1, Math.round(la * k)); m = filtro ? MARGEM : 0;
    }
    let fonte = image;
    if (tirar) { const t = new OffscreenCanvas(w, a), c = t.getContext('2d', { willReadFrequently: true }); c.drawImage(image, 0, 0, w, a); const p = c.getImageData(0, 0, w, a); tirarFundo(p); c.putImageData(p, 0, 0); fonte = t; }
    const o = new OffscreenCanvas(w + 2 * m, a + 2 * m), c = o.getContext('2d');
    if (filtro) c.filter = filtro;
    c.drawImage(fonte, m, m, w, a);
    quadros.push(o.transferToImageBitmap());
    soma += Math.max(20, (image.duration ?? 100000) / 1000);
    fins.push(soma);
    image.close();
  }
  d.close();
  return { quadros, fins, duracao: soma, w, a, m, cortado: total > n };
}
const PERTO = 42;
// A cor da borda, se a borda inteira for quase de uma cor só.
export function corDoFundo({ data, width: w, height: a }) {
  const borda = [];
  for (let x = 0; x < w; x++) borda.push(x, (a - 1) * w + x);
  for (let y = 0; y < a; y++) borda.push(y * w, y * w + w - 1);
  const cor = [0, 1, 2].map((k) => { const l = borda.map((p) => data[p * 4 + k]).sort((x, y) => x - y); return l[l.length >> 1]; });
  const iguais = borda.filter((p) => data[p * 4 + 3] > 200 && Math.hypot(...cor.map((v, k) => data[p * 4 + k] - v)) < PERTO).length;
  return iguais / borda.length > 0.85 ? cor : null;
}
// Apaga a partir da borda, para não furar a mesma cor dentro do desenho.
export function tirarFundo(p, cor = corDoFundo(p)) {
  if (!cor) return;
  const { data, width: w, height: a } = p, visto = new Uint8Array(w * a), fila = [];
  const ver = (i) => { if (visto[i]) return; visto[i] = 1; if (data[i * 4 + 3] < 10 || Math.hypot(...cor.map((v, k) => data[i * 4 + k] - v)) < PERTO) { data[i * 4 + 3] = 0; fila.push(i); } };
  for (let x = 0; x < w; x++) { ver(x); ver((a - 1) * w + x); }
  for (let y = 0; y < a; y++) { ver(y * w); ver(y * w + w - 1); }
  while (fila.length) { const i = fila.pop(), x = i % w; if (x) ver(i - 1); if (x < w - 1) ver(i + 1); if (i >= w) ver(i - w); if (i < w * (a - 1)) ver(i + w); }
}
export const urlGif = () => `medusa://gif/${E.config.gif.v}`;

async function carregar(a) {
  const vez = ++carregando;
  danca = null;
  try {
    const d = a === 'meu' ? await lerQuadros(urlGif(), { filtro: SOMBRA, tirar: E.config.gif.tirar }) : await lerQuadros(`medusa://animacao/${a}.webp`, { filtro: SOMBRA });
    if (vez !== carregando) { d.quadros.forEach((q) => q.close()); return; }
    danca = d;
  } catch (e) { console.error('fundo', a, e.message); }
  desenhado = '';
  desenhar();
}
// Cada dança dura um número par de batidas, o mais perto da duração original.
export const batidasDa = (ms, bpm) => Math.max(2, 2 * Math.round((ms / 1000) * bpm / 120));
export function quadroDaDanca(d, segundos, { bpm, inicio }, fase) {
  const volta = batidasDa(d.duracao, bpm) * 60 / bpm;
  const x = (((segundos - inicio) / volta + fase / 2) % 1 + 1) % 1 * d.duracao;
  const i = d.fins.findIndex((f) => x < f);
  return i < 0 ? d.fins.length - 1 : i;
}
function desenhar() {
  if (!ctx) return;
  const k = devicePixelRatio || 1, w = Math.round(innerWidth * k), a = Math.round(innerHeight * k);
  const lista = danca ? QUAIS[E.config.quantos] ?? QUAIS.medio : [];
  const r = ritmoAtual(), qs = danca ? [0, 1].map((f) => (calmo.matches ? 0 : quadroDaDanca(danca, relogio, r, f))) : [];
  const marca = [w, a, lista.length, ...qs].join();
  if (marca === desenhado) return;
  desenhado = marca;
  if (tela.width !== w || tela.height !== a) { tela.width = w; tela.height = a; } else ctx.clearRect(0, 0, w, a);
  for (const i of lista) {
    const [x, y, alt, lado, fase] = PONTOS[i], q = danca.quadros[qs[fase]], e = (alt / 100) * a / danca.a, lw = danca.w * e;
    ctx.setTransform(lado * e, 0, 0, e, (x / 100) * w + (lado < 0 ? lw : 0), (y / 100) * a);
    ctx.drawImage(q, -danca.m, -danca.m);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
const ligado = () => visivel && !calmo.matches && E.tela !== 'tocando' && (P.tocando() || E.config.aoPausar === 'fundo');
function volta() {
  if (!danca || !ligado()) { rodando = false; return; }
  const t = performance.now();
  // O relógio é a posição da música. Pausada, com "continuar o fundo", ele segue sozinho dali.
  relogio = P.tocando() ? P.posicaoOuvida() : relogio + (t - antes) / 1000;
  antes = t;
  desenhar();
  noPasso(volta);
}
// As flores dão passos curtos junto com o resto da tela: é lento e embaçado, e gasta bem menos que 75 vezes por segundo.
let angulo = 0, girandoJa = false, ultimo = 0;
function girar() {
  const l = document.querySelectorAll('.giro .flor');
  if (!l.length || !ligado()) { girandoJa = false; return; }
  const t = performance.now();
  angulo += Math.min(200, t - ultimo) / 1000;
  ultimo = t;
  l.forEach((f, i) => { const [seg, lado] = GIRO[i % GIRO.length]; f.style.transform = `rotate(${(lado * angulo / seg * 360 % 360).toFixed(2)}deg)`; });
  noPasso(girar, 100);
}
export function porVisivel(v) { visivel = v; atualizar(); }
export function estado() { return { animacao: animacao(), rodando, ligado: ligado(), quadros: danca?.quadros.length ?? 0, relogio }; }

// Chamado quando muda o tema, a música, a tela ou a janela.
export function atualizar() {
  const area = document.getElementById('fundo');
  if (!area) return;
  const a = animacao(), gif = temGif();
  let g = area.querySelector('.giro');
  if (a === 'flores' && !g) { g = girando(); area.append(g); } else if (a !== 'flores' && g) { g.remove(); g = null; }
  if (g) { encaixarFlores(); if (!girandoJa && ligado()) { girandoJa = true; ultimo = performance.now(); girar(); } }
  document.body.classList.toggle('com-danca', gif);
  document.body.classList.toggle('fundo-parado', !ligado());
  if (gif && !tela) { tela = h('canvas', { id: 'danca', 'aria-hidden': 'true' }); document.getElementById('veu').after(tela); ctx = tela.getContext('2d'); }
  const novo = gif ? `${a}${a === 'meu' ? JSON.stringify(E.config.gif) : ''}` : '';
  if (novo !== qual) {
    qual = novo;
    danca?.quadros.forEach((q) => q.close());
    if (gif) carregar(a).then(atualizar); else { carregando++; danca = null; tela?.remove(); tela = ctx = null; desenhado = ''; }
  }
  if (!gif || !danca) return;
  if (P.tocando() || E.config.aoPausar === 'tudo') relogio = P.posicaoOuvida();
  desenhar();
  if (!rodando && ligado()) { rodando = true; antes = performance.now(); volta(); }
}
addEventListener('resize', () => { clearTimeout(atualizar.t); atualizar.t = setTimeout(atualizar, 120); });
calmo.addEventListener('change', atualizar);
ligarFundo(atualizar);
