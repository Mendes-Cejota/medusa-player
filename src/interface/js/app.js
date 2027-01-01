import { modificar, artistasDaMusica, tirarArtista } from './tela-modificar.js';
import { fecharTodos } from './escolhas.js';
import { cancelarModo, detalhesDaMusica } from './tela-sincronizar.js';
import { E, h, t, icone, dados, musica, definirTextos, ao, avisar, chave, urlCapa } from './nucleo.js';
import { carregarCores, aplicarTema } from './temas.js';
import * as P from './tocador.js';
import * as X from './mixer.js';
import * as telas from './telas.js';
import { baixar, progressoBaixar, estadoBaixar, organizar, cancelarTudo } from './baixar.js';
import { lerFila, faltamNaFila, progressoLista, progressoFila, seguraDesenho, estadoLista } from './baixar-lista.js';
import { telaMixer } from './tela-mixer.js';
import { ajuda, sobre, chegouMonitores, progressoLetras, progressoDoOuvinte } from './telas-novas.js';
import { tocando, progressoTraducao, progressoTradutor, progressoLetra, progressoEscuta, progressoSincLetra, estadoLetra } from './tela-musica.js';
import { telaCapa, progressoCapa } from './tela-capa.js';
import { abrirDeFora, importarMusicas } from './de-fora.js';
import { abrirAtualizacao, contarNovidade } from './atualizar.js';
import { introducao } from './introducao.js';
import { conferirCapas } from './capa-viva.js';
import { garantir, estaMedindo } from './ritmo.js';
import * as F from './fundo.js';
import { telaArtistas } from './tela-artistas.js';
import { esquecerArtistas } from './quem.js';
import { progressoFotos, lerFotos } from './fotos-busca.js';
import { nadaDeSoltar } from './foto-artista.js';
import { esconderAvisoFila, pintarAcoes } from './acoes-album.js';
import { ligarUnica } from './unica.js';
import { barraSelecao, limparSelecao, botao, capa, barraMusica, barraPlayer, foneMini, distroMini, aviso, recado, perguntarLugar, perguntarBotoes, perguntarLugares, confirmar } from './pecas.js';

const TELAS = { inicio: telas.inicio, buscar: telas.buscar, generos: telas.generos, albuns: telas.albuns, artistas: telaArtistas, playlists: telas.playlists, fila: telas.fila, mixer: telaMixer, baixar, discos: telas.discos, ajustes: telas.ajustes, ajuda, sobre, tocando, capaviva: telaCapa };
const ITENS = ['inicio', 'tocando', 'buscar', 'generos', 'albuns', 'artistas', 'playlists', 'fila', 'mixer', 'baixar', 'discos', 'sobre'];
// Como nas telas aprovadas: menu recolhido em Baixar, Discos e Tocando; miniplayer no menu onde não há barra embaixo.
const RECOLHIDO = new Set(['mixer', 'baixar', 'discos', 'tocando', 'capaviva', 'ajustes', 'ajuda', 'sobre']);
const COM_MINI = new Set(['inicio', 'capaviva', 'mixer', 'baixar', 'discos', 'ajustes', 'ajuda', 'sobre']);
const M = window.medusa;
const $ = (id) => document.getElementById(id);
let conteudo = null, barraBaixo = null, mini = null, painelAberto = null, desenhada = null;

async function carregarIdioma() {
  definirTextos(await (await fetch(`idiomas/${E.config.idioma}.json`)).json());
  document.documentElement.lang = E.config.idioma;
}

