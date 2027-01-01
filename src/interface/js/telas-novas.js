// Ajuda, Sobre e as linhas novas de Ajustes.
import { introducao } from './introducao.js';
import { E, h, t, avisar, tamanho } from './nucleo.js';
import * as P from './tocador.js';
import { pilula, ficha, pedir, recado, dialogo, confirmar } from './pecas.js';
import { pedir as pedirRitmo, estaMedindo } from './ritmo.js';
import { corDoFundo } from './fundo.js';
import { flores, temGif } from './flores.js';
import { escolhasDeQuantas, mudarDeLugar } from './unica.js';
import { nomeDoMonitor } from './lugares.js';
import { garantirEscuta, parteDoModelo } from './tela-musica.js';

const M = window.medusa;
export async function mudar(v) {
  Object.assign(E.config, v);
  const r = await pedir(M.config(v));
  if (r) Object.assign(E.config, r);
}
const versao = () => E.versao.replace(/\.0$/, '');

/* ---------- Ajuda ---------- */
const TECLAS = [['tocar', 'espaco'], ['proxima', 'Ctrl', '→'], ['anterior', 'Ctrl', '←'], ['mais', 'Ctrl', '↑'], ['menos', 'Ctrl', '↓'], ['buscar', 'Ctrl', 'F'], ['minimizar', 'Ctrl', 'M'], ['ajuda', 'F1'], ['sair', 'Ctrl', 'Q']];
export function ajuda() {
  return h('div', { class: 'pagina folga' }, h('header', { class: 'cabeca' }, h('h1', {}, t('ajuda.titulo')), pilula(t('ajuda.introducao'), () => introducao({ avisar: false }), { foco: 'introducao' })), h('div', { class: 'ajuda' },
    h('section', { class: 'caixa atalhos' }, h('h2', {}, t('ajuda.atalhos')), TECLAS.map(([k, ...ts]) => h('div', { class: 'atalho' }, h('span', {}, t(`ajuda.t.${k}`)), h('span', {}, ts.flatMap((x, i) => [i ? ' + ' : null, h('kbd', {}, x === 'espaco' ? t('ajuda.espaco') : x)]))))),
    h('section', { class: 'caixa duvidas' }, h('h2', {}, t('ajuda.duvidas')), t('ajuda.lista').map(([p, r]) => h('div', {}, h('h3', {}, p), h('p', {}, r))))));
}

/* ---------- Sobre ---------- */
let frase = null;
async function creditos() {
  const l = await pedir(M.creditos());
  if (!l) return;
  const linha = ([nome, dir]) => h('div', {}, h('dt', {}, nome), h('dd', {}, dir));
  await dialogo(t('sobre.creditos'), h('div', { class: 'coluna creditos' }, h('h3', {}, t('sobre.ferramentas')), h('dl', {}, l.programas.map(linha)), h('p', {}, t('sobre.lrclib')), h('p', {}, t('sobre.musicbrainz')), h('p', {}, t('sobre.licenca')), h('p', { lang: 'en' }, 'This software features an adaptation of Hatsune Miku, © Crypton Future Media, Inc. 2007, licensed under a CC BY-NC: https://creativecommons.org/licenses/by-nc/3.0/')), [{ texto: t('comum.fechar'), principal: true, valor: () => null }]);
}
export function sobre() {
  // A frase é do criador do app: sempre em português e sem nenhuma mudança.
  const texto = h('blockquote', { class: 'frase', lang: 'pt-BR', tabindex: '0' });
  const por = () => texto.replaceChildren(...frase.split(/\n+/).filter((x) => x.trim()).map((p) => h('p', {}, p.trim())));
  if (frase) por(); else fetch('textos/frase-sobre.txt').then((r) => r.text()).then((s) => { frase = s; por(); });
  return h('div', { class: 'pagina folga' }, h('header', { class: 'cabeca' }, h('h1', {}, t('sobre.titulo'))), h('section', { class: 'sobre' },
    h('div', { class: 'sobre-arte' }, h('img', { src: 'arte/medusa/m_fone.webp', alt: t('sobre.arte'), draggable: 'false' })),
    h('div', { class: 'sobre-texto' },
      h('div', { class: 'sobre-nome' }, h('img', { src: 'arte/icone/icone-512.png', alt: '' }), h('div', {}, h('h2', {}, 'Medusa Player'), h('p', {}, t('sobre.lema')), h('p', { class: 'versao' }, t('ajustes.versao', { v: E.versao })))),
      texto,
      h('div', { class: 'criador' }, h('img', { src: 'arte/sobre/foto.png', alt: t('sobre.foto') }), h('div', {}, h('p', {}, t('sobre.criado')), h('b', {}, 'Mendes_Cejota'), pilula('github.com/Mendes-Cejota', () => pedir(M.abrirCriador()), { cheia: true, foco: 'github' }))),
      h('p', { class: 'autores' }, `${t('sobre.autores')} `, h('button', { type: 'button', class: 'ligacao', 'data-foco': 'creditos', onclick: creditos }, t('sobre.verCreditos'))))));
}

