// Tela Baixar: link do YouTube ou do SoundCloud, quatro perguntas, progresso. As playlists ficam em baixar-lista.js.
// As mesmas perguntas servem para importar um arquivo e para organizar o que está na pasta Geral.
import { E, h, t, icone, dados, musica, textoErro, limitou, avisar, ao } from './nucleo.js';
import * as P from './tocador.js';
import { separarArtistas, chaveArtista, limparArtista } from './artistas.js';
import { artistaDoNome } from './quem.js';
import { itensDe, fichas, painelTodos, painelNovo, fecharTodos, LARGO, mesmo, juntarNomes, ordemDosArtistas, campoArtistas, conheco } from './escolhas.js';
import { nomesDigitados, cantoresDe } from './cantores.js';
import { perguntaFotos, respostaNova, respondida, semFoto, procurar as procurarFotos, caixaFotos } from './fotos-busca.js';
import { capa, pilula, ficha, aviso, recado, pedir } from './pecas.js';
import { lerLetra, idiomaDe } from './letra-base.js';
import { sincronizarLetra } from './tela-musica.js';
import { M as ML, alvoDe, resumo, primeiras, paraSalvar } from './letras.js';
import { listaOpcoes } from './tela-musica.js';
import { porQue } from './limite.js';
import { lerLista, largarLista, umaOuTodas, telaLista, telaFila, temFila, temLista, verNaFila, largarAviso } from './baixar-lista.js';

const vazio = () => ({ fonte: 'link', ids: [], fase: 'link', link: '', info: null, erro: '', limite: false, passo: 1, genero: '', album: null, albumId: null, albunsNovos: [], cantores: [], talvez: [], painel: painelNovo(), novoR: '', foto: respostaNova(), sim: false, playlists: [], listasNovas: [], novoA: '', novoP: '', parte: 0, etapa: '', soJuntar: false, sugestao: null, letra: { modo: null, estado: '', escolhida: null, opcoes: [], texto: '', nome: '', arquivo: '', chave: '', traducao: '' } });
let S = vazio();
const M = () => window.medusa.baixar;
const desenhar = () => { if (E.tela === 'baixar') avisar('desenhar'); };
const limpar = (s) => String(s).normalize('NFC').replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '');

// Spotify e Apple Music: diz antes o que vai acontecer.
const soNomes = (s) => /^\s*(?:https?:\/\/)?(?:open\.spotify\.com|play\.spotify\.com|spotify\.link|spotify\.app\.link|(?:geo\.|embed\.)?music\.apple\.com)\/|^\s*spotify:/i.test(s);
const mostrarX = () => { const e = document.getElementById('limpa-link'); if (e) e.hidden = !S.link; };
const dizerDoLink = () => { const e = document.getElementById('dica-link'); if (e) { const x = soNomes(S.link); e.textContent = t(x ? 'nomes.reconheci' : 'baixar.direito'); e.classList.toggle('forte', x); } };

/* ---------- cancelar ---------- */
// Cancelar, Esc e o X fazem sempre a mesma coisa: param o que estiver andando e devolvem a tela limpa.
// A fila de playlists não entra aqui: ela tem o próprio Cancelar, que pergunta antes.
export function cancelarTudo() {
  if (document.querySelector('dialog[open]')) return false;
  const f = S.fonte, sujo = f !== 'link' || S.fase !== 'link' || S.link || S.erro || S.info || temLista();
  if (!sujo) return false;
  if (S.fase === 'buscando' || S.fase === 'baixando') { if (f === 'arquivo') window.medusa.deFora.cancelar(); else M().cancelar(); }
  largarLista();
  S = vazio();
  if (f === 'organizar') avisar('organizou');
  else { desenhar(); focarLink(); }
  return true;
}
const focarLink = () => document.querySelector('[data-foco="link"]')?.focus({ focusVisible: false });
ao('baixar-limpar', cancelarTudo);

