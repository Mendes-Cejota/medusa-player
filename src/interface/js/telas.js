import { procurarAtualizacao } from './atualizar.js';
import { E, h, t, icone, tempo, chave, tamanho, dados, musica, pode, total, embaralhar, ordemNome, artistaDe, avisar } from './nucleo.js';
import * as P from './tocador.js';
import { MEDUSAS, CLASSICOS, coresDe, temClaro, aplicarTema } from './temas.js';
import { flores, animacao, temGif } from './flores.js';
import { ritmoAtual } from './ritmo.js';
import { miniatura } from './ouvinte.js';
import { CABELOS } from './cabelos.js';
import { linhasNovas, desinstalar, abrirInstalador, escolherGif } from './telas-novas.js';
import { urlGif, miniaturaDanca } from './fundo.js';
import { acoesAlbum } from './acoes-album.js';
import { nomesComLink, nomesTodos, artistas, abrirArtista } from './quem.js';
import { modo, comecar, botaoSincronizar, fraseDoModo, barraDoModo, marcarNo, avisoDeRepetidas, linhasDeSincronizar } from './tela-sincronizar.js';
import { escolhasDeQuantas, mudarDeLugar } from './unica.js';
import { DANCAS, TODAS } from './dancas.js';
import { capa, capaDe, barra, botao, pilula, ficha, cartao, recado, pedir, confirmar, perguntarNome, listaMusicas, carrossel, trocarBotoes, avisoBotoes, bibliotecaVazia, menuMusica, tocarOuAbrir, iconeDistro } from './pecas.js';
import { LOGOS, PINGUIM } from './distros.js';

const ir = (...a) => avisar('ir', ...a);
const bib = () => window.medusa.biblioteca;
const L = E.dados; // memória de cada tela: busca, filtro, item aberto
const generoDe = (m) => m.genero || t('generos.sem');
const generosUsados = () => {
  const c = new Map();
  for (const m of Object.values(dados().musicas)) if (m.genero) c.set(m.genero, (c.get(m.genero) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([g]) => g);
};
export { generosUsados };
export const titulo = (texto, ...lado) => h('header', { class: 'cabeca' }, h('h1', {}, texto), lado);
export const campoBusca = (dica, valor, aoDigitar) => h('label', { class: 'busca vidro' }, icone('buscar', 18, { traco: 2 }), h('input', { type: 'search', 'aria-label': dica, placeholder: dica, value: valor, 'data-foco': 'busca', oninput: (e) => aoDigitar(e.target.value) }));
// O ícone do sistema, no pé do menu.
function escolhaIcone() {
  const c = E.config, por = (v) => async () => { const r = await pedir(window.medusa.config({ iconeSistema: v })); if (r) { Object.assign(E.config, r); avisar('desenhar'); } };
  const op = (v, nome) => h('button', { type: 'button', class: 'ficha com-logo', 'aria-pressed': String(c.iconeSistema === v), 'data-foco': `f:logo-${v}`, onclick: por(v) }, iconeDistro(v, 24), nome);
  const minha = async () => { const r = await pedir(window.medusa.iconeSistema()); if (r) { Object.assign(E.config, r); avisar('desenhar'); } };
  return [op('auto', t('iconeSistema.auto')), Object.entries(LOGOS).map(([v, n]) => op(v, n)), op(PINGUIM, t('iconeSistema.pinguim')), c.temIconeMeu ? op('minha', t('iconeSistema.aMinha')) : null, pilula(t('iconeSistema.minha'), minha, { foco: 'icone-meu' })];
}
export const botoesAparencia = () => [pilula(t('temas.titulo'), () => avisar('painel', 'temas'), { icone: 'temas', foco: 'temas', 'data-painel': 'temas' }), pilula(t('papel.titulo'), () => avisar('painel', 'papel'), { icone: 'papel', foco: 'papel', 'data-painel': 'papel' })];

/* ---------- Início ---------- */
export function inicio() {
  if (!E.bib || criando) return primeira();
  if (!total()) return h('div', { class: 'centro' }, bibliotecaVazia());
  const m = P.atual(), d = dados(), pos = P.posicao();
  const tocou = m && pos > 1;
  const texto = m && P.tocando() ? t(m.artista ? 'inicio.tocando' : 'inicio.tocandoSem', { titulo: m.titulo, artista: m.artista }) : tocou ? t(m.artista ? 'inicio.parou' : 'inicio.parouSem', { titulo: m.titulo, artista: m.artista, tempo: tempo(pos) }) : t('inicio.comece');
  const recentes = d.historico.map((x) => musica(x.id)).filter(Boolean);
  const lista = (recentes.length ? recentes : Object.values(d.musicas).sort((a, b) => b.adicionada - a.adicionada)).slice(0, 6);
  const pl = Object.values(d.playlists).sort((a, b) => a.criada - b.criada).slice(0, 6);
  const todas = () => Object.values(d.musicas).filter(pode).map((x) => x.id);
  return h('div', { class: 'inicio' },
    h('section', { class: 'heroi vidro' },
      h('div', { class: 'heroi-texto' }, h('h1', {}, t('inicio.oi')), h('p', {}, texto),
        h('div', { class: 'linha' }, h('button', { type: 'button', class: 'pilula cheia alta', 'data-foco': 'continuar', onclick: () => { P.tocar(); if (m) ir('tocando'); } }, t(m ? 'inicio.continuar' : 'player.tocar')), h('button', { type: 'button', class: 'pilula contorno alta', 'data-foco': 'ale', onclick: () => P.tocarLista(embaralhar(todas()), 0) }, t('inicio.aleatorio')))),
      h('div', { class: 'heroi-arte' }, flores(), h('img', { src: 'arte/medusa/m_fone.webp', alt: 'Medusa', draggable: 'false' }))),
    h('section', {}, h('h2', {}, t(recentes.length ? 'inicio.recentes' : 'inicio.novas')), h('div', { class: 'grade-seis' }, lista.map((x, i) => h('button', { type: 'button', class: `quadro${pode(x) ? '' : ' fora'}`, 'data-linha': '', 'data-foco': `r:${x.id}`, onclick: (e) => (pode(x) ? tocarOuAbrir(e, x.id, () => P.tocarLista(lista.map((y) => y.id), i)) : recado(t('avisos.foraAgora'))), oncontextmenu: (e) => { e.preventDefault(); menuMusica(x, e.currentTarget); } }, capa(x), h('b', {}, x.titulo), h('small', { title: nomesTodos(x) }, nomesComLink(x)))))),
    pl.length ? h('section', {}, h('h2', {}, t('inicio.playlists')), h('div', { class: 'grade-listas' }, pl.map((p) => h('button', { type: 'button', class: 'cartao-lista vidro', 'data-linha': '', 'data-foco': `p:${p.id}`, onclick: () => { L.playlist = p.id; ir('playlists'); } }, capa(capaDe(p)), h('span', {}, h('b', {}, p.nome), h('small', {}, t('comum.musicas', { n: p.musicas.length }))))))) : null);
}

let criando = null; // enquanto cria os exemplos, a primeira tela fica com o progresso
export const progressoExemplo = (p) => { criando = p; const e = document.getElementById('criando'); if (e) e.textContent = t('primeira.criando', { n: p.feitos, total: p.total }); };
function primeira() {
  const estado = h('p', { id: 'criando', role: 'status' }, criando ? t('primeira.criando', { n: criando.feitos, total: criando.total }) : '');
  return h('div', { class: 'centro' }, h('section', { class: 'heroi vidro primeira' },
    h('div', { class: 'heroi-texto' }, h('h1', {}, t('primeira.titulo')), h('p', {}, t('primeira.texto')),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'pilula cheia alta', disabled: Boolean(criando), onclick: () => avisar('escolher-pasta') }, t('primeira.escolher')), h('button', { type: 'button', class: 'pilula contorno alta', disabled: Boolean(criando), onclick: (e) => abrirExemplo(e.currentTarget) }, t('primeira.exemplo'))), estado),
    h('div', { class: 'heroi-arte' }, flores(), h('img', { src: 'arte/medusa/m_fone.webp', alt: 'Medusa', draggable: 'false' }))));
}
export async function abrirExemplo(b) {
  if (b) b.disabled = true;
  progressoExemplo({ feitos: 0, total: 16 });
  const s = await pedir(bib().exemplo());
  criando = null;
  if (b) b.disabled = false;
  if (s !== undefined) { P.restaurar(s); ir('inicio'); }
}

