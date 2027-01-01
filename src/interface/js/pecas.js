// Peças usadas em várias telas.
import { arteDe, PINGUIM } from './distros.js';
import { poupador, quadroDaBoneca } from './motor-ritmo.js';
import { E, h, t, icone, tempo, musica, pode, dados, total, textoErro, artistaDe, avisar, urlCapa } from './nucleo.js';
import * as P from './tocador.js';
import { flores } from './flores.js';
import { ouvinte } from './ouvinte.js';
import { ritmoAtual } from './ritmo.js';
import { nomesComLink, nomesTodos, artistas, abrirArtista, outrosDaMusica } from './quem.js';
import { lugares, comecarLugares, respostaLugares, falta } from './lugares.js';

export function capa(m, classe = '', alt = '') {
  const vazio = () => h('span', { class: `capa-vazia ${classe}`, role: alt ? 'img' : null, 'aria-label': alt || null, 'aria-hidden': alt ? null : 'true' }, icone('nota', 28));
  if (!m?.capa) return vazio();
  const i = h('img', { class: classe, src: urlCapa(m), alt, draggable: 'false', decoding: 'async' });
  i.addEventListener('error', () => i.replaceWith(vazio()), { once: true });
  return i;
}
// Uma capa que a pessoa escolheu para o álbum vem antes da capa das músicas.
export const capaDe = (e) => (e.foto ? { id: `foto:${e.foto}`, mtime: 1, capa: true } : null) ?? (e.capaDe && musica(e.capaDe)?.capa ? musica(e.capaDe) : null) ?? musica((e.musicas ?? []).find((id) => musica(id)?.capa)) ?? musica(e.musicas?.[0]);

export function barra(rotulo, { min = 0, max = 100, valor = 0, passo = 'any', classe = '', aoMover, aoSoltar, texto }) {
  const i = h('input', { type: 'range', min, max, step: passo, 'aria-label': rotulo, class: classe });
  i.pintar = (v = Number(i.value), m = Number(i.max)) => {
    if (Number(i.max) !== m) i.max = m;
    i.value = v;
    i.style.setProperty('--p', `${m > min ? ((v - min) / (m - min)) * 100 : 0}%`);
    if (texto) i.setAttribute('aria-valuetext', texto(v, m));
  };
  i.pintar(valor, max);
  i.addEventListener('input', () => { i.pintar(); aoMover?.(Number(i.value)); });
  i.addEventListener('change', () => aoSoltar?.(Number(i.value)));
  return i;
}

// Barra da música: arrastar é suave, e o som muda quando solta (ou com as setas).
export function barraMusica(aoMudarTempo, classe = '', alt = 0) {
  let arrastando = false;
  const quem = alt ? ouvinte(alt) : null, seguir = (v, d) => quem?.pintar(d ? v / d : 0, P.posicaoOuvida(), ritmoAtual());
  const i = barra(t('player.posicao'), { max: P.duracao() || 1, valor: P.posicao(), classe, texto: (v, m) => `${tempo(v)} / ${tempo(m)}`, aoMover: (v) => { arrastando = true; aoMudarTempo?.(v, P.duracao()); seguir(v, P.duracao()); }, aoSoltar: (v) => { arrastando = false; P.mover(v); } });
  i.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5 }[e.key];
    if (d) { e.preventDefault(); P.mover(P.posicao() + d); }
  });
  const e = h('span', { class: 'progresso' }, i, quem);
  const vale = poupador();
  e.atualizar = () => { if (arrastando || !vale(quem ? quadroDaBoneca(P.posicaoOuvida(), ritmoAtual()) : 0, P.posicao(), !P.tocando())) return; const d = P.duracao(); i.disabled = !P.atual(); i.pintar(Math.min(P.posicao(), d), d || 1); aoMudarTempo?.(P.posicao(), d); seguir(P.posicao(), d); };
  e.atualizar();
  return e;
}

export const botao = (classe, rotulo, conteudo, clique, extra = {}) => h('button', { type: 'button', class: classe, 'aria-label': rotulo, title: rotulo, onclick: clique, ...extra }, conteudo);
export const pilula = (texto, clique, { cheia = false, icone: ic, foco, ...extra } = {}) => h('button', { type: 'button', class: cheia ? 'pilula cheia' : 'pilula', onclick: clique, 'data-foco': foco, ...extra }, ic ? icone(ic, 20) : null, texto);
export const ficha = (texto, ligada, clique, foco) => h('button', { type: 'button', class: 'ficha', 'aria-pressed': String(Boolean(ligada)), onclick: clique, 'data-foco': foco ?? `f:${texto}` }, texto);

