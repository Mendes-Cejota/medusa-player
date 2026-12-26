// Tela Baixar: link do YouTube ou do SoundCloud, quatro perguntas, progresso. As playlists ficam em baixar-lista.js.
// As mesmas perguntas servem para importar um arquivo e para organizar o que está na pasta Geral.
import { E, h, t, icone, dados, musica, textoErro, avisar, ao, ordemNome } from './nucleo.js';
import * as P from './tocador.js';
import { generosUsados } from './telas.js';
import { capa, pilula, ficha, aviso, recado, pedir } from './pecas.js';
import { lerLetra, idiomaDe } from './letra-base.js';
import { M as ML, alvoDe, resumo, primeiras, paraSalvar } from './letras.js';
import { listaOpcoes } from './tela-musica.js';
import { lerLista, largarLista, enviarLista, colarLista, umaOuTodas, telaLista, telaFila, temFila, temLista } from './baixar-lista.js';

const vazio = () => ({ fonte: 'link', ids: [], fase: 'link', link: '', info: null, erro: '', passo: 1, genero: '', generos: [], album: null, albuns: [], sim: false, playlists: [], listas: [], novoA: '', novoP: '', parte: 0, etapa: '', soJuntar: false, sugestao: null, letra: { modo: null, estado: '', escolhida: null, opcoes: [], texto: '', nome: '', arquivo: '', chave: '', traducao: '' } });
let S = vazio();
const M = () => window.medusa.baixar;
const desenhar = () => { if (E.tela === 'baixar') avisar('desenhar'); };
const limpar = (s) => String(s).normalize('NFC').replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '');

// Spotify e Apple Music: diz antes o que vai acontecer.
const soNomes = (s) => /^\s*(?:https?:\/\/)?(?:open\.spotify\.com|play\.spotify\.com|spotify\.link|spotify\.app\.link|(?:geo\.|embed\.)?music\.apple\.com)\/|^\s*spotify:/i.test(s);
const dizerDoLink = () => { const e = document.getElementById('dica-link'); if (e) { const x = soNomes(S.link); e.textContent = t(x ? 'nomes.reconheci' : 'baixar.direito'); e.classList.toggle('forte', x); } };
const comecaLista = async (f) => { const eu = S = { ...vazio(), link: S.link }; const e = await f(); if (e && S === eu) { S.erro = e; desenhar(); } };
const planoB = () => h('div', { class: 'plano-b' }, h('span', {}, t('nomes.planoB')), pilula(t('nomes.enviar'), () => comecaLista(enviarLista), { foco: 'lista:enviar', disabled: !E.bib?.disponivel }), pilula(t('nomes.colar'), () => comecaLista(colarLista), { foco: 'lista:colar', disabled: !E.bib?.disponivel }));

async function buscar() {
  if (S.fase === 'buscando' || S.fase === 'baixando' || !S.link.trim()) return;
  const link = S.link, eu = S = { ...vazio(), link, fase: 'buscando' };
  largarLista();
  desenhar();
  const erroDe = (texto) => { S.fase = 'link'; S.erro = texto; desenhar(); };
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
    if (e && S === eu) erroDe(e);
    return;
  }
  const r = await M().info(alvo);
  if (S !== eu) return;
  if (r.erro) { S.fase = 'link'; S.erro = textoErro(r); return desenhar(); }
  const i = r.ok, d = dados();
  const usados = generosUsados();
  const recentes = Object.values(d.albuns).sort((a, b) => b.criada - a.criada).slice(0, 11).map((a) => a.nome);
  Object.assign(S, {
    fase: 'perguntas', info: i, titulo: i.titulo, artista: i.artista, sugestao: i.sugestao ?? null, generos: usados.length ? usados.slice(0, 12) : ['Pop', 'Rap', 'MPB', 'Rock', 'Eletrônica'],
    album: i.album || '', albuns: [...new Set([i.album, ...recentes].filter(Boolean))], listas: Object.values(d.playlists).sort(ordemNome('nome')).map((p) => p.nome), repetida: i.repetida, soJuntar: false
  });
  desenhar();
}