/* ---------- GIF da pessoa ---------- */
export async function escolherGif() {
  const g = await pedir(M.gif.escolher());
  if (!g) return;
  let cor = null, ok = true;
  try {
    const r = await fetch(`medusa://gif/${g.v}`), d = new ImageDecoder({ data: await r.arrayBuffer(), type: r.headers.get('content-type') });
    const { image } = await d.decode({ frameIndex: 0 }), o = new OffscreenCanvas(image.displayWidth, image.displayHeight), c = o.getContext('2d');
    c.drawImage(image, 0, 0);
    cor = corDoFundo(c.getImageData(0, 0, o.width, o.height));
    image.close(); d.close();
  } catch { ok = false; }
  if (!ok) { await pedir(M.gif.desistir()); recado(t('erros.gif')); return; }
  const tirar = cor ? await dialogo(t('fundo.tirarTitulo'), h('p', {}, h('i', { class: 'amostra-cor', estilo: { background: `rgb(${cor})` } }), t('fundo.tirarTexto')), [{ texto: t('fundo.tirarNao'), valor: () => false }, { texto: t('fundo.tirarSim'), principal: true, valor: () => true }]) : false;
  const r = await pedir(M.gif.usar(Boolean(tirar)));
  if (r) { Object.assign(E.config, r); avisar('aplicar'); }
}