/* ---------- avisos ---------- */
// Posição de cada arte dentro do quadro de 270px, como nas telas aprovadas.
const MEDUSAS = { pisca: [430, -70, -60], mao: [420, -55, -40], olhar: [480, -153, -110], cabelo2: [470, -90, -50], cabelo: [440, -40, -85], fone: [425, -62, -72] };
const VARIA = { salva: ['pisca', 'fone', 'cabelo'], saiu: ['mao', 'olhar', 'cabelo2'], nada: ['olhar', 'cabelo', 'mao'], vazia: ['cabelo2', 'cabelo', 'fone'], atualiza: ['fone', 'pisca'] };
const vez = {};
export function medusa(tipo) {
  const l = VARIA[tipo];
  const n = l[(vez[tipo] = (vez[tipo] ?? -1) + 1) % l.length];
  const [w, x, y] = MEDUSAS[n];
  return h('div', { class: 'medusa' }, flores(), h('img', { src: `arte/medusa/m_${n}.webp`, alt: 'Medusa', draggable: 'false', estilo: { width: `${w}px`, left: `${x}px`, top: `${y}px` } }));
}
export function cartao(tipo, titulo, texto, acoes = [], extra = null) {
  return h('section', { class: 'cartao' }, medusa(tipo), h('div', { class: 'cartao-texto' }, h('h2', {}, titulo), h('p', {}, texto), h('div', { class: 'linha' }, acoes)), extra);
}
export function aviso(tipo, titulo, texto, rotulo, acao, { fica = false, mais = null } = {}) {
  const area = document.getElementById('avisos');
  const some = () => c.remove();
  const c = cartao(tipo, titulo, texto, [pilula(rotulo, () => { some(); acao(); }, { cheia: true }), mais ? pilula(mais[0], () => { some(); mais[1](); }) : null], botao('redondo fechar', t('avisos.fechar'), icone('xis', 18), some));
  c.setAttribute('role', 'status');
  area.replaceChildren(c);
  if (!fica) {
    let r = setTimeout(some, 10000);
    c.addEventListener('mouseenter', () => clearTimeout(r));
    c.addEventListener('mouseleave', () => { r = setTimeout(some, 4000); });
  }
  return some;
}
export function recado(texto) {
  const r = document.getElementById('recado');
  r.textContent = texto;
  r.classList.add('ver');
  clearTimeout(recado.t);
  recado.t = setTimeout(() => r.classList.remove('ver'), 5000);
}
// Executa um pedido e mostra o erro, se houver.
export async function pedir(p) {
  const r = await p;
  if (r?.erro) { recado(textoErro(r)); return undefined; }
  return r?.ok ?? null;
}