/* ---------- Buscar ---------- */
export function buscar() {
  if (!E.bib || !total()) return h('div', { class: 'centro' }, bibliotecaVazia());
  const q = chave(L.busca ?? '');
  const area = h('div', { class: 'coluna larga' }), textos = new Map();
  const mostrar = () => {
    const d = dados(), termo = chave(L.busca ?? '');
    // Acha a música também pelo nome de um convidado ou de quem produziu.
    const textoDe = (m) => { let s = textos.get(m); if (s === undefined) { const q = artistas().quem.get(m.id); textos.set(m, s = chave([m.titulo, m.artista, m.album, q?.principal?.nome, ...(q?.convidados ?? []).map((a) => a.nome), ...(q?.producao ?? []).map((a) => a.nome)].join(' '))); } return s; }, partes = termo.split(/\s+/), acha = (m) => { const s = textoDe(m); return partes.every((p) => s.includes(p)); };
    const bate = (...c) => termo.split(/\s+/).every((p) => chave(c.join(' ')).includes(p));
    const ms = Object.values(d.musicas).filter((m) => !termo || acha(m)).sort(ordemNome('titulo'));
    const as = termo ? Object.values(d.albuns).filter((a) => bate(a.nome, artistaDe(a))).slice(0, 6) : [];
    const ps = termo ? Object.values(d.playlists).filter((p) => bate(p.nome)).slice(0, 6) : [];
    if (!ms.length && !as.length && !ps.length) { area.replaceChildren(h('div', { class: 'centro' }, cartao('nada', t('avisos.nada'), t('avisos.nadaTexto'), [pilula(t('avisos.baixar'), () => ir('baixar'), { cheia: true })]))); return; }
    // Álbuns em grade: os dois botões aparecem com o mouse em cima e ao chegar pelo teclado.
    const comBotoes = (tipo, a, cartao) => (tipo === 'album' ? h('div', { class: 'cartao-album' }, cartao, h('span', { class: 'botoes-album' }, acoesAlbum(a.id, 20))) : cartao);
    const grupo = (rot, l, tipo) => l.length ? h('section', {}, h('h2', {}, rot), h('div', { class: 'grade-listas' }, l.map((a) => comBotoes(tipo, a, h('button', { type: 'button', class: 'cartao-lista vidro', 'data-linha': '', onclick: () => { L[tipo] = a.id; ir(tipo === 'album' ? 'albuns' : 'playlists'); } }, capa(capaDe(a)), h('span', {}, h('b', {}, a.nome), h('small', {}, tipo === 'album' ? artistaDe(a) : t('comum.musicas', { n: a.musicas.length })))))))) : null;
    area.replaceChildren(...[grupo(t('albuns.titulo'), as, 'album'), grupo(t('playlists.titulo'), ps, 'playlist'), ms.length ? h('section', {}, h('h2', {}, t(termo ? 'buscar.musicas' : 'buscar.todas')), termo ? null : avisoDeRepetidas(), listaMusicas(ms.map((m) => m.id))) : null].filter(Boolean));
  };
  mostrar();
  const c = campoBusca(t('buscar.dica'), L.busca ?? '', (v) => { L.busca = v; clearTimeout(buscar.t); buscar.t = setTimeout(mostrar, 90); });
  c.classList.add('grande');
  if (!q) setTimeout(() => { if (c.isConnected && document.activeElement === document.body) c.querySelector('input').focus({ focusVisible: false }); });
  return h('div', { class: 'pagina' }, titulo(t('buscar.titulo')), c, area);
}

