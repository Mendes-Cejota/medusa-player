// Bolinha de música, aba dos lados e gavetinha do topo.
import { poupador, quadroDaBoneca, noPasso } from './motor-ritmo.js';
import { E, h, t, tempo, icone, definirTextos } from './nucleo.js';
import { carregarCores, aplicarTema } from './temas.js';
import { ouvinte, RITMO_PADRAO } from './ouvinte.js';

// O fundo escolhido em Ajustes: do tema, transparente ou opaca.
const vestir = () => { aplicarTema(); document.documentElement.dataset.fundo = E.config.fundoBolinha; };
const M = window.medusa, raiz = document.getElementById('raiz');
const DISTANCIA = 6; // menos que isso é clique, não arrasto
let estagio = 'bola', lado = 'dir', T = null, mostrarVolume = null, mexendo = false, desenhado = '';
const botao = (classe, rotulo, conteudo, f, extra = {}) => h('button', { type: 'button', class: classe, 'aria-label': rotulo, title: rotulo, onclick: f, ...extra }, conteudo);
async function idioma() { definirTextos(await (await fetch(`idiomas/${E.config.idioma}.json`)).json()); document.documentElement.lang = E.config.idioma; }

const posicao = () => (T ? Math.min(T.duracao || 0, T.pos + (T.tocando ? (Date.now() - T.quando) / 1000 : 0)) : 0);
const volume = () => (T?.mudo ? 0 : Math.round((T?.volume ?? E.config.volume) * 100));
const barra = (rot, foco, max, valor, aoMover, aoSoltar) => {
  const i = h('input', { type: 'range', min: 0, max, step: 'any', 'aria-label': rot, 'data-foco': foco });
  i.pintar = (v, m = Number(i.max)) => { i.max = m; i.value = v; i.style.setProperty('--p', `${m ? (v / m) * 100 : 0}%`); };
  i.pintar(valor, max);
  i.addEventListener('input', () => { mexendo = true; i.pintar(Number(i.value)); aoMover?.(Number(i.value)); });
  i.addEventListener('change', () => { mexendo = false; aoSoltar?.(Number(i.value)); });
  return i;
};
const capa = () => {
  const nome = T ? [T.titulo, T.artista].filter(Boolean).join(', ') : t('player.nada'), onclick = (e) => { if (!e.ctrlKey) M.janela('tocando'); };
  return T?.capa ? h('img', { class: 'capa', src: `medusa://capa/${T.id}?v=${T.mtime}`, alt: nome, title: nome, draggable: 'false', onclick }) : h('span', { class: 'capa vazia', title: nome, onclick }, icone('nota', 26));
};
const fone = () => (E.fone ? h('span', { class: 'fone', title: E.fone.nome }, icone('fone', 17, { rotulo: E.fone.nome || t('player.bateriaFone') }), E.fone.bateria === null ? null : `${E.fone.bateria}%`) : null);
const comandos = (tam = 24) => [botao('', t('player.anterior'), icone('anterior', tam), () => M.comando('anterior')),
  botao('tocar', t(T?.tocando ? 'player.pausar' : 'player.tocar'), icone(T?.tocando ? 'pausar' : 'tocar', 22), () => M.comando('alternar')),
  botao('', t('player.proxima'), icone('proxima', tam), () => M.comando('proxima'))];
const abrirApp = () => botao('expandir', t('bolinha.abrirApp'), icone('expandir', 20, { traco: 2 }), () => M.janela('app'));

let barraPos = null, barraVol = null, quem = null, agora = null;
// O segundo que está saindo agora na caixa de som, para a cabeça bater junto.
const ouvida = () => Math.max(0, posicao() - (T?.tocando ? T.atraso ?? 0 : 0));
const seguir = (p) => { quem?.pintar(T?.duracao ? p / T.duracao : 0, ouvida(), T?.ritmo); if (agora) agora.textContent = tempo(p); };
function desenhar() {
  if (mexendo) return;
  barraPos = barraVol = quem = agora = null;
  const topo = lado === 'topo', chave = `${estagio}${lado}`;
  let e;
  if (estagio !== 'aberta') {
    e = botao(topo ? 'gavetinha' : 'bola', t(topo ? 'bolinha.abrirGaveta' : 'bolinha.abrir'), mostrarVolume ? `${volume()}%` : icone('musica', topo ? 18 : 25, { traco: topo ? 2.4 : 2.2 }), null);
    ligarArrasto(e);
  } else if (topo) {
    barraPos = barra(t('player.posicao'), 'pos', T?.duracao || 1, posicao(), seguir, (v) => M.comando('posicao', v));
    barraVol = barra(t('player.volume'), 'vol', 100, volume(), (v) => M.comando('volume', v / 100));
    barraPos.disabled = !T;
    quem = ouvinte(50);
    agora = h('span', { class: 'agora' });
    seguir(posicao());
    e = h('section', { class: quem ? 'gaveta' : 'gaveta sem-quem', 'aria-label': t('bolinha.gaveta') }, capa(), h('div', { class: 'musica' }, h('b', {}, T?.titulo ?? t('player.nada')), h('small', {}, T?.artista || '\u00a0')), h('div', { class: 'grupo' }, comandos(26)),
      h('span', { class: 'volume' }, botao('', t(volume() ? 'player.silenciar' : 'player.ligarSom'), icone(volume() ? 'som' : 'mudo', 22, { traco: 2 }), () => M.comando('mudo')), barraVol),
      botao('', t('bolinha.abrirMixer'), icone('mixer', 22, { traco: 2 }), () => M.janela('mixer')), fone(), abrirApp(), h('div', { class: 'linha-tempo' }, agora, h('span', { class: 'progresso' }, barraPos, quem), h('span', {}, tempo(T?.duracao ?? 0))), botao('recolher', t('bolinha.recolher'), h('i', {}), () => M.janela('esconder')));
  } else {
    e = h('section', { class: 'aba', 'aria-label': t('bolinha.controles') }, abrirApp(), capa(), comandos(), mostrarVolume ? h('span', { class: 'fone', role: 'status' }, icone('som', 17, { traco: 2 }), `${volume()}%`) : fone(), botao('nota', t('bolinha.voltar'), icone('musica', 22, { traco: 2.2 }), () => M.janela('esconder')));
  }
  // A animação é só ao abrir, não a cada troca de música.
  if (chave === desenhado) e.style.animation = 'none';
  desenhado = chave;
  raiz.replaceChildren(e);
  andar();
}

