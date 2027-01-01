// A mesma escolha em Baixar, Importar, Organizar e Modificar: fichas com as mais recentes, "Ver todos" com a lista inteira e a ordem dos artistas.
import { h, t, icone, chave, dados, artistaDe, ordemNome } from './nucleo.js';
import { capa, capaDe, recado } from './pecas.js';
import { artistas, artistaDoNome } from './quem.js';
import { fotoDe, generica } from './foto-artista.js';
import { chaveArtista, limparArtista } from './artistas.js';
import { nomesDigitados, MAXIMO } from './cantores.js';
import { novosGeneros } from './escolher-genero.js';

const x = (k, v) => t(`escolhas.${k}`, v), LINHAS = 3, POUCAS = 36, PARTE = 60;
export const mesmo = (a, b) => chave(a) === chave(b);

/* ---------- tudo o que a pessoa tem ---------- */
// usado: quando foi criado ou usado por último. Sem anotação, vale a música mais nova.
const FONTES = {
  generos() {
    const u = dados().usados?.generos ?? {}, c = new Map();
    for (const m of Object.values(dados().musicas)) { const k = chave(m.genero); if (!k) continue; const g = c.get(k) ?? { id: m.genero, nome: m.genero, n: 0, usado: u[k.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()] ?? u[m.genero] ?? 0, m: null }; g.n++; g.usado = Math.max(g.usado, m.adicionada ?? 0); if (m.capa) g.m = m; c.set(k, g); }
    for (const nome of novosGeneros()) if (!c.has(chave(nome))) c.set(chave(nome), { id: nome, nome, n: 0, usado: Date.now(), m: null });
    return [...c.values()].map(({ m, ...g }) => ({ ...g, capa: () => capa(m, 'mini') }));
  },
  albuns() {
    const u = dados().usados?.albuns ?? {}, l = Object.values(dados().albuns), conta = new Map();
    for (const a of l) conta.set(chave(a.nome), (conta.get(chave(a.nome)) ?? 0) + 1);
    // Dois com o mesmo nome mostram também o artista na ficha.
    return l.map((a) => ({ id: a.id, nome: a.nome, rotulo: conta.get(chave(a.nome)) > 1 ? `${a.nome} (${artistaDe(a) || t('artistas.sem')})` : a.nome, sub: artistaDe(a), n: a.musicas.length, usado: Math.max(u[a.id] ?? 0, a.criada ?? 0), capa: () => capa(capaDe(a), 'mini') }));
  },
  artistas() {
    const u = dados().usados?.artistas ?? {}, M = dados().musicas;
    return [...artistas().por.values()].map((a) => ({ id: a.nome, nome: a.nome, n: a.musicas.length, usado: u[a.k] ?? a.musicas.reduce((n, id) => Math.max(n, M[id]?.adicionada ?? 0), 0), capa: () => fotoDe(a, 'mini') }));
  },
  playlists() {
    const u = dados().usados?.playlists ?? {};
    return Object.values(dados().playlists).map((p) => ({ id: p.nome, idReal: p.id, nome: p.nome, n: p.musicas.length, usado: Math.max(u[p.id] ?? 0, p.criada ?? 0), capa: () => capa(capaDe(p), 'mini') }));
  }
};
let guardado = { de: null };
/** Refeito só quando a biblioteca muda. novos: criados agora, que só passam a existir ao salvar. */
export function itensDe(tipo, novos = []) {
  const d = dados(), g = novosGeneros().length;
  if (guardado.de !== d.musicas || guardado.u !== d.usados || guardado.g !== g || guardado.p !== d.playlists) guardado = { de: d.musicas, u: d.usados, g, p: d.playlists };
  const l = guardado[tipo] ??= FONTES[tipo](), ha = new Set(l.map((e) => chave(e.nome)));
  return [...novos.filter((e) => tipo === 'albuns' || !ha.has(chave(e.nome ?? e))).map((e, i) => { const o = typeof e === 'string' ? { id: e, nome: e } : e; return { n: 0, usado: Date.now() + novos.length - i, novo: true, capa: () => (tipo === 'artistas' ? generica(o.nome, 'mini') : capa(null, 'mini')), ...o }; }), ...l];
}
const ORDENS = { recentes: (a, b) => b.usado - a.usado || b.n - a.n, usados: (a, b) => b.n - a.n || b.usado - a.usado, az: (a, b) => ordemNome('nome')(a, b) };
/** Primeiro as últimas criadas ou usadas, depois as com mais músicas. */
export function paraFichas(l, quantas = POUCAS) {
  const r = [...l].sort(ORDENS.recentes).slice(0, 8);
  return [...new Set([...r, ...[...l].sort(ORDENS.usados)])].slice(0, quantas);
}
// Quem começa com o que foi escrito vem antes de quem só contém.
export function achar(l, texto) {
  const k = chave(texto);
  if (!k) return l;
  const nota = (e) => { const n = chave(e.nome); return n === k ? 0 : n.startsWith(k) ? 1 : n.split(/\s+/).some((p) => p.startsWith(k)) ? 2 : n.includes(k) ? 3 : chave(e.sub ?? '').includes(k) ? 4 : 9; };
  return l.map((e) => [nota(e), e]).filter(([n]) => n < 9).sort((a, b) => a[0] - b[0]).map(([, e]) => e);
}

