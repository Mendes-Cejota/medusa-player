// Fundo animado: flores que giram já embaçadas, ou personagens que dançam na batida em um único canvas.
import { noPasso } from './motor-ritmo.js';
import { E, h } from './nucleo.js';
import * as P from './tocador.js';
import { ritmoAtual } from './ritmo.js';
import { FLORES, animacao, temGif, gifDisponivel } from './flores.js';
import { ligarFundo } from './temas.js';
import { QUADROS, COLUNAS, LADO, SEM_RITMO, BATIDAS, PONTOS, QUAIS, DANCAS, TODAS, UNICA, eDanca, dancasDe, folhaDe, andar, quadroDe, quemDanca, lugarDe, caixaDa } from './dancas.js';

const calmo = matchMedia('(prefers-reduced-motion: reduce)');
const GIRO = [[26, 1], [14, -1], [16, 1], [34, -1], [15, 1], [18, -1], [24, 1], [19, -1], [15, 1]];
const MARGEM = 14;
const SOMBRA = 'drop-shadow(0 8px 14px rgba(6,8,12,.35))';

let tela = null, ctx = null, danca = null, qual = '', visivel = true, relogio = 0, antes = 0, rodando = false, desenhado = '', carregando = 0;
// Danças da Medusa: uma folha para cada dança em uso, dividida por todas as bonecas.
let folhas = null, passo = null, passoEm = 0;
// "Única": previa é o lugar mostrado enquanto a pessoa escolhe; forma é o que a boneca ocupa dentro do quadro.
let previa = null, forma = null, vezDela = 0, musicaDela = null;
export const temUnica = () => temGif() && (previa !== null || E.config.quantos === 'unica');
// "Tocando agora": uma boneca só, embaixo do volume. As do fundo não aparecem nessa tela.
const naMusica = () => E.tela === 'tocando' && previa === null;
const uma = () => naMusica() || temUnica();
export function dancaDaMusica() { const u = E.config.ultimaDanca; return temGif() ? animacao() : u && (eDanca(u) || (u === 'meu' && gifDisponivel(u))) ? u : DANCAS[0]; }
const MENOR = 60, MAIOR = 300;
let vao = null;
// O espaço livre embaixo do volume. Sem espaço, ela some; nada na tela sai do lugar por causa dela.
function medirVao() {
  const p = document.querySelector('.tocando'), v = p?.querySelector('.volume-linha');
  olharTela(p);
  if (!v || E.config.medusaTocando === false) return null;
  const l = p.querySelector('.lado-musica').getBoundingClientRect(), y = v.getBoundingClientRect().bottom + 8;
  let fim = Math.min(p.getBoundingClientRect().bottom, innerHeight - 8);
  for (const e of p.querySelectorAll('.painel-letra,.barrinha-letra,.nota-fora')) {
    const r = e.getBoundingClientRect();
    if (r.left < l.right && r.right > l.left && r.bottom > y) fim = Math.min(fim, r.top - 8);
  }
  return fim - y >= MENOR ? { x: l.left, y, w: l.width, h: fim - y } : null;
}
let vista = null;
const olho = new ResizeObserver(() => { const n = medirVao(); if (JSON.stringify(n) !== JSON.stringify(vao)) atualizar(); });
function olharTela(p) { if (p === vista) return; vista = p; olho.disconnect(); if (p) for (const e of [p, ...p.children]) olho.observe(e); }
function caixaMusica() {
  if (!vao || !forma) return null;
  const h2 = Math.min(MAIOR, vao.h, vao.w / forma.prop), w = h2 * forma.prop;
  return { x: vao.x + (vao.w - w) / 2, y: vao.y + (vao.h - h2) / 2, w, h: h2 };
}
export const lugarUnica = () => previa ?? E.config.unica ?? UNICA;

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
    forma = uma() ? medirForma(Math.min(16, d.quadros.length), (c, i, w, h2) => c.drawImage(d.quadros[Math.floor(i * d.quadros.length / Math.min(16, d.quadros.length))], d.m, d.m, d.w, d.a, 0, 0, w, h2), d.w / d.a) : null;
  } catch (e) { console.error('fundo', a, e.message); }
  desenhado = '';
  desenhar();
}
/* ---------- danças da Medusa ---------- */
// A sombra é feita uma vez, quadro por quadro, para uma boneca não encostar na vizinha da folha.
async function abrirFolha(d, parada) {
  const r = await fetch(folhaDe(d, parada));
  if (!r.ok) throw new Error('sem arquivo');
  const img = await createImageBitmap(await r.blob()), o = new OffscreenCanvas(img.width, img.height), c = o.getContext('2d');
  for (let i = 0; i < (parada ? 1 : QUADROS); i++) {
    const x = (i % COLUNAS) * LADO, y = Math.floor(i / COLUNAS) * LADO;
    c.save();
    c.beginPath(); c.rect(x, y, LADO, LADO); c.clip();
    c.filter = SOMBRA;
    c.drawImage(img, x, y, LADO, LADO, x, y, LADO, LADO);
    c.restore();
  }
  img.close();
  return o.transferToImageBitmap();
}
// Onde a boneca aparece no quadro, somando todos os quadros, e alguns pontos dela para saber se está escondida.
const PEQ = 90;
function medirForma(n, desenha, prop) {
  const lw = Math.max(1, Math.round(PEQ * prop)), o = new OffscreenCanvas(lw, PEQ), c = o.getContext('2d', { willReadFrequently: true }), pontos = [];
  let x0 = lw, y0 = PEQ, x1 = -1, y1 = -1;
  for (let i = 0; i < n; i++) {
    c.clearRect(0, 0, lw, PEQ);
    desenha(c, i, lw, PEQ);
    const { data } = c.getImageData(0, 0, lw, PEQ);
    for (let y = 0; y < PEQ; y++) for (let x = 0; x < lw; x++) {
      if (data[(y * lw + x) * 4 + 3] < 128) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (!i && x % 5 === 2 && y % 5 === 2) pontos.push([x, y]);
    }
  }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = lw - 1; y1 = PEQ - 1; }
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(lw, x1 + 2); y1 = Math.min(PEQ, y1 + 2);
  return { x: x0 / lw, y: y0 / PEQ, w: (x1 - x0) / lw, h: (y1 - y0) / PEQ, prop: (x1 - x0) / (y1 - y0), pontos: pontos.map(([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)]) };
}
const cortar = (f, q, c, w, a) => c.drawImage(f, (q % COLUNAS) * LADO, Math.floor(q / COLUNAS) * LADO, LADO, LADO, 0, 0, w, a);
const largarFolhas = () => { if (folhas) Object.values(folhas.img).forEach((f) => f.close()); folhas = null; };
async function carregarDancas(a) {
  const vez = ++carregando, parada = calmo.matches, so = uma() ? daUnica(a) : null;
  const l = await Promise.all((so ? [so] : dancasDe(a)).map((d) => abrirFolha(d, parada).then((f) => [d, f], (e) => { console.error('fundo', d, e.message); return null; })));
  const img = Object.fromEntries(l.filter(Boolean));
  if (vez !== carregando) { Object.values(img).forEach((f) => f.close()); return; }
  largarFolhas();
  folhas = { img, parada, a: so ?? a };
  if (so && img[so]) forma = medirForma(parada ? 1 : QUADROS, (c, i, w, h2) => cortar(img[so], i, c, w, h2), 1);
  desenhado = '';
}
// Em "Todas juntas", a única troca de dança a cada música.
const daUnica = (a) => (a === TODAS ? DANCAS[vezDela % DANCAS.length] : a);
function andarDanca() {
  const t = performance.now();
  passo = andar(passo, relogio, P.atual()?.ritmo ?? SEM_RITMO, Math.min(0.5, (t - passoEm) / 1000));
  passoEm = t;
}
function desenharDancas(w, alt) {
  const quantos = QUAIS[E.config.quantos] ? E.config.quantos : 'medio', lista = QUAIS[quantos];
  andarDanca();
  // Todas trocam de quadro juntas: basta olhar um.
  const marca = [w, alt, folhas.a, quantos, folhas.parada ? 'p' : quadroDe(passo.ponto)].join();
  if (marca === desenhado) return;
  desenhado = marca;
  if (tela.width !== w || tela.height !== alt) { tela.width = w; tela.height = alt; } else ctx.clearRect(0, 0, w, alt);
  lista.forEach((i, ordem) => {
    const f = folhas.img[quemDanca(folhas.a, quantos, ordem)];
    if (!f) return;
    const [x, y, t2] = lugarDe(PONTOS[i]), lado = PONTOS[i][3], e = t2 / 100 * alt;
    // Em janela estreita, a da ponta chega para dentro: a boneca vai até uns 86% do quadro.
    const px = Math.min(x / 100 * w, w - e * 0.86);
    ctx.setTransform(lado, 0, 0, 1, px + (lado < 0 ? e : 0), y / 100 * alt);
    cortar(f, folhas.parada ? 0 : quadroDe(passo.ponto, BATIDAS[i]), ctx, e, e);
  });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
// A única tem um canvas do tamanho dela: só esse pedaço da janela é redesenhado.
export const caixaUnica = (u = lugarUnica()) => (forma ? caixaDa(u, innerWidth, innerHeight, forma.prop) : null);
export const formaUnica = () => (forma ? forma.prop : null);
export const pontosUnica = () => { const c = caixaUnica(); return c ? forma.pontos.map(([x, y]) => [c.x + x * c.w, c.y + y * c.h]) : []; };
function desenharUnica() {
  if (!forma) return;
  const k = devicePixelRatio || 1, c = naMusica() ? caixaMusica() : caixaUnica();
  if (!c) return;
  const qw = c.w / forma.w, qa = c.h / forma.h, x = c.x - forma.x * qw, y = c.y - forma.y * qa;
  let q = 0;
  if (folhas) { andarDanca(); q = folhas.parada ? 0 : quadroDe(passo.ponto); } else if (!calmo.matches) q = quadroDaDanca(danca, relogio, ritmoAtual(), 0);
  // A sombra do GIF passa um pouco da borda do quadro.
  const m = folhas ? 0 : danca.m * qa / danca.a, w = Math.max(1, Math.round((qw + 2 * m) * k)), a = Math.max(1, Math.round((qa + 2 * m) * k));
  const lugar = [x - m, y - m, qw + 2 * m, qa + 2 * m].map((v) => `${v.toFixed(2)}px`);
  if (desenharUnica.lugar !== lugar.join()) { desenharUnica.lugar = lugar.join(); ['left', 'top', 'width', 'height'].forEach((n, i) => tela.style.setProperty(n, lugar[i])); }
  const marca = ['u', w, a, folhas?.a ?? qual, q].join();
  if (marca === desenhado) return;
  desenhado = marca;
  if (tela.width !== w || tela.height !== a) { tela.width = w; tela.height = a; } else ctx.clearRect(0, 0, w, a);
  ctx.imageSmoothingQuality = 'high';
  if (folhas) cortar(Object.values(folhas.img)[0], q, ctx, w, a); else ctx.drawImage(danca.quadros[q], 0, 0, w, a);
}
export function porPrevia(u) { previa = u; atualizar(); }
// Miniaturas de Temas: folhas pequenas, só enquanto o painel está aberto.
const PEQUENA = 112, pequenas = new Map();
let batendo = false, passoMini = null;
function abrirPequena(d, k) {
  const parada = calmo.matches, n = Math.round(PEQUENA * k), id = `${d}|${n}|${parada}`;
  if (!pequenas.has(id)) {
    const p = { img: null, parada };
    p.pronta = fetch(folhaDe(d, parada)).then((r) => r.blob()).then((b) => createImageBitmap(b, { resizeWidth: parada ? n : n * COLUNAS, resizeQuality: 'high' })).then((i) => { if (pequenas.get(id) === p) p.img = i; else i.close(); }).catch((e) => console.error('miniatura', d, e.message));
    pequenas.set(id, p);
  }
  return pequenas.get(id);
}
export function miniaturaDanca(d, agora = () => null) {
  const k = devicePixelRatio || 1, n = Math.round(PEQUENA * k), c = h('canvas', { class: 'mini-danca', 'aria-hidden': 'true', width: n, height: n, 'data-danca': d }), p = abrirPequena(d, k);
  let feito = -1;
  c.quadro = (q) => {
    if (!p.img || q === feito) return;
    feito = q;
    const x = c.getContext('2d'), i = p.parada ? 0 : q;
    x.clearRect(0, 0, n, n);
    x.drawImage(p.img, (i % COLUNAS) * n, Math.floor(i / COLUNAS) * n, n, n, 0, 0, n, n);
  };
  p.pronta.then(() => c.quadro(quadroDe(passoMini?.ponto ?? 0)));
  if (!batendo) { batendo = true; setTimeout(() => baterMinis(agora)); }
  return c;
}
let miniEm = 0;
function baterMinis(agora) {
  const l = document.querySelectorAll('.mini-danca');
  if (!l.length) { batendo = false; passoMini = null; pequenas.forEach((p) => p.img?.close()); pequenas.clear(); return; }
  if (visivel && !calmo.matches) {
    const t = performance.now(), [s, r] = agora() ?? [t / 1000, SEM_RITMO];
    passoMini = andar(passoMini, s, r, (t - miniEm) / 1000);
    miniEm = t;
    l.forEach((c) => c.quadro(quadroDe(passoMini.ponto)));
  }
  noPasso(() => baterMinis(agora), visivel ? 50 : 500);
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
  if (uma()) { if (folhas || danca) desenharUnica(); return; }
  if (folhas) return desenharDancas(w, a);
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
const PASSO = 50;
const ligado = () => visivel && !calmo.matches && (previa !== null || (!naMusica() || vao) && (P.tocando() || E.config.aoPausar === 'fundo'));
function volta() {
  if (!(danca || folhas) || !ligado()) { rodando = false; return; }
  const t = performance.now();
  // O relógio é a posição da música. Pausada, com "continuar o fundo", ele segue sozinho dali.
  relogio = P.tocando() ? P.posicaoOuvida() : relogio + (t - antes) / 1000;
  antes = t;
  desenhar();
  noPasso(volta, folhas ? PASSO : 50);
}
// As flores dão passos curtos junto com o resto da tela: é lento e embaçado, e gasta bem menos que 75 vezes por segundo.
let angulo = 0, girandoJa = false, ultimo = 0;
function girar() {
  const l = document.querySelectorAll('.giro .flor');
  if (!l.length || !ligado() || E.tela === 'tocando') { girandoJa = false; return; }
  const t = performance.now();
  angulo += Math.min(200, t - ultimo) / 1000;
  ultimo = t;
  l.forEach((f, i) => { const [seg, lado] = GIRO[i % GIRO.length]; f.style.transform = `rotate(${(lado * angulo / seg * 360 % 360).toFixed(2)}deg)`; });
  noPasso(girar, 100);
}
export function porVisivel(v) { visivel = v; atualizar(); }
export function estado() { return { animacao: animacao(), rodando, ligado: ligado(), vao, caixa: naMusica() ? caixaMusica() : null, quadros: folhas ? QUADROS * Object.keys(folhas.img).length : danca?.quadros.length ?? 0, folhas: folhas ? Object.keys(folhas.img) : [], ponto: passo?.ponto ?? null, pequenas: pequenas.size, relogio }; }

// Chamado quando muda o tema, a música, a tela ou a janela.
export function atualizar() {
  const area = document.getElementById('fundo');
  if (!area) return;
  const naTela = naMusica();
  vao = naTela ? medirVao() : (olharTela(null), null);
  const a = naTela ? dancaDaMusica() : animacao(), gif = naTela ? Boolean(vao) : temGif(), unica = uma(), flor = animacao() === 'flores', tocaId = P.atual()?.id;
  if (tocaId && tocaId !== musicaDela) { if (musicaDela) vezDela++; musicaDela = tocaId; }
  let g = area.querySelector('.giro');
  if (flor && !g) { g = girando(); area.append(g); } else if (!flor && g) { g.remove(); g = null; }
  if (g) { encaixarFlores(); if (!girandoJa && ligado() && E.tela !== 'tocando') { girandoJa = true; ultimo = performance.now(); girar(); } }
  document.body.classList.toggle('com-danca', temGif());
  document.body.classList.toggle('fundo-parado', !ligado());
  if (gif && !tela) { tela = h('canvas', { id: 'danca', 'aria-hidden': 'true' }); document.getElementById('fundo-capa').after(tela); ctx = tela.getContext('2d'); }
  const novo = gif ? `${a}${a === 'meu' ? JSON.stringify(E.config.gif) : eDanca(a) ? `${unica ? daUnica(a) : ''}${calmo.matches}` : ''}` : '';
  if (tela && tela.classList.contains('unica') !== unica) { tela.classList.toggle('unica', unica); tela.removeAttribute('style'); tela.width = tela.width; desenharUnica.lugar = ''; desenhado = ''; }
  if (novo !== qual) {
    qual = novo;
    danca?.quadros.forEach((q) => q.close());
    danca = null;
    // Entre danças, a anterior fica até a nova estar pronta: não pisca e segue na mesma batida.
    if (!gif || !eDanca(a)) { carregando++; largarFolhas(); passo = null; }
    if (gif && eDanca(a)) carregarDancas(a).then(atualizar);
    else if (gif) carregar(a).then(atualizar);
    else { tela?.remove(); tela = ctx = null; desenhado = ''; }
  } else if (unica && danca && !forma) { qual = ''; return atualizar(); }
  if (!gif || !(danca || folhas) || (unica && !forma)) return;
  if (P.tocando() || (E.config.aoPausar === 'tudo' && !previa)) relogio = P.posicaoOuvida();
  desenhar();
  if (!rodando && ligado()) { rodando = true; antes = performance.now(); volta(); }
}
addEventListener('resize', () => { clearTimeout(atualizar.t); atualizar.t = setTimeout(atualizar, 120); });
calmo.addEventListener('change', atualizar);
ligarFundo(atualizar);
