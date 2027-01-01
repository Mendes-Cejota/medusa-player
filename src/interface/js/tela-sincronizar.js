// Sincronizar: marcar no carrossel os que são de um só, confirmar em quem fica e desfazer. Também: músicas repetidas e quem canta uma música.
import { E, h, t, icone, tempo, dados, musica, avisar, textoErro } from './nucleo.js';
import * as P from './tocador.js';
import { capa, capaDe, pilula, botao, pedir, recado, dialogo } from './pecas.js';
import { chaveArtista, limparArtista, nomesParecidos, mesmosArtistas, musicasRepetidas } from './artistas.js';
import { artistas, artistaDaChave, artistaDoNome, nomesTodos } from './quem.js';
import { fotoDe } from './foto-artista.js';
import { avisoDesfazer, esconderAvisoFila } from './acoes-album.js';

const L = E.dados, A = window.medusa.artistas, x = (k, v) => t(`sinc.${k}`, v);

/* ---------- o modo de escolha ---------- */
/** O modo ligado nesta tela, sem quem já não existe. */
export function modo(tipo) {
  const s = L.sinc;
  if (s?.tipo !== tipo) return null;
  const existe = tipo === 'artistas' ? (k) => artistas().por.has(k) : (id) => dados()[tipo][id];
  for (const id of s.marcados) if (!existe(id)) s.marcados.delete(id);
  return s;
}
export function comecar(tipo, marcados = []) {
  esconderAvisoFila();
  L.sinc = { tipo, marcados: new Set(marcados) };
  avisar('desenhar');
}
export function cancelarModo() {
  if (!L.sinc) return false;
  L.sinc = null;
  avisar('desenhar');
  document.querySelector('[data-foco="sinc"]')?.focus({ focusVisible: false });
  return true;
}
export const botaoSincronizar = (tipo, quantos) => pilula(x('botao'), () => (modo(tipo) ? cancelarModo() : comecar(tipo)), { icone: 'sincronizar', foco: 'sinc', 'aria-pressed': String(Boolean(modo(tipo))), disabled: quantos < 2 || !E.bib?.disponivel });
export const fraseDoModo = (tipo) => h('p', { class: 'frase-sinc', role: 'status' }, x({ artistas: 'clique', albuns: 'cliqueAlbuns', playlists: 'cliquePlaylists' }[tipo]), tipo === 'artistas' ? h('small', {}, t('escolhas.diferenca')) : null);
/** A barra de baixo: quem já foi escolhido e os dois botões. aoTirar(id): desmarcou por aqui. */
export function barraDoModo(tipo, aoTirar) {
  const e = h('div', { class: 'barra-sinc vidro', role: 'group', 'aria-label': x('botao') });
  e.refazer = () => {
    const s = modo(tipo);
    if (!s) return;
    const foco = e.contains(document.activeElement) ? document.activeElement.dataset.foco : null, l = [...s.marcados], y = e.querySelector('.escolhidos')?.scrollLeft ?? 0;
    const um = (id) => { const a = tipo === 'artistas' ? artistas().por.get(id) : dados()[tipo][id]; return h('button', { type: 'button', class: 'escolhido', title: a.nome, 'aria-label': x('tirar', { nome: a.nome }), 'data-foco': `tira:${id}`, onclick: () => aoTirar(id) }, tipo === 'artistas' ? fotoDe(a, 'mini') : capa(capaDe(a), 'mini'), h('span', {}, a.nome), icone('xis', 14, { traco: 2.4 })); };
    e.replaceChildren(h('div', { class: 'escolhidos', role: 'status' }, l.length ? l.map(um) : h('span', { class: 'nenhum' }, x('nenhum'))),
      pilula(t('comum.cancelar'), cancelarModo, { foco: 'sinc:nao' }), pilula(l.length ? x('sim', { n: l.length }) : x('botao'), () => abrir(tipo, l), { cheia: true, disabled: l.length < 2, foco: 'sinc:sim' }));
    const r = e.querySelector('.escolhidos');
    r.scrollLeft = y;
    if (foco) (e.querySelector(`[data-foco="${CSS.escape(foco)}"]:not([disabled])`) ?? e.querySelector('[data-foco="sinc:nao"]')).focus({ focusVisible: false });
  };
  e.refazer();
  return e;
}
/** Para o carrossel: quem está marcado e o que fazer ao clicar. */
export const marcarNo = (tipo, aoMudar) => (modo(tipo) ? { tem: (id) => Boolean(L.sinc?.marcados.has(id)), alternar: (id) => { const m = L.sinc.marcados; if (!m.delete(id)) m.add(id); aoMudar(); } } : null);