async function buscar() {
  if (S.fase === 'buscando' || S.fase === 'baixando' || !S.link.trim()) return;
  const link = S.link, eu = S = { ...vazio(), link, fase: 'buscando' };
  largarLista();
  largarAviso();
  // O aviso da música anterior ficaria em cima do Continuar.
  document.getElementById('avisos').replaceChildren();
  desenhar();
  const erroDe = (texto) => { S.fase = 'link'; S.erro = texto; desenhar(); focarLink(); };
  // Primeiro, o que é o link: uma música, uma playlist ou uma música dentro de uma playlist.
  const que = await window.medusa.lista.entrada(link);
  if (S !== eu) return;
  if (que.erro) return erroDe(textoErro(que));
  let { musica: alvo, lista } = que.ok;
  if (alvo && lista) {
    const v = await umaOuTodas(lista.mix);
    if (S !== eu) return;
    if (!v) { S.fase = 'link'; return desenhar(); }
    if (v === 'uma') lista = null;
  }
  if (lista) {
    S.fase = 'link';
    const e = await lerLista(link);
    if (e && S === eu) { S.limite = limitou(e); erroDe(textoErro(e)); }
    return;
  }
  const r = await M().info(alvo);
  if (S !== eu) return;
  if (r.erro) return erroDe(textoErro(r));
  if (r.ok.naFila) return foiParaFila(r.ok.naFila);
  const i = r.ok;
  Object.assign(S, {
    fase: 'perguntas', info: i, titulo: i.titulo, artista: i.artista, sugestao: i.sugestao ?? null, ...albumDoLink(i.album, i.artista), cantores: juntarNomes([], i.cantores?.certos ?? []), talvez: [...(i.cantores?.talvez ?? []), ...(i.sugestao ? [i.sugestao.artista] : [])], repetida: i.repetida, soJuntar: false, confira: i.confira === true, artistaMeu: false, deNovo: false
  });
  desenhar();
}
// O YouTube está limitando: a música ficou guardada com o que já foi respondido. A fila mostra o resto.
function foiParaFila(lote) { S = vazio(); verNaFila(lote); focarLink(); }
// O álbum do link: se já existe com esse artista, é ele que vem marcado. Senão, aparece como novo.
function albumDoLink(nome, artista) {
  if (!nome) return { album: '', albumId: null };
  const k = chaveArtista(nome), quem = chaveArtista(separarArtistas(artista)[0] ?? ''), ja = Object.values(dados().albuns).find((a) => chaveArtista(a.nome) === k && chaveArtista(a.artista) === quem);
  return ja ? { album: ja.nome, albumId: ja.id } : { album: nome, albumId: null, albunsNovos: [{ id: `n:${nome}`, nome, sub: artista }] };
}
// "rap rock" e "Rap Rock" são o mesmo: vale o que já existe.
const jaTenho = (g) => itensDe('generos').find((e) => mesmo(e.nome, g))?.nome ?? String(g).trim();
// Quem canta em um arquivo de fora: o que está escrito nele e no título.
function daqui(m) { const c = cantoresDe({ titulo: m.titulo, artista: m.artista }, conheco); return { cantores: juntarNomes([], c.certos), talvez: c.talvez }; }

// Importar: copia arquivos de fora para a biblioteca. Vários de uma vez recebem as mesmas respostas.
export function importar(l) {
  if (S.fase === 'baixando') return recado(t('abrirCom.espere'));
  document.getElementById('avisos').replaceChildren();
  const m = l[0], um = l.length === 1, albuns = [...new Set(l.map((x) => x.album))], generos = [...new Set(l.map((x) => x.genero).filter(Boolean))];
  S = { ...vazio(), link: S.fonte === 'link' ? S.link : '', fonte: 'arquivo', ids: l.map((x) => x.id), fase: 'perguntas', info: { site: 'arquivo', musica: l.find((x) => x.capa) ?? m, album: albuns.length === 1 ? albuns[0] : '', duracao: m.duracao }, titulo: um ? m.titulo : t('organizar.varias', { n: l.length }), artista: um ? m.artista : '',
    genero: generos.length === 1 ? jaTenho(generos[0]) : '', generosDoArquivo: generos.slice(0, 4), ...(albuns.length === 1 ? albumDoLink(albuns[0], um ? m.artista : '') : { album: '*' }), ...(um ? daqui(m) : {}) };
  avisar('ir', 'baixar');
}
// Organizar: as mesmas perguntas, para músicas que já estão na biblioteca.
export function organizar(ids) {
  if (S.fase === 'baixando' || !ids.length) return;
  document.getElementById('avisos').replaceChildren();
  const m = musica(ids[0]), um = ids.length === 1;
  S = { ...vazio(), link: S.fonte === 'link' ? S.link : '', fonte: 'organizar', ids, fase: 'perguntas', info: { site: 'geral', musica: m }, titulo: um ? m.titulo : t('organizar.varias', { n: ids.length }), artista: um ? m.artista : '',
    album: '' };
  avisar('ir', 'baixar');
}
async function salvarOrganizar(playlists) {
  const { ids, genero, album, albumId } = S, n = await pedir(window.medusa.biblioteca.organizar(ids, { genero, album, albumId: albumId ?? undefined, playlists }));
  if (n === undefined) return;
  S = vazio();
  recado(t('organizar.pronto', { n, genero }));
  avisar('organizou', genero);
}

