// Fundo animado: flores que giram já embaçadas, ou personagens que dançam na batida em um único canvas.
import { noPasso } from './motor-ritmo.js';
import { E, h } from './nucleo.js';
import * as P from './tocador.js';
import { ritmoAtual } from './ritmo.js';
import { FLORES, animacao, temGif, gifDisponivel } from './flores.js';
import { ligarFundo } from './temas.js';
import { vidroFixo } from './vidro-fixo.js';
import { QUADROS, POR_FOLHA, COLUNAS, LADO, SEM_RITMO, BATIDAS, PONTOS, QUAIS, DANCAS, TODAS, UNICA, eDanca, folhaDe, formaDe, pesoDe, andar, quadroDe, quemDanca, lugarDe, caixaDa } from './dancas.js';

const calmo = matchMedia('(prefers-reduced-motion: reduce)');
const GIRO = [[26, 1], [14, -1], [16, 1], [34, -1], [15, 1], [18, -1], [24, 1], [19, -1], [15, 1]];
const MARGEM = 14;
const SOMBRA = 'drop-shadow(0 8px 14px rgba(6,8,12,.35))';

let tela = null, ctx = null, danca = null, qual = '', visivel = true, relogio = 0, antes = 0, rodando = false, desenhado = '', carregando = 0;
// Danças da Medusa: quadros prontos, divididos por todas as bonecas. Cada boneca tem um canvas só do tamanho dela.
let palco = null, folhas = null, bonecas = [], passo = null, passoEm = 0;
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
const caixaMusica = () => (forma ? caixaDoVao(forma.prop) : null);
function caixaDoVao(prop) {
  if (!vao) return null;
  const h2 = Math.min(MAIOR, vao.h, vao.w / prop), w = h2 * prop;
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
/* ---------- danças da Medusa ---------- */
let ajudante = null, chegando = null, espera = 0;
// Entrar em "Tocando agora" e voltar não prepara tudo de novo: o conjunto da outra tela espera guardado, se couber.
let outra = null;
const tipoAgora = () => (naMusica() ? 'musica' : 'fundo');
const escolhas = () => [animacao(), E.config.quantos, E.config.ultimaDanca, calmo.matches].join();
const largarOutra = () => { if (outra) fechar(outra); outra = null; };
const tirarBonecas = () => { bonecas.forEach((b) => b.tela.remove()); bonecas = []; };
function trocarConjunto() { [folhas, outra] = [outra, folhas]; tirarBonecas(); }
// O preparo usa muita memória por um instante. Quando termina, ele é desligado e devolve tudo: aqui fica só uma cópia.
let sairEm = 0;
const copiar = (b) => { const o = new OffscreenCanvas(b.width, b.height); o.getContext('2d').drawImage(b, 0, 0); b.close(); return o.transferToImageBitmap(); };
const dispensar = () => { clearTimeout(sairEm); sairEm = setTimeout(() => { if (chegando || [...pequenas.values()].some((p) => p.esperando)) return; ajudante?.terminate(); ajudante = null; }, 600); };
function preparo() {
  clearTimeout(sairEm);
  if (ajudante) return ajudante;
  ajudante = new Worker(new URL('./preparo-dancas.js', import.meta.url), { type: 'module' });
  ajudante.onmessage = ({ data: d }) => {
    dispensar();
    if (d.tipo === 'mini' || (d.tipo === 'erro' && d.id)) return chegouMini(d);
    if (d.tipo === 'erro') console.error('fundo', d.danca, d.erro);
    const c = chegando;
    if (!c || d.vez !== c.vez) { d.medidas?.forEach((m) => m.folhas.forEach((f) => f.close())); return; }
    if (d.tipo === 'danca') c.img[d.danca] = { pontos: d.pontos, medidas: new Map(d.medidas.map((m) => [m.lado, { ...m, folhas: m.folhas.map(copiar) }])) };
    if (--c.faltam) return;
    chegando = null;
    if (!Object.keys(c.img).length) return;
    // A anterior só sai agora: não pisca, e a nova segue na mesma batida.
    largarFolhas();
    folhas = c;
    if (outra && outra.pesa + c.pesa > MEMORIA) largarOutra();
    folga.calma = performance.now() + 2000;
    atualizar();
  };
  ajudante.onerror = (e) => console.error('fundo', e.message);
  return ajudante;
}
const fechar = (f) => Object.values(f.img).forEach((d) => d.medidas.forEach((m) => m.folhas.forEach((x) => x.close())));
function largarFolhas() { if (folhas) fechar(folhas); folhas = null; tirarBonecas(); }
function desistir() { clearTimeout(espera); if (chegando) { fechar(chegando); chegando = null; ajudante?.postMessage({ tipo: 'parar' }); dispensar(); } }

// Em "Todas juntas", a única troca de dança a cada música.
const daUnica = (a) => (a === TODAS ? DANCAS[vezDela % DANCAS.length] : a);
const escala = () => devicePixelRatio || 1;
const quantas = () => (QUAIS[E.config.quantos] ? E.config.quantos : 'medio');
// Onde cada boneca fica, em pontos do monitor: canto e lado do quadro inteiro.
function lugares() {
  const k = escala(), a = E.tela === 'tocando' && !previa ? dancaDaMusica() : animacao();
  if (uma()) {
    const d = daUnica(a), f = formaDe(d), c = naMusica() ? caixaDoVao(f.prop) : caixaDa(lugarUnica(), innerWidth, innerHeight, f.prop);
    if (!c) return [];
    const lado = Math.max(1, Math.round(c.w / f.w * k));
    return [{ danca: d, lado, x: Math.round(c.x * k - f.x * lado), y: Math.round(c.y * k - f.y * lado), vira: 1, fase: 0 }];
  }
  const w = innerWidth * k, alt = innerHeight * k, q = quantas();
  return QUAIS[q].map((i, ordem) => {
    const [x, y, t] = lugarDe(PONTOS[i]), lado = Math.max(1, Math.round(t / 100 * alt));
    // Em janela estreita, a da ponta chega para dentro: a boneca vai até uns 86% do quadro.
    return { danca: quemDanca(a, q, ordem), lado, x: Math.round(Math.min(x / 100 * w, w - lado * 0.86)), y: Math.round(y / 100 * alt), vira: PONTOS[i][3], fase: BATIDAS[i] };
  });
}
// Os desenhos têm 480 pontos: acima disso a placa de vídeo amplia, sem gastar memória à toa.
const guardado = (lado) => Math.min(lado, LADO);
const MEMORIA = 260e6, fraco = () => (navigator.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4;
function pedirDancas(l) {
  const precisa = new Map();
  for (const b of l) precisa.set(b.danca, new Set([...(precisa.get(b.danca) ?? []), guardado(b.lado)]));
  const pesa = [...precisa].reduce((n, [d, s]) => n + [...s].reduce((m, lado) => m + pesoDe(d, lado), 0), 0);
  const saltar = [1, 2, 3].find((s) => pesa / s <= (fraco() ? MEMORIA / 2 : MEMORIA)) ?? 4, parada = calmo.matches;
  desistir();
  const vez = ++carregando;
  chegando = { vez, img: {}, faltam: precisa.size, saltar, parada, tipo: tipoAgora(), escolhas: escolhas(), pesa: pesa / saltar };
  for (const [danca, s] of precisa) preparo().postMessage({ tipo: 'dancas', vez, danca, lados: [...s], saltar, parada });
}
const serve = (f, l) => Boolean(f) && f.parada === calmo.matches && l.every((b) => f.img[b.danca]?.medidas?.has(guardado(b.lado)));

// Põe cada canvas no lugar. Enquanto o tamanho novo é preparado, o anterior aparece esticado.
function arrumarBonecas(l) {
  if (!folhas) return;
  const k = escala();
  // Mudou a dança: as que estão na tela seguem até as novas ficarem prontas.
  if (!l.every((b) => folhas.img[b.danca])) return;
  while (bonecas.length > l.length) bonecas.pop().tela.remove();
  while (bonecas.length < l.length) { const c = h('canvas', { class: 'boneca', 'aria-hidden': 'true' }); palco.append(c); bonecas.push({ tela: c, ctx: c.getContext('2d') }); }
  l.forEach((b, i) => {
    const o = bonecas[i], ms = folhas.img[b.danca].medidas, m = ms.get(guardado(b.lado)) ?? [...ms.values()].sort((x, y) => Math.abs(x.lado - b.lado) - Math.abs(y.lado - b.lado))[0], z = b.lado / m.lado;
    if (o.tela.width !== m.w || o.tela.height !== m.h) { o.tela.width = m.w; o.tela.height = m.h; }
    const x = b.vira > 0 ? b.x + m.ox * z : b.x + b.lado - (m.ox + m.w) * z, y = b.y + m.oy * z;
    const lugar = `${x / k}px,${y / k}px,${m.w * z / k}px,${m.h * z / k}px`;
    if (o.lugar !== lugar) { o.lugar = lugar; const [e, t, w, a] = lugar.split(','); Object.assign(o.tela.style, { left: e, top: t, width: w, height: a }); }
    Object.assign(o, { m, vira: b.vira, fase: b.fase, q: -1 });
  });
  pouparBonecas();
}
/* Computador que não dá conta: primeiro menos quadros, depois menos bonecas. Volta sozinho quando sobra folga. */
const folga = { nivel: 0, calma: 0, desde: 0, total: 0, tarde: 0, ruins: 0, boas: 0, volta: 20 };
const QUEDA = [[1, 1], [2, 1], [3, 0.6], [4, 0.4]];
function pouparBonecas() { const n = Math.max(1, Math.ceil(bonecas.length * QUEDA[folga.nivel][1])); bonecas.forEach((b, i) => { b.tela.hidden = i >= n; }); }
function sentir(t, dt) {
  // Parada longa não é lentidão: a janela estava coberta ou o computador dormiu.
  if (t < folga.calma || dt > 1000) { folga.desde = t; folga.total = folga.tarde = 0; return; }
  folga.total++;
  if (dt > 26) folga.tarde++;
  if (t - folga.desde < 1500) return;
  const ruim = folga.total < 15 || folga.tarde / folga.total > 0.25;
  folga.desde = t; folga.total = folga.tarde = 0;
  folga.ruins = ruim ? folga.ruins + 1 : 0; folga.boas = ruim ? 0 : folga.boas + 1;
  const antes = folga.nivel;
  if (folga.ruins >= 2 && folga.nivel < QUEDA.length - 1) { folga.nivel++; folga.ruins = 0; folga.volta = Math.min(300, folga.volta * 2); } else if (folga.boas >= folga.volta && folga.nivel) { folga.nivel--; folga.boas = 0; }
  if (antes !== folga.nivel) { folga.calma = t + 700; pouparBonecas(); }
}
function desenharBonecas() {
  const { saltar, parada } = folhas, cada = Math.max(saltar, QUEDA[folga.nivel][0]);
  for (const b of bonecas) {
    if (b.tela.hidden) continue;
    let q = parada ? 0 : quadroDe(passo?.ponto ?? 0, b.fase);
    q -= q % cada;
    if (q === b.q) continue;
    b.q = q;
    // Sempre um quadro inteiro, ponto por ponto: nada é misturado nem redimensionado aqui.
    const { m, ctx: c } = b, i = Math.floor(q % POR_FOLHA / saltar);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, m.w, m.h);
    if (b.vira < 0) c.setTransform(-1, 0, 0, 1, m.w, 0);
    c.drawImage(m.folhas[Math.floor(q / POR_FOLHA)], (i % COLUNAS) * m.w, Math.floor(i / COLUNAS) * m.h, m.w, m.h, 0, 0, m.w, m.h);
  }
}
function andarDanca(t = performance.now()) {
  passo = andar(passo, relogio, P.atual()?.ritmo ?? SEM_RITMO, Math.min(0.5, Math.max(0, t - passoEm) / 1000));
  passoEm = t;
}
// A única tem um canvas do tamanho dela: só esse pedaço da janela é redesenhado.
export const caixaUnica = (u = lugarUnica()) => (forma ? caixaDa(u, innerWidth, innerHeight, forma.prop) : null);
export const formaUnica = () => (forma ? forma.prop : null);
export const pontosUnica = () => { const c = caixaUnica(); return c ? forma.pontos.map(([x, y]) => [c.x + x * c.w, c.y + y * c.h]) : []; };
// Só para o GIF da pessoa: um canvas do tamanho dele.
function desenharUnica() {
  if (!forma || !danca) return;
  const k = escala(), c = naMusica() ? caixaMusica() : caixaUnica();
  if (!c) return;
  const qw = c.w / forma.w, qa = c.h / forma.h, x = c.x - forma.x * qw, y = c.y - forma.y * qa, q = calmo.matches ? 0 : quadroDaDanca(danca, relogio, ritmoAtual(), 0);
  // A sombra do GIF passa um pouco da borda do quadro.
  const m = danca.m * qa / danca.a, w = Math.max(1, Math.round((qw + 2 * m) * k)), a = Math.max(1, Math.round((qa + 2 * m) * k));
  const lugar = [x - m, y - m, qw + 2 * m, qa + 2 * m].map((v) => `${v.toFixed(2)}px`);
  if (desenharUnica.lugar !== lugar.join()) { desenharUnica.lugar = lugar.join(); ['left', 'top', 'width', 'height'].forEach((n, i) => tela.style.setProperty(n, lugar[i])); }
  const marca = ['u', w, a, qual, q].join();
  if (marca === desenhado) return;
  desenhado = marca;
  if (tela.width !== w || tela.height !== a) { tela.width = w; tela.height = a; } else ctx.clearRect(0, 0, w, a);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(danca.quadros[q], 0, 0, w, a);
}
export function porPrevia(u) { previa = u; atualizar(); }
// Miniaturas de Temas: folhas pequenas, só enquanto o painel está aberto.
const PEQUENA = 112, pequenas = new Map();
let batendo = false, passoMini = null;
const POUCOS = 48;
function chegouMini({ id, img, erro, danca: d }) {
  const p = pequenas.get(id);
  if (erro) console.error('miniatura', d, erro);
  if (p) p.esperando = false;
  if (!p || !img) return img?.close();
  p.img?.close(); p.img = copiar(img); p.parada = false; p.avisar.forEach((f) => f());
}
function abrirPequena(d, k) {
  const parada = calmo.matches, n = Math.round(PEQUENA * k), id = `${d}|${n}|${parada}`;
  if (!pequenas.has(id)) {
    const p = { img: null, parada: true, avisar: new Set() };
    pequenas.set(id, p);
    // Primeiro a pose parada, que é leve. Os quadros chegam em seguida.
    fetch(folhaDe(d, 'parada')).then((r) => r.blob()).then((b) => createImageBitmap(b, { resizeWidth: n, resizeQuality: 'high' })).then((i) => { if (pequenas.get(id) === p && !p.img) { p.img = i; p.avisar.forEach((f) => f()); } else i.close(); }).catch((e) => console.error('miniatura', d, e.message));
    if (!parada) { p.esperando = true; preparo().postMessage({ tipo: 'mini', id, danca: d, n }); }
  }
  return pequenas.get(id);
}
export function miniaturaDanca(d, agora = () => null) {
  const k = escala(), n = Math.round(PEQUENA * k), c = h('canvas', { class: 'mini-danca', 'aria-hidden': 'true', width: n, height: n, 'data-danca': d }), p = abrirPequena(d, k);
  let feito = -1;
  c.quadro = (q) => {
    const i = p.parada ? 0 : Math.floor(q / (QUADROS / POUCOS));
    if (!p.img || i === feito) return;
    feito = i;
    const x = c.getContext('2d');
    x.clearRect(0, 0, n, n);
    x.drawImage(p.img, (i % COLUNAS) * n, Math.floor(i / COLUNAS) * n, n, n, 0, 0, n, n);
  };
  const ver = () => { feito = -1; c.quadro(quadroDe(passoMini?.ponto ?? 0)); };
  p.avisar.add(ver);
  ver();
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
  if (uma()) return desenharUnica();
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
const acerto = { em: 0, falta: 0 };
function volta(agora) {
  if (!(danca || folhas) || !ligado()) { rodando = false; return; }
  const t = agora ?? performance.now(), dt = Math.max(0, t - antes);
  antes = t;
  if (!folhas) {
    // O relógio é a posição da música. Pausada, com "continuar o fundo", ele segue sozinho dali.
    relogio = P.tocando() ? P.posicaoOuvida() : relogio + dt / 1000;
    desenhar();
    return noPasso(() => volta(), PASSO);
  }
  // Nas danças, o passo é o do monitor. A posição da música corrige o relógio aos poucos, para o quadro nunca tremer.
  relogio += dt / 1000;
  if (P.tocando()) {
    if (t - acerto.em > 250 || dt > 250) { acerto.em = t; acerto.falta = P.posicaoOuvida() - relogio; if (Math.abs(acerto.falta) > 0.2) { relogio += acerto.falta; acerto.falta = 0; } }
    const c = acerto.falta * Math.min(1, dt / 500); relogio += c; acerto.falta -= c;
  }
  sentir(t, dt);
  andarDanca(t);
  desenharBonecas();
  requestAnimationFrame(volta);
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
export function estado() { return { animacao: animacao(), rodando, ligado: ligado(), vao, caixa: naMusica() ? caixaMusica() : null, nivel: folga.nivel, preparando: Boolean(chegando), saltar: folhas?.saltar ?? 1, medidas: folhas ? Object.values(folhas.img).flatMap((d) => [...d.medidas.keys()]) : [], quadros: folhas ? QUADROS / folhas.saltar * Object.keys(folhas.img).length : danca?.quadros.length ?? 0, folhas: folhas ? Object.keys(folhas.img) : [], ponto: passo?.ponto ?? null, pequenas: pequenas.size, relogio }; }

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
  vidroFixo(temGif() && E.tela !== 'tocando');
  document.body.classList.toggle('fundo-parado', !ligado());
  if (gif && !palco) { palco = h('div', { id: 'danca', 'aria-hidden': 'true' }); document.getElementById('fundo-capa').after(palco); }
  if (gif && eDanca(a)) return atualizarDancas();
  desistir(); passo = null; pedidoDe = '';
  // Em "Tocando agora" sem espaço ou desligada: as do fundo esperam a volta.
  if (naTela && temGif() && eDanca(animacao())) { if (folhas?.tipo === 'fundo') { largarOutra(); trocarConjunto(); } else largarFolhas(); } else { largarFolhas(); largarOutra(); }
  if (gif && !tela) { tela = h('canvas', { class: 'do-gif' }); palco.append(tela); ctx = tela.getContext('2d'); desenhado = ''; desenharUnica.lugar = ''; }
  const novo = gif ? `${a}${a === 'meu' ? JSON.stringify(E.config.gif) : ''}` : '';
  if (tela && tela.classList.contains('unica') !== unica) { tela.classList.toggle('unica', unica); tela.removeAttribute('style'); tela.width = tela.width; desenharUnica.lugar = ''; desenhado = ''; }
  if (novo !== qual) {
    qual = novo;
    largarGif();
    if (gif) carregar(a).then(atualizar);
    else { carregando++; tela?.remove(); tela = ctx = null; desenhado = ''; }
  } else if (unica && danca && !forma) { qual = ''; return atualizar(); }
  if (!gif || !danca || (unica && !forma)) { if (!gif) { palco?.remove(); palco = null; } return; }
  if (P.tocando() || (E.config.aoPausar === 'tudo' && !previa)) relogio = P.posicaoOuvida();
  desenhar();
  ligar();
}
const largarGif = () => { danca?.quadros.forEach((q) => q.close()); danca = null; };
const ligar = () => { if (!rodando && ligado()) { rodando = true; antes = performance.now(); folga.calma = antes + 1500; volta(); } };
let pedidoDe = '';
const nomeDo = (l) => [...new Set(l.map((b) => `${b.danca}:${guardado(b.lado)}`))].sort().join() + calmo.matches;
function atualizarDancas() {
  if (tela) { largarGif(); tela.remove(); tela = ctx = null; qual = ''; desenhado = ''; forma = null; }
  if (folhas && folhas.tipo !== tipoAgora() || !folhas && outra?.tipo === tipoAgora()) { trocarConjunto(); }
  if (outra && outra.escolhas !== escolhas()) largarOutra();
  const l = lugares();
  if (!l.length) return;
  const pedido = nomeDo(l);
  forma = uma() ? { ...formaDe(l[0].danca), pontos: folhas?.img[l[0].danca]?.pontos ?? forma?.pontos ?? [] } : null;
  if (serve(folhas, l) && pedido === folhas.pedido) desistir();
  else if (chegando?.pedido !== pedido && pedidoDe !== pedido) {
    // Só o tamanho mudou, como ao puxar a janela: espera a pessoa parar.
    const mesma = folhas && l.every((b) => folhas.img[b.danca]);
    desistir(); pedidoDe = pedido;
    const ir = () => { pedidoDe = ''; const n = lugares(); if (n.length) { pedirDancas(n); chegando.pedido = nomeDo(n); } };
    if (mesma) espera = setTimeout(ir, 300); else ir();
  }
  if (!folhas) return;
  if (P.tocando() || (E.config.aoPausar === 'tudo' && !previa)) relogio = P.posicaoOuvida();
  arrumarBonecas(l);
  andarDanca();
  desenharBonecas();
  ligar();
}
addEventListener('resize', () => { clearTimeout(atualizar.t); atualizar.t = setTimeout(atualizar, 120); });
calmo.addEventListener('change', atualizar);
ligarFundo(atualizar);
