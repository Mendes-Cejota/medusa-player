// A foto de um artista: a capa genérica, a janela de escolher e a de ajustar. O corte é feito aqui; o original nunca é mexido.
import { h, t, icone, dados, textoErro } from './nucleo.js';
import { capa, capaDe, pilula, pedir, recado, botao } from './pecas.js';
import { numeroDe, letraDe } from './artistas.js';
import { avisoDesfazer } from './acoes-album.js';

const A = window.medusa.artistas, LADO = 640;

/* ---------- a capa genérica ---------- */
const NS = 'http://www.w3.org/2000/svg';
const forma = (n, at) => { const f = document.createElementNS(NS, n); for (const [k, v] of Object.entries(at)) f.setAttribute(k, v); return f; };
// Um desenho simples para cada nome. A cor é a do tema, e muda junto com ele.
const DESENHOS = [
  (a, b) => [0, 1, 2, 3].map((i) => forma('circle', { cx: 20 + a * 60, cy: 14 + b * 20, r: 16 + i * 17, class: 'traco' })),
  (a, b) => [0, 1, 2, 3, 4].map((i) => forma('path', { d: `M-10 ${30 + i * 17 + a * 8}q15-${10 + b * 12} 30 0t30 0 30 0 30 0`, class: 'traco' })),
  (a) => [0, 1, 2, 3, 4, 5].map((i) => forma('ellipse', { cx: 50, cy: 24, rx: 11, ry: 25, transform: `rotate(${i * 60 + a * 60} 50 50)`, class: 'cheia' })),
  (a, b) => [[14 + a * 20, 18, 26], [84, 30 + b * 30, 20], [30, 90, 24], [78, 92, 13]].map(([cx, cy, r]) => forma('circle', { cx, cy, r, class: 'cheia' })),
  (a) => [0, 1, 2, 3, 4, 5, 6].map((i) => forma('path', { d: `M${-30 + i * 24 + a * 14} 110L${10 + i * 24 + a * 14}-10`, class: 'traco largo' })),
  (a, b) => [0, 1, 2].map((i) => forma('path', { d: `M50 ${8 + i * 13}L${92 - i * 13} 50 50 ${92 - i * 13} ${8 + i * 13} 50z`, transform: `rotate(${a * 45} 50 50) scale(1 ${0.9 + b * 0.1})`, class: 'traco' })),
  (a, b) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => forma('path', { d: `M50 ${96 + b * 14}L${-40 + i * 22} -20h11z`, transform: `rotate(${(a - 0.5) * 50} 50 100)`, class: 'cheia' })),
  (a, b) => Array.from({ length: 25 }, (_, i) => forma('circle', { cx: 10 + (i % 5) * 20, cy: 10 + Math.floor(i / 5) * 20, r: 2 + ((i * (3 + Math.floor(a * 7)) + Math.floor(b * 9)) % 5) * 1.5, class: 'cheia' })),
  (a, b) => [0, 1, 2].map((i) => forma('path', { d: `M-5 ${58 + i * 16}L${22 + a * 16} ${30 + i * 16 + b * 8} ${52 + a * 10} ${56 + i * 16} ${78 - b * 8} ${34 + i * 16} 105 ${64 + i * 16}V110H-5z`, class: 'cheia' }))
];
export function generica(nome, classe = '', alt = '') {
  const n = numeroDe(nome), a = ((n >>> 5) % 97) / 97, b = ((n >>> 13) % 89) / 89, s = forma('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid slice' });
  s.append(...DESENHOS[n % DESENHOS.length](a, b));
  return h('span', { class: `foto-letra ${classe}`, role: alt ? 'img' : null, 'aria-label': alt || null, 'aria-hidden': alt ? null : 'true', estilo: { '--giro': `${(n >>> 3) % 360}deg`, '--um': `${20 + (n >>> 9) % 38}%`, '--dois': `${6 + (n >>> 17) % 24}%` } }, s, h('b', {}, letraDe(nome)));
}
/** a: {nome, foto}. A foto escolhida ou achada; sem ela, a capa genérica. */
export function fotoDe(a, classe = '', alt = '') {
  if (!a?.foto) return generica(a?.nome, classe, alt);
  const i = h('img', { class: classe, src: `medusa://capa/foto:${a.foto}`, alt, draggable: 'false', decoding: 'async' });
  i.addEventListener('error', () => i.replaceWith(generica(a.nome, classe, alt)), { once: true });
  return i;
}

