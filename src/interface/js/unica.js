// "Única": uma boneca só, no lugar que a pessoa escolher. Aqui ficam a pergunta do lugar e o arraste com Ctrl.
import { E, h, t, avisar } from './nucleo.js';
import { pedir, pilula, ficha, recado } from './pecas.js';
import { ALT, deCaixa, comAltura, lugarNaArea } from './dancas.js';
import { temUnica, lugarUnica, caixaUnica, formaUnica, pontosUnica, porPrevia, atualizar } from './fundo.js';

const guardar = async (v) => { Object.assign(E.config, v); const r = await pedir(window.medusa.config(v)); if (r) Object.assign(E.config, r); };
const redesenhar = () => { avisar('painel-refazer'); if (E.tela === 'ajustes') avisar('desenhar'); };

/* ---------- quantas ---------- */
export function escolhasDeQuantas(onde, classe) {
  const usar = async (v) => {
    if (v === 'unica') return E.config.quantos === 'unica' ? undefined : mudarDeLugar();
    await guardar({ quantos: v });
    avisar('aplicar');
  };
  return ['unica', 'poucas', 'medio', 'muitas'].map((v) => (classe === 'ficha' ? ficha(t(`fundo.${v}`), E.config.quantos === v, () => usar(v), `f:q${v}`)
    : h('button', { type: 'button', 'aria-pressed': String(E.config.quantos === v), 'data-foco': `${onde}:q${v}`, onclick: () => usar(v) }, t(`fundo.${v}`))));
}

/* ---------- escondida? ---------- */
const alfa = (cor) => { const m = /[\d.]+(?=\s*\)$)/.exec(cor); return /^rgba|\//.test(cor) ? Number(m?.[0] ?? 1) : cor === 'transparent' ? 0 : 1; };
const tampa = (e) => {
  if (!e.closest('#corpo') || ['corpo', 'tela', 'lateral'].includes(e.id)) return false;
  if (e.tagName === 'IMG') return true;
  const s = getComputedStyle(e);
  return (s.backdropFilter && s.backdropFilter !== 'none') || alfa(s.backgroundColor) >= 0.5;
};
export function escondida() {
  const l = pontosUnica();
  if (!l.length) return false;
  const livres = l.filter(([x, y]) => !document.elementsFromPoint(x, y).some(tampa)).length;
  return livres / l.length < 0.04;
}