/* ---------- caixas de diálogo ---------- */
export function dialogo(titulo, corpo, botoes) {
  return new Promise((ok) => {
    let resposta = null;
    const d = h('dialog', { class: 'dialogo', 'aria-label': titulo });
    const fechar = (v) => { resposta = v; d.close(); };
    d.append(h('form', { method: 'dialog', onsubmit: (e) => { e.preventDefault(); const p = botoes.find((b) => b.principal); fechar(p.valor()); } }, h('h2', {}, titulo), typeof corpo === 'function' ? corpo(fechar) : corpo,
      h('div', { class: 'linha fim' }, botoes.map((b) => h('button', { type: b.principal ? 'submit' : 'button', class: b.principal ? 'pilula cheia' : 'pilula', onclick: b.principal ? null : () => fechar(b.valor?.() ?? null) }, b.texto)))));
    d.addEventListener('close', () => { d.remove(); ok(resposta); });
    document.body.append(d);
    d.showModal();
  });
}
// Escolha com desenhos: nenhum botão de confirmar, o clique já responde.
function escolha(titulo, classe, opcoes, resto) {
  return new Promise((ok) => {
    const d = h('dialog', { class: `dialogo ${classe}`, 'aria-label': titulo });
    d.append(h('h2', {}, titulo), h('div', { class: 'desenhos' }, opcoes.map(([v, nome, desenho], i) => h('button', { type: 'button', autofocus: i === 0, onclick: () => { d.returnValue = v; d.close(v); } }, desenho, nome))), ...resto);
    d.addEventListener('close', () => { d.remove(); ok(d.returnValue || null); });
    d.addEventListener('keydown', (e) => {
      const passo = { ArrowLeft: -1, ArrowRight: 1 }[e.key], l = [...d.querySelectorAll('.desenhos button')], i = l.indexOf(document.activeElement);
      if (passo && i >= 0) { e.preventDefault(); l[(i + passo + l.length) % l.length].focus({ focusVisible: true }); }
    });
    document.body.append(d);
    d.showModal();
  });
}
const NS = 'http://www.w3.org/2000/svg';
const svg = (w, a, ...formas) => { const e = document.createElementNS(NS, 'svg'); for (const [k, v] of Object.entries({ width: w, height: a, viewBox: `0 0 ${w} ${a}`, 'aria-hidden': 'true', fill: 'none' })) e.setAttribute(k, v); for (const [n, at] of formas) { const f = document.createElementNS(NS, n); for (const [k, v] of Object.entries(at)) f.setAttribute(k, v); e.append(f); } return e; };
const tela = (cx, cy) => svg(92, 62, ['rect', { x: 2, y: 2, width: 88, height: 54, rx: 8, stroke: 'currentColor', 'stroke-width': 2.5 }], ['path', { d: 'M34 60.5h24', stroke: 'currentColor', 'stroke-width': 2.5, 'stroke-linecap': 'round' }], ['circle', { cx, cy, r: 6.5, fill: 'currentColor' }]);
export async function perguntarLugar() {
  if (document.querySelector('.lugar')) return;
  const lembrar = h('input', { type: 'checkbox' });
  const v = await escolha(t('bolinha.pergunta'), 'lugar', [['esq', t('bolinha.esquerdo'), tela(13, 29)], ['topo', t('bolinha.topo'), tela(46, 11)], ['dir', t('bolinha.direito'), tela(79, 29)]], [h('label', { class: 'marcar' }, lembrar, t('bolinha.lembrar')), h('p', {}, t('bolinha.dica'))]);
  if (v) window.medusa.janela('bolinha', { lado: v, lembrar: lembrar.checked }); else window.medusa.janela('desistir');
}
const janelaApp = () => svg(150, 92, ['rect', { x: 2, y: 2, width: 146, height: 88, rx: 12, stroke: 'currentColor', 'stroke-width': 2.5 }], ['rect', { x: 12, y: 27, width: 38, height: 53, rx: 7, fill: 'currentColor', 'fill-opacity': 0.3 }], ...[['#ff6a5a', 18], ['#ffc24a', 31], ['#5fd08a', 44]].map(([fill, cx]) => ['circle', { cx, cy: 16, r: 5, fill }]));
const janelaSistema = () => svg(150, 92, ['rect', { x: 2, y: 2, width: 146, height: 88, rx: 12, stroke: 'currentColor', 'stroke-width': 2.5 }], ['path', { d: 'M3 22h144M112 12h7M124 8.500h7v7h-7zM137 8.500l7 7M144 8.500l-7 7', stroke: 'currentColor', 'stroke-width': 2 }], ['rect', { x: 12, y: 31, width: 38, height: 49, rx: 7, fill: 'currentColor', 'fill-opacity': 0.3 }]);
export const avisoBotoes = () => (!E.hyprland ? null : t(E.barraDoSistema ? 'botoes.hyprBarra' : 'botoes.hypr'));
export async function trocarBotoes(v) {
  const r = await pedir(window.medusa.config({ botoes: v }));
  if (r) { Object.assign(E.config, r); avisar('desenhar'); if (v === 'sistema' && avisoBotoes()) recado(avisoBotoes()); }
}
export async function perguntarBotoes() {
  const v = await escolha(t('botoes.pergunta'), 'botoes', [['app', t('botoes.app'), janelaApp()], ['sistema', t('botoes.sistema'), janelaSistema()]], [h('p', {}, t('botoes.depois'))]);
  await trocarBotoes(v ?? 'app');
}

// Primeira abertura sem instalar, ou depois de atualizar: onde fica cada coisa.
export async function perguntarLugares(soMonitor = false) {
  const L = window.medusa.lugares, S = comecarLugares((await pedir(L.estado())) ?? { colunas: [], lado: 'dir' });
  if (!S.colunas.length) return;
  let feito = false, importar = false;
  const d = h('dialog', { class: 'dialogo lugares', 'aria-label': t(soMonitor ? 'lugares.qual' : 'lugares.titulo') });
  const guardar = async (v) => { const c = await pedir(L.salvar(v)); if (!c) return false; Object.assign(E.config, c); feito = true; return true; };
  const refazer = () => {
    const foco = document.activeElement?.dataset?.foco, resp = respostaLugares(S);
    d.replaceChildren(h('h2', {}, t(soMonitor ? 'lugares.qual' : 'lugares.titulo')), ...lugares(S, { refazer, soMonitor, escolher: async () => { const p = await pedir(L.pasta()); if (p) { S.pasta = p; refazer(); } } }),
      h('div', { class: 'linha fim' }, soMonitor ? null : h('button', { type: 'button', class: 'pilula', 'data-foco': 'depois', onclick: async () => { if (await guardar({ ...resp, pasta: null, lado: S.lado })) d.close(); } }, t('lugares.depois')),
        h('button', { type: 'button', class: 'pilula cheia', 'data-foco': 'pronto', disabled: Boolean(falta(S, soMonitor)), onclick: async () => { const v = respostaLugares(S); if (soMonitor) Object.assign(v, { pasta: null, lado: null }); if (await guardar(v)) { importar = v.importar && !soMonitor; d.close(); } } }, t('lugares.pronto'))));
    if (foco) d.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ focusVisible: false });
  };
  refazer();
  document.body.append(d);
  d.showModal();
  d.querySelector('[data-foco=pronto]').focus({ focusVisible: false });
  await new Promise((ok) => d.addEventListener('close', ok));
  d.remove();
  // Fechou sem responder: segue o principal, e dá para mudar em Ajustes.
  if (!feito) await guardar({ pasta: null, monitor: 'principal' });
  avisar('desenhar');
  if (importar) avisar('importar');
}