/* ---------- o painel: estado e chave ---------- */
export const painelNovo = () => ({ aberto: false, tipo: null, busca: '', ordem: 'recentes', ate: PARTE, topo: 0, novo: '' });
/** Fecha o painel aberto na tela. Usado pelo Esc. */
export function fecharTodos() { const p = document.querySelector('.painel-todos'); if (!p) return false; p.fechar(); return true; }
const abrirPainel = (p, tipo) => Object.assign(p, painelNovo(), { ordem: p.ordem, aberto: true, tipo });

/* ---------- as fichas ---------- */
/**
 * @param {{tipo: string, itens: () => object[], escolhido: (e: object) => boolean, aoClicar: (e: object) => void, painel: object, desenhar: () => void,
 *   antes?: any[], primeiro?: () => object[], texto?: () => string}} op primeiro: itens que o app sugere. texto: o que está sendo digitado, para sugerir os que já existem.
 */
export function fichas(op) {
  const caixa = h('div', { class: 'fichas curtas', role: 'group' });
  const ver = h('button', { type: 'button', class: 'ficha ver-todos', 'data-foco': `todos:${op.tipo}`, 'aria-expanded': String(op.painel.aberto), onclick: () => { if (op.painel.aberto) op.painel.aberto = false; else abrirPainel(op.painel, op.tipo); op.desenhar(); } });
  const uma = (e) => h('button', { type: 'button', class: 'ficha', 'aria-pressed': String(op.escolhido(e)), 'data-foco': `e:${op.tipo}:${e.id}`, title: e.rotulo ?? e.nome, onclick: () => op.aoClicar(e) }, e.rotulo ?? e.nome);
  let total = 0;
  const ajustar = () => {
    if (!caixa.isConnected || !caixa.clientWidth) return;
    const l = [...caixa.querySelectorAll('.ficha.item')];
    for (const e of l) e.hidden = false;
    ver.hidden = false;
    const primeira = caixa.firstElementChild?.offsetTop ?? 0, alto = caixa.firstElementChild?.offsetHeight ?? 46, limite = primeira + (alto + 8) * (op.linhas ?? LINHAS) - 1;
    let n = l.length;
    const tudo = total <= l.length && (ver.hidden = true, (l.at(-1)?.offsetTop ?? 0) < limite);
    if (tudo) return;
    ver.hidden = false;
    while (n > 1 && ver.offsetTop >= limite) l[--n].hidden = true;
    // O que está escolhido aparece sempre.
    const fora = l.slice(n).filter((e) => e.getAttribute('aria-pressed') === 'true');
    if (fora.length && !caixa.dataset.subiu) { caixa.dataset.subiu = '1'; const a = l[0]; for (const e of fora) a.before(e); ajustar(); }
  };
  caixa.ajustar = ajustar;
  caixa.refazer = () => {
    const todos = op.itens(), q = op.texto?.() ?? '', exato = q && todos.some((e) => mesmo(e.nome, q)), certos = q && !exato ? achar(todos, q) : [];
    const sug = op.primeiro?.() ?? [], l = certos.length ? certos.slice(0, POUCAS) : [...new Map([...sug, ...paraFichas(todos)].map((e) => [e.id, e])).values()];
    const marcados = todos.filter((e) => op.escolhido(e) && !l.includes(e));
    total = Math.max(todos.length, l.length);
    delete caixa.dataset.subiu;
    ver.textContent = x('verTodos', { n: todos.length });
    caixa.replaceChildren(...(op.antes ?? []).filter(Boolean), ...[...marcados, ...l].map((e) => { const b = uma(e); b.classList.add('item'); return b; }), ver);
    ajustar();
  };
  caixa.refazer();
  let larg = 0;
  const olho = new ResizeObserver(() => { if (!caixa.isConnected) return olho.disconnect(); if (caixa.clientWidth !== larg) { larg = caixa.clientWidth; delete caixa.dataset.subiu; ajustar(); } });
  olho.observe(caixa);
  return caixa;
}