/* ---------- letras e tradutor em Ajustes ---------- */
let tradutor = null, escuta = null, todas = null;
export function progressoLetras(p) {
  const antes = todas?.estado;
  todas = p;
  const e = document.getElementById('todas-letras');
  if (e && antes === p.estado) e.textContent = textoTodas(); else if (E.tela === 'ajustes') avisar('desenhar');
  if (p.estado === 'fim' && antes === 'andando') recado(textoTodas());
}
function textoTodas() {
  const x = todas;
  if (!x || x.estado === 'parada') return t('procura.ajuste');
  if (x.estado === 'andando') return x.atual ? t('procura.andando', { feitas: x.feitas + 1, total: Math.max(x.total, x.feitas + 1), titulo: x.atual.titulo }) : t('procura.ajuste');
  if (x.estado === 'pausada') return `${x.motivo ? `${t(x.motivo === 'disco-fora' ? 'procura.pausaDisco' : 'procura.pausaInternet')} ` : ''}${t('procura.pausada', x)}`;
  return [t('procura.resumo', { ...x, faltou: x.faltou + x.duvida }), x.duvida ? t('procura.resumoDuvida', x) : ''].join(' ').trim();
}
let ultimoN = -1;
export function progressoDoOuvinte(p) { const n = Math.floor(p.parte * 100); if (E.tela === 'ajustes' && n !== ultimoN) { ultimoN = n; avisar('desenhar'); } }
async function procurarTodas() {
  const L = M.letra, n = await pedir(L.todas('faltam')), e = await pedir(M.escuta.estado());
  if (n === undefined || !e) return;
  if (!n) return recado(t('procura.nenhumaFalta'));
  const ouvir = h('input', { type: 'checkbox', checked: e.pronta && E.config.ouvirLetra !== false }), corpo = h('div', { class: 'coluna' }, h('p', {}, t('procura.todasTexto')), e.serve ? h('label', { class: 'marcar' }, ouvir, h('span', {}, t('procura.todasOuvir'), h('small', {}, `${t('procura.todasOuvirTexto')}${e.pronta ? '' : ` ${t('procura.todasOuvirBaixa', { tam: tamanho(e.bytes) })}`}`))) : null);
  if (!(await dialogo(t(n === 1 ? 'procura.todasTitulo1' : 'procura.todasTitulo', { n }), corpo, [{ texto: t('comum.cancelar') }, { texto: t('procura.comecar'), principal: true, valor: () => true }]))) return;
  const quer = ouvir.checked;
  if (quer && !(await garantirEscuta())) return;
  if (quer && E.config.ouvirLetra !== true) await mudar({ ouvirLetra: true });
  const r = await pedir(L.todas('comecar', { ouvir: quer, denovo: true }));
  if (r) { todas = r; avisar('desenhar'); }
}
function linhaDeTodas(bloco) {
  if (!todas) { todas = { estado: 'parada' }; if (E.bib?.disponivel) M.letra.todas('ver').then((r) => { if (r.ok) { todas = r.ok; if (E.tela === 'ajustes' && r.ok.estado !== 'parada') avisar('desenhar'); } }); }
  const f = async (o) => { const r = await pedir(M.letra.todas(o)); if (r) { todas = r; avisar('desenhar'); } }, est = todas.estado, m = parteDoModelo();
  const s = bloco(t('procura.tituloAjuste'), textoTodas(), m !== null ? [h('span', { role: 'status' }, t('procura.baixandoModelo', { n: Math.floor(m * 100) })), pilula(t('comum.cancelar'), () => M.escuta.cancelar(), { foco: 'todas' })]
    : est === 'andando' ? pilula(t('procura.pausar'), () => f('pausar'), { foco: 'todas' }) : est === 'pausada' ? pilula(t('procura.continuar'), () => f('continuar'), { foco: 'todas' }) : pilula(t('procura.todas'), procurarTodas, { foco: 'todas', disabled: !E.bib?.disponivel }));
  Object.assign(s.querySelector('p'), { id: 'todas-letras' });
  s.querySelector('p').setAttribute('role', 'status');
  return s;
}
function linhaDaEscuta(bloco) {
  if (!escuta) { escuta = {}; pedir(M.escuta.estado()).then((e) => { escuta = e ?? {}; if (E.tela === 'ajustes') avisar('desenhar'); }); setTimeout(() => { escuta = null; }, 3000); }
  if (!escuta.bytes || escuta.serve === false || parteDoModelo() !== null) return null;
  const apagar = async () => {
    if (!(await confirmar(t('procura.escutaApagar'), t('procura.escutaApagarTexto'), t('procura.escutaApagar')))) return;
    const e = await pedir(M.escuta.apagar());
    if (e) { escuta = e; recado(t('procura.escutaApagado')); avisar('desenhar'); }
  };
  // A troca só vale com o modelo no computador: sem baixar, fica como estava.
  const trocar = async (o) => {
    const antes = E.config.modeloEscuta ?? null;
    if (o.qual === escuta.qual) return;
    await mudar({ modeloEscuta: o.qual });
    if (!o.pronta && !(await garantirEscuta())) await mudar({ modeloEscuta: antes });
    escuta = null; avisar('desenhar');
  };
  const opcoes = escuta.opcoes ? h('div', { class: 'linha', role: 'group', 'aria-label': t('procura.escutaQual') }, escuta.opcoes.map((o) => ficha(t(o.qual === 'maior' ? 'procura.maisPrecisa' : 'procura.maisRapida', { tam: tamanho(o.bytes) }), escuta.qual === o.qual, () => trocar(o), `f:mod${o.qual}`))) : null;
  return bloco(t('procura.escuta'), t(escuta.pronta ? 'procura.escutaTexto' : 'procura.escutaVazia', { tam: tamanho(escuta.bytes) }), opcoes, escuta.pronta ? [[[true, 'escutaSozinha'], [false, 'escutaPedir']].map(([v, k]) => ficha(t(`procura.${k}`), (E.config.ouvirLetra === true) === v, () => { mudar({ ouvirLetra: v }); avisar('desenhar'); }, `f:ouv${v}`)), pilula(t('procura.escutaApagar'), apagar, { foco: 'ouvinte-apagar' })] : pilula(t('procura.escutaBaixar'), async () => { if (await garantirEscuta()) { escuta = null; avisar('desenhar'); } }, { foco: 'ouvinte-baixar' }));
}
function linhasDaLetra(bloco) {
  if (!tradutor) { tradutor = {}; pedir(M.tradutor.estado()).then((e) => { tradutor = e ?? {}; if (E.tela === 'ajustes') avisar('desenhar'); }); setTimeout(() => { tradutor = null; }, 3000); }
  const apagar = async () => {
    if (!(await confirmar(t('letra.apagarTradutor'), t('letra.apagarTradutorTexto'), t('letra.apagarTradutor')))) return;
    const e = await pedir(M.tradutor.apagar());
    if (e) { tradutor = e; recado(t('letra.tradutorApagado')); avisar('desenhar'); }
  };
  return [
    linhaDeTodas(bloco),
    bloco(t('letra.tituloAjuste'), t('letra.textoAjuste'), [[true, 'letra.ligar'], [false, 'letra.desligar']].map(([v, k]) => ficha(t(k), E.config.letraBusca === v, () => { mudar({ letraBusca: v }); avisar('desenhar'); }, `f:busca${v}`))),
    linhaDaEscuta(bloco),
    bloco(t('foto.tituloAjuste'), t('foto.textoAjuste'), [['perguntar', 'perguntar'], ['sim', 'sim'], ['eu', 'eu'], ['pular', 'pular']].map(([v, k]) => ficha(t(`foto.${k}`), (E.config.fotoArtista ?? 'perguntar') === v, () => { mudar({ fotoArtista: v }); avisar('desenhar'); }, `f:foto${v}`))),
    bloco(t('letra.tradutor'), tradutor?.bytes ? t('letra.tradutorTexto', { tam: tamanho(tradutor.bytes) }) : t('letra.tradutorVazio'), tradutor?.bytes ? pilula(t('letra.apagarTradutor'), apagar, { foco: 'tradutor' }) : null)
  ];
}

