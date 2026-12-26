// Tela Baixar, quando o link é de uma playlist: escolher as músicas, organizar e acompanhar a fila.
import { E, h, t, icone, tempo, tamanho, textoErro, chave, dados, avisar } from './nucleo.js';
import * as P from './tocador.js';
import { pilula, dialogo, confirmar, aviso, recado, pedir, ficha } from './pecas.js';
import { escolherGenero, nomeGenero, guardarNovo } from './escolher-genero.js';

const A = window.medusa.lista, F = window.medusa.fila, SITES = { youtube: 'YouTube', soundcloud: 'SoundCloud' }, ALTURA = 57;
const x = (k, v) => t(`playlist.${k}`, v);
let L = null; // a playlist que está sendo escolhida
const fila = { pausada: null, espera: null, faltam: 0, lotes: new Map(), lida: false };
let vendo = null; // qual lote da fila está na tela
let rolo = { quem: null, topo: 0 }, peca = null;
const naTela = () => E.tela === 'baixar';
const desenhar = () => { if (naTela()) avisar('desenhar'); };

/* ---------- peças ---------- */
function miniatura(m, classe = '') {
  const vazio = () => h('span', { class: `mini-capa ${classe}`, 'aria-hidden': 'true', 'data-de': m?.videoId ?? null }, icone('nota', 18));
  if (!m?.videoId) return vazio();
  const i = h('img', { class: `mini-capa ${classe}`, 'data-de': m.videoId, src: `medusa://miniatura/${encodeURIComponent(m.videoId)}`, alt: '', draggable: 'false', decoding: 'async' });
  i.addEventListener('error', () => i.replaceWith(vazio()), { once: true });
  return i;
}
// Só as linhas que aparecem existem de verdade: 500 ou 5.000 músicas pesam o mesmo.
function listaLonga(quem, total, linha, rotulo) {
  const miolo = h('div', { class: 'miolo', role: 'list', 'aria-label': rotulo }), area = h('div', { class: 'lista-musicas' }, miolo), vivas = new Map();
  const conferir = () => {
    const n = total();
    miolo.style.height = `${n * ALTURA}px`;
    const alto = area.clientHeight || 600, de = Math.max(0, Math.floor(area.scrollTop / ALTURA) - 6), ate = Math.min(n, Math.ceil((area.scrollTop + alto) / ALTURA) + 6), foco = document.activeElement;
    for (const [i, e] of vivas) if ((i < de || i >= ate) && !e.contains(foco)) { e.remove(); vivas.delete(i); }
    for (let i = de; i < ate; i++) if (!vivas.has(i)) por(i);
  };
  const por = (i) => {
    const e = linha(i), velha = vivas.get(i);
    e.style.top = `${i * ALTURA}px`;
    e.setAttribute('role', 'listitem'); e.setAttribute('aria-posinset', i + 1); e.setAttribute('aria-setsize', total());
    vivas.set(i, e);
    if (velha) {
      // A mesma imagem continua: a linha muda de situação sem piscar.
      const a = velha.querySelector('.mini-capa'), b = e.querySelector('.mini-capa');
      if (a?.dataset.de && a.dataset.de === b?.dataset.de) b.replaceWith(a);
      const k = velha.contains(document.activeElement) ? document.activeElement.dataset.foco : null, v = k && document.activeElement.matches(':focus-visible');
      velha.replaceWith(e);
      if (k) e.querySelector(`[data-foco="${CSS.escape(k)}"]`)?.focus({ preventScroll: true, focusVisible: v });
      return;
    }
    // Na ordem da lista, para o Tab andar certo.
    const seguinte = [...vivas.keys()].filter((k) => k > i).sort((a, b) => a - b)[0];
    miolo.insertBefore(e, seguinte === undefined ? null : vivas.get(seguinte));
  };
  let quadro = 0;
  area.addEventListener('scroll', () => { rolo = { quem, topo: area.scrollTop }; quadro ||= requestAnimationFrame(() => { quadro = 0; conferir(); }); }, { passive: true });
  const olho = new ResizeObserver(() => { if (area.isConnected) conferir(); else olho.disconnect(); });
  olho.observe(area);
  queueMicrotask(() => { if (rolo.quem === quem && rolo.topo) { miolo.style.height = `${total() * ALTURA}px`; area.scrollTop = rolo.topo; } conferir(); });
  return { area, conferir, mudou: (quais) => { for (const i of quais ?? [...vivas.keys()]) if (vivas.has(i)) por(i); conferir(); } };
}
const cabecaDe = (titulo, texto, itens) => {
  const c = itens.filter((m) => !m.motivo && m.videoId).slice(0, 4);
  return h('div', { class: 'lista-cabeca' }, h('div', { class: `mosaico${c.length < 4 ? ' uma' : ''}`, 'aria-hidden': 'true' }, c.length < 4 ? miniatura(c[0]) : c.map((m) => miniatura(m))), h('div', {}, h('h2', { title: titulo }, titulo), h('p', { id: 'lista-texto' }, texto)));
};
const nomeDoSite = (c) => (c.album ? x('albumDe', { site: SITES[c.site] }) : c.mix ? x('mixDe') : x('playlistDe', { site: SITES[c.site] }));
const MODOS = ['auto', 'um', 'geral'];
const colunaModos = (modo, usar, extra) => [h('h3', {}, x('organizar')), h('div', { class: 'modos', role: 'group', 'aria-label': x('organizar') }, MODOS.map((k) => [h(usar ? 'button' : 'div', { ...(usar ? { type: 'button', onclick: () => usar(k), 'aria-pressed': String(modo === k), 'data-foco': `modo:${k}` } : {}), class: `modo${modo === k ? ' ligado' : ''}` }, h('b', {}, x(`modo.${k}`)), h('span', {}, x(`modoTexto.${k}`))), k === 'um' && modo === 'um' ? extra : null]))];
const botaoGenero = (nome, rotulo, foco, clique, classe = '') => h('button', { type: 'button', class: `genero-botao ${classe}`, 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': rotulo, 'data-foco': foco, onclick: (e) => clique(e.currentTarget) }, h('span', {}, nome), icone('baixo', 18, { traco: 2.4 }));
const nomes = (m) => h('span', { class: 'nomes' }, h('b', { title: m.titulo || null }, m.titulo || x(m.lendo ? 'lendoUma' : 'semNome')), h('small', {}, m.artista || ' '));

/* ---------- escolher ---------- */
export const temLista = () => Boolean(L);
export function largarLista() { if (!L) return; A.cancelar(); L = null; }
export async function lerLista(link) {
  largarLista();
  for (const l of [...fila.lotes.values()]) if (l.estado === 'fim' && !l.conta.falhas) F.dispensar(l.id);
  const eu = L = { id: null, link, cabeca: null, itens: [], fora: new Set(), dentro: new Set(), modo: 'auto', generos: {}, um: null, criar: true, letras: true, lido: false, completa: false, prontos: false, espaco: null, chegou: [] };
  desenhar();
  const r = await A.ler(link);
  if (L !== eu) return null;
  if (r.erro) { L = null; return textoErro(r); }
  L.id = r.ok.id;
  L.mix = r.ok.lista.mix;
  for (const p of L.chegou.splice(0)) receber(p);
  return null;
}
const pode = (m) => !m.motivo && m.baixavel;
// Marcada: a pessoa decide. Sem decisão, vêm todas, menos as que ela já tem.
const marcada = (m) => pode(m) && (L.dentro.has(m.i) || (!m.tenho && !L.fora.has(m.i)));
const marcadas = () => L.itens.filter(marcada);
const generoDe = (m) => L.generos[m.i] ?? m.sugestao ?? null;
const rotuloGenero = (m) => { const g = generoDe(m); return g === null ? (L.prontos || (L.completa && !m.artista) ? nomeGenero('') : x('procurandoGenero')) : nomeGenero(g); };
const doMesmo = (m) => { const k = chave(m.artista); return k ? L.itens.filter((y) => pode(y) && chave(y.artista) === k && (!y.tenho || L.dentro.has(y.i))) : [m]; };
function marcar(m, sim) { L.fora.delete(m.i); L.dentro.delete(m.i); if (sim && m.tenho) L.dentro.add(m.i); else if (!sim && !m.tenho) L.fora.add(m.i); }

function linhaEscolher(i) {
  const m = L.itens[i], ok = pode(m), on = marcada(m), abre = L.modo === 'auto' && ok && (!m.tenho || on);
  const texto = !ok ? x(`motivo.${m.motivo ?? 'removida'}`) : m.lendo ? x('lendoUma') : m.tenho && !on ? x('jaEsta') : L.modo === 'um' ? (L.um === null ? '' : nomeGenero(L.um)) : L.modo === 'geral' ? nomeGenero('') : '';
  return h('div', { class: `linha-lista${ok ? '' : ' apagada'}` }, h('label', {}, h('input', { type: 'checkbox', checked: on, disabled: !ok, 'aria-label': x('baixarUma', { titulo: m.titulo || x('semNome') }), 'data-foco': `marca:${i}`, 'data-linha': '', onchange: (e) => { marcar(m, e.target.checked); peca?.mudou([i]); contas(); } }), miniatura(ok ? m : null), nomes(m)),
    abre && !m.lendo ? botaoGenero(rotuloGenero(m), x('trocarGenero', { titulo: m.titulo, genero: rotuloGenero(m) }), `genero:${i}`, (b) => {
      const outras = doMesmo(m);
      escolherGenero(b, { titulo: m.titulo, atual: generoDe(m), sugestao: m.sugestao, outras: outras.length > 1 ? { n: outras.length, artista: m.artista } : null, aoEscolher: (g, todas) => { const l = todas ? outras : [m]; for (const y of l) L.generos[y.i] = g; peca?.mudou(l.map((y) => y.i)); } });
    }) : h('span', { class: `situacao${ok && !m.tenho ? ' forte' : ''}` }, texto), h('span', { class: 'dura' }, m.duracao ? tempo(m.duracao) : ''));
}
const bytes = () => (L.espaco ? marcadas().reduce((n, m) => n + (m.duracao || 240) * L.espaco.porSegundo + L.espaco.fixo, 0) : 0);
// Atualiza os números sem redesenhar a tela.
function contas() {
  if (!L || !naTela()) return;
  const n = marcadas().length, por = (id, s) => { const e = document.getElementById(id); if (e && e.textContent !== s) e.textContent = s; };
  por('lista-conta', L.cabeca ? x('marcadas', { n, total: L.itens.length }) : x('lendo'));
  por('lista-texto', L.cabeca ? textoCabeca() : '');
  por('lista-todas', x(L.itens.some((m) => pode(m) && !m.tenho && !marcada(m)) ? 'marcarTodas' : 'desmarcarTodas'));
  const b = document.getElementById('lista-baixar');
  if (b) { b.textContent = L.lido ? x('baixar', { n }) : x('lendoCurto'); b.disabled = !L.lido || !n || !E.bib?.disponivel || L.indo; }
  por('lista-aviso', textoAviso(n));
}
const textoCabeca = () => `${nomeDoSite(L.cabeca)}, ${t('comum.musicas', { n: L.lido ? L.itens.length : Math.max(L.cabeca.total ?? 0, L.itens.length) })}`;
function textoAviso(n) {
  if (L.erro) return textoErro(L.erro) + (L.itens.length ? ` ${x('parte')}` : '');
  if (!L.lido) return x('lendoTexto', { n: L.itens.length });
  const l = [];
  if (L.itens.some((m) => m.lendo)) return x('lendoNomes', { n: L.itens.filter((m) => m.lendo).length });
  if (L.cabeca.mix) l.push(x('mixAviso'));
  else if (L.itens.some((m) => m.tenho)) l.push(x('jaTem'));
  if (n && L.espaco) l.push(x('espaco', { quanto: tamanho(bytes()) }));
  return l.join(' ');
}
const pegaUm = () => { const g = {}; for (const m of L.itens) if (m.sugestao) g[m.sugestao] = (g[m.sugestao] ?? 0) + 1; return Object.entries(g).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
const abrirUm = (b) => escolherGenero(b, { titulo: x('modo.um'), atual: L.um, sugestao: pegaUm(), aoEscolher: (g) => { L.um = g; desenhar(); } });
function telaEscolher() {
  const usar = (k) => { L.modo = k; desenhar(); }, extra = botaoGenero(L.um === null ? x('escolherGenero') : nomeGenero(L.um), x('escolherGenero'), 'um', abrirUm, 'largo');
  const caixinha = (k, rot, foco) => h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: L[k], 'data-foco': foco, onchange: (e) => { L[k] = e.target.checked; } }), h('span', {}, x(rot)));
  peca = listaLonga(`l${L.id}`, () => L?.itens.length ?? 0, linhaEscolher, x('musicas'));
  queueMicrotask(contas);
  return h('section', { class: 'caixa lista-caixa', 'aria-label': x('encontrada') }, h('div', { class: 'lista-lado' }, L.cabeca ? cabecaDe(L.cabeca.titulo || x('semTitulo'), textoCabeca(), L.itens) : cabecaDe(x('lendo'), '', []), colunaModos(L.modo, usar, extra), h('div', { class: 'estica' }), caixinha('criar', 'criar', 'lista:criar'), caixinha('letras', 'letras', 'lista:letras')),
    h('div', { class: 'lista-dir' }, h('div', { class: 'lista-topo' }, h('h3', { id: 'lista-conta', role: 'status' }), h('button', { type: 'button', id: 'lista-todas', 'data-foco': 'todas', onclick: () => { const falta = L.itens.some((m) => pode(m) && !m.tenho && !marcada(m)); for (const m of L.itens) if (pode(m) && !m.tenho) marcar(m, falta); else L.dentro.delete(m.i); peca.mudou(); contas(); } })), peca.area,
      h('div', { class: 'lista-pe' }, h('span', { id: 'lista-aviso', role: L.erro ? 'alert' : 'status' }), h('div', {}, h('button', { type: 'button', class: 'simples', 'data-foco': 'lista:sair', onclick: () => { largarLista(); desenhar(); } }, t('comum.cancelar')), h('button', { type: 'button', class: 'pilula cheia', id: 'lista-baixar', 'data-foco': 'lista:baixar', onclick: comecar })))));
}
async function comecar() {
  const l = L;
  if (l.modo === 'um' && l.um === null) { const b = document.querySelector('[data-foco="um"]'); b.scrollIntoView({ block: 'nearest' }); return abrirUm(b); }
  const r = { marcadas: marcadas().map((m) => m.i), modo: l.modo, genero: l.um ?? '', generos: l.modo === 'auto' ? l.generos : {}, letras: l.letras, playlist: l.criar ? { nome: l.cabeca.titulo } : null };
  l.indo = true;
  try {
    for (;;) {
      contas();
      const v = await pedir(A.comecar(l.id, r));
      if (!v || L !== l) return;
      if (v.falta) {
        if (!(await confirmar(x('naoCabe'), x('naoCabeTexto', { precisa: tamanho(v.precisa), livre: tamanho(v.livre) }), x('mesmoAssim'), t('baixar.voltar')))) return;
        r.mesmoAssim = true;
      } else if (v.existe) {
        const se = await qualDas(x('jaExiste'), x('jaExisteTexto', { nome: v.existe.nome, n: v.existe.total }), [['juntar', x('juntar')], ['outra', x('criarOutra')]]);
        if (!se) return;
        r.playlist.se = se;
      } else { for (const g of Object.values(l.generos)) guardarNovo(g); vendo = v.lote; L = null; desenhar(); return; }
    }
  } finally { l.indo = false; contas(); }
}
// Pergunta com bolinhas de escolha. A primeira vem marcada.
function qualDas(titulo, texto, opcoes, sim = t('baixar.continuar'), nao = t('comum.cancelar')) {
  let v = opcoes[0][0];
  return dialogo(titulo, h('div', { class: 'escolhas' }, texto ? h('p', {}, texto) : null, opcoes.map(([k, nome], i) => h('label', { class: 'marcar' }, h('input', { type: 'radio', name: 'qual', checked: i === 0, autofocus: i === 0, onchange: () => { v = k; } }), h('span', {}, nome)))), [{ texto: nao }, { texto: sim, principal: true, valor: () => v }]);
}
export const umaOuTodas = (mix) => qualDas(x('umaOuTodas'), '', [['uma', x('soEsta')], ['todas', x(mix ? 'aMix' : 'aPlaylist')]]);