async function salvar(pressa = false) {
  const playlists = S.sim ? S.playlists : [], letra = letraEscolhida();
  if (S.fonte === 'organizar') return salvarOrganizar(playlists);
  if (S.soJuntar) {
    const b = window.medusa.biblioteca, m = musica(S.repetida);
    for (const [tipo, nomes] of [['albuns', S.album ? [S.album] : []], ['playlists', playlists]]) {
      for (const n of nomes) {
        const id = (tipo === 'albuns' && S.albumId) || await pedir(b.criar(tipo, n));
        if (!id || (await pedir(b.juntar(tipo, id, [m.id]))) === undefined) return;
      }
    }
    S = vazio();
    recado(t('musica.adicionada'));
    return desenhar();
  }
  S.fase = 'baixando';
  S.pressa = pressa;
  S.parte = 0;
  S.etapa = '';
  S.erro = '';
  desenhar();
  const eu = S, fotos = [...S.foto.fotos], jpg = S.foto.fotos.get(S.cantores[0]), cantores = pressa || !S.cantores.length ? null : S.cantores, semFotos = !pressa && S.fonte === 'link' && respondida(S.foto) === 'sim' ? semFoto(S.cantores.map((nome) => ({ nome, musicas: [{ titulo: S.titulo, album: S.album, videoId: S.info.videoId }] }))) : [];
  const varias = S.ids.length > 1, r = S.fonte === 'arquivo' ? await window.medusa.deFora.importar([...S.ids], { titulo: varias ? '' : S.titulo, artista: varias ? '' : S.artista, ...(cantores && !varias ? { artistas: cantores } : {}), ...(pressa ? { geral: true } : { genero: S.genero, album: S.album, ...(S.albumId ? { albumId: S.albumId } : {}), playlists }) }) : await M().comecar({ reserva: { letra: letra && !pressa ? paraSalvar(letra) : null, procurarLetra: pressa || S.letra.modo !== 'nao', foto: !pressa && jpg ? jpg : null, procurarFoto: semFotos.length > 0 }, ...(pressa ? { titulo: S.titulo, artista: S.artista, artistaMeu: S.artistaMeu, deNovo: S.deNovo, geral: true } : { titulo: S.titulo, artista: S.artista, artistaMeu: S.artistaMeu, ...(cantores ? { artistas: cantores } : {}), deNovo: S.deNovo, genero: S.genero, album: S.album, albumId: S.albumId, playlists }) });
  // Cancelou no meio: a tela já está limpa.
  if (S !== eu) return r.erro || r.ok.naFila ? undefined : recado(t('avisos.salva'));
  if (r.ok?.naFila) return foiParaFila(r.ok.naFila);
  if (r.erro) {
    S.fase = 'perguntas';
    if (r.erro === 'repetida') S.repetida = r.id;
    else S.erro = textoErro(r);
    return desenhar();
  }
  if (varias) return importouVarias(r.ok, pressa);
  if (S.fonte === 'arquivo' && !r.ok.novas.length) { S.fase = 'perguntas'; if (r.ok.repetidas.length) S.repetida = r.ok.repetidas[0]; return desenhar(); }
  const m = S.fonte === 'arquivo' ? r.ok.novas[0] : r.ok;
  // A música já está salva: se a letra falhar, é só um recado.
  let sincroniza = false;
  if (letra && !pressa) { const l = await ML().salvar(m.id, paraSalvar(letra), false); if (l.erro) recado(textoErro(l)); else if (!letra.tempos && !letra.instrumental) sincroniza = true; }
  else if (pressa || S.letra.modo !== 'nao') ML().achar(m.id, 'nova');
  // A foto escolhida antes entra agora, com a música já salva. A procurada vem em segundo plano.
  if (!pressa) for (const [n, f] of fotos) if (S.cantores.some((y) => chaveArtista(y) === chaveArtista(n))) await pedir(window.medusa.artistas.foto(chaveArtista(n), f));
  if (semFotos.length) procurarFotos(semFotos);
  S = vazio();
  desenhar();
  const tocarJa = () => P.tocarLista([m.id], 0);
  if (pressa) { const g = m.caminho.split('/')[0]; return aviso('salva', t('avisos.salva'), g === 'Geral' ? t('pressa.salva') : t('pressa.salvaOutra', { pasta: g }), t('avisos.tocarAgora'), tocarJa); }
  const v = { titulo: m.titulo, genero: m.genero, playlists: playlists.join(', ') };
  aviso('salva', t('avisos.salva'), t(!playlists.length ? 'avisos.salvaTexto' : playlists.length === 1 ? 'avisos.salvaPlaylist' : 'avisos.salvaPlaylists', v), t('avisos.tocarAgora'), tocarJa, sincroniza ? { mais: [t('sincLetra.botao'), () => sincronizarLetra(m.id)], fica: true } : {});
}

function importouVarias({ novas, repetidas, falhas }, pressa) {
  for (const m of novas) ML().achar(m.id, 'nova');
  const genero = S.genero;
  S = vazio();
  desenhar();
  if (!novas.length) return recado(t(falhas.length ? 'abrirCom.falhou' : 'abrirCom.nenhuma', { nome: falhas.map((f) => f.nome).slice(0, 3).join(', ') }));
  const g = novas[0].caminho.split('/')[0], texto = [pressa ? t(g === 'Geral' ? 'abrirCom.salvasGeral' : 'abrirCom.salvasOutra', { pasta: g }) : t('abrirCom.salvasEm', { genero }), repetidas.length ? t('abrirCom.pulei', { n: repetidas.length }) : '', falhas.length ? t('abrirCom.falhou', { nome: falhas.map((f) => f.nome).slice(0, 3).join(', ') }) : ''].filter(Boolean).join(' ');
  aviso('salva', t('abrirCom.importadas', { n: novas.length }), texto, t('avisos.tocarAgora'), () => P.tocarLista(novas.map((m) => m.id), 0));
}

// A leitura da playlist parou antes de mostrar qualquer música.
ao('lista-falhou', (texto, r) => { S.erro = texto; S.limite = limitou(r); setTimeout(focarLink); });
export function progressoBaixar(p) {
  if (p.fase === 'copiando') { S.parte = p.parte; S.etapa = 'copiando'; S.conta = p; const e = document.getElementById('progresso-baixar'); if (e) pintar(e); return; }
  // Baixar vale 85% da barra; gravar música e capa, o resto.
  S.parte = p.fase === 'baixando' ? p.parte * 0.85 : 0.85 + p.parte * 0.15;
  S.etapa = p.fase;
  const e = document.getElementById('progresso-baixar');
  if (e) pintar(e);
}
function pintar(e) {
  const n = Math.round(S.parte * 100);
  e.querySelector('i').style.setProperty('--p', `${n}%`);
  e.setAttribute('aria-valuenow', n);
  e.querySelector('span').textContent = S.etapa === 'copiando' ? t('abrirCom.copiando', { n: S.conta.n, total: S.conta.total }) : S.etapa ? t(S.etapa === 'baixando' ? 'baixar.baixando' : 'baixar.convertendo', { n }) : t('baixar.preparando');
}