// Botões do app, do lado de fora do menu. Com os do sistema, não aparece nenhum aqui.
const nomeBotao = (n) => t(n !== 'maximizar' && E.config.semBolinha ? `semBolinha.${n}` : `janela.${n}`);
const DESENHO = { fechar: 'M3 3l6 6M9 3l-6 6', minimizar: 'M2.5 6h7', maximizar: 'M7 2.5h2.5V5M5 9.5H2.5V7' };
function desenharBotoes() {
  const doApp = E.config.botoes !== 'sistema';
  document.body.classList.toggle('moldura-app', doApp);
  $('botoes').classList.toggle('largos', menuAberto());
  $('botoes').replaceChildren(...(doApp ? Object.entries(DESENHO).map(([n, d]) => {
    const g = icone('xis', 11);
    g.setAttribute('viewBox', '0 0 12 12'); g.setAttribute('stroke-width', '1.7'); g.firstChild.setAttribute('d', d);
    return h('button', { type: 'button', class: n, 'data-foco': `j:${n}`, 'aria-label': nomeBotao(n), title: nomeBotao(n), onclick: () => window.medusa.janela(n === 'maximizar' ? n : 'minimizar') }, h('i', {}, g));
  }) : []));
}

const estreita = () => innerWidth < 1080;
function menuAberto() {
  const v = E.config.menu?.[E.tela];
  return !estreita() && (v ?? !RECOLHIDO.has(E.tela));
}
// Quantas músicas ainda faltam baixar, ao lado do item Baixar.
function contaBaixar() {
  const e = h('span', { class: 'conta-baixar' });
  const por = (n) => { e.hidden = !n; e.textContent = n > 999 ? '999+' : n; const b = e.parentElement; if (b) { const r = n ? t('menu.baixarFaltam', { n }) : t('menu.baixar'); b.setAttribute('aria-label', r); if (b.title) b.title = r; } };
  por(faltamNaFila());
  queueMicrotask(() => { por(faltamNaFila()); e.parentElement?.addEventListener('conta', (x) => por(x.detail)); });
  return e;
}
function desenharMenu() {
  const aberto = menuAberto();
  const m = P.atual();
  const nav = $('menu');
  nav.classList.toggle('aberto', aberto);
  nav.setAttribute('aria-label', t('menu.principal'));
  const ativo = E.tela === 'capaviva' ? 'tocando' : E.tela;
  const comMini = COM_MINI.has(E.tela) && m;
  mini = null;
  let miniEl = null;
  if (comMini) {
    const vizinhas = [P.T.fila[P.T.indice + 1], P.T.fila[P.T.indice + 2]].map(musica).filter((x) => x?.capa);
    if (aberto) mini = barraMusica(null, '', 38);
    miniEl = h('div', { class: 'mini' }, aberto ? [h('button', { type: 'button', class: 'pilha', 'aria-label': t('player.abrir'), 'data-foco': 'm:pilha', onclick: () => ir('tocando') }, vizinhas[0] ? capa(vizinhas[0], 'atras esq') : null, vizinhas[1] ? capa(vizinhas[1], 'atras dir') : null, capa(m, 'frente')), h('div', { class: 'mini-nome' }, h('b', {}, m.titulo), h('small', {}, m.artista)), mini] : null,
      h('div', { class: 'mini-botoes' }, aberto ? botao('redondo', t('player.anterior'), icone('anterior', 24), P.anterior, { 'data-foco': 'm:ant' }) : null, botao('tocar', t(P.tocando() ? 'player.pausar' : 'player.tocar'), icone(P.tocando() ? 'pausar' : 'tocar', 22), P.alternar, { 'data-foco': 'm:play' }), aberto ? botao('redondo', t('player.proxima'), icone('proxima', 24), () => P.proxima(), { 'data-foco': 'm:pro' }) : null));
  }
  nav.replaceChildren(
    h('button', { type: 'button', class: 'marca', 'aria-label': t(aberto ? 'menu.recolher' : 'menu.expandir'), 'data-foco': 'marca', onclick: () => { E.config.menu = { ...E.config.menu, [E.tela]: !aberto }; window.medusa.config({ menu: E.config.menu }); desenharMenu(); } }, h('img', { src: 'arte/icone/icone-64.png', alt: '' }), aberto ? [h('span', {}, 'Medusa Player'), icone('esquerda', 20, { traco: 2 })] : null),
    h('div', { class: 'itens' }, ITENS.map((i) => h('button', { type: 'button', class: 'item', 'aria-label': t(`menu.${i}`), title: aberto ? null : t(`menu.${i}`), 'aria-current': i === ativo ? 'page' : null, 'data-foco': `i:${i}`, onclick: () => { for (const k of ['album', 'albumDe', 'playlist', 'genero', 'artista', 'artistaDe']) E.dados[k] = null; ir(i); } }, icone(i, 20), aberto ? h('span', {}, t(`menu.${i}`)) : null, i === 'baixar' ? contaBaixar() : null))),
    h('div', { class: 'estica' }), miniEl ?? '', h('div', { class: 'rodape-menu' }, foneMini(20) ?? h('span', {}), distroMini(20, aberto), botao('engrenagem', t('menu.ajustes'), icone('ajustes', 20), () => ir('ajustes'), { 'aria-current': E.tela === 'ajustes' ? 'page' : null, 'data-foco': 'i:ajustes' }), botao('engrenagem', t('bolinha.sair'), icone('sair', 20), () => M.sair(), { 'data-foco': 'i:sair' })));
  desenharBotoes();
}