function receber(p) {
  if (!L) return;
  if (L.id === null) { L.chegou.push(p); return; }
  if (p.id !== L.id) return;
  const antes = Boolean(L.cabeca), mexidas = [];
  if (p.espaco) L.espaco = p.espaco;
  if (p.cabeca) L.cabeca = p.cabeca;
  for (const m of p.itens ?? []) L.itens[m.i] = m;
  for (const m of p.mudou ?? []) { L.itens[m.i] = { ...L.itens[m.i], ...m }; if (!m.lendo) delete L.itens[m.i].lendo; mexidas.push(m.i); }
  // O que a pessoa escolheu fica em L.generos, e a sugestão nunca passa por cima.
  for (const g of p.generos ?? []) if (L.itens[g.i]) { L.itens[g.i].sugestao = g.genero; mexidas.push(g.i); }
  const acabouDeLer = p.lido && !L.lido;
  if (p.lido) L.lido = true;
  if (p.completa) L.completa = true;
  if (p.generosProntos) L.prontos = true;
  if (p.erro) {
    if (!p.lido) { const e = textoErro(p); L = null; avisar('lista-falhou', e); return desenhar(); }
    L.erro = p;
  }
  if (!naTela()) return;
  if ((!antes && L.cabeca) || (acabouDeLer && L.cabeca)) return desenhar();
  peca?.mudou(p.generosProntos ? null : mexidas);
  contas();
}
export const progressoLista = receber;