const artistaPrincipal = () => S.cantores[0] ?? separarArtistas(S.artista)[0] ?? '';
const campo = (rot, v, aoDigitar, extra = {}) => h('input', { type: 'text', class: 'campo', 'aria-label': rot, placeholder: rot, value: v, maxlength: 200, 'data-foco': `campo:${rot}`, oninput: (e) => aoDigitar(e.target.value), ...extra });
function comCriar(rot, k, criar, aoDigitar) {
  const f = () => { const n = S[k].trim(); if (n) { S[k] = ''; criar(n); desenhar(); } };
  return h('div', { class: 'com-botao' }, campo(rot, S[k], (v) => { S[k] = v; aoDigitar?.(); }, { onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); f(); } } }), h('button', { type: 'button', class: 'ficha', onclick: f, 'data-foco': `criar:${k}` }, t('baixar.criar')));
}
const mudar = (v) => { Object.assign(S, v); desenhar(); };

/* ---------- a letra ---------- */
const SITES = { youtube: 'YouTube', soundcloud: 'SoundCloud' };
function letraEscolhida() {
  const l = S.letra;
  if (S.soJuntar) return null;
  if (l.modo === 'net') return l.escolhida;
  const texto = l.modo === 'cola' ? l.texto : l.modo === 'txt' ? l.arquivo : '', x = lerLetra(texto);
  return x.linhas.some(Boolean) ? { ...x, idioma: idiomaDe(x.linhas), origem: l.modo === 'cola' ? 'colada' : 'arquivo' } : null;
}
async function procurarLetra() {
  const chave = `${S.titulo}|${S.artista}`, s = S, l = S.letra;
  if (l.chave === chave && l.estado !== 'erro') return;
  Object.assign(l, { chave, estado: 'procurando', escolhida: null, opcoes: [], erro: '', traducao: '' });
  desenhar();
  // Com vários cantores: o principal, todos juntos e depois os outros.
  const nomes = S.cantores.length > 1 ? [S.cantores[0], S.artista, ...S.cantores.slice(1, 4)] : [S.artista];
  let r = null;
  for (const artista of nomes) {
    const y = await ML().procurar({ titulo: S.titulo, artista, album: S.album, duracao: S.info.duracao });
    if (s !== S || l.chave !== chave) return;
    if (y.erro || y.ok.achada) { r = r && y.erro ? r : y; break; }
    if (!r?.ok.opcoes.length) r = y;
  }
  if (r.erro) Object.assign(l, { estado: 'erro', erro: textoErro(r) });
  else Object.assign(l, { estado: r.ok.achada ? 'achada' : r.ok.opcoes.length ? 'opcoes' : 'nada', escolhida: r.ok.achada, opcoes: r.ok.opcoes });
  desenhar();
  if (l.escolhida) contarTraducao();
}
// Só promete a tradução se o tradutor já estiver no computador.
async function contarTraducao() {
  const s = S, x = S.letra.escolhida;
  if (!x?.idioma) return;
  const para = alvoDe(x.idioma), r = await window.medusa.tradutor.falta(x.idioma, para);
  if (s !== S || S.letra.escolhida !== x || r.erro) return;
  S.letra.traducao = t(r.ok.pares.length ? 'letra.traducaoDepois' : 'letra.traducaoSera', { lingua: t(`letra.lingua.${para}`) });
  desenhar();
}
function modoDaLetra(m) { S.letra.modo = m; if (m === 'net') procurarLetra(); desenhar(); }
function achada(x) {
  return h('div', { class: 'caixa-letra', role: 'status' }, h('h3', {}, t('letra.achei')), x.instrumental ? null : h('p', { class: 'primeiras', lang: x.idioma }, primeiras(x).flatMap((y, i) => [i ? h('br') : null, y])), h('p', {}, `${resumo(x)} ${S.letra.traducao}`.trim()));
}
function perguntaDaLetra() {
  const l = S.letra, busca = E.config.letraBusca;
  if (!l.modo) { l.modo = busca ? 'net' : 'nao'; }
  if (l.modo === 'net' && l.chave !== `${S.titulo}|${S.artista}`) setTimeout(procurarLetra);
  const op = (m, r) => ficha(t(r), l.modo === m, () => modoDaLetra(m), `letra:${m}`);
  let baixo;
  if (l.modo === 'net') {
    const caixa = (...x) => h('div', { class: 'caixa-letra', role: 'status' }, x);
    baixo = l.estado === 'achada' ? achada(l.escolhida) : l.estado === 'opcoes' ? [h('div', { class: 'caixa-letra' }, h('h3', {}, t('letra.opcoes')), h('p', {}, t('letra.opcoesTexto')), h('div', { class: 'lista-opcoes' }, listaOpcoes(l.opcoes, (o) => { l.escolhida = l.escolhida === o ? null : o; l.traducao = ''; desenhar(); contarTraducao(); }, l.escolhida)))]
      : l.estado === 'nada' ? caixa(h('p', {}, t('letra.naoAcheiPergunta'))) : l.estado === 'erro' ? caixa(h('p', {}, l.erro), h('button', { type: 'button', class: 'ficha', onclick: procurarLetra, 'data-foco': 'letra:denovo' }, t('letra.buscar'))) : caixa(h('p', {}, t('letra.procurando')));
  } else if (l.modo === 'cola') {
    baixo = h('textarea', { class: 'caixa-letra', 'aria-label': t('letra.campo'), placeholder: t('letra.dica'), 'data-foco': 'letra:texto', spellcheck: 'false', oninput: (e) => { l.texto = e.target.value; } });
    baixo.value = l.texto;
  } else if (l.modo === 'txt') {
    baixo = h('div', { class: 'caixa-letra centro-letra' }, h('button', { type: 'button', class: 'ficha', 'data-foco': 'letra:arquivo', onclick: async () => { const s = S, r = await pedir(ML().arquivo()); if (r && s === S) { l.arquivo = r.texto; l.nome = r.nome; desenhar(); } } }, t('letra.escolherArquivo')), l.arquivo ? h('p', {}, t('letra.arquivoPronto', { nome: l.nome, n: lerLetra(l.arquivo).linhas.filter(Boolean).length })) : null);
  } else baixo = h('div', { class: 'caixa-letra' }, h('p', {}, t('letra.semTexto')));
  return [h('h2', {}, t('baixar.p4')), h('p', {}, t('baixar.p4t')), h('div', { class: 'fichas' }, busca ? op('net', 'letra.procurar') : null, op('cola', 'letra.colar'), op('txt', 'letra.enviar'), op('nao', 'letra.sem')), busca ? null : h('p', { class: 'nota-letra' }, t('letra.desligada')), baixo];
}

