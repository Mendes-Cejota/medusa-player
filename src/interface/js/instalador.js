// As seis telas do instalador.
import { E, h, t, icone, definirTextos } from './nucleo.js';
import { carregarCores, aplicarTema, coresDe, temClaro, MEDUSAS, CLASSICOS } from './temas.js';
import { flores } from './flores.js';
import { lugares, comecarLugares, respostaLugares, falta } from './lugares.js';

const I = window.instalador, quadro = document.getElementById('quadro');
const LINGUAS = [['pt-BR', 'Português (Brasil)'], ['en', 'English'], ['es', 'Español']];
const ETAPAS = ['copiar', 'conversor', 'modulo', 'bolinha', 'icone', 'testar'];
// Tamanho e posição de cada arte, como no layout aprovado.
const ARTES = { 1: ['pisca', 440, 680, -112, -20], 2: ['olhar', 420, 900, -330, -330], 3: ['mao', 500, 700, -76, 30], 4: ['fone', 380, 640, -130, 16], 6: ['cabelo2', 560, 780, -120, 24] };
const S = { etapa: 1, pct: 0, feitas: [], agora: null, fim: null, falha: null };
const x = (k, v) => t(`instalador.${k}`, v);

const arte = (n) => { const [nome, w, img, l, a] = ARTES[n]; return h('div', { class: 'arte', estilo: { width: `${w}px` } }, flores(), h('img', { src: `arte/medusa/m_${nome}.webp`, alt: 'Medusa', draggable: 'false', estilo: { width: `${img}px`, left: `${l}px`, top: `${a}px` } })); };
const opcao = (classe, ligada, f, extra, ...c) => h('button', { type: 'button', class: `op ${classe}`, 'aria-pressed': String(ligada), onclick: f, ...extra }, c);
const passos = () => h('ol', { class: 'passos' }, x('passos').map((nome, i) => h('li', { class: i + 1 <= S.etapa ? 'feito' : null, 'aria-current': i + 1 === S.etapa ? 'step' : null }, h('span', {}, i + 1), nome)));
const liso = (texto, f, foco) => h('button', { type: 'button', class: 'liso', onclick: f, 'data-foco': foco }, texto);
const cheio = (texto, f) => h('button', { type: 'button', class: 'cheio', onclick: f, 'data-foco': 'segue' }, texto);
const marca = (campo, texto) => { const i = h('input', { type: 'checkbox', checked: S[campo], 'data-foco': campo }); i.addEventListener('change', () => { S[campo] = i.checked; }); return h('label', { class: 'marca' }, i, texto); };
const ir = (n) => { S.etapa = n; desenhar(); quadro.querySelector('h1')?.focus(); };