/* ---------- a pergunta ---------- */
let aberta = null;
const LUGARES = [[0, 0, 'cimaEsq'], [1, 0, 'cimaMeio'], [2, 0, 'cimaDir'], [0, 1, 'baixoEsq'], [1, 1, 'baixoMeio'], [2, 1, 'baixoDir']];
// A parte da janela onde dá para ver a boneca: ao lado do menu e acima da barra da música.
function area() {
  const b = document.getElementById('tela').getBoundingClientRect(), p = document.querySelector('.barra-player')?.getBoundingClientRect(), y = 10, fim = (p?.top ?? innerHeight) - 8;
  return { x: b.left, y, w: innerWidth - b.left - 10, h: fim - y };
}
export function mudarDeLugar() {
  if (aberta) return;
  avisar('fechar-painel');
  const volta = document.activeElement?.dataset?.foco;
  let atual = E.config.unica ?? null, a = area(), gesto = null, arrastou = false, forcada = false;
  const noLugar = ([c, l], alt = atual?.alt ?? ALT.normal) => lugarNaArea(c, l, a, alt, innerWidth, innerHeight, formaUnica() ?? 0.75);
  const aviso = h('p', { class: 'unica-aviso', role: 'status' });
  const por = (u) => { atual = u; forcada = false; aviso.textContent = ''; porPrevia(u); marcar(); };
  const casas = LUGARES.map((x) => h('button', { type: 'button', class: 'unica-lugar', 'aria-label': t(`unica.${x[2]}`), title: t(`unica.${x[2]}`), estilo: { 'grid-area': `${x[1] + 1}/${x[0] + 1}` },
    onmouseenter: (e) => { if (!gesto && !dentro(e)) porPrevia(noLugar(x)); }, onmouseleave: () => { if (!gesto) porPrevia(atual); },
    onclick: () => { if (!arrastou) por(noLugar(x)); } }));
  const marcar = () => casas.forEach((b, i) => { const n = noLugar(LUGARES[i]); b.setAttribute('aria-pressed', String(Math.abs(n.x - atual.x) + Math.abs(n.y - atual.y) < 0.02)); });
  // Em cima da boneca já escolhida não há prévia: ali a pessoa está pegando a boneca.
  const dentro = (e) => { const c = caixaUnica(atual); return c && e.clientX >= c.x && e.clientX <= c.x + c.w && e.clientY >= c.y && e.clientY <= c.y + c.h; };
  const naVista = (e) => { const c = caixaUnica(); return c && e.clientX >= c.x && e.clientX <= c.x + c.w && e.clientY >= c.y && e.clientY <= c.y + c.h; };
  const grade = h('div', { class: 'unica-grade' }, casas);
  const cartao = h('div', { class: 'unica-pergunta' }, h('h2', { id: 'unica-titulo' }, t('unica.onde')), h('p', {}, t('unica.como')), aviso,
    h('div', { class: 'linha' }, pilula(t('comum.cancelar'), () => fechar(false), { foco: 'unica:nao' }), pilula(t('unica.pronto'), () => fechar(true), { cheia: true, foco: 'unica:sim' })));
  // Véu, lugares e cartão têm alturas próprias, para a boneca passar entre eles.
  const veu = h('div', { class: 'unica-veu' }), d = h('dialog', { class: 'unica-escolha', 'aria-labelledby': 'unica-titulo' }, veu, grade, cartao);
  const arrumar = () => {
    a = area();
    for (const [k, v] of Object.entries({ left: a.x, top: a.y, width: a.w, height: a.h })) grade.style.setProperty(k, `${v}px`);
    cartao.style.left = `${a.x + a.w / 2}px`; cartao.style.top = `${a.y + a.h / 2}px`;
    marcar();
  };
  async function fechar(sim) {
    if (sim && !forcada && escondidaAtras()) { aviso.textContent = t('unica.escondida'); forcada = true; return; }
    const u = atual;
    removeEventListener('resize', arrumar);
    removeEventListener('keydown', tecla, true);
    document.body.classList.remove('escolhendo-unica');
    d.close(); d.remove();
    aberta = null;
    if (sim) {
      const dica = !E.config.dicaUnica;
      E.config.quantos = 'unica'; E.config.unica = u;
      porPrevia(null);
      await guardar({ quantos: 'unica', unica: u, ...(dica ? { dicaUnica: true } : {}) });
      if (dica) recado(t('unica.dica'));
    } else porPrevia(null);
    redesenhar();
    (document.querySelector(`[data-foco="${CSS.escape(volta || 'temas')}"]`) ?? document.querySelector('[data-foco=temas]'))?.focus({ focusVisible: false });
  }
  const escondidaAtras = () => { porPrevia(atual); return escondida(); };
  d.addEventListener('pointerdown', (e) => {
    arrastou = false;
    if (e.button || e.target.closest('.unica-pergunta') || !naVista(e)) return;
    const c = caixaUnica();
    gesto = { id: e.pointerId, dx: e.clientX - c.x, dy: e.clientY - c.y, x: e.clientX, y: e.clientY, u: lugarUnica() };
  });
  d.addEventListener('pointermove', (e) => {
    if (gesto?.id !== e.pointerId) return;
    if (!arrastou) { if (Math.hypot(e.clientX - gesto.x, e.clientY - gesto.y) < 5) return; arrastou = true; veu.setPointerCapture(gesto.id); }
    por(deCaixa(e.clientX - gesto.dx, e.clientY - gesto.dy, gesto.u.alt, innerWidth, innerHeight, formaUnica()));
  });
  const larga = () => { gesto = null; };
  d.addEventListener('pointerup', larga); d.addEventListener('pointercancel', larga);
  d.addEventListener('wheel', (e) => { e.preventDefault(); if (naVista(e)) por(comAltura(lugarUnica(), novaAltura(lugarUnica().alt, e.deltaY), innerWidth, innerHeight, formaUnica())); }, { passive: false });
  // Vale mesmo se o foco sair dos botões. Os atalhos com Ctrl passam.
  const tecla = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    e.stopPropagation();
    const seta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], noBotao = document.activeElement?.dataset?.foco;
    if (e.key === 'Escape') { e.preventDefault(); fechar(false); } else if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) fechar(noBotao !== 'unica:nao'); } else if (seta) {
      e.preventDefault();
      const c = caixaUnica(atual), p = e.shiftKey ? 4 : 20;
      if (c) por(deCaixa(c.x + seta[0] * p, c.y + seta[1] * p, atual.alt, innerWidth, innerHeight, formaUnica()));
    } else if (['+', '=', '-'].includes(e.key)) { e.preventDefault(); por(comAltura(atual, novaAltura(atual.alt, e.key === '-' ? 1 : -1), innerWidth, innerHeight, formaUnica())); } else if (e.key === 'Tab') {
      const l = [...d.querySelectorAll('button')], i = l.indexOf(document.activeElement);
      e.preventDefault();
      l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus({ focusVisible: true });
    }
  };
  addEventListener('keydown', tecla, true);
  casas.forEach((b, i) => b.addEventListener('focus', () => { if (b.matches(':focus-visible')) por(noLugar(LUGARES[i])); }));
  document.body.append(d);
  document.body.classList.add('escolhendo-unica');
  aberta = d;
  d.show();
  atual ??= noLugar([2, 1]);
  porPrevia(atual);
  arrumar();
  // A forma da boneca só é conhecida depois de abrir o desenho: aí o canto fica exato.
  if (!E.config.unica) { const espera = setInterval(() => { if (!aberta || arrastou) return clearInterval(espera); if (formaUnica()) { clearInterval(espera); por(noLugar([2, 1])); } }, 50); }
  addEventListener('resize', arrumar);
  d.querySelector('[data-foco="unica:sim"]').focus({ focusVisible: false });
}
const novaAltura = (alt, d) => Math.max(ALT.min, Math.min(ALT.max, alt * (d > 0 ? 1 / 1.06 : 1.06)));