/* ---------- a confirmação ---------- */
/** Junta o que a tela precisa: as músicas, os nomes que cantam nelas e quem deve ficar. */
export function planejar(tipo, marcados, i = artistas(), d = dados()) {
  const ids = [...new Set(marcados.flatMap((k) => (tipo === 'artistas' ? i.por.get(k)?.musicas : d.albuns[k]?.musicas) ?? []))].filter((id) => d.musicas[id]), c = new Map();
  for (const id of ids) {
    const p = i.quem.get(id)?.principal, m = d.musicas[id];
    if (!p) continue;
    if (!c.has(p.k)) c.set(p.k, { a: p, n: 0, certas: 0 });
    const y = c.get(p.k);
    y.n++;
    if (!m.confira) y.certas++;
  }
  // Produtor e canal ficam por último. Depois, quem mais se repete.
  const peso = (y) => (i.produtores.has(y.a.k) ? 2 : 0) + (y.certas ? 0 : 1), l = [...c.values()].sort((p, q) => peso(p) - peso(q) || q.n - p.n);
  const empate = l.length > 1 && peso(l[0]) === peso(l[1]) && l[0].n === l[1].n;
  return { ids, quem: l, certo: l.length && !empate ? l[0].a.k : null, empate };
}
// O que o nome que sai deve virar. A pessoa pode trocar.
export function papelDe(a, ficaNome, ficaK, i = artistas()) {
  if (nomesParecidos(a.nome, ficaNome)) return 'mesmo';
  if (i.produtores.has(a.k) || i.produzDe(ficaK, a.k) || /^dj\b/i.test(a.nome)) return 'producao';
  // Um nome novo, escrito agora, é o jeito certo de escrever os que saem.
  return i.todos.has(ficaK) ? 'convidado' : 'mesmo';
}
// Um álbum com vários cantores, que não são produtores nem o mesmo nome escrito de outro jeito.
export function coletaneas(albuns, i = artistas(), d = dados()) {
  const l = [];
  for (const id of albuns) {
    const nomes = [];
    for (const m of d.albuns[id]?.musicas ?? []) { const p = i.quem.get(m)?.principal; if (p && !i.produtores.has(p.k) && !nomes.some((n) => n === p.nome || nomesParecidos(n, p.nome))) nomes.push(p.nome); }
    if (nomes.length > 1) l.push({ nome: d.albuns[id].nome, n: nomes.length });
  }
  return l;
}