// Redesenha guardando foco, cursor e rolagem.
function guardandoFoco(f) {
  const a = document.activeElement, k = a?.dataset?.foco, visivel = a?.matches?.(':focus-visible');
  const sel = a instanceof HTMLTextAreaElement || (a instanceof HTMLInputElement && a.type !== 'range') ? [a.selectionStart, a.selectionEnd] : null;
  f();
  if (!k || document.activeElement === a && a.isConnected) return;
  const n = document.querySelector(`[data-foco="${CSS.escape(k)}"]`);
  if (n && !n.disabled) { n.focus({ preventScroll: true, focusVisible: visivel }); if (sel) try { n.setSelectionRange(...sel); } catch { /* campo sem seleção */ } }
}
function desenhar() {
  const tela = $('tela');
  const mesma = desenhada === marca();
  const rolagem = mesma ? tela.querySelector('.pagina, .inicio, .tocando')?.scrollTop : 0;
  const prontas = mesma ? tela.querySelectorAll('.faixa').length : 0;
  guardandoFoco(() => {
    desenhada = marca();
    document.body.dataset.tela = E.tela;
    conteudo = TELAS[E.tela]();
    conteudo.refazer = desenhar;
    barraBaixo = COM_MINI.has(E.tela) || E.tela === 'tocando' ? null : E.bib ? barraPlayer() : null;
    tela.replaceChildren(...[conteudo, conteudo.querySelector?.('.lista') ? barraSelecao() : null, barraBaixo].filter(Boolean));
    if (rolagem) { void prontas; conteudo.scrollTop = rolagem; }
    desenharMenu();
    fundoTocando();
  });
  F.atualizar();
  requestAnimationFrame(linhasInteiras);
}
// Nas listas de músicas, a última linha à vista aparece inteira: no começo e quando a rolagem para.
function linhasInteiras() {
  const p = conteudo;
  if (!p?.isConnected || !p.querySelector('.faixa')) return;
  const m = parseFloat(p.style.marginBottom) || 0, r = p.getBoundingClientRect(), fundo = r.bottom + (p.scrollTop > 1 ? 0 : m), c = cortada(p, fundo);
  if (p.scrollTop <= 1) p.style.marginBottom = c && c.top > r.top + 120 ? `${Math.round(fundo - c.top)}px` : '';
}
const cortada = (p, fundo) => { for (const f of p.querySelectorAll('.faixa')) { const r = f.getBoundingClientRect(); if (r.top >= fundo - 1) return null; if (r.bottom > fundo + 1) return r; } return null; };
addEventListener('resize', () => requestAnimationFrame(linhasInteiras));
document.addEventListener('scrollend', (e) => {
  const p = conteudo;
  if (e.target !== p || !p.querySelector('.faixa') || p.scrollTop <= 1 || p.scrollHeight - p.clientHeight - p.scrollTop < 2) return;
  const fundo = p.getBoundingClientRect().bottom, c = cortada(p, fundo);
  if (c) p.scrollBy({ top: fundo - c.top < (c.bottom - c.top) / 2 ? c.top - fundo : c.bottom - fundo + 1, behavior: 'smooth' });
}, true);
const marca = () => [E.tela, E.dados.album, E.dados.playlist, E.dados.genero, E.dados.artista].join('|');
function fundoTocando() {
  const m = E.tela === 'tocando' ? P.atual() : null;
  const f = $('fundo-capa');
  document.body.classList.toggle('na-capa', Boolean(m));
  const src = m?.capa ? urlCapa(m) : '';
  if (f.dataset.src !== src) { f.dataset.src = src; f.replaceChildren(src ? h('img', { src, alt: '' }) : ''); }
}
let antesDaMusica = 'inicio';
export function ir(tela) {
  if (tela === 'tocando' && !['tocando', 'capaviva'].includes(E.tela)) antesDaMusica = E.tela;
  if (tela !== E.tela) { esconderAvisoFila(); E.dados.sinc = null; }
  E.dados.sel = null;
  E.tela = tela;
  fecharPainel();
  document.querySelector('.menu-flutuante')?.fechar();
  desenhar();
  if (tela === 'discos') telas.recarregarDiscos();
}