/* ---------- monitor ---------- */
let monitores = null;
export function chegouMonitores(l) { monitores = l; if (E.tela === 'ajustes') avisar('desenhar'); }
function linhaDoMonitor(bloco) {
  if (!monitores) { pedir(M.monitores.listar()).then((l) => l && chegouMonitores(l)); return null; }
  const l = monitores.colunas.flat(), { escolha, semPrincipal, desligado } = monitores;
  const op = (id, nome) => ficha(nome, escolha === id || (id === 'principal' && !escolha), async () => { const r = await pedir(M.monitores.usar(id)); if (r) chegouMonitores(r); }, `f:mon${id}`);
  const texto = [t('lugares.ajuste'), desligado ? t(semPrincipal ? 'lugares.desligadoSem' : 'lugares.desligado', { nome: desligado }) : '', semPrincipal && l.length > 1 && !desligado && (!escolha || escolha === 'principal') ? t('lugares.semPrincipal', { amb: E.hyprland ? 'Hyprland' : 'Linux' }) : '', l.length < 2 && !desligado ? t('lugares.so') : ''].filter(Boolean).join(' ');
  const nome = (m) => `${nomeDoMonitor(m)}${m.principal && l.length > 1 ? `, ${t('lugares.principal').toLowerCase()}` : ''}`;
  const desl = desligado ? h('button', { type: 'button', class: 'ficha', 'aria-pressed': 'true', disabled: true }, t('lugares.opcaoDesligada', { nome: desligado })) : null;
  return bloco(t('lugares.monitor'), texto, semPrincipal ? null : op('principal', t('lugares.seguir')), l.length > 1 || desligado ? l.map((m) => op(m.id, nome(m))) : null, desl);
}