/* ---------- Gêneros ---------- */
// "Geral" é um lugar, não um gênero: a chave não se confunde com um gênero que tenha esse nome.
export const GERAL = '\u0000geral';
const naGeral = (m) => Boolean(dados().geral && m.caminho.startsWith(`${dados().geral}/`));
function telaGeral(ms) {
  const ids = ms.map((m) => m.id), s = (L.marcadas ??= new Set());
  for (const id of s) if (!ids.includes(id)) s.delete(id);
  const acao = pilula(t('organizar.botao'), () => avisar('organizar', [...s]), { icone: 'pasta', foco: 'organizar' });
  const todas = pilula(t('organizar.todas'), () => { const v = s.size < ids.length; s.clear(); if (v) ids.forEach((id) => s.add(id)); avisar('desenhar'); }, { foco: 'todas' });
  const pintar = () => { acao.lastChild.textContent = s.size ? t('organizar.botaoN', { n: s.size }) : t('organizar.botao'); acao.disabled = !s.size; todas.textContent = t(s.size === ids.length ? 'organizar.nenhuma' : 'organizar.todas'); };
  pintar();
  return detalhe({ nome: dados().geral, sub: t('organizar.sub'), ids, quadro: ms.find((m) => m.capa), voltar: () => { L.genero = null; ir('generos'); }, acoes: [todas, acao], ctx: { chave: 'ge', marcar: { todas: () => [...s], tem: (id) => s.has(id), por: (id, v) => { if (v) s.add(id); else s.delete(id); pintar(); } } } });
}
export function generos() {
  if (!E.bib || !total()) return h('div', { class: 'centro' }, bibliotecaVazia());
  const g = new Map();
  const geral = [];
  for (const m of Object.values(dados().musicas).sort(ordemNome('titulo'))) { if (naGeral(m)) { geral.push(m); continue; } const n = generoDe(m); if (!g.has(n)) g.set(n, []); g.get(n).push(m); }
  if (L.genero === GERAL && geral.length) return telaGeral(geral);
  if (L.genero && g.has(L.genero)) {
    const ms = g.get(L.genero);
    return detalhe({ nome: L.genero, sub: t('menu.generos'), ids: ms.map((m) => m.id), quadro: ms.find((m) => m.capa), voltar: () => { L.genero = null; ir('generos'); }, ctx: { chave: 'g' } });
  }
  return h('div', { class: 'pagina' }, titulo(t('generos.titulo')), h('div', { class: 'grade-generos' }, [...(geral.length ? [[GERAL, geral]] : []), ...[...g].sort((a, b) => a[0].localeCompare(b[0], E.config.idioma))].map(([n, ms]) => {
    const vistas = new Set();
    const caps = ms.filter((m) => m.capa && !vistas.has(m.album || m.id) && vistas.add(m.album || m.id)).slice(0, 3);
    return h('button', { type: 'button', class: 'cartao-genero vidro', 'data-linha': '', 'data-foco': `g:${n}`, onclick: () => { L.genero = n; ir('generos'); } }, h('span', { class: `leque n${caps.length || 1}` }, caps.length ? caps.map((m) => capa(m)) : capa(null)), h('b', {}, n === GERAL ? dados().geral : n), h('small', {}, t(n === GERAL ? 'organizar.conta' : 'comum.musicas', { n: ms.length })));
  })));
}

/* ---------- Álbuns ---------- */
export function albuns() {
  if (!E.bib || !total()) return h('div', { class: 'centro' }, bibliotecaVazia());
  const d = dados();
  if (L.album && d.albuns[L.album]) return album(d.albuns[L.album]);
  const pag = h('div', { class: 'pagina cheia-altura' });
  const gen = (a) => new Set(a.musicas.map((id) => musica(id)?.genero).filter(Boolean));
  const usados = generosUsados().filter((g) => Object.values(d.albuns).some((a) => gen(a).has(g))).slice(0, 12);
  if (L.filtro && !usados.includes(L.filtro)) L.filtro = null;
  const palco = h('div', { class: 'area-carrossel' }), escolhendo = modo('albuns');
  let carro = null;
  const pe = escolhendo ? barraDoModo('albuns', (id) => { marcar.alternar(id); carro.refazer(); }) : null, marcar = marcarNo('albuns', () => pe?.refazer());
  const mostrar = () => {
    const q = chave(L.buscaAlbum ?? '');
    const l = Object.values(d.albuns).filter((a) => (!L.filtro || gen(a).has(L.filtro)) && (!q || chave(`${a.nome} ${artistaDe(a)}`).includes(q))).sort((a, b) => a.criada - b.criada || ordemNome('nome')(a, b));
    let i = l.findIndex((a) => a.id === L.albumCentro);
    if (i < 0) i = l.findIndex((a) => a.musicas.includes(P.atual()?.id));
    if (i < 0) i = Math.floor((l.length - 1) / 2);
    palco.replaceChildren(carro = carrossel({ marcar, itens: l.map((a) => ({ id: a.id, nome: a.nome, sub: artistaDe(a), capa: capaDe(a), ...(a.artista && a.artista !== '*' ? { subComLink: () => nomesComLink({ artista: a.artista }, true) } : {}) })), inicio: i, rotulo: t('albuns.capas'), anterior: t('albuns.anterior'), proximo: t('albuns.proximo'), vazio: t('albuns.vazio'), aoMudar: (a) => { L.albumCentro = a.id; }, aoAbrir: (a) => { L.album = a.id; L.albumCentro = a.id; ir('albuns'); }, acoes: (a) => acoesAlbum(a.id) }));
  };
  const filtros = h('div', { class: 'fichas' });
  const pintar = () => filtros.replaceChildren(...[null, ...usados].map((g) => ficha(g ?? t('albuns.todos'), (L.filtro ?? null) === g, () => { L.filtro = g; L.albumCentro = null; pintar(); mostrar(); filtros.querySelector('[aria-pressed=true]')?.focus({ focusVisible: false }); })));
  pintar();
  pag.append(titulo(t('albuns.titulo'), campoBusca(t('albuns.dica'), L.buscaAlbum ?? '', (v) => { L.buscaAlbum = v; mostrar(); }), botaoSincronizar('albuns', Object.keys(d.albuns).length), botoesAparencia()), ...(escolhendo ? [fraseDoModo('albuns')] : []), filtros, palco, ...(pe ? [pe] : []));
  mostrar();
  return pag;
}
function album(a) {
  const ids = a.musicas.filter((id) => musica(id));
  const quem = a.artista && a.artista !== '*' && nomesComLink({ artista: a.artista }, true);
  return detalhe({ nome: a.nome, sub: quem || artistaDe(a), ids, quadro: capaDe(a), voltar: () => { L.album = null; const de = L.albumDe; L.albumDe = null; if (de) abrirArtista(de); else ir('albuns'); }, ctx: { album: a.id, chave: 'a' }, emCapas: true });
}