export const confirmar = (titulo, texto, sim, nao = t('comum.cancelar')) => dialogo(titulo, h('p', {}, texto), [{ texto: nao }, { texto: sim, principal: true, valor: () => true }]);
export async function perguntarNome(titulo, valor = '') {
  const i = h('input', { type: 'text', class: 'campo', 'aria-label': titulo, value: valor, maxlength: 120, autofocus: true });
  const r = await dialogo(titulo, i, [{ texto: t('comum.cancelar') }, { texto: t('comum.ok'), principal: true, valor: () => i.value.trim() }]);
  return r || null;
}
// Põe um menu ao lado do botão que o abriu. Clicar fora ou Esc fecha.
function soltar(c, ancora) {
  const fechar = () => { c.remove(); removeEventListener('pointerdown', fora_, true); if (ancora.isConnected) ancora.focus({ focusVisible: false }); };
  const fora_ = (e) => { if (!c.contains(e.target)) fechar(); };
  c.fechar = fechar;
  document.body.append(c);
  const r = ancora.getBoundingClientRect();
  c.style.left = `${Math.max(8, Math.min(innerWidth - c.offsetWidth - 8, r.right - c.offsetWidth))}px`;
  c.style.top = `${r.bottom + c.offsetHeight + 8 > innerHeight ? Math.max(8, r.top - c.offsetHeight - 4) : r.bottom + 4}px`;
  addEventListener('pointerdown', fora_, true);
  c.querySelector('button:not([disabled])')?.focus();
  return fechar;
}
/** Um menu simples: [[texto, ação, desligado]]. */
export function menuDe(ancora, rotulo, itens) {
  document.querySelector('.menu-flutuante')?.remove();
  const c = h('div', { class: 'menu-flutuante', role: 'menu', 'aria-label': rotulo }, itens.filter(Boolean).map(([texto, f, desligado]) => h('button', { type: 'button', role: 'menuitem', disabled: desligado, onclick: () => { fechar(); f(); } }, texto)));
  const fechar = soltar(c, ancora);
}

/* ---------- várias músicas selecionadas ---------- */
// Vale na tela em que foi feita. Trocar de tela limpa.
export const selecionadas = () => { const s = E.dados.sel; if (!s) return []; for (const id of s) if (!musica(id)) s.delete(id); return [...s]; };
const selecionar = (id) => { (E.dados.sel ??= new Set()).add(id); avisar('desenhar'); };
export function limparSelecao() { if (!E.dados.sel) return false; E.dados.sel = null; avisar('desenhar'); return true; }
/** A barra de baixo, enquanto há uma seleção. */
export function barraSelecao() {
  if (!E.dados.sel) return null;
  const e = h('div', { class: 'barra-sinc barra-selecao vidro', role: 'group', 'aria-label': t('musica.selecionar') }), fora = !E.bib?.disponivel;
  e.refazer = () => { const l = selecionadas(); e.replaceChildren(h('b', { role: 'status', class: 'estica' }, t('comum.musicas', { n: l.length })), pilula(t('organizar.nenhuma'), limparSelecao, { foco: 'sel:nao' }), pilula(t('menu.artistas'), () => avisar('artistas-da-musica', l), { icone: 'artistas', foco: 'sel:artistas', disabled: fora || !l.length }), pilula(t('modificar.titulo'), () => avisar('modificar', l), { icone: 'lapis', cheia: true, foco: 'sel:modificar', disabled: fora || !l.length })); };
  e.refazer();
  return e;
}
const daSelecao = { tem: (id) => Boolean(E.dados.sel?.has(id)), por: (id, v) => { const s = E.dados.sel; if (!s) return; if (v) s.add(id); else s.delete(id); document.querySelector('.barra-selecao')?.refazer(); } };
// Apagar tira a música da página de todos os que cantam nela.
const sai = (m, ctx) => { const l = outrosDaMusica(m, ctx.artista?.k).map((a) => a.nome); return l.length ? t('musica.saiTambem', { nomes: l.length > 1 ? t('escolhas.e', { antes: l.slice(0, -1).join(', '), fim: l.at(-1) }) : l[0] }) : ''; };