/* ---------- ajustar ---------- */
const TIPOS = [['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8], ['image/png', (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e], ['image/webp', (b) => String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP']];
async function abrirImagem(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), tipo = TIPOS.find(([, f]) => f(b))?.[0];
  if (!tipo) return { erro: 'foto-invalida' };
  if (b.length > 40e6) return { erro: 'foto-grande' };
  const url = URL.createObjectURL(new Blob([b], { type: tipo })), i = new Image();
  const some = () => URL.revokeObjectURL(url);
  try { i.src = url; await new Promise((ok, n) => { i.onload = ok; i.onerror = n; }); if (i.naturalWidth * i.naturalHeight > 150e6) { some(); return { erro: 'foto-grande' }; } await i.decode(); } catch { some(); return { erro: 'foto-invalida' }; }
  return { imagem: i, some };
}
/** Arrastar para posicionar e aproximar com a roda ou o controle. Devolve um JPG leve e quadrado, ou nulo. */
function ajustar(imagem) {
  return new Promise((ok) => {
    const V = Math.min(340, innerHeight - 330, innerWidth - 120), w = imagem.naturalWidth, a = imagem.naturalHeight, base = V / Math.min(w, a);
    let z = 1, x = 0, y = 0, pega = null, sai = null;
    imagem.className = 'ajuste-imagem'; imagem.alt = ''; imagem.draggable = false;
    const palco = h('div', { class: 'ajuste-palco', tabindex: '0', role: 'group', 'aria-label': t('foto.posicao'), estilo: { width: `${V}px`, height: `${V}px` } }, imagem);
    const controle = h('input', { type: 'range', min: 100, max: 400, step: 1, value: 100, 'aria-label': t('foto.aproximar'), oninput: (e) => aproximar(Number(e.target.value) / 100) });
    const pintar = () => {
      const l = w * base * z, c = a * base * z, mx = (l - V) / 2, my = (c - V) / 2;
      x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
      Object.assign(imagem.style, { width: `${l}px`, height: `${c}px`, left: `${(V - l) / 2 + x}px`, top: `${(V - c) / 2 + y}px` });
      controle.value = Math.round(z * 100); controle.style.setProperty('--p', `${(z - 1) / 3 * 100}%`); controle.setAttribute('aria-valuetext', `${Math.round(z * 100)}%`);
    };
    // O ponto do meio (ou o do mouse) continua no lugar.
    const aproximar = (n, px = 0, py = 0) => { n = Math.max(1, Math.min(4, n)); const k = n / z; x = px - (px - x) * k; y = py - (py - y) * k; z = n; pintar(); };
    // Uma foto em pé começa um pouco mais para cima, onde costuma estar o rosto.
    y = a > w ? (a * base - V) / 4 : 0;
    palco.addEventListener('pointerdown', (e) => { if (e.button) return; pega = { id: e.pointerId, x: e.clientX - x, y: e.clientY - y }; palco.setPointerCapture(e.pointerId); });
    palco.addEventListener('pointermove', (e) => { if (pega?.id === e.pointerId) { x = e.clientX - pega.x; y = e.clientY - pega.y; pintar(); } });
    for (const n of ['pointerup', 'pointercancel']) palco.addEventListener(n, () => { pega = null; });
    palco.addEventListener('wheel', (e) => { e.preventDefault(); const r = palco.getBoundingClientRect(); aproximar(z * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left - V / 2, e.clientY - r.top - V / 2); }, { passive: false });
    palco.addEventListener('keydown', (e) => { const p = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key]; if (p) { e.preventDefault(); x += p[0]; y += p[1]; pintar(); } else if (['+', '=', '-'].includes(e.key)) { e.preventDefault(); aproximar(z * (e.key === '-' ? 1 / 1.08 : 1.08)); } });
    const salvar = () => {
      const c = h('canvas', { width: LADO, height: LADO }), g = c.getContext('2d'), k = LADO / V, l = w * base * z, alt = a * base * z;
      // Uma imagem transparente ganha o fundo do tema.
      g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--br') || '#222'; g.fillRect(0, 0, LADO, LADO);
      g.imageSmoothingQuality = 'high'; g.drawImage(imagem, ((V - l) / 2 + x) * k, ((V - alt) / 2 + y) * k, l * k, alt * k);
      c.toBlob(async (b) => { sai = b ? new Uint8Array(await b.arrayBuffer()) : null; d.close(); }, 'image/jpeg', 0.88);
    };
    const d = h('dialog', { class: 'dialogo ajuste-foto', 'aria-label': t('foto.ajustar') }, h('h2', {}, t('foto.ajustar')), h('p', {}, t('foto.ajustarTexto')), palco, h('div', { class: 'ajuste-zoom' }, icone('menos', 18), controle, icone('mais', 18)),
      h('div', { class: 'linha fim' }, pilula(t('comum.cancelar'), () => d.close(), { foco: 'foto:nao' }), pilula(t('foto.salvar'), salvar, { cheia: true, foco: 'foto:sim' })));
    d.addEventListener('close', () => { d.remove(); ok(sai); });
    document.body.append(d);
    d.showModal();
    pintar();
    d.querySelector('[data-foco="foto:sim"]').focus({ focusVisible: false });
  });
}
async function cortar(bytes) {
  const r = await abrirImagem(bytes);
  if (r.erro) { recado(t(`erros.${r.erro}`)); return null; }
  try { return await ajustar(r.imagem); } finally { r.some(); }
}
/** Abre a janelinha do computador e o ajuste. */
export async function imagemDoComputador() { const b = await pedir(A.abrirImagem()); return b ? cortar(b) : null; }