/* ---------- o painel "Ver todos" ---------- */
/**
 * @param {{titulo: string, tipo: string, itens: () => object[], escolhido: (e: object) => boolean, aoClicar: (e: object) => void, aoCriar: (nome: string) => void,
 *   varios?: boolean, sem?: {rotulo: string, ligado: boolean, usar: () => void}, painel: object, desenhar: () => void, novo: string}} op novo: o texto do campo de criar.
 */
export function painelTodos(op) {
  const p = op.painel;
  if (p.tipo !== op.tipo) abrirPainel(p, op.tipo);
  const rol = h('div', { class: 'todos-rol', role: 'group', 'aria-label': op.titulo, tabindex: '-1' }), criar = h('button', { type: 'button', class: 'ficha', 'data-foco': 'pt:criar' });
  const fechar = () => { p.aberto = false; op.desenhar(); document.querySelector(`[data-foco="todos:${op.tipo}"]`)?.focus({ focusVisible: false }); };
  const clicar = (e) => { p.topo = rol.scrollTop; if (!op.varios) p.aberto = false; op.aoClicar(e); if (!op.varios) document.querySelector(`[data-foco="todos:${op.tipo}"]:not([hidden])`)?.focus({ focusVisible: false }); };
  const linha = (e) => h('button', { type: 'button', class: 'todos-item', 'aria-pressed': String(op.escolhido(e)), 'data-foco': `pt:${e.id}`, onclick: () => clicar(e) }, e.capa(), h('span', { class: 'nomes' }, h('b', { title: e.nome }, e.nome), h('small', {}, [e.sub, e.novo ? t('passo2.novo') : t('comum.musicas', { n: e.n })].filter(Boolean).join(' · '))), op.varios ? h('i', { class: 'caixinha', 'aria-hidden': 'true' }, icone('certo', 16, { traco: 3 })) : null);
  const pintar = () => {
    const todos = op.itens(), l = p.busca.trim() ? achar(todos, p.busca) : [...todos].sort(ORDENS[p.ordem]);
    rol.replaceChildren(...[op.sem && !p.busca.trim() ? h('button', { type: 'button', class: 'todos-item', 'aria-pressed': String(op.sem.ligado), 'data-foco': 'pt:sem', onclick: () => { p.aberto = false; op.sem.usar(); } }, h('span', { class: 'capa-vazia mini' }, icone('ninguem', 22)), h('span', { class: 'nomes' }, h('b', {}, op.sem.rotulo))) : null, ...l.slice(0, p.ate).map(linha), l.length ? null : h('p', { role: 'status' }, x('nada'))].filter(Boolean));
  };
  rol.addEventListener('scroll', () => { p.topo = rol.scrollTop; if (rol.scrollTop + rol.clientHeight > rol.scrollHeight - 500 && p.ate < op.itens().length) { p.ate += PARTE; pintar(); } }, { passive: true });
  const busca = h('input', { type: 'search', class: 'campo', 'aria-label': x('buscar'), placeholder: x('buscar'), value: p.busca, 'data-foco': 'pt:busca', oninput: (e) => { p.busca = e.target.value; p.ate = PARTE; rol.scrollTop = 0; pintar(); } });
  const ordem = h('div', { class: 'segmento', role: 'group', 'aria-label': x('ordem') }, ['recentes', 'usados', 'az'].map((v) => h('button', { type: 'button', 'aria-pressed': String(p.ordem === v), 'data-foco': `pt:o:${v}`, onclick: (e) => { p.ordem = v; p.ate = PARTE; for (const b of ordem.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); rol.scrollTop = 0; pintar(); } }, x(v))));
  const campo = h('input', { type: 'text', class: 'campo', 'aria-label': op.novo, placeholder: op.novo, maxlength: 200, value: p.novo, 'data-foco': 'pt:novo', oninput: (e) => { p.novo = e.target.value; rotulo(); } });
  const quantos = () => (op.tipo === 'artistas' ? nomesDigitados(p.novo, conheco).length : 1), rotulo = () => { const n = quantos(); criar.textContent = n > 1 ? x('criarOs', { n }) : t('baixar.criar'); };
  const fazer = () => { const n = p.novo.trim(); if (!n) return campo.focus(); p.novo = ''; p.topo = 0; if (!op.varios) p.aberto = false; op.aoCriar(n); };
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fazer(); } });
  criar.onclick = fazer;
  rotulo();
  const e = h('aside', { class: 'painel-todos', role: 'dialog', 'aria-label': op.titulo }, h('div', { class: 'todos-dentro' },
    h('div', { class: 'todos-topo' }, h('h3', { title: op.titulo }, op.titulo), h('button', { type: 'button', class: 'redondo', 'aria-label': t('comum.fechar'), title: t('comum.fechar'), 'data-foco': 'pt:x', onclick: fechar }, icone('xis', 18, { traco: 2.4 }))),
    busca, ordem, rol, h('div', { class: 'com-botao' }, campo, criar), op.varios ? h('button', { type: 'button', class: 'pilula cheia pronto', 'data-foco': 'pt:pronto', onclick: fechar }, x('pronto')) : null));
  e.fechar = fechar;
  e.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); return fechar(); }
    const passo = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
    if (!passo || !ev.target.closest('.todos-rol') && ev.target !== busca) return;
    ev.preventDefault(); ev.stopPropagation();
    const l = [...rol.querySelectorAll('button')], i = l.indexOf(document.activeElement);
    (l[i + passo] ?? (passo < 0 ? busca : null))?.focus({ focusVisible: true });
  });
  pintar();
  queueMicrotask(() => { rol.scrollTop = p.topo; if (!e.contains(document.activeElement) && p.recem !== op.tipo) { p.recem = op.tipo; busca.focus({ focusVisible: false }); } });
  return e;
}
// Largo: o painel fica à direita. Estreito: por cima da pergunta, e Voltar e Continuar continuam à vista.
export const LARGO = matchMedia('(min-width:1180px)');