/* ---------- menu de uma música ---------- */
export function menuMusica(m, ancora, ctx = {}) {
  document.querySelector('.menu-flutuante')?.remove();
  if (m.deFora) ctx = {};
  const fora = !E.bib?.disponivel || m.deFora;
  const item = (texto, f, desligado) => h('button', { type: 'button', role: 'menuitem', disabled: desligado, onclick: () => { fechar(); f(); } }, texto);
  // Várias selecionadas: o menu vale para todas.
  const sel = ctx.marcar ? ctx.marcar.todas?.() ?? [] : selecionadas();
  if (sel.length > 1 && sel.includes(m.id)) {
    const boas = sel.filter((id) => pode(musica(id))), nome = t('comum.musicas', { n: sel.length });
    const c = h('div', { class: 'menu-flutuante', role: 'menu', 'aria-label': nome }, h('p', { class: 'menu-titulo' }, nome), item([icone('lapis', 18), t('modificar.titulo')], () => avisar('modificar', sel), fora), item(t('menu.artistas'), () => avisar('artistas-da-musica', sel), fora), item(t('musica.porNaFila'), () => { P.porVarias(boas); recado(t('musica.naFila', { titulo: nome })); }, !boas.length), ctx.marcar ? null : item(t('organizar.nenhuma'), limparSelecao));
    const fechar = soltar(c, ancora);
    return;
  }
  const b = window.medusa.biblioteca;
  const c = h('div', { class: 'menu-flutuante', role: 'menu', 'aria-label': t('musica.opcoes', { titulo: m.titulo }) },
    item(t('musica.tocarDepois'), () => { P.porNaFila(m.id, true); recado(t('musica.naFila', { titulo: m.titulo })); }, !pode(m)),
    item(t('musica.porNaFila'), () => { P.porNaFila(m.id); recado(t('musica.naFila', { titulo: m.titulo })); }, !pode(m)),
    m.deFora ? null : item([icone('lapis', 18), t('modificar.titulo')], () => avisar('modificar', [m.id]), fora), m.deFora ? null : item(t('menu.artistas'), () => avisar('artistas-da-musica', [m.id]), fora), m.deFora || ctx.marcar ? null : item(t('musica.selecionar'), () => selecionar(m.id)),
    ctx.playlist && item(t('musica.tirarPlaylist'), () => pedir(b.tirar('playlists', ctx.playlist, m.id)), fora), ctx.album && item(t('musica.tirarAlbum'), () => pedir(b.tirar('albuns', ctx.album, m.id)), fora),
    ...(m.deFora ? [] : (artistas().daMusica.get(m.id) ?? []).filter((k) => artistas().por.has(k)).slice(0, 4).map((k) => item(t('artistas.ver', { nome: artistas().por.get(k).nome }), () => abrirArtista(k)))),
    ctx.artista && outrosDaMusica(m, ctx.artista.k).length ? item(t('escolhas.tirarDaMusica'), () => avisar('tirar-artista', m.id, ctx.artista.nome), fora) : null, m.deFora ? null : item(t('sinc.detalhes'), () => avisar('detalhes', m.id)),
    item(t('musica.mostrar'), () => pedir(b.mostrar(m.id)), !pode(m)),
    item(t('musica.remover'), async () => { if (await confirmar(t('musica.removerTitulo'), [t('musica.removerTexto', { titulo: m.titulo }), sai(m, ctx)].filter(Boolean).join(' '), t('musica.remover')) && (await pedir(b.remover(m.id))) !== undefined) recado(t('musica.removida')); }, fora));
  const fechar = soltar(c, ancora);
}

export function coracao(id, tam = 20) {
  if (E.deFora[id]) return null;
  const sim = dados().favoritos.includes(id);
  return botao('redondo coracao', t('player.favoritar'), icone('coracao', tam, { traco: 2, cheio: sim }), (e) => { e.stopPropagation(); pedir(window.medusa.biblioteca.favoritar(id, !dados().favoritos.includes(id))); }, { 'aria-pressed': String(sim), 'data-coracao': id });
}

// Clicar na capa toca e abre Tocando agora. Se já é a música da vez, só abre. No resto da linha, só toca.
export function tocarOuAbrir(e, id, tocar) {
  const naCapa = e.target.closest?.('img, .capa-vazia');
  if (!naCapa || P.atual()?.id !== id) tocar();
  if (naCapa) avisar('ir', 'tocando');
}