/** A janela "Ficar tudo em". op.fica: chave já escolhida. op.papel: papel já escolhido para quem sai. */
export async function abrir(tipo, marcados, op = {}) {
  if (tipo === 'playlists') return abrirPlaylists(marcados);
  const p = planejar(tipo, marcados);
  if (!p.ids.length) return false;
  const albuns = tipo === 'albuns' ? marcados.map((id) => dados().albuns[id]).filter(Boolean) : [], maior = [...albuns].sort((a, b) => b.musicas.length - a.musicas.length)[0], avisos = coletaneas(albuns.map((a) => a.id));
  const s = { k: op.fica ?? p.certo, outro: '', fora: new Set(), papeis: {}, juntar: false, nome: maior?.nome ?? '', capa: maior?.id ?? null, ver: false }, total = p.ids.length;
  const nomeFica = () => { const o = limparArtista(s.outro); return s.k ? artistas().todos.get(s.k)?.nome ?? '' : o ? artistaDoNome(o)?.nome ?? o : ''; }, chaveFica = () => s.k ?? artistaDoNome(s.outro)?.k ?? chaveArtista(s.outro);
  const saem = () => p.quem.filter((y) => y.a.k !== chaveFica()).map((y) => y.a), papel = (a) => s.papeis[a.k] ?? op.papel ?? papelDe(a, nomeFica(), chaveFica()), dentro = () => p.ids.filter((id) => !s.fora.has(id));
  const d = h('dialog', { class: 'dialogo sincronizar', 'aria-label': x('titulo') });
  let feito = false, indo = false;
  // O campo de escrever fica sempre o mesmo: refazê-lo a cada letra quebraria os acentos.
  const outro = h('input', { type: 'text', class: 'campo', 'aria-label': x('outro'), placeholder: x('outro'), maxlength: 200, 'data-foco': 'sinc:outro', oninput: (e) => { s.outro = e.target.value; s.k = s.outro.trim() ? null : op.fica ?? p.certo; pintar(); } });
  const antes_ = h('div', { class: 'sinc-parte' }), depois_ = h('div', { class: 'sinc-parte' }), topo = h('div', { class: 'sinc-corpo' }, antes_, outro, depois_), pe = h('div', { class: 'linha fim' }), erro = h('p', { class: 'erro', role: 'alert' });
  const vai = async () => {
    const ids = dentro();
    if (indo || !nomeFica() || !ids.length || (s.juntar && !s.nome.trim())) return;
    indo = true; pintar();
    const r = await A.sincronizar({ ids, nome: nomeFica(), papeis: Object.fromEntries(saem().map((a) => [a.k, papel(a)])), ...(s.juntar ? { juntarAlbuns: { ids: albuns.map((a) => a.id), nome: s.nome.trim(), capaDe: s.capa } } : {}) });
    indo = false;
    if (r.erro) { erro.textContent = textoErro(r); return pintar(); }
    feito = true;
    d.close();
    L.sinc = null;
    if (tipo === 'artistas') L.artistaCentro = r.ok.k; else if (s.juntar) L.albumCentro = maior.id;
    if (L.artista) L.artista = r.ok.k;
    avisar('desenhar');
    avisoDesfazer(x('pronto', { n: r.ok.n, nome: r.ok.nome }), desfazer, 'sinc');
  };
  const radio = (nome, ligado, mudar, foco, ...dentro_) => h('label', { class: `escolha-sinc${ligado ? ' ligada' : ''}` }, h('input', { type: 'radio', name: nome, checked: ligado, 'data-foco': foco, onchange: () => { mudar(); pintar(); } }), dentro_);
  const pintar = () => {
    const foco = d.contains(document.activeElement) ? document.activeElement.dataset.foco : null, y = topo.scrollTop, y2 = topo.querySelector('.sinc-musicas')?.scrollTop ?? 0, fica = nomeFica(), ids = dentro();
    const sai = fica ? saem() : [];
    const papeis = Object.fromEntries(sai.map((a) => [a.k, papel(a)]));
    antes_.replaceChildren(...[
      avisos.length ? h('p', { class: 'aviso-sinc', role: 'status' }, avisos.map((a) => x('coletanea', a)).slice(0, 3).join(' ')) : null,
      h('div', { class: 'sinc-quem', role: 'radiogroup', 'aria-label': x('titulo') }, p.quem.slice(0, 30).map(({ a, n }) => radio('fica', s.k === a.k, () => { s.k = a.k; s.outro = outro.value = ''; }, `sinc:k:${a.k}`, fotoDe(a, 'mini'), h('span', { class: 'nomes' }, h('b', { title: a.nome }, a.nome), h('small', {}, x('deTantas', { n, total })))))),
      p.empate && !fica ? h('p', { class: 'nota-sinc', role: 'status' }, x('empate')) : null].filter(Boolean));
    depois_.replaceChildren(...[
      sai.length ? h('section', {}, h('h3', {}, x('saem')), sai.slice(0, 30).map((a) => h('div', { class: 'sai-linha' }, h('b', { title: a.nome }, a.nome), h('div', { class: 'segmento', role: 'group', 'aria-label': a.nome }, ['mesmo', 'producao', 'convidado'].map((v) => h('button', { type: 'button', 'aria-pressed': String(papel(a) === v), 'data-foco': `sinc:p:${a.k}:${v}`, onclick: () => { s.papeis[a.k] = v; pintar(); } }, x(`papel.${v}`))))))) : null,
      albuns.length > 1 ? h('section', {}, h('h3', {}, t('albuns.titulo')), h('div', { class: 'sinc-albuns', role: 'radiogroup' }, radio('albuns', !s.juntar, () => { s.juntar = false; }, 'sinc:sep', x('separados')), radio('albuns', s.juntar, () => { s.juntar = true; }, 'sinc:um', x('umSo'))),
        s.juntar ? [h('input', { type: 'text', class: 'campo', 'aria-label': x('nomeAlbum'), placeholder: x('nomeAlbum'), value: s.nome, maxlength: 200, 'data-foco': 'sinc:nome', oninput: (e) => { s.nome = e.target.value; pintarPe(); } }), h('div', { class: 'sinc-capas', role: 'radiogroup', 'aria-label': x('capa') }, albuns.slice(0, 24).map((a) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(s.capa === a.id), 'aria-label': x('capaDe', { nome: a.nome }), title: a.nome, 'data-foco': `sinc:c:${a.id}`, onclick: () => { s.capa = a.id; pintar(); } }, capa(capaDe(a), 'mini'))))] : null) : null,
      h('button', { type: 'button', class: 'simples ver-sinc', 'aria-expanded': String(s.ver), 'data-foco': 'sinc:ver', onclick: () => { s.ver = !s.ver; pintar(); } }, x(s.ver ? 'esconder' : 'ver')),
      s.ver ? h('div', { class: 'sinc-musicas', role: 'list' }, p.ids.map((id) => { const m = musica(id), antes = comProducao(id), vira = s.fora.has(id) || !fica ? antes : depois(id, fica, papeis, chaveFica()), texto = vira === antes ? antes : `${antes} → ${vira}`; return h('label', { role: 'listitem', class: s.fora.has(id) ? 'fora' : '' }, h('input', { type: 'checkbox', checked: !s.fora.has(id), 'data-foco': `sinc:m:${id}`, onchange: (e) => { if (e.target.checked) s.fora.delete(id); else s.fora.add(id); pintar(); } }), h('span', { class: 'nomes' }, h('b', { title: m.titulo }, m.titulo), h('small', { title: texto }, texto))); })) : null
    ].filter(Boolean));
    pintarPe();
    topo.scrollTop = y;
    const l = topo.querySelector('.sinc-musicas');
    if (l) l.scrollTop = y2;
    if (foco && foco !== 'sinc:outro') d.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true, focusVisible: false });
    function pintarPe() {
      pe.replaceChildren(pilula(t('comum.cancelar'), () => d.close(), { foco: 'sinc:c' }), h('button', { type: 'submit', class: 'pilula cheia', 'data-foco': 'sinc:vai', disabled: indo || !fica || !ids.length || (s.juntar && !s.nome.trim()) }, x('botao')));
    }
  };
  d.append(h('form', { method: 'dialog', onsubmit: (e) => { e.preventDefault(); vai(); } }, h('h2', {}, x('titulo')), topo, erro, pe));
  d.addEventListener('cancel', (e) => { if (indo) e.preventDefault(); });
  document.body.append(d);
  pintar();
  d.showModal();
  (d.querySelector('input:checked') ?? d.querySelector('input')).focus({ focusVisible: false });
  await new Promise((ok) => d.addEventListener('close', ok));
  d.remove();
  return feito;
}
/** Várias playlists viram uma: o nome e a capa que ficam, com a conta antes. */
async function abrirPlaylists(marcados) {
  const l = marcados.map((id) => dados().playlists[id]).filter(Boolean), maior = [...l].sort((a, b) => b.musicas.length - a.musicas.length)[0];
  if (l.length < 2) return false;
  const todas = l.flatMap((p) => p.musicas.filter((id) => musica(id))), n = new Set(todas).size, s = { nome: maior.nome, capa: maior.id };
  const campo = h('input', { type: 'text', class: 'campo', 'aria-label': t('playlists.nome'), value: s.nome, maxlength: 200, 'data-foco': 'sinc:outro', oninput: (e) => { s.nome = e.target.value; pintar(); } }), d = h('dialog', { class: 'dialogo sincronizar', 'aria-label': x('tituloPlaylists') }), erro = h('p', { class: 'erro', role: 'alert' }), vai = h('button', { type: 'submit', class: 'pilula cheia', 'data-foco': 'sinc:vai' }, x('botao'));
  let feito = false, indo = false;
  const linha = (p) => h('label', { class: 'escolha-sinc' }, h('input', { type: 'radio', name: 'nome', value: p.id, onchange: () => { s.nome = campo.value = p.nome; pintar(); } }), capa(capaDe(p), 'mini'), h('span', { class: 'nomes' }, h('b', { title: p.nome }, p.nome), h('small', {}, t('comum.musicas', { n: p.musicas.length })))), linhas = l.map(linha);
  const capas = l.map((p) => h('button', { type: 'button', role: 'radio', 'aria-label': x('capaDe', { nome: p.nome }), title: p.nome, 'data-foco': `sinc:c:${p.id}`, onclick: () => { s.capa = p.id; pintar(); } }, capa(capaDe(p), 'mini')));
  const pintar = () => { linhas.forEach((e, i) => { const sim = l[i].nome === s.nome.trim(); e.classList.toggle('ligada', sim); e.querySelector('input').checked = sim; }); capas.forEach((e, i) => e.setAttribute('aria-checked', String(l[i].id === s.capa))); vai.disabled = indo || !s.nome.trim(); };
  d.append(h('form', { method: 'dialog', onsubmit: async (e) => {
    e.preventDefault();
    if (indo || !s.nome.trim()) return;
    indo = true; pintar();
    const r = await window.medusa.biblioteca.juntarPlaylists({ ids: l.map((p) => p.id), nome: s.nome.trim(), capaDe: s.capa });
    indo = false; pintar();
    if (r.erro) { erro.textContent = textoErro(r); return; }
    feito = true; L.sinc = null; d.close(); avisar('desenhar');
    avisoDesfazer(x('prontoPlaylists', { n: l.length, nome: r.ok.nome }), async () => { if ((await pedir(window.medusa.biblioteca.desfazer(r.ok.volta))) !== undefined) recado(x('desfeito')); avisar('desenhar'); }, 'sinc');
  } }, h('h2', {}, x('tituloPlaylists')), h('div', { class: 'sinc-corpo' }, h('p', { class: 'nota-sinc', role: 'status' }, [t('comum.playlists', { n: l.length }), t('comum.musicas', { n }), todas.length > n ? x('repetidasUma', { n: todas.length - n }) : ''].filter(Boolean).join(', ')), h('div', { class: 'sinc-quem', role: 'radiogroup', 'aria-label': t('playlists.nome') }, linhas), campo, h('section', { class: 'sinc-parte' }, h('h3', {}, x('capaPlaylist')), h('div', { class: 'sinc-capas', role: 'radiogroup', 'aria-label': x('capaPlaylist') }, capas)), h('p', {}, x('nadaApagado'))), erro, h('div', { class: 'linha fim' }, pilula(t('comum.cancelar'), () => d.close(), { foco: 'sinc:c' }), vai)));
  d.addEventListener('cancel', (e) => { if (indo) e.preventDefault(); });
  document.body.append(d);
  pintar();
  d.showModal();
  d.querySelector('input:checked')?.focus({ focusVisible: false });
  await new Promise((ok) => d.addEventListener('close', ok));
  d.remove();
  return feito;
}
// Como a música fica: a mesma conta do processo principal.
function depois(id, fica, papeis, k) {
  const q = artistas().quem.get(id), conv = [], prod = [], por = (a, padrao) => { if (!a || a.k === k) return; const y = papeis[a.k] ?? padrao; if (y !== 'mesmo') (y === 'producao' ? prod : conv).push(a.nome); };
  por(q.principal, 'convidado');
  for (const a of q.convidados) por(a, 'convidado');
  for (const a of q.producao) por(a, 'producao');
  return frase(fica, conv, prod);
}
const frase = (nome, conv, prod) => [conv.length ? t('artistas.com', { nome, outros: conv.join(', ') }) : nome, prod.length ? `${x('producao')}: ${prod.join(', ')}` : ''].filter(Boolean).join(' · ');
const comProducao = (id) => { const q = artistas().quem.get(id); return frase(q?.principal?.nome ?? '', (q?.convidados ?? []).map((a) => a.nome), (q?.producao ?? []).map((a) => a.nome)); };
export async function desfazer() {
  const r = await pedir(A.desfazer());
  if (r) { recado(x('desfeito')); L.artista = null; avisar('desenhar'); }
}

