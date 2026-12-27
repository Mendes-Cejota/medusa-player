// Artistas: um carrossel em pé, diferente do de álbuns, e a página de cada artista.
import { E, h, t, icone, chave, dados, musica, total, avisar, ordemNome } from './nucleo.js';
import * as P from './tocador.js';
import { carrossel, cartao, pilula, ficha, pedir, confirmar, dialogo, perguntarNome, listaMusicas, capa, capaDe } from './pecas.js';
import { titulo, campoBusca, botoesAparencia, detalhe } from './telas.js';
import { acoesArtista, acoesAlbum, avisoDesfazer, musicasDoArtista } from './acoes-album.js';
import { artistas, artistaDaChave, artistaDoNome } from './quem.js';
import { fotoDe, trocarFoto, aceitarSoltar, botaoCamera } from './foto-artista.js';
import { caixaFotos, procurar, procurarQueFaltam, quantosSemFoto, temBusca } from './fotos-busca.js';

const L = E.dados, x = (k, v) => t(`artistas.${k}`, v), A = window.medusa.artistas;
const mudarFoto = (a) => { L.artistaCentro = a.k; return trocarFoto(artistaDaChave(a.k) ?? a, { procurar: () => procurar([{ nome: a.nome }], true) }); };
const emOrdem = () => { const l = [...artistas().por.values()], nome = ordemNome('nome'); return l.sort(L.ordemArtistas === 'ouvidos' ? (a, b) => b.ouvidas - a.ouvidas || b.musicas.length - a.musicas.length || nome(a, b) : nome); };

export function telaArtistas() {
  if (!E.bib || !total()) return h('div', { class: 'centro' }, cartao('vazia', x('vazio'), x('vazioTexto'), [pilula(t('menu.baixar'), () => avisar('ir', 'baixar'), { cheia: true, foco: 'artistas:baixar' })]));
  const aberto = L.artista && artistaDaChave(L.artista);
  if (aberto) return pagina(aberto);
  L.artista = null;
  const palco = h('div', { class: 'area-carrossel' }), nada = h('p', { class: 'nada-artista', role: 'status' });
  let carro = null, l = [];
  const mostrar = () => {
    l = emOrdem();
    let i = l.findIndex((a) => a.k === L.artistaCentro);
    if (i < 0) i = l.findIndex((a) => a.musicas.includes(P.atual()?.id));
    if (i < 0) i = L.ordemArtistas === 'ouvidos' ? 0 : Math.floor((l.length - 1) / 2);
    const itens = l.map((a) => ({ id: a.k, nome: a.nome, sub: t('comum.musicas', { n: a.musicas.length }), desenho: () => fotoDe(a, 'grande'), sobre: () => botaoCamera(a, () => mudarFoto(a)), menu: () => mudarFoto(a), soltar: (e) => aceitarSoltar(e, a) }));
    carro = carrossel({ emPe: true, itens, inicio: i, rotulo: x('todos'), anterior: x('anterior'), proximo: x('proximo'), vazio: x('nenhum'), aoMudar: (a) => { L.artistaCentro = a.id; }, aoAbrir: (a) => { L.artista = L.artistaCentro = a.id; L.artistaDe = null; avisar('ir', 'artistas'); }, acoes: (a) => acoesArtista(a.id) });
    palco.replaceChildren(carro);
  };
  // O carrossel vai até o artista. Primeiro quem começa com o que foi escrito.
  const buscar = (v) => {
    L.buscaArtista = v;
    const q = chave(v), i = q ? [(n) => n === q, (n) => n.startsWith(q), (n) => n.split(/\s+/).some((p) => p.startsWith(q)), (n) => n.includes(q)].map((f) => l.findIndex((a) => f(chave(a.nome)))).find((n) => n >= 0) ?? -1 : -1;
    nada.textContent = q && i < 0 ? x('nenhum') : '';
    if (i >= 0) carro.irAte(i);
  };
  const ordem = [['nome', 'porNome'], ['ouvidos', 'porOuvidos']].map(([v, r]) => ficha(x(r), (L.ordemArtistas ?? 'nome') === v, () => { L.ordemArtistas = v; L.artistaCentro = null; avisar('desenhar'); }, `ao:${v}`)), faltam = quantosSemFoto();
  mostrar();
  const e = h('div', { class: 'pagina cheia-altura tela-artistas' }, titulo(x('titulo'), campoBusca(x('dica'), L.buscaArtista ?? '', buscar), botoesAparencia()),
    h('div', { class: 'fichas' }, ordem, nada, h('span', { class: 'estica' }), faltam && !temBusca() ? h('button', { type: 'button', class: 'ficha com-icone', 'data-foco': 'fotos:faltam', onclick: () => procurarQueFaltam() }, icone('camera', 18), t('foto.faltam')) : null), caixaFotos({ curta: true }), palco);
  // Chegou uma foto: troca só ela. O carrossel não pisca, e quem está escrevendo na busca não perde o lugar.
  e.atualizar = () => {
    const n = emOrdem();
    if (n.length !== l.length || n.some((a, i) => a.k !== l[i].k || a.nome !== l[i].nome || a.musicas.length !== l[i].musicas.length)) return false;
    n.forEach((a, i) => { if (a.foto !== l[i].foto) { l[i].foto = a.foto; carro.trocar(a.k, fotoDe(a, 'grande')); } });
    return true;
  };
  return e;
}