// Importar: copia arquivos de fora para a biblioteca. Vários de uma vez recebem as mesmas respostas.
export function importar(l) {
  if (S.fase === 'baixando') return recado(t('abrirCom.espere'));
  const d = dados(), m = l[0], um = l.length === 1, usados = generosUsados(), albuns = [...new Set(l.map((x) => x.album))], generos = [...new Set(l.map((x) => x.genero).filter(Boolean))];
  const recentes = Object.values(d.albuns).sort((a, b) => b.criada - a.criada).slice(0, 11).map((a) => a.nome);
  S = { ...vazio(), link: S.fonte === 'link' ? S.link : '', fonte: 'arquivo', ids: l.map((x) => x.id), fase: 'perguntas', info: { site: 'arquivo', musica: l.find((x) => x.capa) ?? m, album: albuns.length === 1 ? albuns[0] : '', duracao: m.duracao }, titulo: um ? m.titulo : t('organizar.varias', { n: l.length }), artista: um ? m.artista : '',
    genero: generos.length === 1 ? generos[0] : '', generos: [...new Set([...generos.slice(0, 4), ...(usados.length ? usados.slice(0, 12) : ['Pop', 'Rap', 'MPB', 'Rock', 'Eletrônica'])])], album: albuns.length === 1 ? albuns[0] : '*', albuns: [...new Set([...(albuns.length === 1 ? albuns : []), ...recentes].filter(Boolean))], listas: Object.values(d.playlists).sort(ordemNome('nome')).map((p) => p.nome) };
  avisar('ir', 'baixar');
}
// Organizar: as mesmas perguntas, para músicas que já estão na biblioteca.
export function organizar(ids) {
  if (S.fase === 'baixando' || !ids.length) return;
  const d = dados(), m = musica(ids[0]), usados = generosUsados(), um = ids.length === 1;
  S = { ...vazio(), link: S.fonte === 'link' ? S.link : '', fonte: 'organizar', ids, fase: 'perguntas', info: { site: 'geral', musica: m }, titulo: um ? m.titulo : t('organizar.varias', { n: ids.length }), artista: um ? m.artista : '',
    generos: usados.length ? usados.slice(0, 12) : ['Pop', 'Rap', 'MPB', 'Rock', 'Eletrônica'], albuns: Object.values(d.albuns).sort((a, b) => b.criada - a.criada).slice(0, 12).map((a) => a.nome), album: '', listas: Object.values(d.playlists).sort(ordemNome('nome')).map((p) => p.nome) };
  avisar('ir', 'baixar');
}
async function salvarOrganizar(playlists) {
  const { ids, genero, album } = S, n = await pedir(window.medusa.biblioteca.organizar(ids, { genero, album, playlists }));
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
        const id = await pedir(b.criar(tipo, n));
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
  const varias = S.ids.length > 1, r = S.fonte === 'arquivo' ? await window.medusa.deFora.importar([...S.ids], { titulo: varias ? '' : S.titulo, artista: varias ? '' : S.artista, ...(pressa ? { geral: true } : { genero: S.genero, album: S.album, playlists }) }) : await M().comecar(pressa ? { titulo: S.titulo, artista: S.artista, geral: true } : { titulo: S.titulo, artista: S.artista, genero: S.genero, album: S.album, playlists });
  if (r.erro) {
    S.fase = 'perguntas';
    if (r.erro === 'cancelado') recado(t('baixar.cancelado'));
    else if (r.erro === 'repetida') S.repetida = r.id;
    else S.erro = textoErro(r);
    return desenhar();
  }
  if (varias) return importouVarias(r.ok, pressa);
  if (S.fonte === 'arquivo' && !r.ok.novas.length) { S.fase = 'perguntas'; if (r.ok.repetidas.length) S.repetida = r.ok.repetidas[0]; return desenhar(); }
  const m = S.fonte === 'arquivo' ? r.ok.novas[0] : r.ok;
  // A música já está salva: se a letra falhar, é só um recado.
  if (letra && !pressa) { const l = await ML().salvar(m.id, paraSalvar(letra), false); if (l.erro) recado(textoErro(l)); }
  else if (pressa || S.letra.modo !== 'nao') ML().achar(m.id, 'nova');
  S = vazio();
  desenhar();
  const tocarJa = () => P.tocarLista([m.id], 0);
  if (pressa) { const g = m.caminho.split('/')[0]; return aviso('salva', t('avisos.salva'), g === 'Geral' ? t('pressa.salva') : t('pressa.salvaOutra', { pasta: g }), t('avisos.tocarAgora'), tocarJa); }
  const v = { titulo: m.titulo, genero: m.genero, playlists: playlists.join(', ') };
  aviso('salva', t('avisos.salva'), t(!playlists.length ? 'avisos.salvaTexto' : playlists.length === 1 ? 'avisos.salvaPlaylist' : 'avisos.salvaPlaylists', v), t('avisos.tocarAgora'), tocarJa);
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
ao('lista-falhou', (texto) => { S.erro = texto; });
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

const campo = (rot, v, aoDigitar, extra = {}) => h('input', { type: 'text', class: 'campo', 'aria-label': rot, placeholder: rot, value: v, maxlength: 200, 'data-foco': `campo:${rot}`, oninput: (e) => aoDigitar(e.target.value), ...extra });
function comCriar(rot, k, criar) {
  const f = () => { const n = S[k].trim(); if (n) { S[k] = ''; criar(n); desenhar(); } };
  return h('div', { class: 'com-botao' }, campo(rot, S[k], (v) => { S[k] = v; }, { onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); f(); } } }), h('button', { type: 'button', class: 'ficha', onclick: f, 'data-foco': `criar:${k}` }, t('baixar.criar')));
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
  const r = await ML().procurar({ titulo: S.titulo, artista: S.artista, album: S.album, duracao: S.info.duracao });
  if (s !== S || l.chave !== chave) return;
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