/* ---------- linhas novas de Ajustes ---------- */
export function linhasNovas(bloco) {
  const c = E.config, quem = E.personagens.ouvintes, a = P.atual(), m = a?.deFora ? null : a;
  const op = (campo, l) => l.map(([v, k]) => ficha(t(k), c[campo] === v, () => { mudar({ [campo]: v }); avisar('desenhar'); }, `f:${campo}${v}`));
  const ritmo = async (jeito) => {
    const antes = m.ritmo?.bpm, r = pedirRitmo(m.id, jeito);
    avisar('desenhar');
    const x = await pedir(r);
    if (!x) return;
    recado(jeito === 'medir' && !x.claro ? t('ritmo.semBatida') : x.bpm === antes && jeito !== 'medir' ? t('ritmo.limite') : t('ritmo.agora', { n: Math.round(x.bpm) }));
    avisar('desenhar');
  };
  const texto = !m ? t('ritmo.semMusica') : estaMedindo() ? t('ritmo.medindo') : m.ritmo ? `${t('ritmo.texto')} ${t('ritmo.agora', { n: Math.round(m.ritmo.bpm) })}` : t('ritmo.texto');
  const b = (k, jeito) => pilula(t(k), () => ritmo(jeito), { disabled: !m || estaMedindo(), foco: `r:${jeito}` });
  return [
    ...linhasDaLetra(bloco),
    quem.length ? bloco(t('ouvinte.titulo'), t('ouvinte.texto'), op('ouvinte', [...quem.map((q) => [q, `ouvinte.${q}`]), ['ninguem', 'ouvinte.ninguem']])) : null,
    quem.length ? bloco(t('ouvinte.cabelo'), t('ouvinte.cabeloTexto'), op('cabelo', [['tema', 'ouvinte.doTema'], ['original', 'ouvinte.original']]), h('button', { type: 'button', class: 'ficha', 'aria-pressed': String(c.cabelo.startsWith('#')), 'aria-expanded': 'false', 'data-painel': 'temas', 'data-foco': 'f:cabelocor', onclick: () => avisar('painel', 'temas', 'animacoes') }, c.cabelo.startsWith('#') ? h('i', { class: 'amostra-cor', estilo: { background: c.cabelo } }) : null, t('ouvinte.escolher'))) : null,
    bloco(t('ritmo.titulo'), texto, b('ritmo.devagar', 'devagar'), b('ritmo.rapido', 'rapido'), b('ritmo.medir', 'medir')),
    bloco(t('fundo.titulo'), t(E.personagens.gifs.length ? 'fundo.texto' : 'fundo.textoSem'), pilula(t('fundo.abrir'), () => avisar('painel', 'temas', 'animacoes'), { foco: 'fundo', 'data-painel': 'temas', 'aria-expanded': 'false' }), pilula(t('fundo.meu'), escolherGif, { foco: 'gif' })),
    temGif() ? bloco(t('fundo.quantos'), t('fundo.quantosTexto'), escolhasDeQuantas('a', 'ficha'), c.quantos === 'unica' ? pilula(t('unica.mudar'), mudarDeLugar, { icone: 'mover', foco: 'mudar-lugar-a' }) : null) : null,
    bloco(t('fundo.tocando'), t('fundo.tocandoTexto'), op('medusaTocando', [[true, 'fundo.ligado'], [false, 'fundo.desligado']])),
    bloco(t('fundo.pausar'), t('fundo.pausarTexto'), op('aoPausar', [['tudo', 'fundo.tudo'], ['fundo', 'fundo.continuar']])),
    linhaDoMonitor(bloco),
    bloco(t('abrirCom.ajuste'), t('abrirCom.ajusteTexto'), op('aoAbrir', [[null, 'abrirCom.perguntar'], ['tocar', 'abrirCom.tocar'], ['importar', 'abrirCom.importarCurto']])),
    bloco(t('bandeja.titulo'), t('bandeja.texto'), [[true, 'bandeja.mostrar'], [false, 'bandeja.esconder']].map(([v, k]) => ficha(t(k), c.bandeja === v, () => { mudar({ bandeja: v }); avisar('desenhar'); }, `f:band${v}`)))
  ];
}

