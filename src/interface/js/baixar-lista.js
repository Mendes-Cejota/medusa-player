// Tela Baixar, quando o link é de uma playlist: escolher as músicas, organizar e acompanhar a fila.
import { segundosPara } from './estimativa.js';
import { porQue, tentar, quando } from './limite.js';
import { provador } from './provar.js';
import { botaoNuvem, escolherDaNuvem, textoNuvem } from './nuvem.js';
import { E, h, t, icone, tempo, tamanho, textoErro, chave, dados, avisar, artistaDe, ordemNome } from './nucleo.js';
import * as P from './tocador.js';
import { capa, capaDe, pilula, dialogo, confirmar, aviso, recado, pedir, ficha } from './pecas.js';
import { escolherGenero, nomeGenero, guardarNovo } from './escolher-genero.js';
import { doConjunto, chaveArtista, nomesDaMusica } from './artistas.js';
import { artistaDoNome } from './quem.js';
import { escolherDestino } from './escolher-destino.js';
import { escolherArtistas } from './tela-modificar.js';
import { juntarNomes, conheco } from './escolhas.js';
import { nomesDigitados } from './cantores.js';
import { semFoto, perguntaFotos, respostaNova, respondida, procurar as procurarFotos, caixaFotos } from './fotos-busca.js';