/* ---------- a fila ---------- */
const emOrdem = () => [...fila.lotes.values()];
const atual = () => fila.lotes.get(vendo) ?? emOrdem().find((l) => l.estado === 'andando') ?? emOrdem()[0] ?? null;
export const temFila = () => fila.lotes.size > 0;
export const faltamNaFila = () => fila.faltam;
const arrumar = (l, itens = l.itens) => ({ ...l, itens: undefined, mapa: new Map(itens.map((m, n) => [m.i, n])), itens_: itens });
export async function lerFila() {
  const r = await F.ver();
  if (!r.ok) return;
  Object.assign(fila, { pausada: r.ok.pausada, espera: r.ok.espera, faltam: r.ok.faltam, lida: true });
  fila.lotes = new Map(r.ok.lotes.map((l) => [l.id, arrumar(l)]));
  contarNoMenu();
  desenhar();
}
function contarNoMenu() {
  const e = document.querySelector('[data-foco="i:baixar"]');
  if (e) e.dispatchEvent(new CustomEvent('conta', { detail: fila.faltam }));
}
export function progressoFila(p) {
  if (p.tudo) { lerFila(); return; }
  const eraPausa = `${fila.pausada}|${fila.espera?.motivo}`;
  Object.assign(fila, { pausada: p.pausada, espera: p.espera, faltam: p.faltam });
  contarNoMenu();
  if (p.saiu) { fila.lotes.delete(p.saiu); if (vendo === p.saiu) vendo = null; return L ? undefined : desenhar(); }
  let nova = false;
  const mexidas = [];
  if (p.lote) {
    const { itens, ...resto } = p.lote, l = fila.lotes.get(resto.id);
    if (!l) { if (itens.length < resto.conta.total) { lerFila(); return; } fila.lotes.set(resto.id, arrumar(resto, itens)); nova = true; } else {
      nova = l.estado !== resto.estado;
      Object.assign(l, resto);
      for (const m of itens) {
        const n = l.mapa.get(m.i), antes = l.itens_[n];
        if (n === undefined) continue;
        l.itens_[n] = m;
        // Só a porcentagem mudou: troca o texto e pronto.
        const e = antes.estado === 'baixando' && m.estado === 'baixando' && antes.titulo === m.titulo && document.querySelector(`[data-anda="${l.id}:${m.i}"]`);
        if (e) e.textContent = situacao(m); else mexidas.push(n);
      }
    }
  }
  if (p.fim) terminou(fila.lotes.get(p.fim));
  if (!naTela() || L) return;
  if (nova || eraPausa !== `${fila.pausada}|${fila.espera?.motivo}`) return desenhar();
  if (p.lote && p.lote.id === atual()?.id) { peca?.mudou(mexidas); numeros(); }
}
const resumo = (c) => [x('baixaram', { n: c.prontas }), c.tenho ? x('jaTinha', { n: c.tenho }) : '', c.falhas ? x('falharam', { n: c.falhas }) : ''].filter(Boolean).join(' ');
function terminou(l) {
  if (!l) return;
  // Quem está olhando para a lista já vê o resumo nela.
  if (naTela() && !L && E.visivel !== false && atual()?.id === l.id) return undefined;
  const pl = l.criar && Object.values(dados().playlists).find((p) => chave(p.nome) === chave(l.titulo));
  if (l.conta.falhas || !pl) return aviso('salva', x('fim', { nome: l.titulo }), resumo(l.conta), x('ver'), () => { vendo = l.id; avisar('ir', 'baixar'); }, { fica: true });
  aviso('salva', x('fim', { nome: l.titulo }), resumo(l.conta), t('avisos.tocarAgora'), () => { const m = Object.values(dados().playlists).find((p) => p.id === pl.id)?.musicas; if (m?.length) P.tocarLista(m, 0); }, { fica: true });
}