function pagina(a) {
  const ids = musicasDoArtista(a), deles = new Set(ids), vistas = new Set();
  // Cada álbum com as músicas dele que são deste artista, na ordem do álbum.
  const albuns = Object.values(dados().albuns).map((y) => ({ y, l: y.musicas.filter((id) => deles.has(id)) })).filter((p) => p.l.length).sort((p, q) => p.y.criada - q.y.criada);
  for (const { l } of albuns) for (const id of l) vistas.add(id);
  const soltas = ids.filter((id) => !vistas.has(id));
  const voltar = () => { L.artista = null; const de = L.artistaDe; L.artistaDe = null; L.artistaCentro = a.k; avisar('ir', de && de !== 'artistas' ? de : 'artistas'); };
  const mudou = (r) => { if (!r) return; L.artista = r.k; avisar('desenhar'); avisoDesfazer(x(r.juntou ? 'juntados' : 'renomeado', { nome: r.nome }), async () => { await pedir(window.medusa.biblioteca.desfazer(r.volta)); L.artista = a.k; avisar('desenhar'); }, 'ar:renomear'); };
  const renomear = async () => {
    const n = await perguntarNome(x('renomear'), a.nome);
    if (!n || n === a.nome) return;
    const outro = artistaDoNome(n);
    if (outro && outro.k !== a.k) { if (!(await confirmar(x('juntar'), x('juntarTexto', { sai: a.nome, fica: outro.nome }), x('juntarSim')))) return; const r = await pedir(A.juntar(a.k, outro.k)); return mudou(r && { ...r, juntou: true }); }
    return mudou(await pedir(A.renomear(a.k, n)));
  };
  const foto = aceitarSoltar(h('div', { class: 'foto-pagina', oncontextmenu: (e) => { e.preventDefault(); mudarFoto(a); } }, fotoDe(a, 'media', a.nome), botaoCamera(a, () => mudarFoto(a))), a);
  const [fila] = acoesArtista(a.k);
  const partes = [...albuns.map(({ y, l }) => h('section', { class: 'album-artista' }, h('div', { class: 'topo-album vidro' },
    h('button', { type: 'button', 'data-foco': `a:${y.id}`, onclick: () => { L.album = y.id; L.albumDe = a.k; avisar('ir', 'albuns'); } }, capa(capaDe(y)), h('span', {}, h('b', {}, y.nome), h('small', {}, t('comum.musicas', { n: l.length })))),
    h('span', { class: 'acoes-topo' }, acoesAlbum(y.id, 20))), listaMusicas(l, { chave: `ar${y.id}` }))),
  ...(soltas.length ? [h('section', { class: 'album-artista soltas' }, h('h2', {}, x('soltas')), listaMusicas(soltas, { chave: 'ar' }))] : [])];
  const porNaFila = pilula(x('porNaFila'), () => fila.click(), { icone: 'porAlbum', foco: 'ar:fila' });
  return detalhe({ nome: a.nome, sub: null, ids, desenho: foto, voltar, ctx: { chave: 'ar' }, classe: 'pagina-artista', acoes: [porNaFila, pilula(t('playlists.renomear'), renomear, { foco: 'ar:renomear' }), artistas().por.size > 1 ? pilula(x('juntarCurto'), async () => mudou(await juntar(a)), { foco: 'ar:juntar' }) : null], antes: [caixaFotos({ curta: true })], partes });
}

// Escolhe o outro artista e qual dos dois nomes fica. A foto é a de quem fica.
async function juntar(a) {
  const l = [...artistas().por.values()].filter((y) => y.k !== a.k).sort(ordemNome('nome')), rol = h('div', { class: 'opcoes' });
  const outro = await dialogo(x('juntar'), (fechar) => {
    // Os nomes parecidos vêm primeiro.
    const parece = (y) => { const p = chave(a.nome).replace(/\W/g, ''), q = chave(y.nome).replace(/\W/g, ''); return p && q && (p.includes(q) || q.includes(p)) ? 0 : 1; };
    const pintar = (v = '') => { const q = chave(v), c = l.filter((y) => !q || chave(y.nome).includes(q)).sort((p, r) => parece(p) - parece(r)).slice(0, 40); rol.replaceChildren(...(c.length ? c.map((y) => h('button', { type: 'button', class: 'opcao', onclick: () => fechar(y) }, fotoDe(y, 'mini'), h('span', {}, h('b', {}, y.nome), h('small', {}, t('comum.musicas', { n: y.musicas.length }))))) : [h('p', {}, x('nenhum'))])); };
    pintar();
    return h('div', { class: 'coluna' }, h('p', {}, x('juntarCom', { nome: a.nome })), h('input', { type: 'text', class: 'campo', autofocus: true, 'aria-label': x('dica'), placeholder: x('dica'), oninput: (e) => pintar(e.target.value) }), rol);
  }, [{ texto: t('comum.cancelar') }]);
  if (!outro?.k) return null;
  let fica = a;
  const sim = await dialogo(x('qualFica'), h('div', { class: 'escolhas' }, h('p', {}, x('qualFicaTexto')), [a, outro].map((y, i) => h('label', { class: 'marcar' }, h('input', { type: 'radio', name: 'fica', checked: i === 0, autofocus: i === 0, onchange: () => { fica = y; } }), fotoDe(y, 'mini'), h('span', {}, y.nome)))), [{ texto: t('comum.cancelar') }, { texto: x('juntarSim'), principal: true, valor: () => true }]);
  if (!sim) return null;
  const r = await pedir(A.juntar(fica === a ? outro.k : a.k, fica.k));
  return r ? { ...r, juntou: true } : null;
}