export function detalhe({ nome, sub, ids, quadro, desenho, voltar, ctx, emCapas, acoes = [], vazio, antes = [], classe = '', partes = null }) {
  const soma = ids.reduce((n, id) => n + (musica(id)?.duracao ?? 0), 0);
  const capas = emCapas && L.modoAlbum === 'capas' && ids.length;
  const seg = emCapas ? h('div', { class: 'segmento', role: 'group' }, [['lista', 'albuns.emLista'], ['capas', 'albuns.emCapas']].map(([v, r]) => h('button', { type: 'button', 'aria-pressed': String((L.modoAlbum ?? 'lista') === v), 'data-foco': `s:${v}`, onclick: () => { L.modoAlbum = v; avisar('desenhar'); } }, t(r)))) : null;
  const corpo = !ids.length ? h('p', { class: 'vazio-texto' }, vazio) : capas
    ? h('div', { class: 'area-carrossel' }, carrossel({ itens: ids.map((id) => ({ id, menuEm: (b) => menuMusica(musica(id), b, { ...ctx, marcar: {} }), nome: musica(id).titulo, sub: nomesTodos(musica(id)), capa: musica(id) })), inicio: Math.max(0, ids.indexOf(L.faixaCentro ?? P.atual()?.id)), rotulo: nome, anterior: t('player.anterior'), proximo: t('player.proxima'), aoMudar: (x) => { L.faixaCentro = x.id; }, aoAbrir: (x) => { L.faixaCentro = x.id; if (P.atual()?.id !== x.id) P.tocarLista(ids, ids.indexOf(x.id)); ir('tocando'); } }))
    : partes ?? listaMusicas(ids, ctx);
  return h('div', { class: `pagina${capas ? ' cheia-altura' : ''} ${classe}` },
    h('div', { class: `ficha-tecnica${capas ? ' baixa' : ''}` }, botao('redondo voltar', t('albuns.voltar'), icone('esquerda', 24, { traco: 2.2 }), voltar, { 'data-voltar': '', 'data-foco': 'voltar' }), desenho ?? (quadro !== undefined ? capa(quadro, 'media') : h('span', { class: 'capa-vazia media' }, icone('coracao', 48, { cheio: true }))),
      h('div', { class: 'info' }, h('h1', {}, nome), h('p', {}, sub ? [sub, ' · '] : null, [t('comum.musicas', { n: ids.length }), soma ? t('comum.min', { n: Math.max(1, Math.round(soma / 60)) }) : null].filter(Boolean).join(' · ')),
        h('div', { class: 'linha' }, pilula(t('player.tocar'), () => { P.aleatorio(false); P.tocarLista(ids, 0); }, { cheia: true, disabled: !ids.length, foco: 'tocar' }), pilula(t('player.aleatorio'), () => P.tocarLista(embaralhar(ids), 0), { disabled: !ids.length, foco: 'ale' }), acoes, seg))), antes, corpo);
}

/* ---------- Playlists ---------- */
export function playlists() {
  if (!E.bib) return h('div', { class: 'centro' }, bibliotecaVazia());
  const d = dados();
  const voltar = () => { L.playlist = null; ir('playlists'); };
  if (L.playlist === 'favoritas') return detalhe({ nome: t('playlists.favoritas'), ids: d.favoritos.filter((id) => musica(id)), voltar, ctx: { chave: 'f' }, vazio: t('playlists.favoritasVazia') });
  const p = d.playlists[L.playlist];
  if (p) {
    const juntarCom = Object.keys(d.playlists).length > 1 ? pilula(t('sinc.botao'), () => { L.playlist = null; comecar('playlists', [p.id]); }, { icone: 'sincronizar', foco: 'sinc', disabled: !E.bib.disponivel }) : null;
    return detalhe({ nome: p.nome, ids: p.musicas.filter((id) => musica(id)), quadro: capaDe(p) ?? null, voltar, ctx: { playlist: p.id, chave: 'p' }, vazio: t('playlists.vazia'), acoes: [
      pilula(t('playlists.renomear'), async () => { const n = await perguntarNome(t('playlists.nome'), p.nome); if (n && n !== p.nome) pedir(bib().renomear(p.id, n)); }, { foco: 'ren' }),
      pilula(t('playlists.apagar'), async () => { if (await confirmar(t('playlists.apagar'), t('playlists.apagarTexto', { nome: p.nome }), t('playlists.apagar')) && (await pedir(bib().apagar(p.id))) !== undefined) voltar(); }, { foco: 'apa' }), juntarCom] });
  }
  const nova = async () => { const n = await perguntarNome(t('playlists.nova')); if (n) { const id = await pedir(bib().criar('playlists', n)); if (id) { L.playlist = id; ir('playlists'); } } };
  const escolhendo = modo('playlists'), pe = escolhendo ? barraDoModo('playlists', (id) => { marcar.alternar(id); pintarMarcas(); }) : null, marcar = marcarNo('playlists', () => pe?.refazer());
  const pintarMarcas = () => document.querySelectorAll('.grade-seis [data-playlist]').forEach((b) => { const sim = marcar.tem(b.dataset.playlist); b.classList.toggle('marcada', sim); b.setAttribute('aria-pressed', String(sim)); });
  // Favoritas é uma lista do app: não entra em Sincronizar.
  const item = (id, nome, n, img) => h('button', { type: 'button', class: `quadro${marcar?.tem(id) ? ' marcada' : ''}`, 'data-linha': '', 'data-foco': `p:${id}`, ...(marcar ? id === 'favoritas' ? { disabled: true } : { 'data-playlist': id, 'aria-pressed': String(marcar.tem(id)) } : {}), onclick: () => { if (marcar) { marcar.alternar(id); pintarMarcas(); } else { L.playlist = id; ir('playlists'); } } }, img, marcar ? h('span', { class: 'marca-certo', 'aria-hidden': 'true' }, icone('certo', 26, { traco: 3 })) : null, h('b', {}, nome), h('small', {}, t('comum.musicas', { n })));
  return h('div', { class: 'pagina' }, titulo(t('playlists.titulo'), botaoSincronizar('playlists', Object.keys(d.playlists).length), pilula(t('playlists.nova'), nova, { icone: 'mais', cheia: true })), escolhendo ? fraseDoModo('playlists') : null,
    h('div', { class: 'grade-seis solta' }, item('favoritas', t('playlists.favoritas'), d.favoritos.length, h('span', { class: 'capa-vazia destaque' }, icone('coracao', 54, { cheio: true }))), Object.values(d.playlists).sort(ordemNome('nome')).map((x) => item(x.id, x.nome, x.musicas.length, capa(capaDe(x))))), pe);
}