/* ---------- instalar e desinstalar ---------- */
export async function abrirInstalador() { await pedir(M.abrirInstalador()); }

const motivo = (m) => (['EACCES', 'EPERM', 'EROFS'].includes(m) ? t('desinstalar.motivos.permissao') : m === 'sem-lixeira' ? t('desinstalar.motivos.lixeira') : m === 'linha' ? t('desinstalar.motivos.linha') : m);
export async function desinstalar() {
  const l = await pedir(M.desinstalar.lista());
  if (!l) return;
  const com = l.musicas.filter((x) => x.n), n = com.reduce((s, x) => s + x.n, 0), fora = l.musicas.reduce((s, x) => s + x.fora.length, 0), semLixeira = com.filter((x) => !x.lixeira), longe = l.musicas.filter((x) => !x.ligado);
  // Caminhos com ~ no lugar da pasta pessoal. O caminho inteiro aparece na última confirmação.
  const curto = (p) => (p.startsWith(`${l.casa}/`) ? `~${p.slice(l.casa.length)}` : p);
  l.musicas.forEach((x) => { x.raiz = curto(x.raiz); });
  const quanto = (x, inteiro) => t('desinstalar.lugar', { musicas: t('comum.musicas', { n: x.n }), tam: tamanho(x.bytes), lugar: x.nome ? (inteiro ? `${x.nome} (${x.raiz})` : x.nome) : x.raiz });
  const d = h('dialog', { class: 'desinstalar', 'aria-label': t('desinstalar.pergunta') }), texto = h('div', { class: 'texto' });
  d.append(flores(), h('section', { class: 'folha' }, h('div', { class: 'arte' }, h('img', { src: 'arte/medusa/m_pisca.webp', alt: 'Medusa', draggable: 'false' })), texto));
  let fase = 'pergunta';
  const por = (titulo, meio, botoes) => texto.replaceChildren(h('h2', {}, titulo), h('div', { class: 'meio' }, meio), h('div', { class: 'linha' }, botoes));
  d.addEventListener('cancel', (e) => { if (fase === 'fazendo') e.preventDefault(); });
  // Depois de desinstalado, fechar esta tela fecha o app.
  d.addEventListener('close', () => { d.remove(); if (fase === 'fim') M.sair(true); });

  const opcao = (v, nome, linhas, desligada) => h('label', { class: 'cartao-opcao' }, h('input', { type: 'radio', name: 'musicas', value: v, checked: v === 'guardar', disabled: desligada, onchange: () => trocar() }), h('b', {}, nome), linhas.map((x) => h('small', {}, x)));
  const vai = pilula(t('desinstalar.titulo'), () => seguir(), { cheia: true });
  // Guardar as músicas pergunta também das letras e das capas animadas, se houver.
  const nl = l.musicas.reduce((s, x) => s + x.letras, 0), nc = l.musicas.reduce((s, x) => s + x.capas, 0);
  const itens = [nl ? t('desinstalar.letras', { n: nl }) : null, nc ? t('desinstalar.capas', { n: nc }) : null].filter(Boolean).join(t('desinstalar.e'));
  const extras = h('input', { type: 'checkbox', checked: true }), linhaExtras = itens ? h('label', { class: 'marcar extras' }, extras, h('span', {}, t('desinstalar.extras', { itens }), h('small', {}, t('desinstalar.extrasTexto')))) : null;
  const querApagar = () => d.querySelector('input[value=apagar]')?.checked;
  const trocar = () => { if (linhaExtras) linhaExtras.hidden = querApagar(); vai.textContent = t(querApagar() ? 'desinstalar.botaoApagar' : 'desinstalar.titulo'); };
  // O que não será apagado aparece sempre, antes da escolha.
  const avisos = [...longe.map((x) => t('desinstalar.desligado', { lugar: x.nome || x.raiz, musicas: t('comum.musicas', { n: x.total }) })), ...(fora ? [t('desinstalar.fora', { n: fora })] : [])];
  por(t('desinstalar.pergunta'), [h('p', {}, t('desinstalar.texto')),
    opcao('guardar', t('desinstalar.guardar'), [t('desinstalar.guardarTexto')]), linhaExtras,
    opcao('apagar', t('desinstalar.apagar'), n ? [...com.map((x) => quanto(x)), t(semLixeira.length === com.length ? 'desinstalar.semLixeira' : semLixeira.length ? 'desinstalar.meiaLixeira' : 'desinstalar.vaiLixeira', { lugar: semLixeira.map((x) => x.nome || x.raiz).join(', ') })] : [t('desinstalar.nada')], !n),
    avisos.map((x) => h('p', { class: 'nota' }, x))].filter(Boolean), [pilula(t('comum.cancelar'), () => d.close()), vai]);

  async function seguir() {
    const apagar = querApagar();
    if (apagar) {
      const lista = h('div', { class: 'coluna' }, com.map((x) => h('p', {}, quanto(x, true))), h('p', {}, t('desinstalar.sobram')), avisos.map((x) => h('p', {}, x)));
      if (!(await dialogo(t('desinstalar.ultima'), lista, [{ texto: t('comum.cancelar') }, { texto: t('desinstalar.botaoApagar'), principal: true, valor: () => true }]))) return;
      if (semLixeira.length && !(await dialogo(t('desinstalar.definitivo'), h('div', { class: 'coluna' }, semLixeira.map((x) => h('p', {}, quanto(x, true))), h('p', {}, t('desinstalar.definitivoTexto'))), [{ texto: t('comum.cancelar') }, { texto: t('desinstalar.definitivoSim'), principal: true, valor: () => true }]))) return;
    }
    fase = 'fazendo';
    P.pausar();
    por(t('desinstalar.fazendo'), h('p', { role: 'status' }, t('desinstalar.espere')), []);
    const r = await pedir(M.desinstalar.fazer({ extras: !apagar && Boolean(linhaExtras) && !extras.checked, musicas: apagar, definitivo: apagar && semLixeira.length > 0 }));
    if (!r) { fase = 'pergunta'; d.close(); return; }
    fase = 'fim';
    const m = r.musicas, x = r.extras ?? m, falhas = [...r.falhas, ...(m?.falhas ?? []), ...(r.extras?.falhas ?? [])], foram = [x?.letras ? t('desinstalar.letras', { n: x.letras }) : null, x?.capas ? t('desinstalar.capas', { n: x.capas }) : null].filter(Boolean).join(t('desinstalar.e'));
    por(t(falhas.length ? 'desinstalar.fimFalhas' : 'desinstalar.fim'), [
      h('p', {}, t('desinstalar.saiu')),
      h('ul', {}, [r.app ? t('desinstalar.r.app', { p: curto(r.app) }) : null, r.icones ? t('desinstalar.r.icones', { n: r.icones }) : null, r.comando ? t('desinstalar.r.comando', { p: curto(r.comando) }) : null, r.linha ? t('desinstalar.r.linha', { p: curto(r.linha) }) : null, t('desinstalar.r.ajustes', { p: curto(r.ajustes) }), foram ? t('desinstalar.r.extras', { itens: foram }) : null,
        m?.lixeira ? t('desinstalar.r.lixeira', { n: m.lixeira, tam: tamanho(m.bytes) }) : null, m?.definitivas ? t('desinstalar.r.definitivas', { n: m.definitivas }) : null, m && m.atalhos + m.listas ? t('desinstalar.r.listas', { n: m.atalhos + m.listas }) : null].filter(Boolean).map((x) => h('li', {}, x))),
      apagar ? null : h('p', {}, t('desinstalar.guardadas')),
      m?.desligadas.length || m?.fora.length ? avisos.map((x) => h('p', { class: 'nota' }, x)) : null,
      falhas.length ? [h('p', {}, t('desinstalar.naoSaiu')), h('ul', {}, falhas.map((f) => h('li', {}, `${curto(f.p)}: ${motivo(f.motivo)}`)))] : null
    ], [pilula(t('comum.fechar'), () => d.close(), { cheia: true, foco: 'fim' })]);
  }
  document.body.append(d);
  d.showModal();
  d.querySelector('input:checked').focus({ focusVisible: false });
}