function fecharPainel() {
  if (!painelAberto) return false;
  painelAberto = null;
  $('painel').replaceChildren();
  document.querySelectorAll('[data-painel]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  return true;
}
ao('painel', (q, aba) => {
  if (aba) E.dados.abaTemas = aba;
  const era = painelAberto;
  fecharPainel();
  if (era === q) return;
  painelAberto = q;
  $('painel').replaceChildren(telas.painel(q));
  document.querySelectorAll(`[data-painel=${q}]`).forEach((b) => b.setAttribute('aria-expanded', 'true'));
});
ao('fechar-painel', fecharPainel);
ao('painel-refazer', () => { if (painelAberto) guardandoFoco(() => $('painel').replaceChildren(telas.painel(painelAberto))); });
addEventListener('pointerdown', (e) => { if (painelAberto && !$('painel').contains(e.target) && !e.target.closest('[data-painel]')) fecharPainel(); });

ao('ir', ir);
ao('aplicar', () => { aplicarTema(); if (E.tela === 'ajustes') desenhar(); avisar('painel-refazer'); });
ao('ritmo', () => { P.contar(); if (E.tela === 'ajustes') desenhar(); });
let ultima = null;
ao('tocador', () => { garantir(); F.atualizar(); const id = P.atual()?.id; if (E.tela === 'ajustes' && conteudo && id !== ultima) desenhar(); ultima = id; });
let capaDe_ = null;
const trocouMusica = () => { const id = P.atual()?.id, sim = id !== capaDe_; capaDe_ = id; return sim; };
// Redesenhar com o botão do mouse apertado trocaria o botão debaixo do dedo, e o clique se perderia. Espera soltar.
let apertado = false, devendo = false;
addEventListener('pointerdown', () => { apertado = true; }, true);
const soltou = () => { apertado = false; if (devendo) setTimeout(() => { if (devendo && !apertado) { devendo = false; desenhar(); } }, 0); };
for (const ev of ['pointerup', 'pointercancel', 'dragend']) addEventListener(ev, soltou, true);
addEventListener('blur', (e) => { if (e.target === window) soltou(); });
ao('desenhar', () => { if (apertado) devendo = true; else { devendo = false; desenhar(); } });
ao('importar', telas.importar);
ao('escolher-pasta', telas.escolherPasta);
ao('organizar', organizar);
ao('modificar', modificar);
ao('artistas-da-musica', artistasDaMusica);
ao('tirar-artista', tirarArtista);
ao('detalhes', detalhesDaMusica);
ao('importar-de-fora', importarMusicas);
ao('organizou', () => { E.dados.genero = telas.GERAL; ir('generos'); });
ao('posicao', () => { conteudo?.posicao?.(); barraBaixo?.posicao?.(); mini?.atualizar(); });
ao('mixer', () => { if (conteudo && E.tela === 'mixer') desenhar(); });
ao('volume', () => { conteudo?.volume?.(); barraBaixo?.volume?.(); });
ao('tocador', () => {
  if (!conteudo) return;
  conferirCapas();
  pintarAcoes();
  if (E.tela === 'tocando' && conteudo.mudou) { let foi = false; guardandoFoco(() => { foi = conteudo.mudou(); }); return foi ? undefined : desenhar(); }
  if (E.tela === 'capaviva') { if (trocouMusica()) return desenhar(); return guardandoFoco(desenharMenu); }
  if (['fila', 'inicio', 'mixer'].includes(E.tela)) return desenhar();
  guardandoFoco(() => {
    if (barraBaixo) { const n = barraPlayer(); barraBaixo.replaceWith(n); barraBaixo = n; }
    desenharMenu();
    const id = P.atual()?.id;
    document.querySelectorAll('.faixa[data-id]').forEach((f) => f.classList.toggle('atual', f.dataset.id === id));
  });
});

/* ---------- avisos do processo principal ---------- */
M.ao.biblioteca((b) => {
  if (b?.leve) {
    if (!E.bib) return;
    const tocou = b.leve.historico?.[0], antes = E.bib.dados.historico[0];
    if (tocou && tocou.quando !== antes?.quando && E.bib.dados.musicas[tocou.id]) { const m = E.bib.dados.musicas[tocou.id]; m.ouvidas = (m.ouvidas ?? 0) + 1; esquecerArtistas(); }
    Object.assign(E.bib.dados, b.leve);
    document.querySelectorAll('[data-coracao]').forEach((c) => { const sim = E.bib.dados.favoritos.includes(c.dataset.coracao); c.setAttribute('aria-pressed', String(sim)); c.firstChild.setAttribute('fill', sim ? 'currentColor' : 'none'); });
    if (E.tela === 'inicio' || E.tela === 'playlists') desenhar();
    return;
  }
  const outra = E.bib?.id !== b?.id, mesmoDisco = E.bib?.disponivel === b?.disponivel;
  E.bib = b;
  if (b && !b.demo) E.dados.bibliotecaMinha = b.id;
  avisar('biblioteca-mudou');
  if (outra) { P.restaurar(null); for (const k of ['album', 'albumDe', 'playlist', 'genero', 'albumCentro', 'filtro', 'artista', 'artistaDe', 'artistaCentro', 'buscaArtista', 'sinc', 'sel']) E.dados[k] = null; } else P.conferir();
  if (E.tela === 'baixar' && !outra && mesmoDisco && seguraDesenho()) return;
  if (outra) lerFila();
  if (conteudo?.atualizar?.()) return;
  if (conteudo && !['tocando', 'capaviva', 'fila', 'inicio'].includes(E.tela)) desenhar();
});
let avisoDisco = null;
M.ao.discos(() => { if (E.tela === 'discos') telas.recarregarDiscos(); });
M.ao.discoSaiu(({ nome, total }) => {
  P.discoSaiu();
  avisoDisco = aviso('saiu', nome ? t('avisos.saiu', { nome }) : t('avisos.saiuSem'), t(total === 1 ? 'avisos.saiuTextoUm' : 'avisos.saiuTexto', { n: total }), t('avisos.verDiscos'), () => ir('discos'), { fica: true });
});
M.ao.discoVoltou(({ nome }) => { avisoDisco?.(); recado(nome ? t('avisos.voltou', { nome }) : t('avisos.voltouSem')); });
M.ao.progresso((p) => ({ exemplo: telas.progressoExemplo, importar: telas.progressoImportar, baixar: progressoBaixar, lista: progressoLista, fila: progressoFila, modulo: telas.progressoModulo, traducao: progressoTraducao, tradutor: progressoTradutor, letra: progressoLetra, sincLetra: progressoSincLetra, letras: progressoLetras, fotos: progressoFotos, escuta: (p) => { progressoEscuta(p); progressoDoOuvinte(p); }, capaviva: progressoCapa })[p.tipo]?.(p));
M.ao.fone((f) => { E.fone = f; avisar('tocador'); if (E.tela === 'tocando') guardandoFoco(desenharMenu); });
M.ao.comando((c, v) => ({ alternar: P.alternar, proxima: () => P.proxima(), anterior: P.anterior, mudo: P.mudo, volume: () => P.volume(v), posicao: () => P.mover(v), mixer: () => ir('mixer'), tocando: () => ir('tocando'), conferir: async () => { try { X.volumeSaida(0.08); await X.ouvirExemplo(); let n = 0; for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 120)); n = Math.max(n, X.nivel()); } X.pararExemplo(); M.conferido(n); } catch { M.conferido(0); } } })[c]?.());
M.ao.monitores((l) => chegouMonitores(l));
M.ao.visivel((v) => { E.visivel = v; F.porVisivel(v); conferirCapas(); });
M.ao.perguntarSair(async (qual) => { if (!document.querySelector('dialog[open]') && await confirmar(t('sair.titulo'), t(qual === 'fila' ? 'sair.playlist' : 'sair.baixando'), t('sair.sim'), t('sair.nao'))) M.sair(true); });
M.ao.perguntarLugar((lado) => perguntarLugar(lado));
let ouvinteDesenhado = null;
M.ao.aparencia(async (c) => {
  const idioma = c.idioma !== E.config.idioma;
  Object.assign(E.config, c);
  aplicarTema();
  const outraCara = ouvinteDesenhado !== (ouvinteDesenhado = `${E.config.ouvinte}${E.config.cabelo}`);
  if (idioma) { await carregarIdioma(); desenhar(); } else if (E.tela === 'ajustes' || outraCara) desenhar(); else desenharBotoes();
});