// A pessoa disse quem canta: vale mais do que qualquer conta do app.
const meu = { artistaMeu: true, confira: false };
const caixaSeparar = () => S.sugestao && !S.soJuntar ? h('div', { class: 'sugestao', role: 'status' }, h('p', {}, `${t('baixar.separar')} ${t('baixar.separarComo', S.sugestao)}`), h('div', { class: 'linha' }, h('button', { type: 'button', class: 'ficha', 'data-foco': 'separar', onclick: () => mudar({ ...S.sugestao, cantores: juntarNomes([], nomesDigitados(S.sugestao.artista, conheco)), sugestao: null, ...meu }) }, t('baixar.separarSim')), h('button', { type: 'button', class: 'simples', 'data-foco': 'naoseparar', onclick: () => mudar({ sugestao: null }) }, t('baixar.separarNao')))) : null;
const porCantores = (l) => mudar({ cantores: l, artista: l.join(', '), sugestao: null, ...meu });
const novoItem = (n) => ({ id: n, nome: n });
/** Cada pergunta com lista: o que há para escolher, o que está escolhido e como criar. As fichas e o painel usam a mesma. */
function listaDaVez() {
  const comum = { painel: S.painel, desenhar };
  if (S.passo === 1) {
    const padrao = ['Pop', 'Rap', 'MPB', 'Rock', 'Eletrônica'], itens = () => { const l = itensDe('generos', [...(S.generosDoArquivo ?? [])]); return l.length ? l : padrao.map((n) => ({ ...novoItem(n), n: 0, usado: 0, capa: () => capa(null, 'mini') })); }, usar = (g) => mudar({ genero: g });
    return { ...comum, tipo: 'generos', titulo: t('menu.generos'), novo: t('playlist.novoGenero'), itens, escolhido: (y) => mesmo(y.nome, S.genero), aoClicar: (y) => usar(y.nome), aoCriar: (n) => usar(jaTenho(limpar(n))) };
  }
  if (S.passo === 2) {
    const usar = (a) => mudar({ album: a.nome, albumId: a.novo || String(a.id).startsWith('n:') ? null : a.id }), sem = { rotulo: t('albuns.sem'), ligado: !S.album, usar: () => mudar({ album: '', albumId: null }) };
    return { ...comum, tipo: 'albuns', titulo: t('menu.albuns'), novo: t('baixar.novoAlbum'), sem, itens: () => itensDe('albuns', S.albunsNovos), escolhido: (y) => (S.albumId ? y.id === S.albumId : Boolean(S.album) && String(y.id).startsWith('n:') && mesmo(y.nome, S.album)), aoClicar: usar,
      aoCriar: (n) => { n = n.trim(); const ja = itensDe('albuns', S.albunsNovos).find((y) => mesmo(y.nome, n)); if (ja) return usar(ja); const a = { id: `n:${n}`, nome: n }; S.albunsNovos = [a, ...S.albunsNovos]; usar(a); } };
  }
  if (S.passo === 5) return { ...comum, tipo: 'artistas', titulo: t('menu.artistas'), novo: t('baixar.novoArtista'), varios: true, itens: () => itensDe('artistas', [...new Map([...S.cantores, ...S.talvez].map((n) => limparArtista(n)).filter((n) => n && !artistaDoNome(n)).map((n) => [chaveArtista(n), n])).values()]),
    escolhido: (y) => S.cantores.some((n) => chaveArtista(n) === chaveArtista(y.nome)), aoClicar: (y) => { const tem = S.cantores.some((n) => chaveArtista(n) === chaveArtista(y.nome)); porCantores(tem ? S.cantores.filter((n) => chaveArtista(n) !== chaveArtista(y.nome)) : juntarNomes(S.cantores, [y.nome])); }, aoCriar: (n) => porCantores(juntarNomes(S.cantores, nomesDigitados(n, conheco))) };
  if (S.passo === 3 && S.sim) {
    const alternar = (n) => mudar({ playlists: S.playlists.includes(n) ? S.playlists.filter((y) => y !== n) : [...S.playlists, n] });
    return { ...comum, tipo: 'playlists', titulo: t('menu.playlists'), novo: t('baixar.novaPlaylist'), varios: true, itens: () => itensDe('playlists', S.listasNovas), escolhido: (y) => S.playlists.includes(y.nome), aoClicar: (y) => alternar(y.nome),
      aoCriar: (n) => { n = n.trim(); const ja = itensDe('playlists', S.listasNovas).find((y) => mesmo(y.nome, n))?.nome; if (!ja) S.listasNovas = [n, ...S.listasNovas]; if (!S.playlists.includes(ja ?? n)) S.playlists = [...S.playlists, ja ?? n]; desenhar(); } };
  }
  return null;
}
const painelDaVez = () => { if (S.fase !== 'perguntas' || !S.painel.aberto || S.passo === 4) return null; const l = listaDaVez(); return l && painelTodos(l); };
LARGO.addEventListener('change', () => { if (S.painel.aberto) desenhar(); });
function escolhaDaVez(seguir, segue) {
  const l = listaDaVez();
  if (!l) return {};
  const sug = (nomes) => () => nomes.map((n) => l.itens().find((y) => mesmo(y.nome, n))).filter(Boolean);
  if (S.passo === 1) {
    const f = fichas({ ...l, primeiro: sug(S.generosDoArquivo ?? []), texto: () => S.genero });
    return { fichas: f, campo: campo(t('baixar.genero'), S.genero, (v) => { S.genero = v; f.refazer(); atualizarCaminho(); seguir.disabled = !v.trim(); }, { placeholder: t('baixar.digiteGenero'), class: 'campo alto', onkeydown: (ev) => { if (ev.key === 'Enter' && S.genero.trim()) { ev.preventDefault(); segue(); } } }) };
  }
  if (S.passo === 2) {
    const antes = [S.fonte === 'arquivo' && S.ids.length > 1 ? ficha(t('abrirCom.albumDeCada'), S.album === '*', () => mudar({ album: '*', albumId: null }), 'f:*') : null, ficha(t('albuns.sem'), !S.album, () => mudar({ album: '', albumId: null }), 'f:sem')];
    const f = fichas({ ...l, antes, texto: () => S.novoA });
    return { fichas: f, campo: comCriar(t('baixar.novoAlbum'), 'novoA', l.aoCriar, () => f.refazer()) };
  }
  if (S.passo === 5) {
    const f = fichas({ ...l, primeiro: sug([...S.cantores, ...S.talvez]), texto: () => S.novoR });
    return { fichas: f, campo: campoArtistas({ valor: S.novoR, aoDigitar: (v) => { S.novoR = v; f.refazer(); }, aoCriar: (n) => porCantores(juntarNomes(S.cantores, n)) }) };
  }
  const f = fichas({ ...l, texto: () => S.novoP });
  return { fichas: f, campo: comCriar(t('baixar.novaPlaylist'), 'novoP', l.aoCriar, () => f.refazer()) };
}
function perguntas() {
  const org = S.fonte === 'organizar', arq = S.fonte === 'arquivo', tres = org || (arq && S.ids.length > 1);
  // A ordem das perguntas. A do artista (5) só existe para quem baixa uma música por link.
  const ordem = S.soJuntar ? [2, 3] : tres ? [1, 2, 3] : [1, 2, 5, 3, 4], onde = ordem.indexOf(S.passo), fim = onde === ordem.length - 1;
  const segue = () => { if (S.passo === 1) S.genero = jaTenho(S.genero); if (fim) salvar(); else mudar({ passo: ordem[onde + 1] }); };
  const pode = S.passo === 1 ? S.genero.trim() && S.titulo.trim() : S.passo === 3 && S.soJuntar ? S.album || (S.sim && S.playlists.length) : true;
  const seguir = pilula(t(!fim ? 'baixar.continuar' : S.soJuntar ? 'baixar.adicionar' : org ? 'organizar.salvar' : arq ? 'abrirCom.importarJa' : 'baixar.salvar'), segue, { cheia: true, disabled: !pode, foco: 'seguir' });
  let corpo;
  const e = S.passo === 4 ? null : escolhaDaVez(seguir, segue);
  if (S.passo === 1) {
    corpo = [h('h2', {}, t(S.ids.length > 1 ? 'organizar.p1' : 'baixar.p1')), h('p', {}, t('baixar.p1t')), e.campo, e.fichas];
  } else if (S.passo === 2) {
    corpo = [h('h2', {}, t(S.ids.length > 1 ? 'organizar.p2v' : 'baixar.p2')), h('p', {}, org || arq ? t('organizar.p2') : S.info.album ? t('baixar.p2t', { album: S.info.album, site: SITES[S.info.site] }) : t('baixar.p2s', { site: SITES[S.info.site] })), e.fichas, e.campo];
  } else if (S.passo === 5) {
    corpo = [h('h2', {}, t('escolhas.quem')), h('p', {}, t('escolhas.quemTexto')), S.confira && !S.cantores.length ? h('p', { class: 'aviso-sinc', role: 'status' }, h('b', {}, `${t('sinc.confira')}. `), t('sinc.confiraTexto')) : null,
      ordemDosArtistas(S.cantores, porCantores), e.campo, e.fichas, S.info.producao?.length ? h('p', { class: 'nota-letra' }, `${t('sinc.producao')}: ${S.info.producao.join(', ')}`) : null,
      S.fonte === 'link' ? perguntaFotos({ quem: () => semFoto(S.cantores.map((nome) => ({ nome, musicas: [] }))), resp: S.foto, aoMudar: desenhar }) : null];
  } else if (S.passo === 4) corpo = perguntaDaLetra();
  else {
    corpo = [h('h2', {}, t('baixar.p3')), h('p', {}, S.album && S.album !== '*' ? t(S.ids.length > 1 ? 'organizar.p3' : 'baixar.p3t', { album: S.album }) : t('baixar.p3s')), h('div', { class: 'fichas' }, ficha(t('baixar.sim'), S.sim, () => mudar({ sim: true })), ficha(t(S.album ? 'baixar.nao' : 'baixar.naoS'), !S.sim, () => { S.painel.aberto = false; mudar({ sim: false }); })),
      S.sim ? [e.fichas, e.campo] : null];
  }
  // Com a lista inteira aberta em janela estreita, ela cobre só a pergunta: Voltar e Continuar ficam embaixo.
  const todos = painelDaVez();
  if (todos && !LARGO.matches) corpo = [todos];
  return [h('div', { class: `pergunta${todos && !LARGO.matches ? ' com-todos' : ''}` }, corpo, todos && !LARGO.matches ? null : caixaSeparar()), S.erro ? h('p', { class: 'erro', role: 'alert' }, S.erro) : null, h('div', { class: 'pe' }, h('div', { class: 'onde-fica' }, t('baixar.pergunta', { n: onde + 1, total: ordem.length }), h('br'), h('span', { id: 'caminho' }, caminhoTexto())),
    onde > 0 ? h('button', { type: 'button', class: 'simples', 'data-foco': 'volta', onclick: () => mudar({ passo: ordem[onde - 1] }) }, t('baixar.voltar')) : null, seguir)];
}
const caminhoTexto = () => (S.fonte === 'organizar' ? `Generos/${limpar(S.genero) || '…'}/${S.ids.length === 1 ? musica(S.ids[0])?.caminho.split('/').pop() ?? '' : ''}` : S.soJuntar ? musica(S.repetida)?.caminho ?? '' : `${S.pressa && S.fase === 'baixando' ? dados().geral ?? 'Geral' : `Generos/${limpar(S.genero) || '…'}`}/${S.fonte === 'arquivo' && S.ids.length > 1 ? '' : `${limpar([artistaPrincipal(), S.titulo].filter(Boolean).join(' - '))}.${S.fonte === 'arquivo' ? musica(S.ids[0])?.nome.split('.').pop().toLowerCase() ?? '' : E.config.formato}`}`);
const atualizarCaminho = () => { const e = document.getElementById('caminho'); if (e) e.textContent = caminhoTexto(); };