// Ctrl marca uma. Shift marca da última até esta.
function comCtrl(e, ids, i) {
  const s = E.dados.sel ??= new Set(), de = ids.indexOf(comCtrl.ultima);
  if (e.shiftKey && de >= 0) for (const id of ids.slice(Math.min(de, i), Math.max(de, i) + 1)) s.add(id); else if (!s.delete(ids[i])) s.add(ids[i]);
  comCtrl.ultima = ids[i];
  avisar('desenhar');
}
// Lista de músicas. Mostra aos poucos para aguentar bibliotecas grandes.
export function listaMusicas(ids, ctx = {}) {
  const l = h('div', { class: 'lista', role: 'list' });
  let feitos = 0;
  const marcar = ctx.marcar ?? (E.dados.sel ? daSelecao : null);
  const atual = P.atual()?.id;
  const linha = (id, i) => {
    const m = musica(id);
    if (!m) return null;
    const ok = pode(m);
    const mais = botao('redondo', t('musica.opcoes', { titulo: m.titulo }), icone('pontos', 20), () => menuMusica(m, mais, ctx), { 'data-foco': `o:${ctx.chave ?? ''}${id}` });
    return h('div', { class: `faixa${ok ? '' : ' fora'}${id === atual ? ' atual' : ''}`, role: 'listitem', 'data-id': id, oncontextmenu: (e) => { e.preventDefault(); menuMusica(m, mais, ctx); } },
      marcar ? h('input', { type: 'checkbox', class: 'marca', checked: marcar.tem(id), 'aria-label': t('organizar.marcar', { titulo: m.titulo }), 'data-foco': `k:${id}`, onchange: (e) => marcar.por(id, e.target.checked) }) : null,
      h('button', { type: 'button', class: 'faixa-tocar', 'data-linha': '', 'data-foco': `m:${ctx.chave ?? ''}${id}`, 'aria-disabled': ok ? null : 'true', onclick: (e) => ((e.ctrlKey || e.shiftKey) && !ctx.marcar && !m.deFora ? comCtrl(e, ids, i) : ok ? tocarOuAbrir(e, id, () => P.tocarLista(ids, i)) : recado(t(E.bib?.disponivel ? 'musica.indisponivel' : 'avisos.foraAgora'))) },
        capa(m, 'mini'), h('span', { class: 'nomes' }, h('b', {}, m.titulo), h('small', { title: nomesTodos(m) }, nomesComLink(m))), h('span', { class: 'album' }, m.album), h('span', { class: 'dur' }, ok ? tempo(m.duracao) : t('musica.indisponivel'))),
      coracao(id), mais);
  };
  const sentinela = h('div', { class: 'sentinela' });
  const por = (n) => { const f = ids.slice(feitos, feitos + n).map((id, k) => linha(id, feitos + k)).filter(Boolean); feitos += n; sentinela.before(...f); if (feitos >= ids.length) { obs.disconnect(); sentinela.remove(); } };
  const obs = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) por(120); }, { rootMargin: '900px' });
  l.append(sentinela);
  por(Math.max(80, ctx.minimo ?? 0));
  if (sentinela.parentNode) obs.observe(sentinela);
  return l;
}