/* ---------- teclado ---------- */
const digitando = (e) => e && (e.tagName === 'TEXTAREA' || e.tagName === 'INPUT' && e.type !== 'range' || e.isContentEditable);
const atalhos = { ArrowRight: () => P.proxima(), ArrowLeft: () => P.anterior(), ArrowUp: () => P.volume(P.T.volume + 0.05), ArrowDown: () => P.volume(P.T.volume - 0.05), m: () => M.janela('minimizar'), f: () => { if (E.tela !== 'buscar') ir('buscar'); document.querySelector('.busca input')?.focus(); } };
addEventListener('keydown', (e) => {
  if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'q') { e.preventDefault(); M.sair(); return; }
  if (e.key === 'F1') { e.preventDefault(); if (!document.querySelector('dialog[open]')) ir('ajuda'); return; }
  const ctrl = e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && !document.querySelector('dialog[open]') && atalhos[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  // Dentro de um campo, Ctrl + setas continua andando palavra por palavra.
  if (ctrl && !(digitando(document.activeElement) && e.key.startsWith('Arrow'))) { e.preventDefault(); ctrl(); return; }
  if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]')) return;
  const a = document.activeElement, menu = document.querySelector('.menu-flutuante');
  if (e.key === 'Escape') {
    if (menu) menu.fechar();
    // Esc sai do modo de escolher artistas ou álbuns.
    else if (!painelAberto && ['artistas', 'albuns', 'playlists'].includes(E.tela) && E.dados.sinc && cancelarModo()) e.preventDefault();
    else if (!painelAberto && E.dados.sel && limparSelecao()) e.preventDefault();
    // Em Baixar, Esc faz o mesmo que Cancelar, até com o cursor no campo do link.
    else if (E.tela === 'baixar' && !painelAberto && fecharTodos()) e.preventDefault();
    else if (E.tela === 'baixar' && !painelAberto && cancelarTudo()) e.preventDefault();
    else if (painelAberto) { const q = painelAberto; fecharPainel(); document.querySelector(`[data-painel=${q}]`)?.focus(); } else if ($('avisos').firstChild) $('avisos').replaceChildren();
    else if (digitando(a)) a.blur();
    else if (document.querySelector('[data-voltar]')) document.querySelector('[data-voltar]').click();
    else if (E.tela === 'tocando') ir(antesDaMusica);
    return;
  }
  if (digitando(a) && !(e.key === 'ArrowDown' && a.type !== 'text' && a.tagName !== 'TEXTAREA')) return;
  if (e.key === ' ') {
    // Espaço toca e pausa. Em um botão escolhido pelo teclado, aciona o botão.
    if (a?.matches('button:focus-visible')) return;
    e.preventDefault();
    if (!e.repeat) P.alternar();
    return;
  }
  const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (menu && passo) { e.preventDefault(); mexer([...menu.querySelectorAll('button:not([disabled])')], a, passo); return; }
  if (passo && a?.type === 'range') return;
  const car = document.querySelector('.carrossel');
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    if (a?.closest('#menu, .painel, .segmento, .fichas, .linha, .cores, .barra-player, .comandos, .grade-seis, .grade-listas, .grade-generos, #botoes, #avisos')) { e.preventDefault(); mexer(focaveis(a.closest('#menu, .painel, .segmento, .fichas, .linha, .cores, .barra-player, .comandos, .grade-seis, .grade-listas, .grade-generos, #botoes, #avisos')), a, passo); return; }
    e.preventDefault();
    if (car) car.passo(passo); else P.mover(P.posicao() + 5 * passo);
    return;
  }
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
    if (car?.classList.contains('em-pe') && (!a || a === document.body || car.contains(a))) { car.passo(passo); return; }
    const area = a?.closest('#menu, .painel') ?? $('tela');
    const l = area.id === 'tela' && area.querySelector('[data-linha]') ? [...area.querySelectorAll('[data-linha]')] : focaveis(area);
    if (area.id === 'tela' && l[0]?.closest('.grade-seis, .grade-listas, .grade-generos')) return emGrade(l, a, passo);
    mexer(l, l.includes(a) ? a : a?.closest('.faixa')?.querySelector('[data-linha]') ?? a, passo);
    return;
  }
  if (e.key === 'Enter' && car && (!a || a === document.body)) { e.preventDefault(); car.abrir(); }
});
const focaveis = (x) => [...x.querySelectorAll('button:not([disabled]):not([tabindex="-1"]), input:not([disabled])')].filter((y) => y.offsetParent);
function mexer(l, a, passo) {
  if (!l.length) return;
  const i = l.indexOf(a);
  const n = l[i < 0 ? (passo > 0 ? 0 : l.length - 1) : Math.max(0, Math.min(l.length - 1, i + passo))];
  n.focus({ focusVisible: true });
  n.scrollIntoView({ block: 'nearest' });
}
// Cima e baixo em grade: vai para o item mais próximo da linha vizinha.
function emGrade(l, a, passo) {
  if (!l.includes(a)) return mexer(l, null, 1);
  const r = a.getBoundingClientRect();
  const cand = l.map((x) => [x, x.getBoundingClientRect()]).filter(([, b]) => (passo > 0 ? b.top > r.top + 4 : b.top < r.top - 4));
  if (!cand.length) return;
  const dist = ([, b]) => Math.abs(b.top - r.top) * 10 + Math.abs(b.left - r.left);
  const [n] = cand.sort((x, y) => dist(x) - dist(y))[0];
  n.focus({ focusVisible: true });
  n.scrollIntoView({ block: 'nearest' });
}