/** Cola o endereço de uma imagem, de qualquer site. Se não der, a frase aparece ali mesmo e o link continua no campo. */
function imagemDeLink() {
  return new Promise((ok) => {
    let v = null, vez = 0;
    const campo = h('input', { type: 'text', inputmode: 'url', class: 'campo', 'aria-label': t('foto.linkCampo'), placeholder: t('foto.linkCampo'), 'data-foco': 'foto:campo', oninput: () => { falha.textContent = ''; } });
    const falha = h('p', { class: 'erro', role: 'alert' }), pega = h('button', { type: 'submit', class: 'pilula cheia', 'data-foco': 'foto:pegar' }, t('foto.pegar'));
    const pegar = async (e) => {
      e.preventDefault();
      if (pega.disabled) return;
      const n = ++vez, link = campo.value.trim();
      if (!link) { falha.textContent = t('erros.foto-link'); return campo.focus(); }
      falha.textContent = ''; pega.disabled = campo.readOnly = true; pega.textContent = t('foto.pegando');
      const r = await A.imagemDoLink(link);
      if (n !== vez) return;
      if (r?.ok) { v = r.ok; return d.close(); }
      pega.disabled = campo.readOnly = false; pega.textContent = t('foto.pegar');
      falha.textContent = textoErro(r); campo.focus(); campo.select();
    };
    const d = h('dialog', { class: 'dialogo foto-link', 'aria-label': t('foto.link') }, h('form', { method: 'dialog', onsubmit: pegar }, h('h2', {}, t('foto.link')), h('p', {}, t('foto.linkTexto')), campo, falha,
      h('div', { class: 'linha fim' }, pilula(t('comum.cancelar'), () => d.close(), { foco: 'foto:link-nao' }), pega)));
    d.addEventListener('close', () => { vez++; if (!v) A.pararImagem(); d.remove(); ok(v); });
    document.body.append(d);
    d.showModal();
    campo.focus();
  });
}

/* ---------- escolher ---------- */
const albunsDele = (a) => Object.values(dados().albuns).filter((x) => x.musicas.some((id) => a.musicas?.includes(id)) && capaDe(x)?.capa);
function qualAlbum(l) {
  return new Promise((ok) => {
    let v = null;
    const d = h('dialog', { class: 'dialogo', 'aria-label': t('foto.album') }, h('h2', {}, t('foto.album')), h('div', { class: 'opcoes' }, l.map((x) => h('button', { type: 'button', class: 'opcao', onclick: () => { v = capaDe(x); d.close(); } }, capa(capaDe(x), 'mini'), h('span', {}, h('b', {}, x.nome))))), h('div', { class: 'linha fim' }, pilula(t('comum.cancelar'), () => d.close())));
    d.addEventListener('close', () => { d.remove(); ok(v); });
    document.body.append(d);
    d.showModal();
  });
}
/**
 * As opções de "Trocar foto". Sem "guardar", a foto vai para a biblioteca, com Desfazer.
 * @param {{k: string, nome: string, foto?: string, musicas?: string[]}} a
 * @param {{guardar?: (jpg: Uint8Array) => void, procurar?: () => void}} op
 */