/* ---------- carrossel ---------- */
const X = [0, 250, 404, 480], ESC = [1, 0.8, 0.64, 0.5], Y = [0, 178, 262, 300];
// acoes: função que devolve os botões [da esquerda, da direita] de um item. Só o da frente mostra.
export function carrossel({ itens, inicio = 0, rotulo, anterior, proximo, aoAbrir, aoMudar, vazio, acoes, emPe = false, marcar = null }) {
  let n = Math.max(0, Math.min(itens.length - 1, inicio));
  const nos = new Map();
  const palco = h('div', { class: 'palco' });
  const s = h('section', { class: `carrossel${emPe ? ' em-pe' : ''}${marcar ? ' marcando' : ''}`, 'aria-label': rotulo }, palco);
  const desenhar = () => {
    const k0 = Math.min(1, Math.max(0.55, s.clientWidth / 1060)), alt = emPe ? Math.min(1, Math.max(0.3, Math.min((s.clientHeight - 8) / 470, (s.clientWidth - 24) / 640))) : Math.min(1, Math.max(0.3, (s.clientHeight - 8) / 440));
    palco.style.setProperty('--zoom', Math.min(1, alt));
    const ver = new Set();
    for (let i = Math.max(0, n - 4); i <= Math.min(itens.length - 1, n + 4); i++) {
      const a = itens[i], o = i - n, k = Math.min(Math.abs(o), 3), sg = Math.sign(o);
      ver.add(a.id);
      let b = nos.get(a.id);
      if (!b && acoes) {
        const nome = h('span', { class: 'nome', title: a.nome }, a.nome), [esq, dir] = acoes(a);
        b = h('div', { class: 'capa-album com-acoes', onclick: (e) => { if (marcar) return clicou(a); if (e.target.closest('.acao,.so-frente')) return; const j = itens.indexOf(a); if (j === n) aoAbrir(a); else ir(j); } },
          h('button', { type: 'button', class: 'abre', 'aria-label': [a.nome, a.sub].filter(Boolean).join(', ') }, a.desenho?.() ?? capa(a.capa, 'grande')), a.sobre?.(),
          h('div', { class: 'pe-album' }, esq, h('div', {}, nome, h('span', { class: 'sub', title: a.sub || null }, a.subComLink?.() ?? (a.sub || '\u00a0'))), dir), marcar ? h('span', { class: 'marca-certo', 'aria-hidden': 'true' }, icone('certo', 26, { traco: 3 })) : null);
        if (a.menu) b.addEventListener('contextmenu', (e) => { e.preventDefault(); if (itens.indexOf(a) === n) a.menu(); });
        a.soltar?.(b);
        nos.set(a.id, b);
        palco.append(b);
      }
      if (!b) {
        b = h('button', { type: 'button', class: 'capa-album', oncontextmenu: a.menuEm ? (e) => { e.preventDefault(); a.menuEm(b); } : null, 'aria-label': [a.nome, a.sub].filter(Boolean).join(', '), onclick: () => { const j = itens.indexOf(a); if (j === n) aoAbrir(a); else ir(j); } }, capa(a.capa, 'grande'), h('span', { class: 'nome' }, a.nome), h('span', { class: 'sub' }, a.sub || '\u00a0'));
        nos.set(a.id, b);
        palco.append(b);
      }
      b.style.transform = emPe ? `translateY(${sg * Y[k]}px) scale(${ESC[k]}) rotateX(${sg * (k ? 16 : 0)}deg)` : `translateX(${sg * X[k] * (0.45 + 0.55 * k0)}px) scale(${ESC[k]}) rotateY(${-sg * (k ? 20 : 0)}deg)`;
      b.style.zIndex = 10 - k;
      b.classList.toggle('longe', k > 2);
      b.classList.toggle('sem-nome', k > 1);
      b.classList.toggle('na-frente', o === 0);
      if (marcar) { const sim = marcar.tem(a.id); b.classList.toggle('marcada', sim); b.classList.toggle('depois', o > 0); (b.querySelector('.abre') ?? b).setAttribute('aria-pressed', String(sim)); }
      b.querySelectorAll('[data-artista]').forEach((x) => { x.tabIndex = o === 0 ? 0 : -1; });
      const f = b.querySelector('.abre') ?? b;
      f.tabIndex = o === 0 ? 0 : -1;
      f.setAttribute('data-foco', o === 0 ? 'centro' : '');
      f.setAttribute('aria-current', String(o === 0));
      b.querySelectorAll('.acao,.so-frente').forEach((x) => { x.hidden = o !== 0; });
    }
    for (const [id, b] of nos) if (!ver.has(id)) { b.remove(); nos.delete(id); }
    ant.disabled = n <= 0;
    pro.disabled = n >= itens.length - 1;
  };
  // No modo de escolha, o clique marca em vez de abrir, em qualquer uma que esteja à vista.
  const clicou = (a) => { marcar.alternar(a.id); desenhar(); };
  const ir = (i) => {
    i = Math.max(0, Math.min(itens.length - 1, i));
    if (i === n) return;
    // Quem andava com o foco em um dos botões continua no mesmo botão, no álbum seguinte.
    const a = document.activeElement, focado = palco.contains(a), qual = ['fila', 'toca'].find((x) => a?.classList.contains(x));
    n = i;
    desenhar();
    aoMudar?.(itens[n], n);
    if (focado) { const b = nos.get(itens[n].id); (b.querySelector(qual ? `.acao.${qual}` : '.abre') ?? b).focus({ focusVisible: true }); }
  };
  const ant = botao('seta-grande esq', anterior, icone('esquerda', 24, { traco: 2.4 }), () => ir(n - 1));
  const pro = botao('seta-grande dir', proximo, icone('direita', 24, { traco: 2.4 }), () => ir(n + 1));
  let roda = 0;
  s.addEventListener('wheel', (e) => { e.preventDefault(); if (Date.now() - roda < 160) return; const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(d) > 4) { roda = Date.now(); ir(n + Math.sign(d)); } }, { passive: false });
  if (itens.length) { s.append(ant, pro); new ResizeObserver(desenhar).observe(s); desenhar(); } else s.append(h('p', { class: 'vazio' }, vazio));
  // Arrastar para os lados, ou para cima e para baixo quando ele está em pé, passa um por um. O clique que termina o arraste não abre nada.
  let pega = null, arrastou = false;
  s.addEventListener('pointerdown', (e) => { arrastou = false; if (!e.button && !e.target.closest('.acao,.so-frente,.seta-grande')) pega = { id: e.pointerId, x: emPe ? e.clientY : e.clientX, n }; });
  s.addEventListener('pointermove', (e) => {
    if (pega?.id !== e.pointerId) return;
    const d = (emPe ? e.clientY : e.clientX) - pega.x;
    if (!arrastou && Math.abs(d) > 10) { arrastou = true; s.setPointerCapture(e.pointerId); s.classList.add('arrastando'); }
    if (arrastou) ir(pega.n - Math.round(d / (emPe ? 120 : 170)));
  });
  for (const k of ['pointerup', 'pointercancel']) s.addEventListener(k, () => { pega = null; s.classList.remove('arrastando'); });
  s.addEventListener('click', (e) => { if (arrastou) { e.preventDefault(); e.stopPropagation(); arrastou = false; } }, true);
  s.irAte = ir;
  s.refazer = desenhar;
  // Troca só a imagem de um item que está à vista.
  s.trocar = (id, e) => nos.get(id)?.querySelector('.abre')?.replaceChildren(e);
  s.passo = (d) => ir(n + d);
  s.abrir = () => itens[n] && (marcar ? clicou(itens[n]) : aoAbrir(itens[n]));
  return s;
}