let larg = estreita();
addEventListener('resize', () => { if (larg !== estreita()) { larg = estreita(); desenharMenu(); } });

/* ---------- começo ---------- */
const r = (await M.inicio()).ok;
Object.assign(E, { config: r.config, bib: r.biblioteca, distro: r.distro, fone: r.fone, versao: r.versao, personagens: r.personagens, instalado: r.instalado, mixer: r.mixer, hyprland: r.hyprland, barraDoSistema: r.barraDoSistema });
if (r.biblioteca && !r.biblioteca.demo) E.dados.bibliotecaMinha = r.biblioteca.id;
await Promise.all([carregarIdioma(), carregarCores()]);
aplicarTema();
ligarUnica();
nadaDeSoltar();
P.volume(r.config.volume, false);
P.restaurar(r.sessao);
desenhar();
document.body.classList.add('pronto');
if (!r.ensaio) {
  // Se o app começou só na bolinha, as perguntas esperam a janela aparecer.
  if ((!E.config.botoes || r.perguntar || E.config.introducao !== 'vista') && E.visivel === false) await new Promise((ok) => { const largar = M.ao.visivel((v) => { if (v) { largar(); ok(); } }); });
  if (!E.config.botoes) await perguntarBotoes();
  if (r.perguntar) await perguntarLugares(r.perguntar === 'monitor');
  if (E.config.introducao !== 'vista') await introducao();
  if (r.importar) telas.importar();
}
if (E.bib && !E.bib.disponivel) aviso('saiu', E.bib.nome ? t('avisos.saiu', { nome: E.bib.nome }) : t('avisos.saiuSem'), t('avisos.foraAgora'), t('avisos.verDiscos'), () => ir('discos'), { fica: true });
lerFila();
lerFotos();
if (!r.ensaio) contarNovidade();
M.ao.deFora(abrirDeFora);
abrirDeFora();
// Só para os testes visuais, fora do AppImage.
if (r.ensaio) Object.assign(window, { ensaio: { introducao, medusa: window.medusa, abrirAtualizacao, E, P, X, F, perguntarLugar, perguntarBotoes, perguntarLugares, ir, avisar, aviso, estadoBaixar, estadoLista, estadoLetra, chave, dados, t } });