export function trocarFoto(a, { guardar, procurar } = {}) {
  const l = albunsDele(a);
  return new Promise((ok) => {
    let v = null;
    const op = (k, ic, texto, dica, desligada) => h('button', { type: 'button', class: 'opcao com-icone', disabled: desligada, 'data-foco': `foto:${k}`, onclick: () => { v = k; d.close(); } }, icone(ic, 24), h('span', {}, h('b', {}, texto), dica ? h('small', {}, dica) : null));
    const d = h('dialog', { class: 'dialogo trocar-foto', 'aria-label': t('foto.trocar') }, h('div', { class: 'foto-topo' }, fotoDe(a, 'media'), h('div', {}, h('h2', {}, t('foto.trocar')), h('p', {}, a.nome))),
      h('div', { class: 'opcoes' }, procurar ? op('procurar', 'buscar', t('foto.procurar'), t('foto.procurarDica')) : null, op('pc', 'pasta', t('foto.computador'), 'JPG, PNG, WebP'), op('link', 'elo', t('foto.link'), t('foto.linkDica')), l.length ? op('album', 'albuns', t('foto.album')) : null, a.foto && !guardar ? op('auto', 'brilho', t('foto.automatica')) : null),
      h('div', { class: 'linha fim' }, pilula(t('comum.cancelar'), () => d.close(), { foco: 'foto:cancelar' })));
    d.addEventListener('close', () => { d.remove(); ok(v); });
    document.body.append(d);
    d.showModal();
  }).then(async (v) => {
    if (!v) return false;
    if (v === 'procurar') { procurar(); return true; }
    if (v === 'auto') return salvarFoto(a, null);
    let jpg = null;
    if (v === 'pc') jpg = await imagemDoComputador();
    else if (v === 'link') { const b = await imagemDeLink(); jpg = b && await cortar(b); }
    else { const m = l.length === 1 ? capaDe(l[0]) : await qualAlbum(l); if (m) { const r = await fetch(`medusa://capa/${m.id}?v=${m.mtime}`).catch(() => null); jpg = r?.ok ? await cortar(await r.arrayBuffer()) : (recado(t('erros.foto-invalida')), null); } }
    if (!jpg) return false;
    if (guardar) { guardar(jpg); return true; }
    return salvarFoto(a, jpg);
  });
}
async function salvarFoto(a, jpg) {
  const r = await pedir(A.foto(a.k, jpg));
  if (!r) return false;
  avisoDesfazer(t('foto.trocada'), () => pedir(window.medusa.biblioteca.desfazer(r.volta)), `foto:${a.k}`);
  return true;
}
/** Soltar uma imagem em cima da foto também troca. */
export function aceitarSoltar(e, a, guardar) {
  const tem = (x) => [...(x.dataTransfer?.types ?? [])].includes('Files');
  e.addEventListener('dragover', (x) => { if (!tem(x)) return; x.preventDefault(); x.dataTransfer.dropEffect = 'copy'; e.classList.add('vai-soltar'); });
  e.addEventListener('dragleave', (x) => { if (!e.contains(x.relatedTarget)) e.classList.remove('vai-soltar'); });
  e.addEventListener('drop', async (x) => {
    if (!tem(x)) return;
    x.preventDefault(); x.stopPropagation();
    e.classList.remove('vai-soltar');
    const f = x.dataTransfer.files[0];
    if (!f) return;
    if (f.size > 40e6) return recado(t('erros.foto-grande'));
    const jpg = await cortar(await f.arrayBuffer().catch(() => new ArrayBuffer(0)));
    if (jpg) { if (guardar) guardar(jpg); else await salvarFoto(a, jpg); }
  });
  return e;
}
export const botaoCamera = (a, clique) => botao('camera so-frente', t('foto.trocar'), icone('camera', 20), (e) => { e.stopPropagation(); clique(); }, { 'data-foco': `foto:${a.k}` });
// Uma imagem solta em outro lugar da janela não faz nada.
export const nadaDeSoltar = () => { for (const n of ['dragover', 'drop']) addEventListener(n, (e) => { if (!e.defaultPrevented) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'none'; } }); };