/* ---------- Fila ---------- */
export function fila() {
  const { fila: f, indice } = P.T, x = E.fone, ver = L.verFone ?? true;
  const olho = botao('redondo olho-fone', t('player.verFone'), icone('fone', 22), () => { L.verFone = !ver; avisar('desenhar'); }, { 'aria-pressed': String(ver), 'data-foco': 'p:fone' });
  const seuFone = ver ? h('section', { class: 'caixa seu-fone', 'aria-label': t('player.seuFone') }, icone('fone', 30), h('div', {}, h('b', {}, x?.nome || t('player.seuFone')), !x ? h('p', {}, t('player.semFone')) : x.bateria === null ? h('p', {}, t('player.semBateria')) : h('i', { estilo: { '--p': `${x.bateria}%` } })), x && x.bateria !== null ? h('strong', {}, `${x.bateria}%`) : null) : null;
  if (!f.length) return h('div', { class: 'pagina' }, titulo(t('fila.titulo'), olho), seuFone, h('p', { class: 'vazio-texto' }, t('fila.vazia')));
  const linha = (id, i) => {
    const m = musica(id);
    if (!m) return null;
    const agora = i === indice;
    const mais = botao('redondo', t('musica.opcoes', { titulo: m.titulo }), icone('pontos', 20), () => menuMusica(m, mais, { marcar: {} }), { 'data-foco': `o:${i}` });
    return h('div', { class: `faixa${agora ? ' atual' : ''}${i < indice ? ' passada' : ''}${pode(m) ? '' : ' fora'}`, role: 'listitem', oncontextmenu: (e) => { e.preventDefault(); menuMusica(m, mais, { marcar: {} }); } },
      h('button', { type: 'button', class: 'faixa-tocar', 'data-linha': '', 'data-foco': `q:${i}`, onclick: (e) => tocarOuAbrir(e, id, () => (agora ? P.alternar() : P.irPara(i))) }, capa(m, 'mini'), h('span', { class: 'nomes' }, h('b', {}, m.titulo), h('small', { title: nomesTodos(m) }, nomesComLink(m))), h('span', { class: 'album' }, agora ? t('fila.agora') : m.album), h('span', { class: 'dur' }, tempo(m.duracao))),
      i > indice ? [botao('redondo', t('fila.subir'), icone('cima', 20), () => P.moverNaFila(i, -1), { disabled: i === indice + 1, 'data-foco': `c:${id}` }), botao('redondo', t('fila.descer'), icone('baixo', 20), () => P.moverNaFila(i, 1), { disabled: i === f.length - 1, 'data-foco': `b:${id}` })] : null,
      agora ? null : botao('redondo', t('fila.tirar'), icone('xis', 18), () => P.tirarDaFila(i)), mais);
  };
  // Em filas enormes, mostra a vizinhança da música atual.
  const ini = Math.max(0, indice - 30), fim = Math.min(f.length, indice + 300);
  return h('div', { class: 'pagina' }, titulo(t('fila.titulo'), pilula(t('fila.agora'), () => ir('tocando'), { foco: 'agora' }), pilula(t('fila.limpar'), P.limparFila, { disabled: indice >= f.length - 1, foco: 'limpar' }), olho), seuFone, h('div', { class: 'lista', role: 'list' }, f.slice(ini, fim).map((id, k) => linha(id, ini + k))));
}