// Hyprland: arrasta a janela solta pela faixa de cima. Dois cliques expandem.
if (E.hyprland) {
  document.body.classList.add('move-sozinha');
  let g = null, ultimo = null, quadro = 0;
  const pega = (e) => document.body.classList.contains('moldura-app') && !e.target.closest('button,label,input,textarea,dialog,a') && (e.clientY < 16 || e.target.closest('#faixa,#botoes,.cabeca'));
  const manda = (fase) => window.medusa.moverApp({ fase, ...ultimo });
  addEventListener('pointerdown', (e) => { if (e.button || !pega(e)) return; g = e.pointerId; ultimo = { x: e.screenX, y: e.screenY }; document.documentElement.setPointerCapture(g); manda('inicio'); });
  addEventListener('pointermove', (e) => { if (e.pointerId !== g) return; ultimo = { x: e.screenX, y: e.screenY }; quadro ||= requestAnimationFrame(() => { quadro = 0; if (g !== null) manda('meio'); }); });
  addEventListener('pointerup', (e) => { if (e.pointerId === g) { ultimo = { x: e.screenX, y: e.screenY }; g = null; manda('fim'); } });
  addEventListener('pointercancel', (e) => { if (e.pointerId === g) { g = null; manda('cancela'); } });
  addEventListener('dblclick', (e) => { if (pega(e)) window.medusa.janela('maximizar'); });
}