/* ---------- avisos discretos ---------- */
let achados = { i: null };
const achar = () => { const i = artistas(); if (achados.i !== i) achados = { i, pares: mesmosArtistas(dados(), i), repetidas: musicasRepetidas(dados(), i) }; return achados; };
export const repetidas = () => (E.bib?.demo ? [] : achar().repetidas);
/** Um aviso de cada vez, só com o que o app acha que pode ajudar. Nada muda sem um clique. */
export function avisoDePares() {
  const par = E.bib?.demo ? null : achar().pares.find(([a, b]) => artistaDaChave(a) && artistaDaChave(b));
  if (!par || !E.bib?.disponivel) return null;
  const [a, b] = par.map(artistaDaChave);
  return h('div', { class: 'aviso-discreto', role: 'status' }, h('span', { class: 'dois-rostos', 'aria-hidden': 'true' }, fotoDe(a, 'mini'), fotoDe(b, 'mini')), h('p', {}, h('b', {}, x('parecem')), h('small', { title: `${a.nome}, ${b.nome}` }, `${a.nome}, ${b.nome}`)),
    fichaDe(x('conferir'), () => abrir('artistas', par), 'par:ver'), h('button', { type: 'button', class: 'simples', 'data-foco': 'par:nao', onclick: async () => { if ((await pedir(A.naoSao(a.k, b.k))) !== undefined) avisar('desenhar'); } }, x('naoSao')));
}
const fichaDe = (texto, clique, foco) => h('button', { type: 'button', class: 'ficha', 'data-foco': foco, onclick: clique }, texto);
export function avisoDeRepetidas() {
  const l = repetidas();
  if (!l.length || !E.bib?.disponivel) return null;
  const n = new Set(l.flat()).size, m = musica(l[0][0]);
  return h('div', { class: 'aviso-discreto', role: 'status' }, capa(m, 'mini'), h('p', {}, h('b', {}, x('repetidas', { n })), h('small', { title: m.titulo }, m.titulo)), fichaDe(x('conferir'), abrirRepetidas, 'rep:ver'));
}