function situacao(m) {
  if (m.estado === 'pronta') return x('pronta');
  if (m.estado === 'tenho') return x('jaTenho');
  if (m.estado === 'falhou') return x(`motivo.${m.motivo ?? 'erro'}`);
  if (m.estado === 'baixando') return `${Math.floor(m.parte * 100)}%`;
  return x('naFila');
}
function linhaFila(n) {
  const l = atual(), m = l.itens_[n], troca = l.modo === 'auto' && m.estado === 'fila' && l.estado === 'andando';
  const nome = m.genero === null && !m.de ? x('procurandoGenero') : nomeGenero(m.genero);
  return h('div', { class: 'linha-lista' }, h('span', { class: 'rotulo' }, miniatura(m), nomes(m)), troca ? botaoGenero(nome, x('trocarGenero', { titulo: m.titulo, genero: nome }), `fgenero:${m.i}`, (b) => {
    const k = chave(m.artista), outras = k ? l.itens_.filter((y) => y.estado === 'fila' && chave(y.artista) === k) : [m];
    escolherGenero(b, { titulo: m.titulo, atual: m.genero, sugestao: m.sugestao, outras: outras.length > 1 ? { n: outras.length, artista: m.artista } : null, aoEscolher: (g, todas) => pedir(F.genero(l.id, (todas ? outras : [m]).map((y) => y.i), g)) });
  }, 'discreto') : null, h('span', { class: `situacao estado${['pronta', 'baixando'].includes(m.estado) ? ' forte' : m.estado === 'falhou' ? ' ruim' : ''}`, 'data-anda': `${l.id}:${m.i}` }, situacao(m)), h('span', { class: 'dura' }, m.duracao ? tempo(m.duracao) : ''));
}
function textosDaFila(l) {
  const c = l.conta, total = c.total - c.tenho, v = { n: c.prontas, total };
  const parado = fila.espera?.motivo;
  const antes = emOrdem().find((y) => y.estado === 'andando'), espera = antes && antes !== l && !l.conta.prontas && !l.itens_.some((m) => m.estado === 'baixando');
  const titulo = l.estado === 'fim' ? x(c.falhas ? 'terminouCom' : 'terminou') : fila.pausada ? x('pausado', v) : espera ? x('suaVez') : x('baixando', v);
  const texto = l.estado === 'fim' ? resumo(c) : ['disco-cheio', 'sem-permissao'].includes(fila.pausada) ? x(`parou.${fila.pausada}`) : fila.pausada ? x('pausadoTexto') : parado ? x(`espera.${parado}`) : x('podeUsar');
  // A barra anda com as músicas prontas e com o pedaço das que estão no meio.
  const meio = l.itens_.reduce((n, m) => n + (m.estado === 'baixando' ? m.parte : 0), 0);
  return { titulo, texto, parte: total ? Math.min(100, ((c.prontas + c.falhas + meio) / total) * 100) : 100 };
}
function numeros() {
  const l = atual();
  if (!l) return;
  const s = textosDaFila(l), a = document.getElementById('fila-titulo'), b = document.getElementById('fila-texto'), p = document.getElementById('fila-barra');
  if (!a) return;
  if (a.textContent !== s.titulo) a.textContent = s.titulo;
  if (b.textContent !== s.texto) b.textContent = s.texto;
  p.style.setProperty('--p', `${s.parte}%`);
  p.setAttribute('aria-valuenow', Math.round(s.parte));
}
async function cancelar(l) {
  const c = l.conta.prontas;
  if (!c) { if (await confirmar(x('cancelarTitulo'), x('cancelarTexto'), x('cancelarSim'), x('cancelarNao'))) await pedir(F.cancelar(l.id, false)); return; }
  const v = await qualDas(x('cancelarTitulo'), x('cancelarFicam', { n: c }), [['ficam', x('ficam')], ['apagar', x('apagar')]], x('cancelarSim'), x('cancelarNao'));
  if (!v) return;
  const r = await pedir(F.cancelar(l.id, v === 'apagar'));
  if (r) recado(v === 'apagar' ? x(r.falhas ? 'apagueiMenos' : 'apaguei', { n: r.falhas }) : x('ficaram', { n: r.ficaram }));
}
export function telaFila() {
  const l = atual(), s = textosDaFila(l), todos = emOrdem(), acao = fila.pausada ? ['continuar', () => pedir(F.continuar())] : ['pausar', () => pedir(F.pausar())];
  peca = listaLonga(l.id, () => fila.lotes.get(l.id)?.itens_.length ?? 0, linhaFila, x('musicas'));
  const opcoes = [l.criar && 'criar', l.letras && 'letras'].filter(Boolean);
  return h('section', { class: 'caixa lista-caixa', 'aria-label': x('naFila') }, h('div', { class: 'lista-lado' }, cabecaDe(l.titulo, `${nomeDoSite(l)}, ${t('comum.musicas', { n: l.conta.total })}`, l.itens_), colunaModos(l.modo, null, h('span', { class: 'um-genero' }, nomeGenero(l.genero))), h('div', { class: 'estica' }), opcoes.map((k) => h('p', { class: 'marcado' }, icone('certo', 18, { traco: 2.4 }), x(k)))),
    h('div', { class: 'lista-dir' }, todos.length > 1 ? h('div', { class: 'fichas lotes' }, todos.map((y) => ficha(y.titulo, y.id === l.id, () => { vendo = y.id; desenhar(); }, `lote:${y.id}`))) : null, h('div', { class: 'lista-topo' }, h('h3', { id: 'fila-titulo', role: 'status' }, s.titulo)), peca.area,
      h('div', { class: 'fila-pe' }, h('div', { id: 'fila-barra', class: 'fila-barra', role: 'progressbar', 'aria-label': s.titulo, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(s.parte), estilo: { '--p': `${s.parte}%` } }), h('div', { class: 'lista-pe' }, h('span', { id: 'fila-texto', role: 'status' }, s.texto),
        h('div', {}, l.estado === 'fim' ? [l.conta.falhas ? pilula(x('denovo'), () => pedir(F.denovo(l.id)), { foco: 'fila:denovo' }) : null, pilula(x('concluir'), () => pedir(F.dispensar(l.id)), { cheia: true, foco: 'fila:concluir' })]
          : [h('button', { type: 'button', class: 'simples', 'data-foco': 'fila:cancelar', onclick: () => cancelar(l) }, t('comum.cancelar')), pilula(x(acao[0]), acao[1], { foco: 'fila:pausa', cheia: Boolean(fila.pausada) })])))));
}
export const telaLista = () => (L ? telaEscolher() : temFila() ? telaFila() : null);
/** A biblioteca mudou. Com a lista na tela, não precisa redesenhar tudo: os números chegam pela fila. */
export const seguraDesenho = () => Boolean(document.querySelector('.lista-caixa'));
export const estadoLista = { ver: () => ({ L, fila, vendo }), receber, marcar: (i, v) => { marcar(L.itens[i], v); peca.mudou([i]); contas(); }, E };