const caixaSeparar = () => S.sugestao && !S.soJuntar ? h('div', { class: 'sugestao', role: 'status' }, h('p', {}, `${t('baixar.separar')} ${t('baixar.separarComo', S.sugestao)}`), h('div', { class: 'linha' }, h('button', { type: 'button', class: 'ficha', 'data-foco': 'separar', onclick: () => mudar({ ...S.sugestao, sugestao: null }) }, t('baixar.separarSim')), h('button', { type: 'button', class: 'simples', 'data-foco': 'naoseparar', onclick: () => mudar({ sugestao: null }) }, t('baixar.separarNao')))) : null;
function perguntas() {
  const org = S.fonte === 'organizar', arq = S.fonte === 'arquivo', tres = org || (arq && S.ids.length > 1), totalP = S.soJuntar ? 2 : tres ? 3 : 4, ultima = S.soJuntar || tres ? 3 : 4, n = S.soJuntar ? S.passo - 1 : S.passo;
  const segue = S.passo < ultima ? () => mudar({ passo: S.passo + 1 }) : () => salvar();
  const pode = S.passo === 1 ? S.genero.trim() && S.titulo.trim() : S.passo === 3 && S.soJuntar ? S.album || (S.sim && S.playlists.length) : true;
  const seguir = pilula(t(S.passo < ultima ? 'baixar.continuar' : S.soJuntar ? 'baixar.adicionar' : org ? 'organizar.salvar' : arq ? 'abrirCom.importarJa' : 'baixar.salvar'), segue, { cheia: true, disabled: !pode, foco: 'seguir' });
  let corpo;
  if (S.passo === 1) {
    const fichas = h('div', { class: 'fichas' });
    const caminho = () => atualizarCaminho();
    const pintarF = () => fichas.replaceChildren(...S.generos.map((g) => ficha(g, g === S.genero.trim(), () => mudar({ genero: g }))));
    pintarF();
    corpo = [h('h2', {}, t(S.ids.length > 1 ? 'organizar.p1' : 'baixar.p1')), h('p', {}, t('baixar.p1t')), campo(t('baixar.genero'), S.genero, (v) => { S.genero = v; pintarF(); caminho(); seguir.disabled = !v.trim(); }, { placeholder: t('baixar.digiteGenero'), class: 'campo alto', onkeydown: (e) => { if (e.key === 'Enter' && S.genero.trim()) { e.preventDefault(); segue(); } } }), fichas];
  } else if (S.passo === 2) {
    corpo = [h('h2', {}, t(S.ids.length > 1 ? 'organizar.p2v' : 'baixar.p2')), h('p', {}, org || arq ? t('organizar.p2') : S.info.album ? t('baixar.p2t', { album: S.info.album, site: SITES[S.info.site] }) : t('baixar.p2s', { site: SITES[S.info.site] })), h('div', { class: 'fichas' }, arq && S.ids.length > 1 ? ficha(t('abrirCom.albumDeCada'), S.album === '*', () => mudar({ album: '*' }), 'f:*') : null, S.albuns.map((a) => ficha(a, a === S.album, () => mudar({ album: a }))), ficha(t('albuns.sem'), !S.album, () => mudar({ album: '' }))), comCriar(t('baixar.novoAlbum'), 'novoA', (a) => { if (!S.albuns.includes(a)) S.albuns.push(a); S.album = a; })];
  } else if (S.passo === 4) corpo = perguntaDaLetra();
  else {
    corpo = [h('h2', {}, t('baixar.p3')), h('p', {}, S.album && S.album !== '*' ? t(S.ids.length > 1 ? 'organizar.p3' : 'baixar.p3t', { album: S.album }) : t('baixar.p3s')), h('div', { class: 'fichas' }, ficha(t('baixar.sim'), S.sim, () => mudar({ sim: true })), ficha(t(S.album ? 'baixar.nao' : 'baixar.naoS'), !S.sim, () => mudar({ sim: false }))),
      S.sim ? [h('div', { class: 'fichas' }, S.listas.map((p) => ficha(p, S.playlists.includes(p), () => mudar({ playlists: S.playlists.includes(p) ? S.playlists.filter((x) => x !== p) : [...S.playlists, p] }), `pl:${p}`))), comCriar(t('baixar.novaPlaylist'), 'novoP', (p) => { if (!S.listas.includes(p)) S.listas.push(p); if (!S.playlists.includes(p)) S.playlists.push(p); })] : null];
  }
  return [h('div', { class: 'pergunta' }, corpo, caixaSeparar()), S.erro ? h('p', { class: 'erro', role: 'alert' }, S.erro) : null, h('div', { class: 'pe' }, h('div', { class: 'onde-fica' }, t('baixar.pergunta', { n, total: totalP }), h('br'), h('span', { id: 'caminho' }, caminhoTexto())),
    S.passo > (S.soJuntar ? 2 : 1) ? h('button', { type: 'button', class: 'simples', 'data-foco': 'volta', onclick: () => mudar({ passo: S.passo - 1 }) }, t('baixar.voltar')) : null, seguir)];
}
const caminhoTexto = () => (S.fonte === 'organizar' ? `Generos/${limpar(S.genero) || '…'}/${S.ids.length === 1 ? musica(S.ids[0])?.caminho.split('/').pop() ?? '' : ''}` : S.soJuntar ? musica(S.repetida)?.caminho ?? '' : `${S.pressa && S.fase === 'baixando' ? dados().geral ?? 'Geral' : `Generos/${limpar(S.genero) || '…'}`}/${S.fonte === 'arquivo' && S.ids.length > 1 ? '' : `${limpar([S.artista, S.titulo].filter(Boolean).join(' - '))}.${S.fonte === 'arquivo' ? musica(S.ids[0])?.nome.split('.').pop().toLowerCase() ?? '' : E.config.formato}`}`);
const atualizarCaminho = () => { const e = document.getElementById('caminho'); if (e) e.textContent = caminhoTexto(); };