/* ---------- músicas repetidas, lado a lado ---------- */
export async function abrirRepetidas() {
  const som = new Audio(), d = h('dialog', { class: 'dialogo repetidas', 'aria-label': x('repTitulo') }), meio = h('div', { class: 'rep-corpo' });
  let tocava = false, ouvindo = null, indo = false;
  const calar = () => { som.pause(); ouvindo = null; };
  const ouvir = (m) => { if (ouvindo === m.id) { calar(); return pintar(); } if (P.tocando()) { P.pausar(); tocava = true; } ouvindo = m.id; som.src = `medusa://som/${m.id}?v=${m.mtime}`; som.volume = P.T.mudo ? 0 : P.T.volume; som.play().catch(() => { if (ouvindo === m.id) { calar(); pintar(); } }); pintar(); };
  som.onended = () => { calar(); pintar(); };
  const resolver = async (fica, sai) => {
    if (indo) return;
    indo = true; calar();
    som.removeAttribute('src'); som.load();
    // A que sai pode estar na fila, ou tocando: a outra entra no lugar, do mesmo ponto.
    P.trocas.set(sai, fica);
    const r = await pedir(A.repetida(fica, sai));
    P.trocas.delete(sai);
    if (r !== undefined) P.trocarMusica(sai, fica);
    indo = false;
    if (r !== undefined) recado(x('repPronta'));
    pintar();
  };
  const lado = (m, outra) => {
    const listas = Object.values(dados().playlists).filter((p) => p.musicas.includes(m.id)).length, info = [tempo(m.duracao), m.album, m.caminho.split('.').pop().toUpperCase()].filter(Boolean).join(' · ');
    return h('section', { class: 'rep-lado' }, capa(m, 'rep-capa'), h('b', { title: m.titulo }, m.titulo), h('small', { title: nomesTodos(m) }, nomesTodos(m)), h('small', { title: info }, info), h('small', {}, [listas ? x('emListas', { n: listas }) : '', m.ouvidas ? x('ouvidas', { n: m.ouvidas }) : '', dados().favoritos.includes(m.id) ? t('playlists.favoritas') : ''].filter(Boolean).join(' · ') || '\u00a0'),
      pilula(ouvindo === m.id ? t('player.pausar') : x('ouvir'), () => ouvir(m), { icone: ouvindo === m.id ? 'pausar' : 'tocar', foco: `rep:o:${m.id}`, 'aria-label': `${x('ouvir')}: ${m.titulo}` }), pilula(x('ficaEsta'), () => resolver(m.id, outra.id), { cheia: true, foco: `rep:f:${m.id}`, disabled: indo }));
  };
  const pintar = () => {
    const l = repetidas(), foco = d.contains(document.activeElement) ? document.activeElement.dataset.foco : null, par = l[0];
    if (!par) { d.close(); return; }
    const [a, b] = par.map(musica);
    meio.replaceChildren(h('p', {}, x('repTexto')), h('div', { class: 'rep-dois' }, lado(a, b), lado(b, a)), h('div', { class: 'linha fim' }, l.length > 1 ? h('span', { class: 'estica' }, x('repFaltam', { n: l.length })) : h('span', { class: 'estica' }), pilula(x('repNao'), async () => { calar(); if ((await pedir(A.naoSao(a.id, b.id))) !== undefined) pintar(); }, { foco: 'rep:nao' }), pilula(t('comum.fechar'), () => d.close(), { foco: 'rep:fechar' })));
    if (foco) d.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ focusVisible: false });
  };
  d.append(h('h2', {}, x('repTitulo')), meio);
  document.body.append(d);
  pintar();
  if (repetidas().length) { d.showModal(); await new Promise((ok) => d.addEventListener('close', ok)); }
  calar(); som.removeAttribute('src');
  d.remove();
  if (tocava && !P.tocando()) P.tocar();
  avisar('desenhar');
}