const nomeAmb = (a) => (a === 'KDE' ? 'KDE Plasma' : a);
const amb = (a) => opcao('', S.ambiente === a, () => { S.ambiente = a; desenhar(); }, { 'data-foco': a }, nomeAmb(a));
const telas = {
  1: () => [h('h1', { tabindex: '-1' }, x('ola')), h('p', { class: 'texto grande' }, x('escolha')), h('div', { class: 'linguas' }, LINGUAS.map(([v, n]) => opcao('lingua', S.idioma === v, async () => { S.idioma = v; await idioma(); desenhar(); }, { lang: v, 'data-foco': v }, h('span', {}, n), icone('certo', 26, { traco: 2.6 }))))],
  2: () => {
    const claro = S.claro && temClaro(S.tema), nome = (n) => { const s = t(`temas.nomes.${n}`); return s.startsWith('temas.') ? n : s; };
    const usar = (v) => () => { Object.assign(S, v); cores(); desenhar(); };
    const flor = (n) => { const { v } = coresDe(`Medusa ${n}`, claro, -1), s = h('i', { class: 'flor-cor', estilo: { background: v.fd } }); s.innerHTML = '<svg viewBox="0 0 38 38" width="38" height="38" aria-hidden="true"><g><circle cx="13" cy="13" r="7"/><circle cx="25" cy="13" r="7"/><circle cx="13" cy="25" r="7"/><circle cx="25" cy="25" r="7"/></g><circle cx="19" cy="19" r="4"/></svg>'; s.style.setProperty('--petala', v.ac); s.style.setProperty('--miolo', v.fd); return s; };
    return [h('h1', { tabindex: '-1' }, x('corTitulo')), h('p', { class: 'texto' }, x('corTexto')),
      h('div', { class: 'modos' }, opcao('', !claro, usar({ claro: false }), { 'data-foco': 'escuro' }, t('temas.escuro')), opcao('', claro, usar({ claro: true }), { disabled: !temClaro(S.tema), 'data-foco': 'claro' }, t('temas.claro'))),
      h('h2', {}, t('temas.medusa')), h('div', { class: 'quatro' }, MEDUSAS.map((n) => opcao('alta', S.tema === `Medusa ${n}`, usar({ tema: `Medusa ${n}` }), { 'data-foco': `m${n}` }, flor(n), h('span', {}, nome(n))))),
      h('h2', {}, t('temas.classicos')), h('div', { class: 'quatro' }, CLASSICOS.map((n) => opcao('', S.tema === n, usar({ tema: n }), { disabled: claro && !temClaro(n), 'data-foco': `c${n}` }, nome(n))))];
  },
  3: () => [h('h1', { tabindex: '-1' }, x('ambTitulo')), h('p', { class: 'texto' }, x(S.detectado ? 'ambTexto' : 'ambNada')),
    h('h3', { class: 'grupo-amb' }, x('verificados')), h('div', { class: 'ambientes' }, S.verificados.map(amb)),
    h('div', { class: 'ambientes em-teste' }, h('h3', { class: 'grupo-amb' }, x('emTeste')), S.emTeste.map(amb)),
    S.ambiente ? [h('h2', { class: 'muda' }, x('muda', { amb: nomeAmb(S.ambiente) })), h('p', { class: 'texto' }, x({ Hyprland: 'hypr', GNOME: 'gnome' }[S.ambiente] ?? (S.verificados.includes(S.ambiente) ? 'direto' : 'outro'), { amb: nomeAmb(S.ambiente) }))] : null,
    h('h2', { class: 'muda' }, x('janela')), h('div', { class: 'duas' }, [['app', 'janApp', 'janAppT'], ['sistema', 'janSis', 'janSisT']].map(([v, a, b]) => opcao('janela', S.botoes === v, () => { S.botoes = v; desenhar(); }, { 'data-foco': `j${v}` }, h('b', {}, x(a)), h('small', {}, x(b))))),
    marca('inicio', x('ligar')), S.teste ? marca('trazer', x('trazer')) : null, S.jaTem ? h('p', { class: 'nota' }, x('jaTem')) : null],
  4: () => [h('h1', { tabindex: '-1' }, t('lugares.titulo')), S.lug ? lugares(S.lug, { refazer: desenhar, escolher: escolherPasta, escolherApp }) : null],
  5: () => (S.falha ? [h('p', { class: 'texto grande', role: 'alert' }, x(`falhas.${S.falha.erro}`, { detalhe: S.falha.detalhe }).startsWith('instalador.') ? x('falhas.erro', { detalhe: S.falha.detalhe }) : x(`falhas.${S.falha.erro}`, { detalhe: S.falha.detalhe })), h('p', { class: 'texto' }, S.falha.sobras.length ? x('sobrou', { detalhe: S.falha.sobras.join(' ') }) : x('desfiz'))]
    : h('div', { class: 'etapas' }, x('etapas').map((n, i) => h('div', { class: 'etapa', 'data-etapa': ETAPAS[i] }, h('i', {}, icone('certo', 18, { traco: 2.6 })), h('span', {}, n), h('small', {}))))),
  6: () => [h('h1', { class: 'fim', tabindex: '-1' }, x('fim')), h('p', { class: 'texto maior' }, x(S.inicio ? 'fimBolinha' : 'fimTexto')), S.fim.avisos.map((a) => h('p', { class: 'nota' }, x(`avisos.${a}`))), h('p', { class: 'texto remover' }, x('remover'))]
};
const botoes = () => ({
  1: () => [liso(x('soUsar'), () => I.soUsar(), 'so'), cheio(x('continuar'), () => ir(2))],
  2: () => [liso(x('voltar'), () => ir(1), 'volta'), cheio(x('continuar'), () => ir(3))],
  3: () => [liso(x('voltar'), () => ir(2), 'volta'), h('button', { type: 'button', class: 'cheio', disabled: !S.ambiente, onclick: paraLugares, 'data-foco': 'segue' }, x('continuar'))],
  4: () => [liso(x('voltar'), () => ir(3), 'volta'), h('button', { type: 'button', class: 'cheio', disabled: !S.lug || Boolean(falta(S.lug)), onclick: comecar, 'data-foco': 'segue' }, x(S.jaTem ? 'atualizar' : 'instalar'))],
  5: () => (S.falha ? [liso(x('voltar'), () => { S.falha = null; ir(4); }, 'volta'), cheio(x('tentar'), comecar)] : []),
  6: () => [cheio(x('abrir'), () => I.abrir())]
}[S.etapa]());
function topo() {
  const fotos = [['fone', -343], ['mao', -290], ['pisca', -290]].map(([n, y]) => h('img', { src: `arte/medusa/m_${n}.webp`, alt: '', draggable: 'false', estilo: { top: `${y}px` } }));
  return h('div', { class: 'topo-pct' }, flores(), fotos, h('div', { class: 'sombra' }), h('div', { class: 'conta' }, h('h1', { tabindex: '-1' }, x(S.falha ? 'falhou' : 'instalando')), S.falha ? null : [h('div', { class: 'pct', role: 'status' }), h('div', { class: 'linha-pct', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': x('instalando') })]));
}
function andar() {
  const p = quadro.querySelector('.pct');
  const n = S.falha || S.pct < 34 ? 0 : S.pct < 67 ? 1 : 2;
  quadro.querySelectorAll('.topo-pct>img').forEach((i, k) => { i.hidden = k !== n; });
  if (!p) return;
  p.textContent = `${S.pct}%`;
  const l = quadro.querySelector('.linha-pct');
  l.style.setProperty('--p', `${S.pct}%`);
  l.setAttribute('aria-valuenow', S.pct);
  quadro.querySelectorAll('.etapa').forEach((e) => { const f = S.feitas.includes(e.dataset.etapa), a = !f && e.dataset.etapa === S.agora; e.className = `etapa${f ? ' feita' : ''}${a ? ' agora' : ''}`; e.querySelector('small').textContent = f ? x('pronto') : a ? x('agora') : ''; });
}
function desenhar() {
  const foco = document.activeElement?.dataset?.foco, e = S.etapa;
  quadro.dataset.etapa = e;
  quadro.replaceChildren(...[e === 5 ? topo() : null, h('div', { class: 'miolo' }, e === 1 || e === 3 ? arte(e) : null, h('section', {}, passos(), h('div', { class: 'conteudo' }, telas[e]()), h('div', { class: 'pe' }, botoes())), e === 2 || e === 4 || e === 6 ? arte(e) : null),
    e === 5 && !S.falha ? null : h('button', { type: 'button', class: 'fechar', 'aria-label': x('fechar'), title: x('fechar'), onclick: () => I.fechar() }, icone('xis', 18, { traco: 2.4 }))].filter(Boolean));
  if (e === 5) andar();
  if (foco) quadro.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ focusVisible: false });
}
// Biblioteca e monitores são lidos ao entrar; o que a pessoa já marcou continua marcado.
async function paraLugares() {
  const trazer = Boolean(S.teste && S.trazer);
  if (!S.lug || S.lugDe !== trazer) { S.lugDe = trazer; S.lug = comecarLugares(await I.lugares(trazer)); }
  ir(4);
}
async function escolherApp() { const p = await I.pastaApp(); if (p) { S.lug.app = p; desenhar(); } }
async function escolherPasta() { const p = await I.pasta(); if (p) { S.lug.pasta = p; desenhar(); } }
I.aoMonitores((m) => { if (!S.lug) return; S.lug = comecarLugares(m, S.lug); if (S.etapa === 4) desenhar(); });
async function comecar() {
  Object.assign(S, { pct: 0, feitas: [], agora: ETAPAS[0], falha: null });
  ir(5);
  const r = await I.instalar({ ...respostaLugares(S.lug), app: S.lug.app.caminho, idioma: S.idioma, tema: S.tema, claro: S.claro && temClaro(S.tema), botoes: S.botoes, ambiente: S.ambiente, inicio: S.inicio, trazer: S.teste && S.trazer });
  if (r.ok) { S.fim = r.ok; return ir(6); }
  S.falha = r;
  desenhar();
}
I.aoProgresso((p) => { if (S.etapa !== 5 || S.falha) return; Object.assign(S, { pct: p.pct, agora: p.etapa, feitas: p.feitas }); andar(); });

async function idioma() { definirTextos(await (await fetch(`idiomas/${S.idioma}.json`)).json()); document.documentElement.lang = S.idioma; }
const cores = () => { Object.assign(E.config, { idioma: S.idioma, tema: S.tema, claro: S.claro, cor: -1, fundo: 'Flores', escurecer: 0, embacado: 3 }); aplicarTema(); };
const r = await I.estado();
Object.assign(S, r, { detectado: r.ambiente, trazer: r.teste });
await Promise.all([idioma(), carregarCores()]);
cores();
document.getElementById('tras').append(flores());
const caber = () => { document.documentElement.style.setProperty('--k', Math.min(innerWidth / 1360, innerHeight / 850)); };
addEventListener('resize', caber);
caber();
addEventListener('keydown', (e) => { if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') quadro.querySelector('.cheio:not(:disabled)')?.click(); });
desenhar();
document.body.classList.add('pronto');