/* ---------- artistas, de 1 a 10, em ordem ---------- */
export const conheco = (n) => Boolean(artistaDoNome(n));
/** Junta nomes a uma lista, sem repetir e com o nome que a biblioteca já usa. Diz quando não cabe mais. */
export function juntarNomes(lista, nomes) {
  const l = [...lista];
  for (const n of nomes) {
    const certo = artistaDoNome(n)?.nome ?? limparArtista(n);
    if (!chaveArtista(certo) || l.some((y) => chaveArtista(y) === chaveArtista(certo))) continue;
    if (l.length >= MAXIMO) { recado(x('maximo')); break; }
    l.push(certo);
  }
  return l;
}
/** Os escolhidos, na ordem. Arrastar ou, com o teclado, as setas mudam a ordem. O primeiro é o principal. */
export function ordemDosArtistas(nomes, mudar, { vazio = x('ninguem') } = {}) {
  const caixa = h('div', { class: 'ordem-artistas', role: 'list', 'aria-label': x('escolhidos') });
  const mover = (de, para, foco) => { if (para < 0 || para >= nomes.length || de === para) return; const l = [...nomes], [n] = l.splice(de, 1); l.splice(para, 0, n); mudar(l); if (foco) document.querySelector(`[data-foco="${CSS.escape(`oa:${n}`)}"]`)?.focus({ focusVisible: true }); };
  let pego = null;
  nomes.forEach((n, i) => {
    const e = h('div', { class: `escolhido${i ? '' : ' principal'}`, role: 'listitem', draggable: 'true' },
      h('button', { type: 'button', class: 'pega', 'data-foco': `oa:${n}`, title: n, 'aria-label': `${n}. ${i ? x('lugar', { n: i + 1, total: nomes.length }) : x('principal')}. ${x('comMover')}`, onkeydown: (ev) => { const p = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[ev.key]; if (!p) return; ev.preventDefault(); ev.stopPropagation(); mover(i, i + p, true); } }, fotoDe(artistaDoNome(n) ?? { nome: n }, 'mini'), h('span', {}, n), i ? null : h('em', {}, x('principal'))),
      h('button', { type: 'button', class: 'tira', 'aria-label': x('tirar', { nome: n }), title: x('tirar', { nome: n }), 'data-foco': `ox:${n}`, onclick: () => { mudar(nomes.filter((y) => y !== n)); (document.querySelector('.ordem-artistas .tira') ?? document.querySelector('[data-foco="campo-artista"]'))?.focus({ focusVisible: false }); } }, icone('xis', 14, { traco: 2.4 })));
    e.addEventListener('dragstart', (ev) => { pego = i; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', n); requestAnimationFrame(() => e.classList.add('no-ar')); });
    e.addEventListener('dragend', () => { pego = null; e.classList.remove('no-ar'); });
    e.addEventListener('dragover', (ev) => { if (pego === null) return; ev.preventDefault(); ev.stopPropagation(); e.classList.add('aqui'); });
    e.addEventListener('dragleave', () => e.classList.remove('aqui'));
    e.addEventListener('drop', (ev) => { if (pego === null) return; ev.preventDefault(); ev.stopPropagation(); mover(pego, i); });
    caixa.append(e);
  });
  if (!nomes.length) caixa.append(h('span', { class: 'nenhum' }, vazio));
  return caixa;
}
/** O campo que aceita vários nomes de uma vez: "MC A, MC B, MC C" oferece criar os três. */
export function campoArtistas({ valor, aoDigitar, aoCriar }) {
  const b = h('button', { type: 'button', class: 'ficha', 'data-foco': 'criar-artista' }), i = h('input', { type: 'text', class: 'campo', 'aria-label': t('baixar.novoArtista'), placeholder: x('digite'), maxlength: 400, value: valor, 'data-foco': 'campo-artista', oninput: (e) => { aoDigitar(e.target.value); rotulo(); } });
  const rotulo = () => { const l = nomesDigitados(i.value, conheco); b.textContent = l.length > 1 ? x('criarOs', { n: l.length }) : l.length && conheco(l[0]) ? t('baixar.adicionar') : t('baixar.criar'); };
  const vai = () => { const l = nomesDigitados(i.value, conheco); if (!l.length) return i.focus(); i.value = ''; aoDigitar(''); aoCriar(l); };
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); vai(); } });
  b.onclick = vai;
  rotulo();
  return h('div', { class: 'com-botao' }, i, b);
}