/* ---------- quem canta uma música ---------- */
const deOnde = (m) => (String(m.videoId ?? '').startsWith('sc:') ? t(m.noLugarDe ? 'nuvem.noLugar' : 'nuvem.doSoundcloud', { nome: m.publicou || m.videoId.slice(3).split('/')[0] }) : /^[\w-]{11}$/.test(m.videoId ?? '') ? 'YouTube' : '');
/** Os detalhes de uma música, com quem canta, quem participa e quem produziu. */
export async function detalhesDaMusica(id) {
  const m = musica(id), q = artistas().quem.get(id), linha = (r, v) => (v ? [h('dt', {}, r), h('dd', {}, v)] : null);
  const nomes = (l) => l.map((a) => a.nome).join(', ');
  const r = await dialogo(m.titulo, h('div', { class: 'coluna' }, m.confira ? h('p', { class: 'aviso-sinc' }, x('confiraTexto')) : null, h('dl', { class: 'detalhes' }, linha(x('canta'), q?.principal?.nome ?? t('artistas.sem')), linha(x('convidados'), nomes(q?.convidados ?? [])), linha(x('producao'), nomes(q?.producao ?? [])), linha(x('album'), m.album), linha(x('genero'), m.genero), linha(x('duracao'), tempo(m.duracao)), linha(t('nuvem.veioDe'), deOnde(m)), linha(x('arquivo'), m.caminho))),
    [...(E.bib?.disponivel ? [{ texto: t('modificar.titulo'), valor: () => 'quem' }] : []), { texto: t('comum.fechar'), principal: true, valor: () => null }]);
  if (r === 'quem') avisar('modificar', [id]);
}
export async function escolherQuemCanta(id) {
  const m = musica(id), q = artistas().quem.get(id);
  if (!m || m.deFora) return;
  const l = [...new Map([q?.principal, ...(q?.convidados ?? []), ...(q?.producao ?? [])].filter(Boolean).map((a) => [a.k, a])).values()], campo = h('input', { type: 'text', class: 'campo', 'aria-label': x('outro'), placeholder: x('outro'), maxlength: 200 });
  const r = await dialogo(x('quemCanta'), (fechar) => h('div', { class: 'coluna' }, h('p', {}, m.titulo), h('div', { class: 'opcoes' }, l.map((a, n) => h('button', { type: 'button', class: 'opcao', autofocus: n === 0, onclick: () => fechar(a.nome) }, fotoDe(a, 'mini'), h('span', {}, h('b', {}, a.nome), a.musicas.length ? h('small', {}, t('comum.musicas', { n: a.musicas.length })) : null)))), campo), [{ texto: t('comum.cancelar') }, { texto: t('comum.ok'), principal: true, valor: () => campo.value.trim() || null }]);
  if (r && (await pedir(A.escolher(id, r))) !== undefined) { recado(x('escolhido', { nome: r })); avisar('desenhar'); }
}
// O "Confira" ao lado do nome abre a escolha, mesmo dentro de um botão que toca a música.
addEventListener('click', (e) => { const id = e.target.closest?.('[data-confira]')?.dataset.confira; if (id && musica(id)) { e.preventDefault(); e.stopPropagation(); escolherQuemCanta(id); } }, true);