/* Clique abre. Arrastar move na mesma borda. Com Ctrl, escolhe outro lugar. */
let gesto = null;
function ligarArrasto(b) {
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    b.setPointerCapture(e.pointerId);
    gesto = { x: e.screenX, y: e.screenY, dy: e.clientY - innerHeight / 2, movendo: false };
    M.arrastar({ fase: 'pega', x: e.screenX, y: e.screenY });
  });
  b.addEventListener('pointermove', (e) => {
    if (!gesto || !(e.buttons & 1)) return;
    if (!gesto.movendo) {
      if (Math.hypot(e.screenX - gesto.x, e.screenY - gesto.y) < DISTANCIA) return;
      gesto.movendo = true;
      M.arrastar({ fase: 'inicio', ctrl: e.ctrlKey, x: e.screenX, y: e.screenY });
    }
    gesto.ux = e.screenX; gesto.uy = e.screenY; gesto.ctrl = e.ctrlKey;
    if (!gesto.quadro) gesto.quadro = requestAnimationFrame(() => { if (gesto) { gesto.quadro = null; M.arrastar({ fase: 'meio', ctrl: gesto.ctrl, x: gesto.ux, y: gesto.uy, dy: gesto.dy }); } });
  });
  const fim = (fase) => (e) => {
    if (!gesto) return;
    const g = gesto;
    gesto = null;
    if (g.movendo) M.arrastar({ fase, x: e.screenX || g.ux, y: e.screenY || g.uy, dy: g.dy });
    else { M.arrastar({ fase: 'solta', x: g.x, y: g.y }); if (fase === 'fim') M.janela('aba'); }
  };
  b.addEventListener('pointerup', fim('fim'));
  b.addEventListener('pointercancel', fim('cancela'));
  // Enter e espaço, para quem usa leitor de tela.
  b.addEventListener('click', (e) => { if (e.detail === 0) M.janela('aba'); });
}

addEventListener('wheel', (e) => {
  if (lado === 'topo' && estagio === 'aberta' && !e.target.closest('.volume')) return;
  const v = Math.max(0, Math.min(1, volume() / 100 + (e.deltaY < 0 ? 0.05 : -0.05)));
  if (T) Object.assign(T, { volume: v, mudo: false }); else E.config.volume = v;
  M.comando('volume', v);
  clearTimeout(mostrarVolume);
  mostrarVolume = setTimeout(() => { mostrarVolume = null; desenhar(); }, 1200);
  desenhar();
}, { passive: true });
addEventListener('contextmenu', (e) => { e.preventDefault(); M.menuBolinha(); });
// O teclado volta para a janela em que você estava.
let dentro = false;
addEventListener('pointerup', (e) => { if (e.button === 0) setTimeout(() => { M.devolverFoco(dentro); if (dentro) M.segurarClique(); }, 140); });
document.documentElement.addEventListener('pointerenter', () => { dentro = true; M.segurarClique(); });
document.documentElement.addEventListener('pointerleave', (e) => { dentro = false; if (!e.buttons && !gesto) setTimeout(() => { if (!dentro) M.devolverFoco(); }, 60); });
// A cabeça precisa de passos curtos; a linha anda junto. Fechada ou pausada, nada roda.
let relogio = null;
const vale = poupador();
function andar() {
  clearTimeout(relogio);
  if (estagio !== 'aberta' || !barraPos || !T?.tocando) return;
  const p = posicao();
  if (!mexendo && vale(quem ? quadroDaBoneca(ouvida(), T.ritmo ?? RITMO_PADRAO) : 0, p)) { barraPos.pintar(p, T.duracao || 1); barraPos.setAttribute('aria-valuetext', `${tempo(p)} / ${tempo(T.duracao)}`); seguir(p); }
  relogio = noPasso(andar);
}

M.ao.estagio((e, l) => { estagio = e; lado = l ?? lado; mexendo = false; desenhar(); });
M.ao.tocando((x) => { T = x; desenhar(); });
M.ao.fone((f) => { E.fone = f; desenhar(); });
M.ao.aparencia(async (c) => { const i = c.idioma !== E.config.idioma; const q = c.ouvinte !== E.config.ouvinte || c.cabelo !== E.config.cabelo; Object.assign(E.config, c); vestir(); if (i) await idioma(); if (i || q) desenhar(); });

const r = (await M.inicio()).ok;
Object.assign(E, { config: r.config, fone: r.fone, personagens: r.personagens });
T = r.tocando;
estagio = r.estagio;
lado = r.config.bolinha.lado;
await Promise.all([idioma(), carregarCores()]);
vestir();
desenhar();