const botaoPressa = () => h('div', { class: 'pressa' }, pilula(t('pressa.botao'), () => { if (S.titulo.trim()) salvar(true); }, { icone: 'raio', foco: 'pressa' }), h('small', {}, t('pressa.dica')));

export function baixar() {
  const ocupado = S.fase === 'buscando' || S.fase === 'baixando';
  const casa = S.fonte !== 'link', topo = casa ? h('div', { class: 'link' }, pilula(t('comum.cancelar'), cancelarTudo, { foco: 'desistir' })) : h('form', { class: 'link', onsubmit: (e) => { e.preventDefault(); buscar(); } },
    h('div', { class: 'campo-link' }, h('input', { type: 'text', inputmode: 'url', 'aria-label': t('baixar.link'), placeholder: t('baixar.link'), value: S.link, readonly: ocupado, 'data-foco': 'link', maxlength: 2000, oninput: (e) => { S.link = e.target.value; dizerDoLink(); mostrarX(); } }),
      h('button', { type: 'button', class: 'redondo limpa-link', id: 'limpa-link', 'aria-label': t('baixar.limpar'), title: t('baixar.limpar'), hidden: !S.link && !ocupado, 'data-foco': 'limpar', onclick: cancelarTudo }, icone('xis', 18, { traco: 2.4 }))),
    S.fase === 'buscando' ? h('button', { type: 'button', class: 'pilula', 'data-foco': 'busca:cancelar', onclick: cancelarTudo }, t('comum.cancelar')) : null,
    h('button', { type: 'submit', class: 'pilula cheia', disabled: ocupado || !E.bib?.disponivel, 'data-foco': 'buscar' }, t(S.fase === 'buscando' ? 'baixar.buscando' : 'baixar.buscar')));
  let caixa;
  const lista = !S.info && !casa && S.fase !== 'buscando' && !S.erro ? telaLista() : null;
  if (lista) return h('div', { class: 'pagina folga com-lista' }, h('header', { class: 'cabeca' }, h('h1', {}, t('baixar.titulo'))), topo, lista);
  // Um link com erro não esconde a fila que está andando.
  const embaixo = !S.info && !casa && S.erro && temFila() && !temLista() ? telaFila() : null;
  if (!S.info && S.erro && S.limite) caixa = h('section', { class: 'caixa aviso-limite', role: 'status' }, h('p', {}, S.erro), porQue());
  else if (!S.info) caixa = h('p', { class: S.erro ? 'erro solto' : 'dica', role: S.erro ? 'alert' : 'status' }, S.erro || (E.bib ? (S.fase === 'buscando' ? t('baixar.buscando') : t('baixar.comece')) : t('baixar.semBiblioteca')));
  else {
    const rep = S.repetida && !S.soJuntar;
    let lado;
    if (S.fase === 'baixando') {
      const b = h('div', { id: 'progresso-baixar', class: 'progresso', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span', {}), h('i', {}));
      pintar(b);
      lado = [h('div', { class: 'pergunta' }, h('h2', {}, S.titulo), h('p', {}, caminhoTexto()), b), h('div', { class: 'pe' }, h('div', { class: 'onde-fica' }), pilula(t('baixar.cancelar'), cancelarTudo, { foco: 'cancelar' }))];
    } else if (rep) {
      const m = musica(S.repetida);
      lado = [h('div', { class: 'pergunta' }, h('h2', {}, t('baixar.jaTem')), h('p', {}, t(S.fonte === 'arquivo' ? 'abrirCom.jaTemUma' : 'baixar.jaTemTexto', { titulo: m?.titulo ?? S.titulo })), h('p', { class: 'onde-esta' }, m?.caminho ?? '')), h('div', { class: 'pe' }, h('div', { class: 'onde-fica' }), S.fonte === 'link' ? h('button', { type: 'button', class: 'simples', 'data-foco': 'denovo', onclick: () => mudar({ deNovo: true, repetida: null, passo: 1 }) }, t('sinc.baixarMesmo')) : null, pilula(t('baixar.tocarAgora'), () => P.tocarLista([S.repetida], 0), { foco: 'tocar' }), pilula(t('baixar.soAdicionar'), () => mudar({ soJuntar: true, passo: 2, album: '', albumId: null }), { cheia: true, foco: 'juntar' }))];
    } else lado = perguntas();
    const org = S.fonte === 'organizar', fixo = S.fase === 'baixando' || S.repetida || org || S.ids.length > 1, deCasa = org || S.fonte === 'arquivo';
    caixa = h('section', { class: 'caixa encontrada', 'aria-label': t('baixar.encontrada') }, h('div', { class: 'achado' }, deCasa ? capa(S.info.musica, 'cheia', t('baixar.capa')) : S.info.previa ? h('img', { src: S.info.previa, alt: t('baixar.capa') }) : capa(null, 'cheia', t('baixar.semCapa')),
      h('input', { type: 'text', class: 'editavel nome', 'aria-label': t('baixar.campoTitulo'), title: t('baixar.campoTitulo'), value: S.titulo, disabled: fixo, maxlength: 200, 'data-foco': 'titulo', oninput: (e) => { S.titulo = e.target.value; atualizarCaminho(); S.sugestao = null; } }),
      S.ids.length > 1 ? null : h('input', { type: 'text', class: 'editavel', 'aria-label': t('baixar.campoArtista'), title: t('baixar.campoArtista'), placeholder: t('baixar.campoArtista'), value: S.artista, disabled: fixo, maxlength: 200, 'data-foco': 'artista', oninput: (e) => { S.artista = e.target.value; S.cantores = juntarNomes([], nomesDigitados(S.artista, conheco)); atualizarCaminho(); S.sugestao = null; Object.assign(S, meu); document.getElementById('confira-artista')?.remove(); } }),
      S.confira && !S.cantores.length && S.fase === 'perguntas' && !S.repetida ? h('button', { type: 'button', class: 'confira', id: 'confira-artista', title: t('sinc.confiraTexto'), 'data-foco': 'confira', onclick: () => mudar({ passo: 5 }) }, t('sinc.confira')) : null,
      h('p', {}, org ? t('organizar.lado') : deCasa ? t(S.ids.length > 1 ? 'abrirCom.ladoVarias' : 'abrirCom.lado') : S.info.site === 'soundcloud' ? t('baixar.direto') : t(E.config.formato === 'm4a' ? 'baixar.dentroM4A' : 'baixar.dentroMP3')),
      S.fase === 'perguntas' && !S.repetida && !org ? botaoPressa() : null), h('div', { class: 'lado-perguntas' }, lado));
    const todos = LARGO.matches && !rep ? painelDaVez() : null;
    if (todos) caixa = h('div', { class: 'com-painel' }, caixa, todos);
  }
  return h('div', { class: 'pagina folga' }, h('header', { class: 'cabeca' }, h('h1', {}, t(S.fonte === 'organizar' ? 'organizar.titulo' : casa ? 'abrirCom.importar' : 'baixar.titulo')), casa ? topo : null), casa ? null : [topo, embaixo ? null : h('p', { class: `direito${soNomes(S.link) ? ' forte' : ''}`, id: 'dica-link', role: 'status' }, t(soNomes(S.link) ? 'nomes.reconheci' : 'baixar.direito'))], caixa, embaixo, embaixo ? null : caixaFotos());
}
export const estadoBaixar = { ver: () => S, por: (v) => { S = { ...vazio(), ...v }; }, buscar, salvar };