/* ---------- em Ajustes ---------- */
export function linhasDeSincronizar(bloco) {
  if (!E.bib || E.bib.demo) return [];
  const d = dados(), s = d.sincronia && !d.sincronia.desfeita ? d.sincronia : null, falhas = Object.entries(d.gravar ?? {}).filter(([id, p]) => p.falha && d.musicas[id]), regras = Object.entries(d.regras ?? {}), n = repetidas().length;
  const juntos = regras.map(([id, r]) => [id, r, t(`sinc.regra.${r.papel}`, { nome: r.nome, cantor: artistaDaChave(r.cantor)?.nome ?? r.cantorNome })]);
  return [
    bloco(x('ajuste'), s ? x('ultima', { n: s.n, nome: s.nome }) : x('semUltima'), s ? pilula(t('albuns.desfazer'), desfazer, { foco: 'aj:desfazer', disabled: !E.bib.disponivel }) : null, juntos.length ? pilula(x('regras', { n: juntos.length }), () => verRegras(), { foco: 'aj:regras' }) : null, n ? pilula(x('repTitulo'), abrirRepetidas, { foco: 'aj:rep' }) : null),
    falhas.length ? bloco(x('falhas', { n: falhas.length }), `${x('falhasTexto')} ${falhas.slice(0, 6).map(([id, p]) => `${d.musicas[id].titulo} (${x(`motivo.${p.falha}`)})`).join(', ')}${falhas.length > 6 ? '…' : ''}`, pilula(x('deNovo'), async (e) => { e.currentTarget.disabled = true; const r = await pedir(A.gravar()); if (r) recado(r.length ? x('falhas', { n: r.length }) : x('falhasOk')); avisar('desenhar'); }, { foco: 'aj:denovo', disabled: !E.bib.disponivel })) : null
  ];
}
async function verRegras() {
  const rol = h('div', { class: 'regras-rol' });
  const pintar = () => { const l = Object.entries(dados().regras ?? {}); rol.replaceChildren(...(l.length ? l.map(([id, r]) => { const s = t(`sinc.regra.${r.papel}`, { nome: r.nome, cantor: artistaDaChave(r.cantor)?.nome ?? r.cantorNome }); return h('div', { class: 'sai-linha' }, h('span', { title: s }, s), botao('redondo', `${x('apagarRegra')}: ${s}`, icone('xis', 16, { traco: 2.4 }), async () => { if ((await pedir(A.regra(id))) !== undefined) pintar(); })); }) : [h('p', {}, x('semRegras'))])); };
  pintar();
  await dialogo(x('regrasTitulo'), h('div', { class: 'coluna' }, h('p', {}, x('regrasTexto')), rol), [{ texto: t('comum.fechar'), principal: true, valor: () => null }]);
  avisar('desenhar');
}