/* ---------- Discos ---------- */
let listaDiscos = null, importando = null;
export async function recarregarDiscos() { const l = await pedir(window.medusa.discos.listar()); if (l) listaDiscos = l; if (E.tela === 'discos') avisar('desenhar'); }
export const progressoImportar = (p) => { importando = p; const e = document.getElementById('importando'); if (e) e.textContent = t('discos.importando', { n: p.feitos, total: p.total }); };
export async function importar() {
  importando = { feitos: 0, total: 0 };
  avisar('desenhar');
  const r = await pedir(bib().importar());
  importando = null;
  avisar('desenhar');
  if (r) recado(r.falhas ? t('discos.importouFalhas', r) : r.novas ? t('discos.importou', r) : t('discos.nadaNovo'));
}
export async function escolherPasta() {
  const r = await pedir(bib().escolher());
  if (r) depoisDeEscolher();
}
async function depoisDeEscolher() {
  P.restaurar(null);
  recarregarDiscos();
  if (await confirmar(t('discos.perguntaImportar'), t('discos.perguntaImportarTexto'), t('discos.importar'), t('discos.agoraNao'))) await importar();
  ir(total() ? 'inicio' : 'discos');
}
export function discos() {
  if (!listaDiscos) { listaDiscos = []; recarregarDiscos(); }
  const linha = (d) => {
    const nome = d.sistema ? t('discos.sistema') : d.rotulo || d.modelo || d.dispositivo || t('avisos.saiuSem');
    const tam = tamanho(d.tamanho);
    const info = d.fora ? t(d.total === 1 ? 'discos.foraTextoUm' : 'discos.foraTexto', { n: d.total }) : !d.ponto ? t('discos.semMontar') : d.externo ? t(d.usb ? 'discos.externoUsb' : 'discos.externo', { tam }) : t('discos.interno', { tipo: d.ssd ? 'SSD' : 'HD', tam });
    const uso = d.livre === null || d.fora ? null : Math.round((1 - d.livre / d.tamanho) * 100);
    const estado = d.fora ? t('discos.fora') : !d.ponto ? t('discos.montar') : d.atual ? t('discos.emUso') : t('discos.usar');
    const clique = async () => {
      if (d.fora || d.atual) return;
      if (!d.ponto) { if ((await pedir(window.medusa.discos.montar(d.uuid))) !== undefined) recarregarDiscos(); return; }
      if (await confirmar(t('discos.usarTitulo'), t('discos.usarTexto', { pasta: d.pasta }), t('discos.usar')) && (await pedir(bib().usarDisco(d.uuid))) !== undefined) depoisDeEscolher();
    };
    return h('button', { type: 'button', class: `disco${d.atual && !d.fora ? ' ativo' : ''}`, 'data-linha': '', 'data-foco': `d:${d.uuid}`, 'aria-pressed': String(Boolean(d.atual)), 'aria-disabled': d.fora ? 'true' : null, onclick: clique },
      icone(d.fora ? 'fora' : d.usb && d.tamanho < 3e11 ? 'usb' : 'hd', 40, { traco: 1.5 }), h('span', { class: 'disco-nome' }, h('b', {}, nome), h('span', {}, info)), uso === null ? null : h('span', { class: 'disco-uso' }, h('i', { estilo: { '--p': `${uso}%` } }), h('small', {}, t('discos.livres', { tam: tamanho(d.livre) }))), h('span', { class: 'disco-estado' }, estado));
  };
  const b = E.bib;
  return h('div', { class: 'pagina folga' }, titulo(t('discos.titulo'), pilula(t('discos.procurar'), recarregarDiscos, { class: 'retangular', foco: 'procurar' })),
    h('div', { class: 'caixa discos' }, listaDiscos.length ? listaDiscos.map(linha) : h('p', { class: 'vazio-texto' }, t('discos.nenhum'))),
    h('section', { class: 'caixa pasta' }, h('div', {}, h('h2', {}, t('discos.pasta')), h('div', { class: 'caminho' }, b ? (b.demo ? `${t('discos.exemplo')}: ${b.raiz}` : b.raiz) : t('discos.semPasta')), h('p', {}, b && !b.atalhos ? t('discos.semAtalhos') : t('discos.pastaTexto')), h('p', { id: 'importando', role: 'status' }, importando ? t('discos.importando', { n: importando.feitos, total: importando.total }) : '')),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'retangular', 'data-foco': 'escolher', onclick: escolherPasta }, t('discos.escolherOutra')), h('button', { type: 'button', class: 'retangular cheia', 'data-foco': 'importar', disabled: !b?.disponivel || Boolean(importando), onclick: importar }, t('discos.importar')))));
}