const A = window.medusa.lista, F = window.medusa.fila, SITES = { youtube: 'YouTube', soundcloud: 'SoundCloud', spotify: 'Spotify', apple: 'Apple Music' }, ALTA = 78, BAIXA = 57;
const x = (k, v) => t(`playlist.${k}`, v), nm = (k, v) => t(`nomes.${k}`, v);
let L = null; // a playlist que está sendo escolhida
const fila = { pausada: null, espera: null, youtube: null, resta: 0, faltam: 0, lotes: new Map(), lida: false };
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
function listaLonga(quem, total, linha, rotulo, ALTURA = BAIXA) {
  const miolo = h('div', { class: 'miolo', role: 'list', 'aria-label': rotulo }), area = h('div', { class: 'lista-musicas' }, miolo), vivas = new Map();
  // A área mostra só linhas inteiras: a altura é um múltiplo da linha, e a rolagem para em uma delas.
  const inteira = () => { const v = area.parentElement?.clientHeight ?? 0, a = Math.max(ALTURA, Math.floor((v - 1) / ALTURA) * ALTURA); if (v && area.offsetHeight !== a + 1) area.style.height = `${a + 1}px`; };
  const conferir = () => {
    inteira();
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
  area.addEventListener('scrollend', () => { const resto = area.scrollTop % ALTURA, fim = area.scrollHeight - area.clientHeight - area.scrollTop < 2; if (resto > 0.5 && ALTURA - resto > 0.5 && !fim) area.scrollTo({ top: Math.round(area.scrollTop / ALTURA) * ALTURA, behavior: 'smooth' }); });
  const moldura = h('div', { class: 'moldura-lista' }, area), olho = new ResizeObserver(() => { if (area.isConnected) conferir(); else olho.disconnect(); });
  olho.observe(moldura);
  queueMicrotask(() => { if (rolo.quem === quem && rolo.topo) { miolo.style.height = `${total() * ALTURA}px`; area.scrollTop = rolo.topo; } conferir(); });
  return { area: moldura, conferir, mudou: (quais) => { for (const i of quais ?? [...vivas.keys()]) if (vivas.has(i)) por(i); conferir(); } };
}
const cabecaDe = (titulo, texto, itens) => {
  const c = itens.filter((m) => !m.motivo && m.videoId).slice(0, 4);
  return h('div', { class: 'lista-cabeca' }, h('div', { class: `mosaico${c.length < 4 ? ' uma' : ''}`, 'aria-hidden': 'true' }, c.length < 4 ? miniatura(c[0]) : c.map((m) => miniatura(m))), h('div', {}, h('h2', { title: titulo }, titulo), h('p', { id: 'lista-texto' }, texto)));
};
const nomeDoSite = (c) => (c.so ? nm('musicaDe', { site: SITES[c.site] }) : c.album ? x('albumDe', { site: SITES[c.site] }) : c.mix ? x('mixDe') : x('playlistDe', { site: SITES[c.site] }));
const MODOS = ['auto', 'um', 'geral'];
const colunaModos = (modo, usar, extra) => [h('h3', {}, x('organizar')), h('div', { class: 'modos', role: 'group', 'aria-label': x('organizar') }, MODOS.map((k) => [h(usar ? 'button' : 'div', { ...(usar ? { type: 'button', onclick: () => usar(k), 'aria-pressed': String(modo === k), 'data-foco': `modo:${k}` } : {}), class: `modo${modo === k ? ' ligado' : ''}` }, h('b', {}, x(`modo.${k}`)), h('span', {}, x(`modoTexto.${k}`))), k === 'um' && modo === 'um' ? extra : null]))];
const botaoGenero = (nome, rotulo, foco, clique, classe = '') => h('button', { type: 'button', class: `genero-botao ${classe}`, 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': rotulo, 'data-foco': foco, onclick: (e) => clique(e.currentTarget) }, h('span', {}, nome), icone('baixo', 18, { traco: 2.4 }));
// Quem canta e quem participa, em uma linha só. O convidado não vira o artista.
const quemTexto = (m) => { const l = nomesDaMusica({ artista: m.artista, artistas: m.artistas, titulo: m.titulo ?? '' }); return l.length > 1 && m.artistas?.length ? t('artistas.com', { nome: l[0], outros: l.slice(1).join(', ') }) : m.artista; };
const nomes = (m) => h('span', { class: 'nomes' }, h('b', { title: m.titulo || null }, m.titulo || x(m.lendo ? 'lendoUma' : 'semNome')), h('small', { title: quemTexto(m) || null }, m.confira && !L?.doArtista?.[m.i] ? [h('span', { class: 'confira' }, t('sinc.confira')), ' '] : null, quemTexto(m) || ' '));

/* ---------- escolher ---------- */
export const temLista = () => Boolean(L);
export function largarLista() { if (!L) return; A.cancelar(); L = null; }
export const lerLista = (link) => abrirLista(link, () => A.ler(link));
async function abrirLista(link, pedirLista) {
  largarLista();
  for (const l of [...fila.lotes.values()]) if (l.estado === 'fim' && !l.conta.falhas) F.dispensar(l.id);
  const eu = L = { id: null, link, cabeca: null, itens: [], fora: new Set(), dentro: new Set(), modo: 'auto', generos: {}, um: null, criar: true, letras: true, lido: false, completa: false, prontos: false, espaco: null, chegou: [], nomes: /spotify|apple/i.test(link), leitura: null, busca: null, passo: 1, separar: { album: E.config.separar?.album === false ? null : 'cada', artista: E.config.separar?.artista === false ? null : 'cada' }, albunsNovos: [], artistasNovos: [], umAlbum: null, umArtista: null, doAlbum: {}, doArtista: {}, escolhidas: new Set(), foto: respostaNova() };
  desenhar();
  const r = await pedirLista();
  // A pessoa cancelou enquanto o link era aberto: a leitura que acabou de começar para também.
  if (L !== eu) { if (!L && r.ok) A.cancelar(); return null; }
  if (r.ok === null) { L = null; desenhar(); return null; }
  if (r.erro) { L = null; return r; }
  L.id = r.ok.id;
  L.mix = r.ok.lista.mix;
  L.nomes = Boolean(r.ok.lista.nomes);
  for (const p of L.chegou.splice(0)) receber(p);
  return null;
}
const pode = (m) => !m.motivo && m.baixavel;
// "Confira" e "Não achei" só entram se a pessoa marcar.
const duvida = (m) => ['confira', 'nao'].includes(m.certeza);
// Marcada: a pessoa decide. Sem decisão, vêm todas, menos as que ela já tem.
const marcada = (m) => pode(m) && (L.dentro.has(m.i) || (!m.tenho && !L.fora.has(m.i) && !duvida(m)));
const marcadas = () => L.itens.filter(marcada);
const generoDe = (m) => L.generos[m.i] ?? m.sugestao ?? null;
const rotuloGenero = (m) => { const g = generoDe(m); return g === null ? (L.prontos || (L.completa && !m.artista) ? nomeGenero('') : x('procurandoGenero')) : nomeGenero(g); };
const doMesmo = (m) => { const k = chave(m.artista); return k ? L.itens.filter((y) => pode(y) && chave(y.artista) === k && (!y.tenho || L.dentro.has(y.i))) : [m]; };
function marcar(m, sim) { L.fora.delete(m.i); L.dentro.delete(m.i); if (sim && (m.tenho || duvida(m))) L.dentro.add(m.i); else if (!sim && !m.tenho && !duvida(m)) L.fora.add(m.i); }

// De uma lista de nomes: o que foi achado no YouTube e a marca, que abre as opções.
const CERTEZA = { certeza: ['certeza', 'certo'], confira: ['confira', 'buscar'], nao: ['naoAchei', 'xis'], sua: ['sua', 'certo'] };
const achadoDe = (m) => (m.motivo ? '' : m.achado ? `YouTube: ${[m.achado.titulo, m.achado.canal].filter(Boolean).join(', ')}` : m.certeza ? nm('semPar') : m.tenho ? '' : nm(L.busca?.pausada ? 'parada' : 'procurando'));
const marcaDe = (m, i) => (m.motivo || m.tenho || !m.certeza ? null : h('button', { type: 'button', class: `certeza ${m.certeza}`, 'aria-haspopup': 'dialog', 'aria-label': `${nm(CERTEZA[m.certeza][0])}. ${nm('verOpcoes', { titulo: m.titulo })}`, title: nm('verOpcoes', { titulo: m.titulo }), 'data-foco': `certeza:${i}`, onclick: () => abrirOpcoes(m) }, icone(CERTEZA[m.certeza][1], 15, { traco: 2.4 }), h('span', {}, nm(CERTEZA[m.certeza][0]))));
async function abrirOpcoes(m) {
  const eu = L, r = await pedir(A.opcoes(eu.id, m.i));
  if (!r || L !== eu) return;
  const { ouvir, fim } = provador((o) => A.trecho(o.videoId));
  const aplicar = async (v) => {
    const n = await pedir(A.trocar(eu.id, m.i, v));
    if (!n || L !== eu) return Boolean(n);
    L.itens[m.i] = { ...L.itens[m.i], ...n };
    marcar(L.itens[m.i], true);
    peca?.mudou([m.i]); contas();
    return true;
  };
  const campo = h('input', { type: 'text', inputmode: 'url', class: 'campo', 'aria-label': nm('outroLink'), placeholder: nm('outroLink'), maxlength: 2000 });
  const escolhido = await dialogo(m.titulo, (fechar) => {
    const usar = h('button', { type: 'button', class: 'ficha', onclick: async () => { const link = campo.value.trim(); if (!link) return campo.focus(); usar.disabled = true; usar.textContent = nm('carregando'); if (await aplicar({ link })) fechar(null); else { usar.disabled = false; usar.textContent = nm('usarLink'); } } }, nm('usarLink'));
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); usar.click(); } });
    return h('div', { class: 'opcoes-nomes' }, h('p', {}, [m.artista, m.duracao ? tempo(m.duracao) : ''].filter(Boolean).join(', ')),
      r.opcoes.length ? h('div', { class: 'opcoes-lista', role: 'list' }, r.opcoes.map((o) => h('div', { class: `opcao-nome${o.videoId === r.atual ? ' atual' : ''}`, role: 'listitem' }, miniatura(o), h('span', { class: 'nomes' }, h('b', { title: o.titulo }, o.titulo), h('small', {}, [o.canal, o.duracao ? tempo(o.duracao) : ''].filter(Boolean).join(', '))), /^[\w-]{11}$/.test(o.videoId) ? h('button', { type: 'button', class: 'ficha', 'aria-label': `${nm('ouvir')}: ${o.titulo}`, onclick: (e) => ouvir(e.currentTarget, o) }, nm('ouvir')) : null, h('button', { type: 'button', class: 'ficha usar', 'aria-label': `${nm('usar')}: ${o.titulo}`, onclick: () => fechar(o.videoId) }, nm('usar'))))) : h('p', {}, nm('semOpcoes')),
      h('div', { class: 'com-botao' }, campo, usar));
  }, [{ texto: t('comum.fechar') }]);
  fim();
  if (escolhido) await aplicar({ videoId: escolhido });
  document.querySelector(`[data-foco="certeza:${m.i}"]`)?.focus({ preventScroll: true, focusVisible: false });
}
function linhaEscolher(i) {
  const m = L.itens[i], ok = pode(m), on = marcada(m), abre = L.modo === 'auto' && ok && (!m.tenho || on);
  const texto = !ok ? (L.nomes && !m.motivo ? (m.tenho ? x('jaEsta') : '') : x(`motivo.${m.motivo ?? 'removida'}`)) : m.lendo ? x('lendoUma') : m.tenho && !on ? x('jaEsta') : L.modo === 'um' ? (L.um === null ? '' : nomeGenero(L.um)) : L.modo === 'geral' ? nomeGenero('') : '';
  return h('div', { class: `linha-lista${L.nomes ? ' alta' : ''}${ok || (L.nomes && !m.motivo) ? '' : ' apagada'}` }, h('label', {}, h('input', { type: 'checkbox', checked: on, disabled: !ok, 'aria-label': x('baixarUma', { titulo: m.titulo || x('semNome') }), 'data-foco': `marca:${i}`, 'data-linha': '', onchange: (e) => { marcar(m, e.target.checked); peca?.mudou([i]); contas(); } }), miniatura(ok ? m : null), L.nomes ? h('span', { class: 'nomes' }, h('b', { title: m.titulo }, m.titulo), h('small', {}, m.artista || ' '), h('small', { class: 'achado-yt', title: achadoDe(m) || null }, achadoDe(m) || ' ')) : nomes(m)), L.nomes ? marcaDe(m, i) : null,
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
  const dois = L.passo === 2, e2 = L.escolhidas.size;
  por('lista-conta', !L.cabeca ? x('lendo') : dois ? (e2 ? y2('escolhidas', { n: e2 }) : t('comum.musicas', { n })) : x('marcadas', { n, total: L.itens.length }));
  por('lista-texto', L.cabeca ? textoCabeca() : '');
  por('lista-todas', x((dois ? e2 < n : L.itens.some((m) => pode(m) && !m.tenho && !marcada(m)) || !L.itens.some((m) => pode(m) && marcada(m))) ? 'marcarTodas' : 'desmarcarTodas'));
  const v = document.getElementById('varias');
  if (v) v.hidden = !e2;
  const b = document.getElementById('lista-baixar');
  // Dá para seguir ao passo 2 enquanto a procura anda. Baixar espera por ela, ou pela pausa.
  const segue = !dois && L.modo !== 'geral', espera = !segue && procurando();
  if (b) { b.textContent = !L.lido ? x('lendoCurto') : segue ? t('baixar.continuar') : espera ? nm('procurando') : x('baixar', { n }); b.disabled = !L.lido || espera || !n || !E.bib?.disponivel || L.indo; }
  por('lista-aviso', textoAviso(n));
}
// Procurando agora: para baixar antes do fim, a pessoa pausa.
const procurando = () => Boolean(L.nomes && L.busca && !L.busca.fim && !L.busca.pausada);
// Aproximado de propósito: a pausa entre as músicas muda a cada vez.
const duracaoDe = (s) => { const m = Math.max(1, Math.round(s / 60)), a = m > 20 ? Math.round(m / 5) * 5 : m; return a < 60 ? t('comum.min', { n: a }) : a % 60 ? x('horas', { h: Math.floor(a / 60), m: a % 60 }) : x('horasCheias', { h: a / 60 }); };
const textoCabeca = () => `${nomeDoSite(L.cabeca)}, ${t('comum.musicas', { n: L.lido ? L.itens.length : Math.max(L.cabeca.total ?? 0, L.itens.length) })}`;
function textoAviso(n) {
  if (L.erro) return textoErro(L.erro) + (L.itens.length ? ` ${x('parte')}` : '');
  if (!L.lido && L.nomes) return nm('reconheci');
  if (!L.lido) return x('lendoTexto', { n: L.itens.length });
  const l = [];
  if (L.itens.some((m) => m.lendo)) return x('lendoNomes', { n: L.itens.filter((m) => m.lendo).length });
  if (L.nomes && L.busca && !L.busca.fim) return L.busca.espera ? nm(`espera.${L.busca.espera}`) : nm(L.busca.pausada ? 'pausada' : 'buscando', { n: L.busca.feitas, total: L.busca.total });
  if (L.nomes && L.itens.some((m) => duvida(m) && !L.dentro.has(m.i))) l.push(nm('confiraTexto'));
  if (L.cabeca.mix) l.push(x('mixAviso'));
  else if (L.itens.some((m) => m.tenho)) l.push(x('jaTem'));
  if (n && L.espaco) l.push(x('espaco', { quanto: tamanho(bytes()) }));
  if (n > 1) l.push(x('demora', { quanto: duracaoDe(segundosPara(n)) }));
  return l.join(' ');
}
const pegaUm = () => { const g = {}; for (const m of L.itens) if (m.sugestao) g[m.sugestao] = (g[m.sugestao] ?? 0) + 1; return Object.entries(g).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
const abrirUm = (b) => escolherGenero(b, { titulo: x('modo.um'), atual: L.um, sugestao: pegaUm(), aoEscolher: (g) => { L.um = g; desenhar(); } });
/* ---------- passo 2: álbuns e artistas ---------- */
const y2 = (k, v) => t(`passo2.${k}`, v), principal = (m) => nomesDaMusica({ artista: m.artista, artistas: m.artistas, titulo: '' })[0] ?? '';
// O nome já usado na biblioteca vale: BITETTI e Bitetti são o mesmo.
const jaEscrito = (n) => artistaDoNome(n)?.nome ?? L.artistasNovos.find((a) => chaveArtista(a.nome) === chaveArtista(n))?.nome ?? n;
const donoDaLinha = (m) => L.doArtista[m.i] ?? (L.separar.artista === 'um' ? L.umArtista : null);
// Uma lista: a pessoa marcou um por um. Um nome só: é o principal, e os convidados do link continuam convidados.
const artistasDaLinha = (m) => { const n = donoDaLinha(m); return (Array.isArray(n) ? n : [n ?? principal(m)]).filter(Boolean).map(jaEscrito); };
const artistaDaLinha = (m) => artistasDaLinha(m).join(', ');
// "MC B e MC C", que veio junto do site, são dois.
const umPorUm = (m) => nomesDaMusica({ artista: m.artista, artistas: m.artistas, titulo: '' }).flatMap((n) => nomesDigitados(n, conheco));
const todosDaLinha = (m) => { const l = artistasDaLinha(m); return Array.isArray(donoDaLinha(m)) ? l : juntarNomes(l, umPorUm(m).slice(1)); };
// Um álbum é "a:id" (já existe), "n:nome" (novo), '' (sem álbum) ou nulo (o que veio do link).
const refDaLinha = (m) => L.doAlbum[m.i] ?? (L.separar.album === 'um' ? L.umAlbum : null);
const doRef = (ref) => (ref?.startsWith('a:') ? dados().albuns[ref.slice(2)] : L.albunsNovos.find((a) => a.ref === ref));
const albumDaLinha = (m) => { const ref = refDaLinha(m); return ref === null ? m.album || '' : ref === '' ? '' : doRef(ref)?.nome ?? ''; };
const refNovo = (nome) => `n:${chaveArtista(nome)}`;
const figura = (f, classe, vazia) => { if (!f) return vazia(); const u = URL.createObjectURL(new Blob([f], { type: 'image/jpeg' })); return h('img', { class: classe, src: u, alt: '', onload: () => URL.revokeObjectURL(u) }); };
function novoAlbum(nome, foto = null, mini = null) {
  const ref = refNovo(nome), ja = L.albunsNovos.find((a) => a.ref === ref);
  if (ja) { ja.foto ??= foto; return ref; }
  L.albunsNovos.push({ ref, nome, foto, mini });
  return ref;
}
const tituloLista = () => L.cabeca.titulo || x('semTitulo');
function itensDeAlbum() {
  const l = [], vistos = new Set(), sug = refNovo(tituloLista());
  const por = (e) => { if (!vistos.has(e.id)) { vistos.add(e.id); l.push(e); } };
  for (const a of L.albunsNovos) por({ id: a.ref, nome: a.nome, dica: y2('novo'), capa: () => figura(a.foto, 'mini', () => (a.mini ? miniatura(a.mini, 'mini') : capa(null, 'mini'))) });
  if (!L.cabeca.so) por({ id: sug, nome: tituloLista(), dica: y2('daPlaylist'), capa: () => miniatura(L.itens.find(pode), 'mini') });
  // Os que vieram do link também servem para as outras músicas.
  const meus = Object.values(dados().albuns).sort(ordemNome('nome'));
  for (const m of L.itens) if (m.album && pode(m) && !vistos.has(refNovo(m.album)) && !meus.some((a) => chaveArtista(a.nome) === chaveArtista(m.album))) por({ id: refNovo(m.album), nome: m.album, sub: principal(m), dica: y2('doLink'), capa: () => miniatura(m, 'mini') });
  for (const a of meus) por({ id: `a:${a.id}`, nome: a.nome, sub: artistaDe(a), capa: () => capa(capaDe(a), 'mini') });
  return l;
}
// A setinha de uma música marcada vale para todas as marcadas.
const alvosDe = (m) => (L.escolhidas.has(m.i) ? marcadas().filter((y) => L.escolhidas.has(y.i)) : [m]);
const tituloDe = (l) => (l.length === 1 ? l[0].titulo : t('comum.musicas', { n: l.length }));
function abrirAlbum(b, l) {
  const refs = new Set(l.map(refDaLinha)), por = (ref) => { for (const m of l) L.doAlbum[m.i] = ref; peca?.mudou(); contas(); };
  escolherDestino(b, { tipo: 'album', titulo: tituloDe(l), sem: true, itens: itensDeAlbum(), atual: refs.size > 1 ? undefined : [...refs][0] ?? (albumDaLinha(l[0]) ? refNovo(albumDaLinha(l[0])) : ''), aoEscolher: (ref) => por(garantir(ref)), aoCriar: (nome, foto) => por(criarAlbum(nome, foto)) });
}
// Criar um nome que já existe usa o que existe. Vários iguais, de artistas diferentes: fica um novo, e o artista decide.
function criarAlbum(nome, foto) { const ja = Object.values(dados().albuns).filter((a) => chaveArtista(a.nome) === chaveArtista(nome)); return ja.length === 1 ? `a:${ja[0].id}` : novoAlbum(nome, foto); }
function garantir(ref) {
  if (!ref.startsWith('n:') || doRef(ref)) return ref;
  if (ref === refNovo(tituloLista())) return novoAlbum(tituloLista(), null, L.itens.find(pode));
  const m = L.itens.find((y) => y.album && refNovo(y.album) === ref);
  return m ? novoAlbum(m.album, null, m) : ref;
}
// A foto que a pessoa deu a um artista novo vai junto com a primeira música dele.
const anotarFotos = (r) => { for (const n of r.nomes) if (!artistaDoNome(n)) { const ja = L.artistasNovos.find((a) => chaveArtista(a.nome) === chaveArtista(n)), foto = r.fotos.get(n) ?? null; if (ja) ja.foto = foto ?? ja.foto; else L.artistasNovos.push({ nome: n, foto }); } };
const sugeridos = (l) => [...new Map([...L.artistasNovos.map((a) => a.nome), ...l.flatMap(umPorUm)].map((n) => [chaveArtista(n), n])).values()].slice(0, 20);
/** Uma ou várias músicas de uma vez. soma: acrescentar aos que já estão, ou trocar. */
async function abrirArtistas(l, soma) {
  const eu = L, r = await escolherArtistas({ sub: tituloDe(l), nomes: l.length === 1 ? todosDaLinha(l[0]) : [], varias: l.length > 1, acrescentar: soma, talvez: sugeridos(l), comFoto: true });
  if (!r || L !== eu) return;
  anotarFotos(r);
  for (const m of l) L.doArtista[m.i] = r.acrescentar ? juntarNomes(todosDaLinha(m), r.nomes) : r.nomes;
  peca?.mudou(); contas(); refazerFoto();
}
const abrirUmAlbum = (b) => { const por = (ref) => { L.umAlbum = ref; L.doAlbum = {}; desenhar(); }; escolherDestino(b, { tipo: 'album', titulo: y2('umAlbum'), itens: itensDeAlbum(), atual: L.umAlbum, aoEscolher: (ref) => por(garantir(ref)), aoCriar: (n, f) => por(criarAlbum(n, f)) }); };
const abrirUmArtista = async () => { const eu = L, r = await escolherArtistas({ sub: y2('umArtista'), nomes: L.umArtista ?? [], talvez: sugeridos(marcadas()), comFoto: true }); if (!r || L !== eu) return; anotarFotos(r); L.umArtista = r.nomes; L.doArtista = {}; desenhar(); };
let noPasso2 = [];
function linhaPasso2(n) {
  const m = noPasso2[n], al = albumDaLinha(m), ar = artistaDaLinha(m), i = m.i;
  return h('div', { class: `linha-lista passo2${empilhar() ? ' dupla' : ''}` }, h('label', {}, h('input', { type: 'checkbox', checked: L.escolhidas.has(i), 'aria-label': y2('marcar', { titulo: m.titulo }), 'data-foco': `sel:${i}`, 'data-linha': '', onchange: (e) => { if (e.target.checked) L.escolhidas.add(i); else L.escolhidas.delete(i); contas(); } }), miniatura(m), nomes(m)),
    L.separar.album || L.separar.artista ? h('div', { class: `setas${empilhar() ? ' empilhadas' : ''}` }, L.separar.album ? botaoGenero(al || y2('semAlbum'), y2('trocarAlbumDe', { titulo: m.titulo, album: al || y2('semAlbum') }), `album:${i}`, (b) => abrirAlbum(b, alvosDe(m)), al ? '' : 'sem') : null,
    L.separar.artista ? botaoGenero(ar || y2('semArtista'), y2('trocarArtistaDe', { titulo: m.titulo, artista: ar || y2('semArtista') }), `artista:${i}`, () => abrirArtistas(alvosDe(m), false), ar ? '' : 'sem') : null) : null,
    h('span', { class: 'dura' }, m.duracao ? tempo(m.duracao) : ''));
}
const quemSemFoto = () => { if (!L.separar.artista) return []; const l = []; for (const m of marcadas()) for (const n of artistasDaLinha(m)) l.push({ nome: n, musicas: [{ titulo: m.titulo, album: m.album, videoId: m.videoId }] }); return semFoto(l).filter((a) => !L.artistasNovos.some((n) => n.foto && chaveArtista(n.nome) === a.k)); };
const pergunta = () => h('div', { id: 'pergunta-foto' }, perguntaFotos({ quem: quemSemFoto, resp: L.foto, aoMudar: refazerFoto }));
function refazerFoto() { const e = document.getElementById('pergunta-foto'); if (!e || !L) return; const f = e.contains(document.activeElement) ? document.activeElement.dataset.foco : null; e.replaceWith(pergunta()); if (f) document.querySelector(`#pergunta-foto [data-foco="${CSS.escape(f)}"]`)?.focus({ focusVisible: false }); }
// São duas chaves independentes. A última escolha vale para a próxima playlist.
async function lembrarSeparar() { const v = { album: Boolean(L.separar.album), artista: Boolean(L.separar.artista) }; E.config.separar = v; await pedir(window.medusa.config({ separar: v })); }
// Sem espaço para as duas setinhas ao lado do nome, elas ficam uma embaixo da outra.
const ESTREITA = matchMedia('(max-width:1300px)'), DUPLA = 104;
const empilhar = () => ESTREITA.matches && Boolean(L.separar.album && L.separar.artista);
ESTREITA.addEventListener('change', () => { if (L?.passo === 2 && naTela()) desenhar(); });
// Quase todas são da mesma pessoa: oferece o nome dela nas que vieram com outro. Só muda se a pessoa disser que sim.
function sugestaoDoConjunto() {
  if (L.separar.artista !== 'cada' || L.semConjunto) return null;
  const c = doConjunto(marcadas().map((m) => ({ i: m.i, artista: artistasDaLinha(m)[0] ?? '' }))), l = c?.i.filter((i) => L.doArtista[i] === undefined);
  if (!l?.length) return null;
  return h('div', { class: 'aviso-sinc conjunto', role: 'status' }, h('p', {}, t('sinc.conjunto', { nome: c.nome, n: l.length })), h('div', { class: 'linha' }, h('button', { type: 'button', class: 'ficha', 'data-foco': 'conj:sim', onclick: () => { for (const i of l) L.doArtista[i] = c.nome; desenhar(); } }, t('sinc.conjuntoSim', { nome: c.nome })), h('button', { type: 'button', class: 'simples', 'data-foco': 'conj:nao', onclick: () => { L.semConjunto = true; desenhar(); } }, t('sinc.conjuntoNao'))));
}
function colunaSeparar() {
  const chaveDe = (k, rotulo) => h('button', { type: 'button', class: 'chave-separar', role: 'switch', 'aria-checked': String(Boolean(L.separar[k])), 'data-foco': `sep:${k}`, onclick: () => { L.separar[k] = L.separar[k] ? null : 'cada'; lembrarSeparar(); desenhar(); } }, h('b', {}, y2(rotulo)), h('i', { class: 'trilho', 'aria-hidden': 'true' }));
  const modos = (k, um, valor, abrir) => (L.separar[k] ? h('div', { class: 'modos', role: 'group' }, [['cada', `${k}Cada`], ['um', um]].map(([v, r]) => [h('button', { type: 'button', class: `modo baixo${L.separar[k] === v ? ' ligado' : ''}`, 'aria-pressed': String(L.separar[k] === v), 'data-foco': `sep:${k}:${v}`, onclick: () => {
    L.separar[k] = v;
    // O álbum novo já vem com o nome e a capa da playlist. Dá para trocar.
    if (v === 'um' && k === 'album') { L.umAlbum ??= garantir(refNovo(tituloLista())); L.doAlbum = {}; }
    if (v === 'um' && k === 'artista') L.doArtista = {};
    desenhar();
    if (v === 'um' && k === 'artista' && L.umArtista === null) abrir(document.querySelector('[data-foco="um:artista"]'));
  } }, h('b', {}, y2(r))), v === 'um' && L.separar[k] === 'um' ? botaoGenero(valor() ?? y2(k === 'album' ? 'escolherAlbum' : 'escolherArtista'), y2(k === 'album' ? 'escolherAlbum' : 'escolherArtista'), `um:${k}`, abrir, 'largo') : null]), k === 'album' && L.separar[k] === 'cada' ? h('p', { class: 'modo-nota' }, y2(`${k}CadaTexto`)) : null) : null);
  return [h('h3', {}, y2('como')), chaveDe('album', 'porAlbum'), modos('album', 'umAlbum', () => doRef(L.umAlbum)?.nome, abrirUmAlbum), chaveDe('artista', 'porArtista'), modos('artista', 'umArtista', () => L.umArtista?.join(', '), abrirUmArtista), !L.separar.album && !L.separar.artista ? h('p', { class: 'sem-separar' }, y2('nenhum')) : null, sugestaoDoConjunto(), pergunta()];
}
const irAoPasso = (n) => { if (!L || L.indo) return; if (n === 2) { if (!marcadas().length || !L.lido || L.modo === 'geral') return; if (L.modo === 'um' && L.um === null) { abrirUm(document.querySelector('[data-foco="um"]')); return; } } L.passo = n; desenhar(); };
const passos = () => h('ol', { class: 'passos', 'aria-label': y2('passos') }, [['generos', 1], ['titulo', 2]].map(([k, n]) => h('li', {}, h('button', { type: 'button', 'aria-current': L.passo === n ? 'step' : null, disabled: n === 2 && L.modo === 'geral', 'data-foco': `passo:${n}`, onclick: () => irAoPasso(n) }, h('i', {}, n), h('span', {}, y2(k))))));
function telaPasso2() {
  noPasso2 = marcadas();
  for (const i of L.escolhidas) if (!noPasso2.some((m) => m.i === i)) L.escolhidas.delete(i);
  peca = listaLonga(`p${L.id}`, () => noPasso2.length, linhaPasso2, x('musicas'), empilhar() ? DUPLA : BAIXA);
  const refazer = peca.mudou;
  // Durante a procura no YouTube, a lista das marcadas ainda pode mudar.
  peca.mudou = () => { if (L) noPasso2 = marcadas(); refazer(); };
  queueMicrotask(contas);
  const varias = h('div', { class: 'varias', id: 'varias' }, L.separar.album ? h('button', { type: 'button', class: 'ficha', 'data-foco': 'varias:album', onclick: (e) => abrirAlbum(e.currentTarget, noPasso2.filter((m) => L.escolhidas.has(m.i))) }, y2('trocarAlbum')) : null, L.separar.artista ? h('button', { type: 'button', class: 'ficha', 'data-foco': 'varias:mais', onclick: () => abrirArtistas(noPasso2.filter((m) => L.escolhidas.has(m.i)), true) }, t('escolhas.acrescentar')) : null, L.separar.artista ? h('button', { type: 'button', class: 'ficha', 'data-foco': 'varias:artista', onclick: () => abrirArtistas(noPasso2.filter((m) => L.escolhidas.has(m.i)), false) }, t('escolhas.trocar')) : null);
  return h('section', { class: 'caixa lista-caixa no-passo2', 'aria-label': y2('titulo') }, h('div', { class: 'lista-lado' }, cabecaDe(tituloLista(), textoCabeca(), L.itens), colunaSeparar()),
    h('div', { class: 'lista-dir' }, h('div', { class: 'lista-topo' }, h('h3', { id: 'lista-conta', role: 'status' }), varias, h('button', { type: 'button', id: 'lista-todas', 'data-foco': 'todas', onclick: () => { const todas = L.escolhidas.size < noPasso2.length; L.escolhidas = new Set(todas ? noPasso2.map((m) => m.i) : []); peca.mudou(); contas(); } })), peca.area,
      h('div', { class: 'lista-pe' }, h('span', { id: 'lista-aviso', role: 'status' }), h('div', {}, h('button', { type: 'button', class: 'simples', 'data-foco': 'lista:sair', onclick: sair }, t('comum.cancelar')), pilula(t('baixar.voltar'), () => irAoPasso(1), { foco: 'lista:voltar' }), h('button', { type: 'button', class: 'pilula cheia', id: 'lista-baixar', 'data-foco': 'lista:baixar', onclick: comecar })))));
}
const sair = () => avisar('baixar-limpar');
/** O que o processo principal precisa saber do passo 2. Nada disto existe na biblioteca antes de a primeira música chegar. */
function respostaPasso2() {
  if (L.modo === 'geral') return null;
  const albuns = {}, doAlbum = {}, donos = {}, fotos = {};
  for (const m of marcadas()) {
    const ref = L.separar.album ? refDaLinha(m) : null;
    if (ref !== null) { doAlbum[m.i] = ref; const a = ref && doRef(ref); if (a) albuns[ref] ??= ref.startsWith('a:') ? { id: a.id } : { nome: a.nome, ...(a.foto ? { foto: a.foto } : {}) }; }
    const n = L.separar.artista && donoDaLinha(m);
    if (n) donos[m.i] = n;
  }
  const usados = new Set(Object.values(donos).flat().map(chaveArtista));
  for (const a of L.artistasNovos) if (a.foto && usados.has(chaveArtista(a.nome))) fotos[a.nome] = a.foto;
  for (const [n, f] of L.foto.fotos) fotos[n] = f;
  return { album: L.separar.album, albuns, doAlbum, artistas: donos, fotos };
}
function telaEscolher() {
  if (L.passo === 2 && L.modo !== 'geral' && L.cabeca && L.lido && marcadas().length) return telaPasso2();
  L.passo = 1;
  const usar = (k) => { L.modo = k; desenhar(); }, extra = botaoGenero(L.um === null ? x('escolherGenero') : nomeGenero(L.um), x('escolherGenero'), 'um', abrirUm, 'largo');
  const caixinha = (k, rot, foco) => h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: L[k], 'data-foco': foco, onchange: (e) => { L[k] = e.target.checked; } }), h('span', {}, x(rot)));
  peca = listaLonga(`l${L.id}`, () => L?.itens.length ?? 0, linhaEscolher, x('musicas'), L.nomes ? ALTA : BAIXA);
  queueMicrotask(contas);
  const lt = L.leitura, falta = lt && (lt.total === null || lt.lidas < lt.total) ? h('div', { class: 'lista-falta', role: 'status' }, h('span', {}, lt.total === null ? nm('leuSem', { n: lt.lidas }) : nm('leu', { n: lt.lidas, total: lt.total }))) : null, pausa = L.nomes && L.busca && !L.busca.fim ? pilula(x(L.busca.pausada ? 'continuar' : 'pausar'), async () => { const eu = L, v = await pedir(A.pausar(eu.id, !eu.busca.pausada)); if (v && L === eu) { L.busca = v; desenhar(); } }, { foco: 'lista:pausa' }) : null;
  return h('section', { class: 'caixa lista-caixa', 'aria-label': x('encontrada') }, h('div', { class: 'lista-lado' }, L.cabeca ? cabecaDe(L.cabeca.titulo || x('semTitulo'), textoCabeca(), L.itens) : cabecaDe(x('lendo'), '', []), colunaModos(L.modo, usar, extra), h('div', { class: 'estica' }), caixinha('criar', 'criar', 'lista:criar'), caixinha('letras', 'letras', 'lista:letras')),
    h('div', { class: 'lista-dir' }, h('div', { class: 'lista-topo' }, h('h3', { id: 'lista-conta', role: 'status' }), h('button', { type: 'button', id: 'lista-todas', 'data-foco': 'todas', onclick: () => { const falta = L.itens.some((m) => pode(m) && !m.tenho && !marcada(m)); for (const m of L.itens) if (pode(m) && !m.tenho) marcar(m, falta); else L.dentro.delete(m.i); peca.mudou(); contas(); } })), falta, peca.area,
      h('div', { class: 'lista-pe' }, h('span', { id: 'lista-aviso', role: L.erro ? 'alert' : 'status' }), h('div', {}, h('button', { type: 'button', class: 'simples', 'data-foco': 'lista:sair', onclick: sair }, t('comum.cancelar')), pausa, h('button', { type: 'button', class: 'pilula cheia', id: 'lista-baixar', 'data-foco': 'lista:baixar', onclick: () => (L.modo === 'geral' ? comecar() : irAoPasso(2)) })))));
}
async function comecar() {
  const l = L;
  if (l.modo === 'um' && l.um === null) { const b = document.querySelector('[data-foco="um"]'); b.scrollIntoView({ block: 'nearest' }); return abrirUm(b); }
  if (l.passo === 2 && l.separar.artista === 'um' && l.umArtista === null) return abrirUmArtista(document.querySelector('[data-foco="um:artista"]'));
  const foto = l.modo === 'geral' ? 'pular' : respondida(l.foto), semFotos = foto === 'sim' ? quemSemFoto() : [];
  const r = { marcadas: marcadas().map((m) => m.i), modo: l.modo, genero: l.um ?? '', generos: l.modo === 'auto' ? l.generos : {}, letras: l.letras, playlist: l.criar ? { nome: l.cabeca.titulo } : null, separar: respostaPasso2() };
  l.indo = true;
  try {
    for (;;) {
      contas();
      const v = await pedir(A.comecar(l.id, r));
      // Cancelou neste instante: o que chegou a entrar na fila sai dela.
      if (L !== l) { if (v?.lote) await pedir(F.cancelar(v.lote, true)); return; }
      if (!v) return;
      if (v.falta) {
        if (!(await confirmar(x('naoCabe'), x('naoCabeTexto', { precisa: tamanho(v.precisa), livre: tamanho(v.livre) }), x('mesmoAssim'), t('baixar.voltar')))) return;
        r.mesmoAssim = true;
      } else if (v.existe) {
        const se = await qualDas(x('jaExiste'), x('jaExisteTexto', { nome: v.existe.nome, n: v.existe.total }), [['juntar', x('juntar')], ['outra', x('criarOutra')]]);
        if (!se) return;
        r.playlist.se = se;
      } else { for (const g of Object.values(l.generos)) guardarNovo(g); vendo = v.lote; L = null; desenhar(); if (semFotos.length) procurarFotos(semFotos); return; }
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
  if (p.cabeca) { L.cabeca = p.cabeca; if (p.cabeca.so) L.criar = false; }
  if (p.leitura) L.leitura = p.leitura;
  const b0 = L.busca;
  if (p.busca) L.busca = b0?.fim ? b0 : p.busca;
  for (const m of p.itens ?? []) L.itens[m.i] = m;
  for (const m of p.mudou ?? []) { L.itens[m.i] = { ...L.itens[m.i], ...m }; if (!m.lendo) delete L.itens[m.i].lendo; mexidas.push(m.i); }
  // O que a pessoa escolheu fica em L.generos, e a sugestão nunca passa por cima.
  for (const g of p.generos ?? []) if (L.itens[g.i]) { L.itens[g.i].sugestao = g.genero; mexidas.push(g.i); }
  const acabouDeLer = p.lido && !L.lido;
  if (p.lido) L.lido = true;
  if (p.completa) L.completa = true;
  if (p.generosProntos) L.prontos = true;
  if (p.erro) {
    if (!p.lido) { L = null; avisar('lista-falhou', textoErro(p), p); return desenhar(); }
    L.erro = p;
  }
  if (!naTela()) return;
  if (L.passo === 2 && !p.busca) { peca?.mudou(); contas(); return; }
  if ((!antes && L.cabeca) || (acabouDeLer && L.cabeca)) return desenhar();
  // Pausou, voltou ou acabou de procurar: os botões mudam.
  if (p.busca && (!b0 || Boolean(b0.fim) !== Boolean(L.busca.fim) || b0.pausada !== L.busca.pausada)) return desenhar();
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
  Object.assign(fila, { pausada: r.ok.pausada, espera: r.ok.espera, youtube: r.ok.youtube, resta: r.ok.resta, faltam: r.ok.faltam, lida: true });
  fila.lotes = new Map(r.ok.lotes.map((l) => [l.id, arrumar(l)]));
  // Ficaram prontas sem a tela ver.
  for (const l of emOrdem()) if (l.uma && l.estado === 'fim' && !l.conta.falhas) umaPronta(l);
  contarNoMenu();
  desenhar();
}
function contarNoMenu() {
  const e = document.querySelector('[data-foco="i:baixar"]');
  if (e) e.dispatchEvent(new CustomEvent('conta', { detail: fila.faltam }));
}
const comoEsta = () => `${[...fila.lotes.values()].map((l) => `${l.procuraveis}.${l.duvidas}`)}|${fila.pausada}|${fila.espera?.motivo}|${fila.youtube?.ate}|${fila.youtube?.outras}`;
export const verNaFila = (id) => { vendo = id; lerFila(); };
export function progressoFila(p) {
  if (p.tudo) { lerFila(); return; }
  const eraPausa = comoEsta();
  Object.assign(fila, { pausada: p.pausada, espera: p.espera, youtube: p.youtube, resta: p.resta, faltam: p.faltam });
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
  if (nova || eraPausa !== comoEsta()) return desenhar();
  if (p.lote && p.lote.id === atual()?.id) { peca?.mudou(mexidas); numeros(); }
}
const resumo = (c) => [x('baixaram', { n: c.prontas }), c.tenho ? x('jaTinha', { n: c.tenho }) : '', c.falhas ? x('falharam', { n: c.falhas }) : '', c.fora ? nm('fora', { n: c.fora }) : ''].filter(Boolean).join(' ');
// A música que esperou o YouTube liberar. Com várias, o aviso sai uma vez só, na última. Ele fica até a pessoa ver ou começar outra busca.
let liberadas = [], daNuvem = false, tirarAviso = () => {};
export const largarAviso = () => tirarAviso();
function umaPronta(l) {
  const id = l.itens_[0].musica;
  if (id && !liberadas.includes(id)) liberadas.push(id);
  // Veio do SoundCloud: o YouTube não liberou nada.
  if (l.itens_[0].sc === 'baixa') daNuvem = true;
  F.dispensar(l.id);
  if (emOrdem().some((y) => y.uma && y !== l && y.estado === 'andando')) return;
  const ids = liberadas, daqui = daNuvem;
  liberadas = []; daNuvem = false;
  tirarAviso = aviso('salva', t(daqui ? 'nuvem.pronta' : 'limite.liberou', { n: ids.length }), ids.length === 1 ? l.itens_[0].titulo : '', t('avisos.tocarAgora'), () => P.tocarLista(ids.filter((i) => dados().musicas[i]), 0), { fica: true });
}
function terminou(l) {
  if (!l) return;
  if (l.uma && !l.conta.falhas) return umaPronta(l);
  // Quem está olhando para a lista já vê o resumo nela.
  if (naTela() && !L && E.visivel !== false && atual()?.id === l.id) return undefined;
  const pl = l.criar && Object.values(dados().playlists).find((p) => chave(p.nome) === chave(l.titulo));
  if (l.conta.falhas || !pl) return aviso('salva', x('fim', { nome: l.titulo }), resumo(l.conta), x('ver'), () => { vendo = l.id; avisar('ir', 'baixar'); }, { fica: true });
  aviso('salva', x('fim', { nome: l.titulo }), resumo(l.conta), t('avisos.tocarAgora'), () => { const m = Object.values(dados().playlists).find((p) => p.id === pl.id)?.musicas; if (m?.length) P.tocarLista(m, 0); }, { fica: true });
}

function situacao(m) {
  if (m.estado === 'pronta') return x('pronta');
  if (m.estado === 'tenho') return x('jaTenho');
  if (m.estado === 'falhou' || m.estado === 'fora') return x(`motivo.${m.motivo ?? 'erro'}`);
  if (m.estado === 'baixando') return `${Math.floor(m.parte * 100)}%`;
  return m.sc && m.sc !== 'duvida' ? t(`nuvem.linha.${m.sc}`) : x('naFila');
}
function linhaFila(n) {
  const l = atual(), m = l.itens_[n], troca = l.modo === 'auto' && m.estado === 'fila' && l.estado === 'andando';
  const nome = m.genero === null && !m.de ? x('procurandoGenero') : nomeGenero(m.genero);
  return h('div', { class: 'linha-lista' }, h('span', { class: 'rotulo' }, miniatura(m), nomes(m)), troca ? botaoGenero(nome, x('trocarGenero', { titulo: m.titulo, genero: nome }), `fgenero:${m.i}`, (b) => {
    const k = chave(m.artista), outras = k ? l.itens_.filter((y) => y.estado === 'fila' && chave(y.artista) === k) : [m];
    escolherGenero(b, { titulo: m.titulo, atual: m.genero, sugestao: m.sugestao, outras: outras.length > 1 ? { n: outras.length, artista: m.artista } : null, aoEscolher: (g, todas) => pedir(F.genero(l.id, (todas ? outras : [m]).map((y) => y.i), g)) });
  }, 'discreto') : null, m.estado === 'fila' && m.sc === 'duvida' ? h('button', { type: 'button', class: 'ficha escolher-sc', 'aria-haspopup': 'dialog', 'aria-label': `${t('nuvem.escolher')}: ${m.titulo}`, 'data-foco': `sc:${m.i}`, onclick: () => escolherDaNuvem(l.id, m) }, t('nuvem.escolher')) : null, h('span', { class: `situacao estado${['pronta', 'baixando'].includes(m.estado) ? ' forte' : ['falhou', 'fora'].includes(m.estado) ? ' ruim' : ''}`, 'data-anda': `${l.id}:${m.i}` }, situacao(m)), h('span', { class: 'dura' }, m.duracao ? tempo(m.duracao) : ''));
}
function textosDaFila(l) {
  const c = l.conta, total = c.total - c.tenho - (c.fora ?? 0), v = { n: c.prontas, total };
  const parado = fila.espera?.motivo;
  const antes = emOrdem().find((y) => y.estado === 'andando'), espera = antes && antes !== l && !l.conta.prontas && !l.itens_.some((m) => m.estado === 'baixando');
  const titulo = l.estado === 'fim' ? x(c.falhas || c.fora ? 'terminouCom' : 'terminou') : fila.pausada ? x('pausado', v) : espera ? x('suaVez') : x('baixando', v);
  const texto = l.estado === 'fim' ? resumo(c) : ['disco-cheio', 'sem-permissao'].includes(fila.pausada) ? x(`parou.${fila.pausada}`) : fila.pausada ? x('pausadoTexto') : parado ? x(`espera.${parado}`) : fila.youtube ? [t(fila.youtube.outras ? 'limite.sohYoutube' : 'limite.lista'), ' ', ...quando(fila.youtube), l.duvidas ? h('span', { class: 'sc-duvidas' }, ` ${t('nuvem.duvidas', { n: l.duvidas })}`) : null].filter(Boolean) : fila.resta > 60 ? x('faltaTempo', { quanto: duracaoDe(fila.resta) }) : x('podeUsar');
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
  // Com o YouTube limitando, o texto tem horários e só muda junto com a tela.
  if (typeof s.texto === 'string' && b.textContent !== s.texto) b.textContent = s.texto;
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
const fichasDosLotes = (todos, l) => h('div', { class: 'fichas lotes' }, todos.map((y) => ficha(y.titulo, y.id === l.id, () => { vendo = y.id; desenhar(); }, `lote:${y.id}`)));
// Uma música só: nada de lista. O que aconteceu, quando tenta de novo e o que dá para fazer.
function telaUma(l, todos) {
  const m = l.itens_[0], y = fila.youtube, fim = l.estado === 'fim', anda = m.estado === 'baixando';
  const texto = fim ? x(`motivo.${m.motivo ?? 'erro'}`) : fila.pausada ? x('pausadoTexto') : y ? t('limite.guardei') : fila.espera ? x(`espera.${fila.espera.motivo}`) : m.sc === 'baixa' ? t('nuvem.baixando') : anda ? t('limite.testando') : x('suaVez');
  return h('section', { class: 'caixa espera-uma', 'aria-label': x('naFila') }, todos, h('div', { class: 'espera-corpo' }, miniatura(m, 'grande'), h('div', { class: 'espera-dados' }, h('h3', { title: l.titulo }, m.titulo || l.titulo), m.artista ? h('small', {}, m.artista) : null,
    h('p', { role: 'status' }, texto), y && !fim && !fila.pausada ? h('p', {}, quando(y)) : null, y && !fim && !fila.pausada && textoNuvem(m) ? h('p', { class: 'forte', role: 'status' }, textoNuvem(m)) : null, l.soLink && !m.titulo && !fim && !anda ? h('p', { class: 'leve' }, t('limite.soLink')) : null, anda ? h('p', { 'data-anda': `${l.id}:${m.i}`, class: 'forte' }, situacao(m)) : null,
    h('div', { class: 'linha' }, fim ? [pilula(x('denovo'), () => pedir(F.denovo(l.id)), { foco: 'fila:denovo' }), pilula(x('concluir'), () => pedir(F.dispensar(l.id)), { cheia: true, foco: 'fila:concluir' })]
      : [fila.pausada ? pilula(x('continuar'), () => pedir(F.continuar()), { cheia: true, foco: 'fila:pausa' }) : y ? [botaoNuvem(l, m), tentar(y)] : null, h('button', { type: 'button', class: 'simples', 'data-foco': 'fila:cancelar', onclick: () => pedir(F.cancelar(l.id, false)) }, t('comum.cancelar')), y ? porQue() : null]))));
}
export function telaFila() {
  const l = atual();
  if (l.uma) { peca = null; const todos = emOrdem(); return telaUma(l, todos.length > 1 ? fichasDosLotes(todos, l) : null); }
  const s = textosDaFila(l), todos = emOrdem(), acao = fila.pausada ? ['continuar', () => pedir(F.continuar())] : ['pausar', () => pedir(F.pausar())];
  peca = listaLonga(l.id, () => fila.lotes.get(l.id)?.itens_.length ?? 0, linhaFila, x('musicas'));
  const opcoes = [l.criar && 'criar', l.letras && 'letras'].filter(Boolean);
  return h('section', { class: 'caixa lista-caixa', 'aria-label': x('naFila') }, h('div', { class: 'lista-lado' }, cabecaDe(l.titulo, `${nomeDoSite(l)}, ${t('comum.musicas', { n: l.conta.total })}`, l.itens_), caixaFotos() ?? colunaModos(l.modo, null, h('span', { class: 'um-genero' }, nomeGenero(l.genero))), h('div', { class: 'estica' }), opcoes.map((k) => h('p', { class: 'marcado' }, icone('certo', 18, { traco: 2.4 }), x(k)))),
    h('div', { class: 'lista-dir' }, todos.length > 1 ? fichasDosLotes(todos, l) : null, h('div', { class: 'lista-topo' }, h('h3', { id: 'fila-titulo', role: 'status' }, s.titulo)), peca.area,
      h('div', { class: 'fila-pe' }, h('div', { id: 'fila-barra', class: 'fila-barra', role: 'progressbar', 'aria-label': s.titulo, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(s.parte), estilo: { '--p': `${s.parte}%` } }), h('div', { class: fila.youtube && !fila.pausada && l.estado !== 'fim' ? 'lista-pe limitada' : 'lista-pe' }, h('span', { id: 'fila-texto', role: 'status' }, s.texto),
        h('div', {}, l.estado === 'fim' ? [l.conta.falhas ? pilula(x('denovo'), () => pedir(F.denovo(l.id)), { foco: 'fila:denovo' }) : null, pilula(x('concluir'), () => pedir(F.dispensar(l.id)), { cheia: true, foco: 'fila:concluir' })]
          : [fila.youtube && !fila.pausada ? porQue() : null, fila.youtube && !fila.pausada ? tentar(fila.youtube) : null, fila.youtube && !fila.pausada ? botaoNuvem(l) : null, h('button', { type: 'button', class: 'simples', 'data-foco': 'fila:cancelar', onclick: () => cancelar(l) }, t('comum.cancelar')), pilula(x(acao[0]), acao[1], { foco: 'fila:pausa', cheia: Boolean(fila.pausada) })])))));
}
export const telaLista = () => (L ? (() => { const e = telaEscolher(); return L.cabeca && L.lido ? [passos(), e] : e; })() : temFila() ? telaFila() : null);
/** A biblioteca mudou. Com a lista na tela, não precisa redesenhar tudo: os números chegam pela fila. */
export const seguraDesenho = () => Boolean(document.querySelector('.lista-caixa'));
export const estadoLista = { ver: () => ({ L, fila, vendo }), receber, marcar: (i, v) => { marcar(L.itens[i], v); peca.mudou([i]); contas(); }, E };