/* ---------- Ctrl: arrastar e mudar o tamanho ---------- */
export function ligarUnica() {
  const alca = h('div', { id: 'alca-unica', 'aria-hidden': 'true' });
  document.body.append(alca);
  let ativo = false, gesto = null, espera = 0, mexeu = false;
  const pode = () => !aberta && temUnica() && caixaUnica() && !['tocando', 'capaviva'].includes(E.tela) && !document.querySelector('dialog[open]');
  const cercar = () => { const c = caixaUnica(); if (c) for (const [k, v] of Object.entries({ left: c.x, top: c.y, width: c.w, height: c.h })) alca.style.setProperty(k, `${v}px`); };
  const por = (u) => { E.config.unica = u; mexeu = true; atualizar(); cercar(); };
  const ligar = () => { clearTimeout(espera); if (ativo || !pode()) return ativo; ativo = true; cercar(); document.body.classList.add('movendo-unica'); return true; };
  // Soltar o Ctrl no meio do arraste também solta a boneca, ali mesmo.
  const desligar = () => {
    clearTimeout(espera);
    if (!ativo) return;
    ativo = false;
    if (gesto) { try { alca.releasePointerCapture(gesto.id); } catch { /* já solto */ } gesto = null; }
    document.body.classList.remove('movendo-unica', 'levando-unica');
    if (!mexeu) return;
    mexeu = false;
    guardar({ unica: E.config.unica });
    if (escondida()) recado(t('unica.sumiu'));
  };
  const dentro = (e) => { const c = caixaUnica(); return c && e.clientX >= c.x && e.clientX <= c.x + c.w && e.clientY >= c.y && e.clientY <= c.y + c.h; };
  addEventListener('keydown', (e) => {
    if (e.key === 'Control' && !e.altKey && !e.shiftKey && !e.metaKey) { if (!e.repeat) { clearTimeout(espera); espera = setTimeout(ligar, 120); } } else if (!gesto) desligar(); // Ctrl com outra tecla é um atalho
  }, true);
  addEventListener('keyup', (e) => { if (e.key === 'Control') desligar(); }, true);
  addEventListener('blur', desligar);
  addEventListener('pointermove', (e) => { if (ativo && !e.ctrlKey) desligar(); }, true);
  addEventListener('pointerdown', (e) => {
    if (e.button || !e.ctrlKey || !pode() || !dentro(e) || !ligar()) return;
    e.preventDefault();
    e.stopPropagation();
    const c = caixaUnica();
    gesto = { id: e.pointerId, dx: e.clientX - c.x, dy: e.clientY - c.y };
    alca.setPointerCapture(gesto.id);
    document.body.classList.add('levando-unica');
  }, true);
  alca.addEventListener('pointermove', (e) => { if (gesto?.id === e.pointerId) por(deCaixa(e.clientX - gesto.dx, e.clientY - gesto.dy, lugarUnica().alt, innerWidth, innerHeight, formaUnica())); });
  const larga = (e) => {
    if (gesto?.id !== e.pointerId) return;
    gesto = null;
    document.body.classList.remove('levando-unica');
    if (mexeu) desligar();
  };
  alca.addEventListener('pointerup', larga);
  alca.addEventListener('pointercancel', larga);
  addEventListener('wheel', (e) => {
    if (!e.ctrlKey || !pode() || !dentro(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (!ligar()) return;
    por(comAltura(lugarUnica(), novaAltura(lugarUnica().alt, e.deltaY), innerWidth, innerHeight, formaUnica()));
  }, { capture: true, passive: false });
  addEventListener('resize', () => { if (ativo) requestAnimationFrame(cercar); });
}
