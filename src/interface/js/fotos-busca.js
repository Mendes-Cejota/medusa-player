// "Procurar a foto dos artistas?": a pergunta, o andamento de cada um e as opções quando há dúvida.
import { E, h, t, icone, dados, ao, avisar } from './nucleo.js';
import { ficha, pilula, pedir, botao } from './pecas.js';
import { chaveArtista, limparArtista, seguir } from './artistas.js';
import { artistaDaChave, artistas } from './quem.js';
import { fotoDe, trocarFoto } from './foto-artista.js';

const F = window.medusa.fotos;
let itens = new Map();
const x = (k, v) => t(`foto.${k}`, v);

/* ---------- quem está sem foto ---------- */
/** l: [{nome, musicas}]. Devolve um por artista, só os que não têm foto. */
export function semFoto(l) {
  const por = new Map(), d = dados();
  for (const { nome: n, musicas = [] } of l) {
    const nome = limparArtista(n), k = seguir(d.artistas, chaveArtista(nome));
    if (!k || d.artistas?.[k]?.foto) continue;
    const a = por.get(k) ?? { k, nome: artistaDaChave(k)?.nome ?? nome, musicas: [] };
    if (a.musicas.length < 6) a.musicas.push(...musicas);
    por.set(k, a);
  }
  return [...por.values()];
}
export const procurar = (l, trocar = false) => pedir(F.procurar(l.map(({ nome, musicas = [] }) => ({ nome, musicas: musicas.slice(0, 6).map(({ titulo = '', album = '', videoId }) => ({ titulo: titulo.slice(0, 300), album: (album ?? '').slice(0, 300), ...(videoId ? { videoId } : {}) })) })), trocar));
export const procurarQueFaltam = () => procurar([...artistas().por.values()].filter((a) => !a.foto).sort((a, b) => b.musicas.length - a.musicas.length));
export const quantosSemFoto = () => [...artistas().por.values()].filter((a) => !a.foto).length;

/**
 * A pergunta. "resp" guarda o que a pessoa escolheu: {valor, lembrar, fotos: Map}.
 * @param {{quem: () => object[], resp: object, aoMudar: () => void}} op
 */
export function perguntaFotos({ quem, resp, aoMudar }) {
  const l = quem();
  if (!l.length) return null;
  const guardada = E.config.fotoArtista ?? 'perguntar', valor = resp.valor ?? (guardada === 'perguntar' ? null : guardada);
  const usar = async (v) => {
    resp.valor = v;
    if (resp.lembrar) await lembrar(v);
    aoMudar();
    if (v === 'eu') { await escolherUmaAUma(quem(), resp.fotos); aoMudar(); }
  };
  // Com uma escolha lembrada, a pergunta não aparece de novo.
  if (guardada !== 'perguntar' && resp.valor === undefined) {
    if (guardada !== 'eu') return null;
    return h('div', { class: 'pergunta-foto curta' }, pilula(l.length === 1 ? x('escolher') : x('escolherVarias'), () => usar('eu'), { icone: 'camera', foco: 'fotos:eu' }), resp.fotos.size ? h('small', { role: 'status' }, x('escolhidas', { n: resp.fotos.size })) : null);
  }
  return h('div', { class: 'pergunta-foto' }, h('h3', {}, x('pergunta')), h('div', { class: 'fichas', role: 'group', 'aria-label': x('pergunta') }, [['sim', 'sim'], ['eu', 'eu'], ['pular', 'pular']].map(([v, r]) => ficha(x(r), valor === v, () => usar(v), `fotos:${v}`))),
    resp.fotos.size ? h('small', { role: 'status' }, x('escolhidas', { n: resp.fotos.size })) : null,
    h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: Boolean(resp.lembrar), 'data-foco': 'fotos:lembrar', onchange: (e) => { resp.lembrar = e.target.checked; if (valor) lembrar(e.target.checked ? valor : 'perguntar'); } }), h('span', {}, x('lembrar'))));
}
async function lembrar(v) { const r = await pedir(window.medusa.config({ fotoArtista: v })); if (r) Object.assign(E.config, r); }
export const respostaNova = () => ({ valor: undefined, lembrar: false, fotos: new Map() });
/** Na hora de baixar: o que foi respondido, ou o que estava lembrado. */
export const respondida = (r) => r.valor ?? (E.config.fotoArtista === 'sim' ? 'sim' : 'pular');