/* ---------- Ajustes ---------- */
let modulo = null, atualizando = null;
export const progressoModulo = (p) => { if (p.sozinho) { modulo = null; if (E.tela === 'ajustes') avisar('desenhar'); return; } atualizando = p.parte; const e = document.getElementById('atualizando'); if (e) e.textContent = t('ajustes.atualizando', { n: Math.round(p.parte * 100) }); };
export function ajustes() {
  if (!modulo) { modulo = {}; pedir(window.medusa.baixar.modulo()).then((m) => { modulo = m ?? {}; if (E.tela === 'ajustes') avisar('desenhar'); }); }
  const c = E.config;
  const mudar = async (v) => { const r = await pedir(window.medusa.config(v)); if (r) Object.assign(E.config, r); };
  const bloco = (tit, texto, ...x) => h('section', { class: 'ajuste' }, h('div', {}, h('h2', {}, tit), texto ? h('p', {}, texto) : null), h('div', { class: 'linha' }, x));
  const atualizar = async () => {
    atualizando = 0;
    avisar('desenhar');
    const r = await pedir(window.medusa.baixar.atualizar());
    atualizando = null;
    if (r) { modulo = r; recado(r.jaEra ? t('ajustes.jaEra') : t('ajustes.atualizado', { v: r.versao })); }
    avisar('desenhar');
  };
  const outra = L.bibliotecaMinha;
  return h('div', { class: 'pagina folga' }, titulo(t('ajustes.titulo')), h('div', { class: 'caixa ajustes' },
    bloco(t('ajustes.idioma'), null, [['pt-BR', 'Português'], ['en', 'English'], ['es', 'Español']].map(([k, n]) => ficha(n, c.idioma === k, () => mudar({ idioma: k })))),
    bloco(t('ajustes.aparencia'), null, botoesAparencia()),
    bloco(t('ajustes.botoes'), avisoBotoes(), ficha(t('botoes.app'), c.botoes !== 'sistema', () => trocarBotoes('app'), 'f:bapp'), ficha(t('botoes.sistema'), c.botoes === 'sistema', () => trocarBotoes('sistema'), 'f:bsis')),
    bloco(t('semBolinha.titulo'), t(c.semBolinha ? 'semBolinha.sem' : 'semBolinha.texto'), [[false, 'bandeja.mostrar'], [true, 'bandeja.esconder']].map(([v, k]) => ficha(t(k), c.semBolinha === v, () => { mudar({ semBolinha: v }); avisar('desenhar'); }, `f:bola${v}`))),
    c.semBolinha ? null : bloco(t('semBolinha.fundo'), t('semBolinha.fundoTexto'), ['tema', 'transparente', 'opaca'].map((v) => ficha(t(`semBolinha.${v}`), c.fundoBolinha === v, () => mudar({ fundoBolinha: v }), `f:fb${v}`))),
    c.semBolinha ? null : bloco(t('ajustes.minimizar'), t('ajustes.minimizarTexto'), [['', 'bolinha.perguntar'], ['esq', 'bolinha.esquerdo'], ['topo', 'bolinha.topo'], ['dir', 'bolinha.direito']].map(([l, k]) => ficha(t(k), c.bolinha.lembrar ? c.bolinha.lado === l : !l, () => mudar({ bolinha: { lado: l || c.bolinha.lado, lembrar: Boolean(l) } }), `f:l${l}`))),
    bloco(t('iconeSistema.titulo'), t('iconeSistema.texto', { nome: E.distro.nome }), escolhaIcone()),
    bloco(t('ajustes.formato'), t('ajustes.formatoTexto'), ficha(t('ajustes.mp3'), c.formato === 'mp3', () => mudar({ formato: 'mp3' }), 'f:mp3'), ficha(t('ajustes.m4a'), c.formato === 'm4a', () => mudar({ formato: 'm4a' }), 'f:m4a')),
    bloco(t('ajustes.modulo'), t('ajustes.moduloTexto'), h('span', { id: 'atualizando', role: 'status' }, atualizando !== null ? t('ajustes.atualizando', { n: Math.round(atualizando * 100) }) : modulo.versao ? t('ajustes.moduloVersao', { v: modulo.versao }) : ''), pilula(t('ajustes.atualizar'), atualizar, { disabled: atualizando !== null, foco: 'atualizar' }), pilula(t('ajustes.registro'), async () => { if ((await pedir(window.medusa.baixar.registro(true))) === false) recado(t('ajustes.semRegistro')); }, { foco: 'registro' })),
    bloco(t('nuvem.ajuste'), t('nuvem.ajusteTexto'), ['perguntar', 'sozinho', 'esperar'].map((v) => ficha(t(`nuvem.${v}`), (c.seBloquear ?? 'perguntar') === v, () => { mudar({ seBloquear: v }); avisar('desenhar'); }, `f:bloq-${v}`))),
    bloco(t('ajustes.moduloSozinho'), t('ajustes.moduloSozinhoTexto'), [[true, 'atualizar.ligado'], [false, 'atualizar.desligado']].map(([v, k]) => ficha(t(k), (c.moduloSozinho !== false) === v, () => { mudar({ moduloSozinho: v }); avisar('desenhar'); }, `f:mod${v}`))),
    linhasDeSincronizar(bloco),
    bloco(t('ajustes.exemplo'), t('ajustes.exemploTexto'), E.bib?.demo ? (outra ? pilula(t('ajustes.voltarMinha'), async () => { const s = await pedir(bib().usar(outra)); if (s !== undefined) { P.restaurar(s); ir('inicio'); } }, { foco: 'minha' }) : pilula(t('primeira.escolher'), escolherPasta, { foco: 'escolher' })) : pilula(t('ajustes.verExemplo'), (e) => abrirExemplo(e.currentTarget), { foco: 'exemplo' })),
    bloco(t('ajustes.sair'), t(c.semBolinha ? 'semBolinha.sair' : 'ajustes.sairTexto'), pilula(t('ajustes.sair'), () => window.medusa.sair(), { foco: 'sair' })),
    ...linhasNovas(bloco).filter(Boolean),
    bloco('Medusa Player', t('ajustes.medusaTexto'), pilula(t('ajuda.titulo'), () => ir('ajuda'), { foco: 'ajuda' }), pilula(t('sobre.titulo'), () => ir('sobre'), { foco: 'sobre' })),
    E.instalado ? bloco(t('atualizar.sozinho'), t('atualizar.sozinhoTexto'), [[true, 'atualizar.ligado'], [false, 'atualizar.desligado']].map(([v, k]) => ficha(t(k), (c.atualizarSozinho !== false) === v, () => { mudar({ atualizarSozinho: v }); avisar('desenhar'); }, `f:atu${v}`))) : null,
    E.instalado ? bloco(t('desinstalar.linha'), t('desinstalar.instalado', { v: E.versao }), pilula(t('atualizar.procurar'), procurarAtualizacao, { foco: 'procurar-atualizacao' }), pilula(t('desinstalar.titulo'), desinstalar, { foco: 'desinstalar' }))
      : bloco(t('desinstalar.linha'), t('desinstalar.solto'), pilula(t('atualizar.procurar'), procurarAtualizacao, { foco: 'procurar-atualizacao' }), pilula(t('desinstalar.instalar'), abrirInstalador, { foco: 'instalar' }))));
}