const botaoPressa = () => h('div', { class: 'pressa' }, pilula(t('pressa.botao'), () => { if (S.titulo.trim()) salvar(true); }, { icone: 'raio', foco: 'pressa' }), h('small', {}, t('pressa.dica')));

export function baixar() {
  const ocupado = S.fase === 'buscando' || S.fase === 'baixando';
  const casa = S.fonte !== 'link', topo = casa ? h('div', { class: 'link' }, pilula(t('comum.cancelar'), () => { const f = S.fonte; S = vazio(); if (f === 'organizar') avisar('organizou'); else desenhar(); }, { foco: 'desistir', disabled: S.fase === 'baixando' })) : h('form', { class: 'link', onsubmit: (e) => { e.preventDefault(); buscar(); } },
    h('input', { type: 'text', inputmode: 'url', 'aria-label': t('baixar.link'), placeholder: t('baixar.link'), value: S.link, disabled: ocupado, 'data-foco': 'link', maxlength: 2000, oninput: (e) => { S.link = e.target.value; dizerDoLink(); } }),
    h('button', { type: 'submit', class: 'pilula cheia', disabled: ocupado || !E.bib?.disponivel, 'data-foco': 'buscar' }, t(S.fase === 'buscando' ? 'baixar.buscando' : 'baixar.buscar')));
  let caixa;
  const lista = !S.info && !casa && S.fase !== 'buscando' && !S.erro ? telaLista() : null;
  if (lista) return h('div', { class: 'pagina folga com-lista' }, h('header', { class: 'cabeca' }, h('h1', {}, t('baixar.titulo'))), topo, lista);
  // Um link com erro não esconde a fila que está andando.
  const embaixo = !S.info && !casa && S.erro && temFila() && !temLista() ? telaFila() : null;
  if (!S.info) caixa = h('p', { class: S.erro ? 'erro solto' : 'dica', role: S.erro ? 'alert' : 'status' }, S.erro || (E.bib ? (S.fase === 'buscando' ? t('baixar.buscando') : t('baixar.comece')) : t('baixar.semBiblioteca')));
  else {
    const rep = S.repetida && !S.soJuntar;
    let lado;
    if (S.fase === 'baixando') {
      const b = h('div', { id: 'progresso-baixar', class: 'progresso', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span', {}), h('i', {}));
      pintar(b);
      lado = [h('div', { class: 'pergunta' }, h('h2', {}, S.titulo), h('p', {}, caminhoTexto()), b), h('div', { class: 'pe' }, h('div', { class: 'onde-fica' }), pilula(t('baixar.cancelar'), () => (S.fonte === 'arquivo' ? window.medusa.deFora.cancelar() : M().cancelar()), { foco: 'cancelar' }))];
    } else if (rep) {
      const m = musica(S.repetida);
      lado = [h('div', { class: 'pergunta' }, h('h2', {}, t('baixar.jaTem')), h('p', {}, t(S.fonte === 'arquivo' ? 'abrirCom.jaTemUma' : 'baixar.jaTemTexto', { titulo: m?.titulo ?? S.titulo }))), h('div', { class: 'pe' }, h('div', { class: 'onde-fica' }, m?.caminho ?? ''), pilula(t('baixar.tocarAgora'), () => P.tocarLista([S.repetida], 0), { foco: 'tocar' }), pilula(t('baixar.soAdicionar'), () => mudar({ soJuntar: true, passo: 2, album: '' }), { cheia: true, foco: 'juntar' }))];
    } else lado = perguntas();
    const org = S.fonte === 'organizar', fixo = S.fase === 'baixando' || S.repetida || org || S.ids.length > 1, deCasa = org || S.fonte === 'arquivo';
    caixa = h('section', { class: 'caixa encontrada', 'aria-label': t('baixar.encontrada') }, h('div', { class: 'achado' }, deCasa ? capa(S.info.musica, 'cheia', t('baixar.capa')) : S.info.previa ? h('img', { src: S.info.previa, alt: t('baixar.capa') }) : capa(null, 'cheia', t('baixar.semCapa')),
      h('input', { type: 'text', class: 'editavel nome', 'aria-label': t('baixar.campoTitulo'), title: t('baixar.campoTitulo'), value: S.titulo, disabled: fixo, maxlength: 200, 'data-foco': 'titulo', oninput: (e) => { S.titulo = e.target.value; atualizarCaminho(); S.sugestao = null; } }),
      S.ids.length > 1 ? null : h('input', { type: 'text', class: 'editavel', 'aria-label': t('baixar.campoArtista'), title: t('baixar.campoArtista'), placeholder: t('baixar.campoArtista'), value: S.artista, disabled: fixo, maxlength: 200, 'data-foco': 'artista', oninput: (e) => { S.artista = e.target.value; atualizarCaminho(); S.sugestao = null; } }),
      h('p', {}, org ? t('organizar.lado') : deCasa ? t(S.ids.length > 1 ? 'abrirCom.ladoVarias' : 'abrirCom.lado') : S.info.site === 'soundcloud' ? t('baixar.direto') : t(E.config.formato === 'm4a' ? 'baixar.dentroM4A' : 'baixar.dentroMP3')),
      S.fase === 'perguntas' && !S.repetida && !org ? botaoPressa() : null), h('div', { class: 'lado-perguntas' }, lado));
  }
  return h('div', { class: 'pagina folga' }, h('header', { class: 'cabeca' }, h('h1', {}, t(S.fonte === 'organizar' ? 'organizar.titulo' : casa ? 'abrirCom.importar' : 'baixar.titulo')), casa ? topo : null), casa ? null : [topo, embaixo ? null : h('p', { class: `direito${soNomes(S.link) ? ' forte' : ''}`, id: 'dica-link', role: 'status' }, t(soNomes(S.link) ? 'nomes.reconheci' : 'baixar.direito')), !S.info && !ocupado ? planoB() : null], caixa, embaixo);
}
export const estadoBaixar = { ver: () => S, por: (v) => { S = { ...vazio(), ...v }; }, buscar, salvar };