/** "Eu escolho": com um artista, abre a troca de foto. Com vários, uma lista com cada um. */
async function escolherUmaAUma(l, fotos) {
  if (l.length === 1) return trocarFoto(artistaDaChave(l[0].k) ?? l[0], { guardar: (f) => fotos.set(l[0].nome, f) });
  return new Promise((ok) => {
    const rol = h('div', { class: 'fotos-rol' }), urls = [];
    const linha = (a) => {
      const f = fotos.get(a.nome), u = f && URL.createObjectURL(new Blob([f], { type: 'image/jpeg' }));
      if (u) urls.push(u);
      return h('div', { class: 'foto-linha' }, u ? h('img', { class: 'mini', src: u, alt: '' }) : fotoDe({ nome: a.nome }, 'mini'), h('b', { title: a.nome }, a.nome), h('button', { type: 'button', class: 'ficha', 'aria-label': `${x(f ? 'trocar' : 'escolher')}: ${a.nome}`, onclick: async () => { await trocarFoto(artistaDaChave(a.k) ?? a, { guardar: (j) => fotos.set(a.nome, j) }); pintar(); } }, x(f ? 'trocarCurto' : 'escolher')));
    };
    const pintar = () => { const y = rol.scrollTop; rol.replaceChildren(...l.map(linha)); rol.scrollTop = y; };
    const d = h('dialog', { class: 'dialogo', 'aria-label': x('escolherVarias') }, h('h2', {}, x('escolherVarias')), rol, h('div', { class: 'linha fim' }, pilula(t('comum.ok'), () => d.close(), { cheia: true })));
    d.addEventListener('close', () => { d.remove(); urls.forEach((u) => URL.revokeObjectURL(u)); ok(); });
    pintar();
    document.body.append(d);
    d.showModal();
  });
}

/* ---------- o andamento ---------- */
const ESPERA = new Set(['fila', 'procurando']);
const naLista = () => [...itens.values()].filter((i) => i.estado !== 'pulou');
export const temBusca = () => naLista().length > 0;
const doItem = (i) => artistaDaChave(i.k) ?? { k: i.k, nome: i.nome, foto: dados().artistas?.[i.k]?.foto, musicas: [] };
const trocar = (i) => trocarFoto({ ...doItem(i), k: i.k }, { procurar: () => procurar([{ nome: i.nome }], true) });
function linhaBusca(i) {
  const a = doItem(i), texto = i.estado === 'nao' ? x('naoAchei', { nome: i.nome }) : i.estado === 'achei' ? [x('achei'), i.de].filter(Boolean).join(' · ') : x(`estado.${i.estado}`);
  const f = (r, clique, foco) => h('button', { type: 'button', class: 'ficha', 'aria-label': `${r}: ${i.nome}`, 'data-foco': `${foco}:${i.k}`, onclick: clique }, r), pular = () => f(x('pular'), () => pedir(F.pular(i.k)), 'fpula');
  return h('div', { class: `foto-linha ${i.estado}`, 'data-k': i.k }, fotoDe(i.estado === 'achei' ? a : { nome: i.nome }, 'mini'), h('span', { class: 'nomes' }, h('b', { title: i.nome }, i.nome), h('small', { title: texto }, texto)),
    i.estado === 'procurando' ? h('i', { class: 'gira', 'aria-hidden': 'true' }) : null,
    h('span', { class: 'foto-acoes' }, i.estado === 'achei' ? f(x('trocarCurto'), () => trocar(i), 'ftroca') : i.estado === 'duvida' ? f(x('verFotos'), () => qualDelas(i), 'fver') : i.estado === 'nao' ? [f(x('escolher'), () => trocar(i), 'ftroca'), pular()] : null));
}
function qualDelas(i) {
  const d = h('dialog', { class: 'dialogo qual-foto', 'aria-label': x('qual', { nome: i.nome }) }, h('h2', {}, x('qual', { nome: i.nome })), h('p', {}, x('qualTexto')),
    h('div', { class: 'quatro' }, i.opcoes.map((o, n) => h('button', { type: 'button', onclick: async () => { d.close(); await pedir(F.usar(i.k, n)); } }, h('img', { src: o.imagem, alt: '' }), h('b', {}, o.nome), h('small', {}, [o.sobre, o.de].filter(Boolean).join(' · '))))),
    h('div', { class: 'linha fim' }, pilula(t('comum.fechar'), () => d.close()), pilula(x('nenhuma'), () => { d.close(); pedir(F.pular(i.k)); }, { foco: 'fotos:nenhuma' })));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}
