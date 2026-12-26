// Tela do Medusa Mixer.
import { noPasso } from './motor-ritmo.js';
import { E, h, t, icone } from './nucleo.js';
import * as P from './tocador.js';
import * as X from './mixer.js';
import { barra, botao, perguntarNome, confirmar, recado } from './pecas.js';

const NOMES = { Original: 'original', 'Mais grave': 'grave', 'Mais batida': 'batida', 'Boom bap': 'boombap', 'Voz na frente': 'voz', 'Minha mistura': 'minha' };
const sinal = (v) => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v);
const NS = 'http://www.w3.org/2000/svg';
const s = (n, a, ...f) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); e.append(...f); return e; };

async function giro(v) {
  X.mudar({ giro: v });
  if (!v) return;
  const primeira = !E.mixer.avisouFone;
  if (primeira) X.avisou();
  const r = await window.medusa.saidaDeSom();
  if (r?.ok === 'caixa') recado(t('mixer.naCaixa'));
  else if (primeira) recado(t('mixer.usaFone'));
}

export function telaMixer() {
  const a = X.ajuste(), ligado = E.mixer.ligado, tela = h('div', { class: `pagina folga mixer${ligado ? '' : ' desligado'}` });
  const refazer = () => tela.refazer();
  const estilos = h('div', { class: 'fichas', role: 'group', 'aria-label': t('mixer.estilo') });
  const porEstilos = () => {
    const at = X.ajuste().estilo;
    const ficha = (id, nome) => h('button', { type: 'button', class: 'ficha', 'aria-pressed': String(id === at), 'data-foco': `e:${id}`, onclick: () => { X.estilo(id); refazer(); } }, nome);
    estilos.replaceChildren(...Object.entries(NOMES).map(([id, k]) => ficha(id, t(`mixer.estilos.${k}`))), ...E.mixer.minhas.flatMap((m) => {
      const id = `s:${m.id}`;
      if (id !== at) return [ficha(id, m.nome)];
      return [h('span', { class: 'ficha-dupla' }, ficha(id, m.nome), botao('redondo', t('mixer.renomear'), icone('lapis', 18), async () => { const n = await perguntarNome(t('mixer.nomeMistura'), m.nome); if (n) { X.renomear(m.id, n); refazer(); } }, { 'data-foco': 'mix-ren' }),
        botao('redondo', t('mixer.apagar'), icone('xis', 18), async () => { if (await confirmar(t('mixer.apagar'), t('mixer.apagarTexto', { nome: m.nome }), t('mixer.apagar'))) { X.apagar(m.id); refazer(); } }, { 'data-foco': 'mix-apa' }))];
    }));
  };
  porEstilos();
  const faixas = X.FAIXAS.map((k) => {
    const nome = t(`mixer.faixas.${k}`), txt = h('span', { class: 'valor' }, sinal(a[k]));
    const i = h('input', { type: 'range', class: 'vertical', min: -12, max: 12, step: 1, 'aria-label': nome, 'data-foco': `x:${k}` });
    const pintar = (v) => { i.value = v; txt.textContent = sinal(v); const p = (v + 12) / 0.24; i.style.setProperty('--a', `${Math.min(50, p)}%`); i.style.setProperty('--b', `${Math.max(50, p)}%`); i.setAttribute('aria-valuetext', `${sinal(v)} dB`); };
    const por = (v) => { pintar(v); X.mudar({ [k]: v }, { mistura: true }); porEstilos(); };
    pintar(a[k]);
    i.addEventListener('input', () => por(Number(i.value)));
    i.addEventListener('dblclick', () => por(0));
    return h('label', { class: 'faixa-som' }, txt, h('span', { class: 'trilho' }, i), h('b', {}, nome));
  });
  const linha = (rot, valor, min, max, un, foco, aoMover) => {
    const v = h('span', { class: 'num' }, `${valor}${un}`);
    const i = barra(rot, { min, max, valor, passo: 1, texto: (x) => `${x}${un}`, aoMover: (x) => { v.textContent = `${x}${un}`; aoMover(x); } });
    i.dataset.foco = foco;
    return h('label', { class: 'linha-som' }, h('span', {}, h('b', {}, rot), v), i);
  };
  const efeitos = X.EFEITOS.map((k) => linha(t(`mixer.efeitos.${k}`), a[k], 0, 100, '%', `x:${k}`, (v) => { X.mudar({ [k]: v }, { mistura: true }); porEstilos(); }));
  const so = X.soNesta();
  const uso = (sim, nome) => h('button', { type: 'button', class: 'ficha lisa', 'aria-pressed': String(so === sim), disabled: sim && !X.temMusica(), 'data-foco': `u:${sim}`, onclick: () => { X.usarEm(sim); refazer(); } }, nome);
  const salvar = async () => { const n = await perguntarNome(t('mixer.nomeMistura')); if (n) { X.salvar(n.slice(0, 60)); refazer(); recado(t('mixer.salva')); } };

  const p1 = s('circle', { r: 13, fill: 'var(--ac)' }), p2 = s('circle', { r: 10, class: 'segunda' });
  const trilha = s('circle', { r: 98, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'stroke-dasharray': '1 9', 'stroke-linecap': 'round' });
  const cabeca = s('svg', { viewBox: '-125 -125 250 250', role: 'img', 'aria-label': t('mixer.cabeca'), class: 'cabeca-som' }, trilha,
    s('path', { d: 'M-9 -35L0 -49L9 -35z', fill: 'currentColor' }), s('ellipse', { rx: 31, ry: 37, fill: 'currentColor' }), s('path', { d: 'M-39 0h78', stroke: 'var(--ac)', 'stroke-width': 9 }),
    s('rect', { x: -47, y: -19, width: 17, height: 38, rx: 8, fill: 'var(--ac)' }), s('rect', { x: 30, y: -19, width: 17, height: 38, rx: 8, fill: 'var(--ac)' }), p1, p2);
  const andar = () => {
    if (!cabeca.isConnected) return;
    const g = E.mixer.ligado ? X.ajuste().giro : 0, v = g ? X.volta() * Math.PI * 2 : 0;
    p1.setAttribute('cx', (98 * Math.sin(v)).toFixed(1)); p1.setAttribute('cy', (-98 * Math.cos(v)).toFixed(1));
    p2.setAttribute('cx', (-98 * Math.sin(v)).toFixed(1)); p2.setAttribute('cy', (-98 * Math.cos(v)).toFixed(1));
    p2.style.display = g === 9 ? '' : 'none';
    trilha.setAttribute('stroke-opacity', g ? 0.75 : 0.3);
    noPasso(andar, document.hidden || !g || !X.rodando() ? 250 : 50);
  };
  requestAnimationFrame(andar);
  const giros = [[0, t('mixer.giro.nao')], [8, '8D'], [9, '9D']].map(([v, n]) => h('button', { type: 'button', 'aria-pressed': String(a.giro === v), 'data-foco': `g:${v}`, onclick: () => { giro(v); refazer(); } }, n));

  tela.append(
    h('header', { class: 'cabeca' }, h('h1', {}, t('mixer.titulo')),
      P.tocando() ? null : h('button', { type: 'button', class: 'pilula contorno ouvir', 'data-foco': 'ouvir', onclick: () => X.ouvirExemplo() }, icone(X.exemploTocando() ? 'parar' : 'tocar', 20), t(X.exemploTocando() ? 'mixer.parar' : 'mixer.ouvir')),
      h('button', { type: 'button', class: 'chave', role: 'switch', 'aria-checked': String(ligado), 'data-foco': 'ligado', onclick: () => { X.ligar(!E.mixer.ligado); refazer(); } }, t(ligado ? 'mixer.ligado' : 'mixer.desligado'), h('i', {}))),
    estilos,
    h('div', { class: 'mesa' },
      h('section', { class: 'caixa som', 'aria-label': t('mixer.ajusteSom') }, h('div', { class: 'faixas-som' }, faixas), h('div', { class: 'efeitos' }, efeitos),
        h('div', { class: 'usos' }, h('span', {}, t('mixer.usarEm')), uso(false, t('mixer.todas')), uso(true, t('mixer.soNesta')), h('button', { type: 'button', class: 'pilula cheia', 'data-foco': 'mix-salvar', onclick: salvar }, t('mixer.salvar')))),
      h('section', { class: 'caixa girando', 'aria-label': t('mixer.girando') }, h('h2', {}, t('mixer.girando')), cabeca, h('div', { class: 'segmento largo', role: 'group', 'aria-label': t('mixer.tipoGiro') }, giros),
        h('p', {}, t(a.giro === 9 ? 'mixer.giro.nove' : a.giro === 8 ? 'mixer.giro.oito' : 'mixer.giro.parada')), linha(t('mixer.tempo'), a.tempo, 4, 20, ' s', 'x:tempo', (v) => X.mudar({ tempo: v })))));
  return tela;
}