/* ---------- Painéis de tema e papel de parede ---------- */
const NOMES_FUNDO = { Serra: 'serra', Floresta: 'floresta', Cidade: 'cidade', Dunas: 'dunas' };
export function painel(qual) {
  const c = E.config;
  const mudar = (v, gravar = true) => { Object.assign(E.config, v); aplicarTema(); if (gravar) { clearTimeout(mudar.t); mudar.t = setTimeout(() => pedir(window.medusa.config(v)), 150); } avisar('painel-refazer'); };
  if (qual === 'temas') {
    const claro = c.claro && temClaro(c.tema);
    const nome = (x) => { const s = t(`temas.nomes.${x}`); return s.startsWith('temas.') ? x : s; };
    const op = (x, ligado, v, { fora, bola } = {}) => h('button', { type: 'button', class: 'tema', 'aria-pressed': String(ligado), disabled: fora, 'data-foco': `t:${JSON.stringify(v)}`, onclick: () => mudar(v) }, bola ? h('i', { estilo: { background: bola } }) : null, nome(x));
    const k = coresDe(c.tema, claro, c.cor);
    const nomeTema = c.tema.startsWith('Medusa ') ? `Medusa ${nome(c.tema.slice(7))}` : nome(c.tema);
    const i = k.destaques.indexOf(k.v.ac);
    const aba = L.abaTemas === 'animacoes' ? 'animacoes' : 'cores';
    const abas = h('div', { class: 'segmento largo', role: 'tablist' }, [['cores', 'temas.abaCores'], ['animacoes', 'temas.abaAnimacoes']].map(([k2, x]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(aba === k2), 'aria-pressed': String(aba === k2), 'data-foco': `aba:${k2}`, onclick: () => { L.abaTemas = k2; avisar('painel-refazer'); } }, t(x))));
    const folha = (...x) => h('section', { class: 'painel temas', 'aria-label': t('temas.titulo') }, h('h2', {}, t('temas.titulo')), abas, x);
    if (aba === 'animacoes') {
      const quem = E.personagens.ouvintes, cabelo = (v) => mudar({ cabelo: v });
      const escolha = (campo, atual) => (v, rot, d) => h('button', { type: 'button', 'aria-pressed': String(atual === v), 'data-foco': `a:${campo}${v}`, onclick: () => mudar({ [campo]: v }) }, h('span', {}, d), rot);
      const ouve = escolha('ouvinte', c.ouvinte), anim = escolha('animacao', animacao());
      const agora = () => (P.tocando() ? [P.posicaoOuvida(), ritmoAtual()] : null);
      return folha(quem.length ? [
        h('div', {}, h('h3', {}, t('ouvinte.titulo')), h('div', { class: 'anims quem' }, quem.map((q) => ouve(q, t(`ouvinte.${q}`), miniatura(q, 84, agora))), ouve('ninguem', t('ouvinte.ninguem'), icone('ninguem', 30)))),
        h('div', { class: 'cabelo' }, h('h3', {}, t('ouvinte.cabelo')), h('div', { class: 'segmento largo' }, [['tema', 'ouvinte.doTema'], ['original', 'ouvinte.original']].map(([v, x]) => h('button', { type: 'button', 'aria-pressed': String(c.cabelo === v), 'data-foco': `cab:${v}`, onclick: () => cabelo(v) }, t(x)))),
          h('div', { class: 'cores' }, CABELOS.map((x, j) => h('button', { type: 'button', 'aria-label': t('temas.cores')[j], title: t('temas.cores')[j], 'aria-pressed': String(c.cabelo === x), 'data-foco': `cab:${x}`, onclick: () => cabelo(x) }, h('i', { estilo: { background: x } })))))] : null,
      h('div', {}, h('h3', {}, t('fundo.titulo')), h('div', { class: 'anims' }, anim('parado', t('fundo.parado'), icone('parado', 30)), anim('flores', t('fundo.flores'), icone('flor', 30)), DANCAS.map((d) => anim(d, t(`fundo.${d}`), miniaturaDanca(d, agora))), anim(TODAS, t('fundo.medusa-todas'), icone('aleatorio', 28)), E.personagens.gifs.map((n) => anim(`gif${n}`, `GIF ${n}`, h('img', { src: `medusa://animacao/gif${n}_parado.webp`, alt: '' }))), c.gif ? anim('meu', t('fundo.meuGif'), h('img', { src: urlGif(), alt: '' })) : null)),
      temGif() ? h('div', {}, h('h3', {}, t('fundo.quantos')), h('div', { class: 'segmento largo quantas' }, escolhasDeQuantas('p')), c.quantos === 'unica' ? pilula(t('unica.mudar'), mudarDeLugar, { icone: 'mover', foco: 'mudar-lugar' }) : null) : null,
      h('div', {}, h('h3', {}, t('fundo.tocando')), h('div', { class: 'segmento largo' }, [[true, 'ligado'], [false, 'desligado']].map(([v, x]) => h('button', { type: 'button', 'aria-pressed': String((c.medusaTocando !== false) === v), 'data-foco': `mt:${v}`, onclick: () => mudar({ medusaTocando: v }) }, t(`fundo.${x}`))))),
      pilula(t('fundo.meu'), escolherGif, { foco: 'meugif' }));
    }
    return folha(
      h('div', { class: 'segmento largo' }, h('button', { type: 'button', 'aria-pressed': String(!claro), 'data-foco': 'escuro', onclick: () => mudar({ claro: false }) }, t('temas.escuro')), h('button', { type: 'button', 'aria-pressed': String(claro), disabled: !temClaro(c.tema), 'data-foco': 'claro', onclick: () => mudar({ claro: true }) }, t('temas.claro'))),
      h('div', {}, h('h3', {}, t('temas.medusa')), h('div', { class: 'tres' }, MEDUSAS.map((n) => op(n, c.tema === `Medusa ${n}`, { tema: `Medusa ${n}`, cor: -1 }, { bola: coresDe(`Medusa ${n}`, claro, -1).v.ac })))),
      h('div', {}, h('h3', {}, t('temas.classicos')), h('div', { class: 'tres' }, CLASSICOS.map((n) => op(n, c.tema === n, { tema: n, cor: -1 }, { fora: claro && !temClaro(n) })))),
      h('div', { class: 'cores' }, k.destaques.map((x, j) => h('button', { type: 'button', 'aria-label': t('temas.cores')[j], title: t('temas.cores')[j], 'aria-pressed': String(x === k.v.ac), 'data-foco': `cor:${j}`, onclick: () => mudar({ cor: j }) }, h('i', { estilo: { background: x } })))),
      h('div', { role: 'status', class: 'desc' }, t(claro ? 'temas.descClaro' : 'temas.descEscuro', { tema: nomeTema }) + (i >= 0 ? `, ${t('temas.cores')[i]}` : '')));
  }
  const op = (v, nome, img) => h('button', { type: 'button', class: 'papel', 'aria-pressed': String(c.fundo === v), 'data-foco': `w:${v}`, onclick: () => mudar({ fundo: v }) }, h('span', { class: 'amostra' }, img), nome);
  const claroAgora = c.claro && temClaro(c.tema);
  const controle = (k, rot, max) => h('label', {}, rot, barra(rot, { max, valor: c[k], passo: 1, aoMover: (v) => { E.config[k] = v; aplicarTema(); }, aoSoltar: (v) => pedir(window.medusa.config({ [k]: v })) }));
  return h('section', { class: 'painel papeis', 'aria-label': t('papel.titulo') }, h('h2', {}, t('papel.titulo')),
    h('div', { class: 'dois' }, op('Flores', t('papel.flores'), flores()), Object.entries(NOMES_FUNDO).map(([v, k]) => op(v, t(`papel.${k}`), h('img', { src: `arte/fundos/w_${v.toLowerCase()}.svg`, alt: '' }))), c.temImagem ? op('Minha', t('papel.minhaImagem'), h('img', { src: `medusa://papel/${c.papelV}`, alt: '' })) : null),
    h('button', { type: 'button', class: 'retangular cheia', 'data-foco': 'minha', onclick: async () => { const r = await pedir(window.medusa.papel.escolher()); if (r) { Object.assign(E.config, r); aplicarTema(); avisar('painel-refazer'); } } }, t('papel.minha')),
    controle('embacado', t('papel.embacado'), 40), controle('escurecer', t(claroAgora ? 'papel.clarear' : 'papel.escurecer'), 100));
}