/* ---------- barra de baixo ---------- */
export function barraPlayer() {
  const m = P.atual();
  const tempoTxt = h('span', { class: 'tempo' });
  const pos = barraMusica((p, d) => { tempoTxt.textContent = `${tempo(p)} / ${tempo(d)}`; }, 'posicao', 56);
  const vol = barra(t('player.volume'), { valor: P.T.mudo ? 0 : Math.round(P.T.volume * 100), passo: 1, classe: 'volume', aoMover: (v) => P.volume(v / 100) });
  const abrir = () => avisar('ir', 'tocando');
  const rep = { nao: 'repetirNao', todas: 'repetirTodas', uma: 'repetirUma' }[P.T.repetir];
  const e = h('div', { class: 'barra-player vidro' }, pos,
    h('div', { class: 'botoes' },
      botao('redondo', t('player.aleatorio'), icone('aleatorio', 20, { traco: 2 }), () => P.aleatorio(), { 'aria-pressed': String(P.T.aleatorio), 'data-foco': 'p:ale' }),
      botao('redondo', t('player.anterior'), icone('anterior', 24), P.anterior, { 'data-foco': 'p:ant' }),
      botao('tocar', t(P.tocando() ? 'player.pausar' : 'player.tocar'), icone(P.tocando() ? 'pausar' : 'tocar', 24), P.alternar, { 'data-foco': 'p:play' }),
      botao('redondo', t('player.proxima'), icone('proxima', 24), () => P.proxima(), { 'data-foco': 'p:pro' }),
      botao('redondo repetir', t(`player.${rep}`), [icone('repetir', 20, { traco: 2 }), P.T.repetir === 'uma' ? h('i', {}, '1') : null], P.repetir, { 'aria-pressed': String(P.T.repetir !== 'nao'), 'data-foco': 'p:rep' })),
    h('div', { class: 'atual' }, h('button', { type: 'button', class: 'capa-botao', 'aria-label': t('player.abrir'), onclick: abrir, 'data-foco': 'p:capa' }, capa(m, 'mini')),
      h('div', { class: 'topo' }, h('button', { type: 'button', class: 'titulo', tabindex: '-1', onclick: abrir }, m ? [h('b', {}, m.titulo), h('span', { title: nomesTodos(m) }, nomesComLink(m))] : t('player.nada')), tempoTxt)),
    h('div', { class: 'lado' }, icone('som', 20, { traco: 2 }), vol, foneMini()));
  e.posicao = pos.atualizar;
  e.volume = () => vol.pintar(P.T.mudo ? 0 : Math.round(P.T.volume * 100));
  return e;
}
export function foneMini(tam = 20) {
  if (!E.fone) return null;
  return h('span', { class: 'fone', title: E.fone.nome }, icone('fone', tam, { rotulo: E.fone.nome || t('player.bateriaFone') }), E.fone.bateria === null ? null : `${E.fone.bateria}%`);
}
/** A imagem do sistema. Se ela não abrir, fica o pinguim do app. */
export function iconeDistro(qual, tam, alt = '') {
  const i = h('img', { src: `medusa://distro/${qual}/${E.config.iconeV ?? 0}`, alt, width: tam, height: tam });
  i.addEventListener('error', () => { i.src = arteDe(PINGUIM); }, { once: true });
  return i;
}
export function distroMini(tam = 20, comNome = true) {
  return h('span', { class: 'distro', title: E.distro.nome }, iconeDistro(E.config.iconeSistema ?? 'auto', tam, comNome ? '' : E.distro.nome), comNome ? h('span', {}, E.distro.nome) : null);
}
export const bibliotecaVazia = () => cartao('vazia', t('avisos.vazia'), t('avisos.vaziaTexto'), [pilula(t('avisos.escolher'), () => avisar('escolher-pasta'), { cheia: true }), pilula(t('avisos.baixar'), () => avisar('ir', 'baixar'))]);
export const semMusicas = () => !total();
export { artistaDe };