/** Mostra o andamento. A mesma caixa serve à fila, à tela Baixar e à tela Artistas. */
export function caixaFotos({ curta = false } = {}) {
  if (!temBusca()) return null;
  const e = h('section', { class: `caixa-fotos${curta ? ' curta' : ''}`, 'aria-label': x('titulo') });
  e.refazer = () => {
    const l = naLista(), feitas = l.filter((i) => !ESPERA.has(i.estado)).length, anda = feitas < l.length, depois = l.filter((i) => i.estado === 'depois');
    if (!l.length) return e.remove();
    const foco = e.contains(document.activeElement) ? document.activeElement.dataset.foco : null, y = e.querySelector('.fotos-rol')?.scrollTop ?? 0;
    // Primeiro o que pede uma resposta, depois o que anda.
    const ordem = { duvida: 0, procurando: 1, nao: 2, fila: 3, achei: 4 }, mostra = l.filter((i) => i.estado !== 'depois').sort((a, b) => ordem[a.estado] - ordem[b.estado]).slice(0, 60);
    e.replaceChildren(h('div', { class: 'fotos-topo' }, h('h3', {}, x('titulo')), h('span', { role: 'status' }, anda ? x('conta', { n: feitas, total: l.length }) : ''), anda ? h('button', { type: 'button', class: 'simples', 'data-foco': 'fotos:cancelar', onclick: () => pedir(F.cancelar()) }, t('comum.cancelar')) : botao('redondo', t('comum.fechar'), icone('xis', 16, { traco: 2.4 }), () => pedir(F.fechar()), { 'data-foco': 'fotos:fechar' })),
      ...(depois.length ? [h('div', { class: 'foto-depois', role: 'status' }, h('span', {}, x(depois[0].motivo === 'youtube' ? 'youtube' : depois[0].motivo !== 'mb-ocupado' ? 'semInternet' : depois.some((i) => i.sozinho) ? 'sozinho' : 'ocupado')), depois[0].motivo === 'youtube' ? null : h('button', { type: 'button', class: 'ficha', 'data-foco': 'fotos:depois', onclick: () => pedir(F.depois()) }, x(depois.some((i) => i.sozinho) ? 'agora' : 'depois')), h('button', { type: 'button', class: 'ficha', 'data-foco': 'fotos:largar', onclick: () => pedir(F.fechar()) }, x('pular')))] : []),
      ...(mostra.length ? [h('div', { class: 'fotos-rol' }, mostra.map(linhaBusca))] : []));
    const r = e.querySelector('.fotos-rol');
    if (r) r.scrollTop = y;
    if (foco) e.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true, focusVisible: false });
  };
  e.refazer();
  return e;
}
let quadro = 0;
export function progressoFotos(p) {
  const tinha = temBusca();
  if (p.tudo) itens = new Map(p.tudo.map((i) => [i.k, i]));
  if (p.item) itens.set(p.item.k, p.item);
  if (tinha !== temBusca()) { if (['baixar', 'artistas'].includes(E.tela)) avisar('desenhar'); return; }
  quadro ||= requestAnimationFrame(() => { quadro = 0; document.querySelectorAll('.caixa-fotos').forEach((e) => e.refazer()); });
}
// A foto chegou à biblioteca: as caixinhas abertas mostram na hora.
ao('biblioteca-mudou', () => document.querySelectorAll('.caixa-fotos').forEach((e) => e.refazer()));
export const lerFotos = async () => { const r = await F.ver(); if (r.ok) { itens = new Map(r.ok.map((i) => [i.k, i])); if (temBusca()) avisar('desenhar'); } };
// A internet voltou: procura as que ficaram para depois.
addEventListener('online', () => { F.retomar(); });
