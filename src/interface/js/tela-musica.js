// Tocando agora: a capa, os comandos e a letra acompanhando a música.
import { E, h, t, icone, tempo, avisar, tamanho, textoErro, musica } from './nucleo.js';
import * as P from './tocador.js';
import { barra, barraMusica, botao, pilula, ficha, coracao, pedir, recado, dialogo, confirmar, aviso, menuDe, menuMusica } from './pecas.js';
import { comecarMarcas, telaMarcar, teclaDeMarcar, posicaoDeMarcar } from './marcar-letra.js';
import { capaViva, escolhaDe, conferirCapas, calmo } from './capa-viva.js';
import { lerLetra, linhasCruas, encaixar, realinhar, idiomaDe, linhaAtual, quandoToca, versao, escalaPara, paraOnde, naoCantada, IDIOMAS_LETRA } from './letra-base.js';
import { nomesComLink, nomesTodos } from './quem.js';
import { M, alvoDe, resumo, primeiras, paraSalvar } from './letras.js';

const T = () => window.medusa.tradutor;
const O = () => window.medusa.escuta;
const vazio = (id) => ({ id, trabalho: null, ultimo: null, copiou: false, fase: 'lendo', letra: null, opcoes: [], falhou: false, rascunho: '', traduzir: true, editando: null, naoDeu: false, semAviso: false, traduzindo: null, erroTraducao: null, falta: null, sinc: null, volta: false, marca: null });
// O que já foi marcado na mão não se perde se a música mudar no meio.
const marcas = new Map();
let S = vazio(null), painel = null, linhas = [], corpo = null, ativa = -2, mexeu = 0, baixando = null, modelo = null;

const musicaDaVez = () => P.atual();
const alvo = () => alvoDe(S.letra?.idioma);
const modo = () => E.config.letraModo ?? 'dupla';
const mudarConfig = async (v) => { Object.assign(E.config, v); const r = await pedir(window.medusa.config(v)); if (r) Object.assign(E.config, r); };
const situacao = () => { const m = musicaDaVez(), l = S.letra, v = versao(m, l.duracao); return { ...v, segue: Boolean(l.tempos) && (!v.modificada || l.ajuste.acompanhar) }; };
const valeAqui = (id) => S.id === id;

/* ---------- carregar e guardar ---------- */
async function carregar(id) {
  S = vazio(id);
  const r = await M().ler(id);
  if (!valeAqui(id)) return;
  S.letra = r.ok ?? null;
  if (S.letra) { const e = (await M().sincEstado(id)).ok; if (!valeAqui(id)) return; S.sinc = e?.parte ?? null; S.volta = Boolean(e?.desfazer); if (marcas.has(id)) { S.marca = marcas.get(id); S.fase = 'marcando'; return refazer(); } }
  // Sem letra: a procura começa sozinha, ou mostra onde a última parou.
  if (!S.letra) { const x = await M().abrir(id); if (!valeAqui(id)) return; porEstado(x.ok); }
  S.fase = S.fase === 'lendo' ? 'pronta' : S.fase;
  refazer();
}
function porEstado(x) {
  if (!x) return;
  S.trabalho = x.trabalho;
  S.ultimo = x.ultimo;
  S.falhou = ['nada', 'falhou'].includes(x.ultimo?.fim);
  if (x.ultimo?.fim === 'duvida' && x.ultimo.opcoes?.length) { S.opcoes = x.ultimo.opcoes; S.fase = 'opcoes'; }
}
// O processo principal conta cada passo da procura.
export function progressoLetra(p) {
  if (!valeAqui(p.id)) {
    // "Eu aviso quando ficar pronta": só para o que a pessoa abriu, e não para a biblioteca inteira.
    if (['achou', 'escreveu'].includes(p.fim) && ['aberta', 'ouvir'].includes(p.jeito)) { const m = musica(p.id); if (m) recado(t('procura.pronta', { titulo: m.titulo })); }
    return;
  }
  if (p.fim) {
    const era = S.trabalho?.jeito;
    S.trabalho = null;
    S.ultimo = { fim: p.fim, fontes: Object.fromEntries(p.fontes.map((f) => [f.id, f.estado])), opcoes: p.opcoes };
    if (p.letra) { const guarda = { rascunho: S.rascunho, traduzir: S.traduzir }; Object.assign(S, vazio(p.id), guarda); receber(p.id, p.letra); if (p.fim === 'escreveu') recado(t('procura.escrevi')); return; }
    if (p.fim === 'duvida') { S.opcoes = p.opcoes; S.fase = 'opcoes'; return refazer(); }
    S.fase = 'pronta';
    S.falhou = p.fim !== 'parada';
    if (p.erro) recado(textoErro({ erro: p.erro, detalhe: p.detalhe })); else if (S.letra && era === 'nome' && p.fim === 'nada') recado(t('letra.naoAchei'));
    return refazer();
  }
  const antes = S.trabalho;
  S.trabalho = p;
  const barraP = document.getElementById('parte-letra');
  if (barraP && antes && JSON.stringify(antes.fontes) === JSON.stringify(p.fontes) && antes.naVez === p.naVez) pintarParte(); else refazer();
}
export function progressoEscuta(p) { modelo = p.parte; pintarParte(); }
function pintarParte() {
  const e = document.getElementById('parte-letra');
  if (!e) return refazer();
  const n = Math.floor((modelo ?? S.trabalho?.parte ?? S.sinc ?? 0) * 100);
  e.querySelector('i').style.width = `${n}%`;
  e.setAttribute('aria-valuenow', n);
  document.getElementById('texto-parte').textContent = textoDaParte();
}
function textoDaParte() {
  if (modelo !== null) return t('procura.baixandoModelo', { n: Math.floor(modelo * 100) });
  const j = S.trabalho;
  if (!j && S.sinc !== null) return S.sinc ? t('sincLetra.andamento', { n: Math.floor(S.sinc * 100) }) : t('sincLetra.comeco');
  if (!j) return '';
  if (j.fase === 'ouvir') return j.naVez ? t('procura.escrevendo', { n: Math.floor(j.parte * 100) }) : t('procura.naFila');
  return t(j.fase === 'depois' ? 'procura.depois' : 'procura.olhando');
}
// Guarda a resposta do processo principal, se ainda for a mesma música.
function receber(id, l) { if (!l || !valeAqui(id)) return; S.letra = l; S.fase = 'pronta'; refazer(); }
async function salvar(l) {
  const id = S.id, dados = paraSalvar(l);
  let r = await M().salvar(id, dados, false);
  if (r.erro === 'letra-sua') {
    if (!(await confirmar(t('letra.trocarTitulo'), t('letra.trocarTexto'), t('letra.trocar')))) { S.fase = 'pronta'; refazer(); return false; }
    r = await M().salvar(id, dados, true);
  }
  const n = await pedir(r);
  if (!n) return false;
  if (valeAqui(id)) Object.assign(S, vazio(id));
  receber(id, n);
  recado(t('letra.salva'));
  return true;
}
async function achar(jeito, nome) {
  const id = S.id;
  if (jeito !== 'ouvir' && !E.config.letraBusca) return recado(t('letra.desligada'));
  S.fase = 'pronta';
  const r = await M().achar(id, jeito, nome);
  if (!valeAqui(id)) return;
  if (r.erro) { recado(textoErro(r)); return refazer(); }
  if (r.ok.trabalho) S.trabalho = r.ok.trabalho;
  refazer();
}
// Ouvir e escrever: na primeira vez, mostra o tamanho do que vai baixar e pede confirmação.
export async function garantirEscuta() {
  const e = await pedir(O().estado());
  if (!e) return false;
  if (!e.serve) { recado(t('erros.escuta-sem-programa')); return false; }
  if (e.pronta) { if (E.config.ouvirLetra === null) await mudarConfig({ ouvirLetra: true }); return true; }
  const falta = tamanho(e.bytes), corpoD = h('div', { class: 'coluna' }, h('p', {}, t('procura.modeloTexto', { tam: falta })), e.guardado > 1e6 ? h('p', {}, t('procura.modeloParte', { tam: tamanho(e.guardado) })) : null, e.lento ? h('p', {}, t('procura.lento')) : null);
  if (!(await dialogo(t('procura.modeloTitulo'), corpoD, [{ texto: t('procura.agoraNao') }, { texto: t('procura.baixarModelo'), principal: true, valor: () => true }]))) return false;
  modelo = e.guardado / e.bytes;
  avisar('desenhar');
  const r = await O().baixar();
  modelo = null;
  if (r.erro) recado(r.erro === 'cancelado' ? t('procura.modeloParou') : textoErro(r)); else await mudarConfig({ ouvirLetra: true });
  avisar('desenhar');
  return !r.erro;
}
export const parteDoModelo = () => modelo;
async function ouvirEscrever() { const id = S.id; if (modelo !== null) return; if (await garantirEscuta()) { if (valeAqui(id)) achar('ouvir'); else pedir(M().achar(id, 'ouvir')); } }
async function google() { const id = S.id; if ((await pedir(M().google(id))) === undefined && !valeAqui(id)) return; S.copiou = true; refazer(); }
async function colarCopiada() {
  const id = S.id, x = await pedir(M().copiada());
  if (x === undefined || !valeAqui(id)) return;
  if (!x.trim()) return recado(t('procura.nadaCopiado'));
  S.rascunho = x; S.origem = 'colada'; S.copiou = false;
  refazer();
}
async function outroNome() {
  const m = musicaDaVez();
  const c = (rot, v, foco) => h('input', { type: 'text', class: 'campo', value: v, maxlength: 200, autofocus: foco, 'aria-label': rot });
  const a = c(t('letra.nomeMusica'), m.titulo, true), b = c(t('letra.nomeArtista'), m.artista);
  const r = await dialogo(t('letra.outroNome'), h('div', { class: 'coluna' }, h('label', { class: 'coluna' }, t('letra.nomeMusica'), a), h('label', { class: 'coluna' }, t('letra.nomeArtista'), b)), [{ texto: t('comum.cancelar') }, { texto: t('letra.buscar'), principal: true, valor: () => [a.value.trim(), b.value.trim()] }]);
  if (r?.[0]) achar('nome', { titulo: r[0], artista: r[1] });
}
async function enviarArquivo() {
  const id = S.id, r = await pedir(M().arquivo());
  if (r && valeAqui(id)) { S.rascunho = r.texto; S.origem = 'arquivo'; refazer(); }
}
async function salvarRascunho() {
  const l = lerLetra(S.rascunho);
  if (!l.linhas.some(Boolean)) return recado(t('letra.vazia'));
  const quer = S.traduzir, idioma = idiomaDe(l.linhas);
  const id = S.id;
  if (!(await salvar({ ...l, idioma, origem: S.origem ?? 'colada' }))) return;
  if (l.erros) recado(t('letra.errosTempo', { n: l.erros }));
  await mudarConfig({ letraModo: quer ? 'dupla' : 'original' });
  avisar('desenhar');
  if (!l.tempos && (await dialogo(t('sincLetra.quer'), h('p', {}, t('sincLetra.querTexto')), [{ texto: t('procura.agoraNao') }, { texto: t('sincLetra.botao'), principal: true, valor: () => true }]))) sincronizarLetra(id);
}

/* ---------- sincronizar a letra ---------- */
// Só os tempos mudam. O texto continua o da pessoa.
export async function sincronizarLetra(id) {
  if (modelo !== null) return recado(t('erros.modelo-ocupado'));
  if (!(await garantirEscuta())) return;
  const r = await pedir(M().sincronizar(id));
  if (r && valeAqui(id)) { S.sinc = r.parte; refazer(); }
}
async function desfazerSinc(id) {
  const l = await pedir(M().sincDesfazer(id));
  if (!l) return;
  if (valeAqui(id)) { S.volta = false; if (['editando', 'marcando'].includes(S.fase)) S.letra = l; else receber(id, l); }
  recado(t('sincLetra.desfeito'));
}
export function progressoSincLetra(p) {
  const aqui = valeAqui(p.id);
  if (!p.fim) { if (aqui) { const era = S.sinc; S.sinc = p.parte; if (era === null || document.getElementById('parte-letra')) pintarParte(); } return; }
  if (aqui) { S.sinc = null; if (p.letra) { S.letra = p.letra; S.volta = true; } if (!['editando', 'marcando'].includes(S.fase)) refazer(); }
  const titulo = musica(p.id)?.titulo ?? '';
  if (p.fim === 'pronta') return aviso('salva', t(p.marcadas ? 'sincLetra.parte' : 'sincLetra.toda', { achadas: p.achadas, total: p.total }), titulo, t('albuns.desfazer'), () => desfazerSinc(p.id));
  if (p.fim === 'poucas') return aviso('nada', t('sincLetra.poucas'), `${titulo}. ${t('sincLetra.poucasTexto', { achadas: p.achadas, total: p.total })}`, aqui && E.tela === 'tocando' ? t('sincLetra.naMao') : t('comum.ok'), () => { if (aqui && valeAqui(p.id) && E.tela === 'tocando') marcar(false); }, { fica: true });
  recado(p.fim === 'parada' ? t('sincLetra.parei') : textoErro(p));
}
function marcar(so) {
  const l = S.letra, quais = l.linhas.map((_, i) => i).filter((i) => !naoCantada(l.linhas[i]) && (!so || l.conferir?.includes(i)));
  if (!quais.length) return;
  S.marca = comecarMarcas({ tempos: l.tempos ? l.tempos.map((x) => (x === null ? null : quandoToca(x, l.ajuste))) : l.linhas.map(() => null), quais, so });
  marcas.set(S.id, S.marca); S.fase = 'marcando';
  refazer();
}
function sairDeMarcar() { marcas.delete(S.id); S.marca = null; S.fase = 'pronta'; refazer(); }
async function salvarMarcas(v) {
  const id = S.id, n = await pedir(M().marcar(id, { linhas: S.letra.linhas, ...v }));
  if (!n) return;
  marcas.delete(id);
  if (valeAqui(id)) { S.marca = null; S.volta = true; receber(id, n); }
  recado(t('sincLetra.salvei'));
}
function maisDaLetra(ancora) {
  const id = S.id, l = S.letra, anda = S.sinc !== null;
  menuDe(ancora, t('sincLetra.mais'), [[t(l.tempos ? 'sincLetra.denovo' : 'sincLetra.botao'), () => sincronizarLetra(id), anda || modelo !== null], [t('sincLetra.naMao'), () => marcar(false), anda], l.conferir?.length && [t('sincLetra.soMarcadas', { n: l.conferir.length }), () => marcar(true), anda], S.volta && [t('sincLetra.desfazer'), () => desfazerSinc(id), anda]]);
}
// Antes dos atalhos do app: em marcar, Espaço marca a linha em vez de pausar.
addEventListener('keydown', (e) => { if (S.fase === 'marcando' && S.marca && E.tela === 'tocando' && painel?.isConnected && !document.querySelector('dialog[open], .menu-flutuante') && teclaDeMarcar(e, S.marca, refazer)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
let vezAjuste = 0;
function ajustar(a) {
  const id = S.id;
  S.letra = { ...S.letra, ajuste: { ...S.letra.ajuste, ...a } };
  ativa = -2;
  seguir();
  clearTimeout(vezAjuste);
  const aj = S.letra.ajuste;
  vezAjuste = setTimeout(() => pedir(M().ajustar(id, aj)), 300);
}
function deslocar(d) {
  const n = Math.round((S.letra.ajuste.atraso + d) * 10) / 10;
  ajustar({ atraso: n });
  const v = Math.abs(n).toLocaleString(E.config.idioma, { maximumFractionDigits: 1 });
  recado(n ? t(n > 0 ? 'letra.atrasada' : 'letra.adiantada', { n: v }) : t('letra.noTempo'));
}
function tentar() {
  const k = escalaPara(musicaDaVez(), S.letra.duracao);
  if (!k) { S.naoDeu = true; return refazer(); }
  ajustar({ escala: k, atraso: 0, acompanhar: true });
  refazer();
}

/* ---------- tradução ---------- */
export function progressoTraducao(p) { if (S.traduzindo && p.id === S.id) { S.traduzindo.parte = p.parte; const e = document.getElementById('traduzindo'); if (e) e.textContent = t('letra.traduzindo', { n: Math.round(p.parte * 100) }); } }
export function progressoTradutor(p) { baixando = p.parte; const e = document.getElementById('baixando-tradutor'); if (e) e.textContent = t('letra.baixandoTradutor', { n: Math.round(p.parte * 100) }); }
// Traduz sozinho só quando o tradutor já está no computador e a pessoa quer ver a tradução.
async function garantirTraducao() {
  const l = S.letra, id = S.id, para = alvo();
  if (modo() !== 'dupla' || !l?.idioma || l.instrumental || l.traducoes[para] || S.traduzindo || S.erroTraducao || S.falta?.para === para) return;
  const r = await T().falta(l.idioma, para);
  if (!valeAqui(id) || S.traduzindo) return;
  if (r.erro) { S.erroTraducao = textoErro(r); return refazer(); }
  S.falta = { para, ...r.ok };
  if (r.ok.pares.length) return refazer();
  traduzir(para);
}
async function traduzir(para, trocar = false) {
  const id = S.id;
  S.traduzindo = { para, parte: 0 };
  S.erroTraducao = null;
  refazer();
  const r = await M().traduzir(id, para, trocar);
  if (!valeAqui(id)) return;
  S.traduzindo = null;
  if (r.erro) S.erroTraducao = textoErro(r); else S.letra = r.ok;
  refazer();
}
async function baixarTradutor() {
  const id = S.id, de = S.letra.idioma, para = alvo();
  baixando = 0;
  refazer();
  const r = await T().baixar(de, para);
  baixando = null;
  S.falta = null;
  if (r.erro) recado(textoErro(r));
  if (valeAqui(id)) refazer(); else if (E.tela === 'tocando') avisar('desenhar');
}
async function trocarIdioma() {
  const id = S.id, atual = S.letra.idioma;
  const v = await dialogo(t('letra.qualIdioma'), (fechar) => h('div', { class: 'coluna' }, h('p', {}, t('letra.trocarIdiomaTexto')), h('div', { class: 'fichas' }, IDIOMAS_LETRA.map((i) => ficha(t(`letra.nome.${i}`), i === atual, () => fechar(i))))), [{ texto: t('comum.cancelar') }]);
  if (v && v !== atual) porIdioma(id, v);
}
async function porIdioma(id, v) { const l = await pedir(M().idioma(id, v)); if (valeAqui(id)) { S.falta = null; S.erroTraducao = null; } receber(id, l); }

/* ---------- editar ---------- */
function abrirEditor() {
  const l = S.letra, para = l.idioma ? alvo() : null, tr = para && l.traducoes[para]?.linhas;
  S.editando = { o: l.linhas.join('\n'), t: tr ? tr.join('\n') : '', antes: tr ? tr.join('\n') : '', para, erro: '' };
  S.fase = 'editando';
  refazer();
}
async function salvarEdicao() {
  const e = S.editando, l = S.letra, id = S.id, lida = lerLetra(e.o);
  if (!lida.linhas.some(Boolean)) { e.erro = t('letra.vazia'); return refazer(); }
  const tempos = lida.tempos ?? realinhar(l.linhas, l.tempos, lida.linhas);
  let traducao = null;
  if (e.para && e.t.trim() && e.t !== e.antes) {
    const cruas = linhasCruas(e.t);
    traducao = cruas.length === lida.linhas.length ? cruas : encaixar(lida.linhas, cruas);
    if (!traducao) { e.erro = t('letra.linhasDiferentes', { a: lida.linhas.filter(Boolean).length, b: cruas.filter(Boolean).length }); return refazer(); }
  }
  const n = await pedir(M().corrigir(id, { linhas: lida.linhas, tempos, para: e.para, traducao }));
  if (!n || !valeAqui(id)) return;
  S.editando = null;
  receber(id, n);
  recado(t('letra.salva'));
}
// A linha de pouca certeza: a pessoa corrige ali mesmo, ou diz que está certa.
async function conferirLinha(i) {
  const id = S.id, l = S.letra, antes = l.linhas[i], campo = h('input', { type: 'text', class: 'campo', 'aria-label': t('procura.linha'), value: antes, maxlength: 300, autofocus: true });
  const v = await dialogo(t('procura.linha'), h('div', { class: 'coluna' }, h('p', {}, t('procura.linhaTexto')), campo), [{ texto: t('comum.cancelar') }, { texto: t('sincLetra.salvar'), principal: true, valor: () => campo.value.trim() || antes }]);
  if (!v || !valeAqui(id) || S.letra?.linhas[i] !== antes) return;
  const n = await pedir(M().corrigir(id, { linhas: S.letra.linhas.map((x, j) => (j === i ? v : x)), tempos: S.letra.tempos, certa: i }));
  if (n && valeAqui(id)) receber(id, n);
}
async function ouvirDeNovo() {
  const id = S.id;
  if (!(await garantirEscuta()) || !valeAqui(id) || (await pedir(M().apagar(id))) === undefined) return;
  S = { ...vazio(id), fase: 'pronta' };
  achar('ouvir');
}
async function apagar() {
  const id = S.id;
  if (!(await confirmar(t('letra.apagar'), t('letra.apagarTexto'), t('letra.apagar')))) return;
  if ((await pedir(M().apagar(id))) === undefined || !valeAqui(id)) return;
  S = { ...vazio(id), fase: 'pronta' };
  refazer();
}

/* ---------- acompanhar ---------- */
const PAUSA = 5000;
function centrar(suave = true) {
  const n = linhas[ativa];
  if (!n || !corpo) return;
  corpo.scrollTo({ top: n.offsetTop - (corpo.clientHeight - n.offsetHeight) / 2, behavior: suave && !calmo.matches ? 'smooth' : 'instant' });
}
function rolou() {
  mexeu = performance.now();
  clearTimeout(rolou.t);
  rolou.t = setTimeout(() => { if (corpo?.isConnected && corpo.dataset.segue) centrar(); }, PAUSA);
}
function seguir() {
  if (!corpo?.dataset.segue || !S.letra?.tempos) return;
  const i = linhaAtual(S.letra.tempos, P.posicaoOuvida(), S.letra.ajuste);
  if (i === ativa) return;
  const primeira = ativa === -2;
  linhas[ativa]?.removeAttribute('aria-current');
  ativa = i;
  linhas[i]?.setAttribute('aria-current', 'true');
  if (i >= 0 && (primeira || performance.now() - mexeu > PAUSA)) centrar(!primeira);
}
const irParaLinha = (i) => { const s = S.letra.tempos[i]; if (s === null) return; mexeu = 0; P.mover(quandoToca(s, S.letra.ajuste)); if (!P.tocando()) P.tocar(); };

/* ---------- painel ---------- */
const barraBotoes = (...x) => h('div', { class: 'linha botoes-letra' }, x);
const claro = (texto, clique, extra) => h('button', { type: 'button', class: 'contorno-branco', onclick: clique, ...extra }, texto);
const branco = (texto, clique, extra) => h('button', { type: 'button', class: 'contorno-branco cheio', onclick: clique, ...extra }, texto);
function seletor(rotulo, itens, atual, usar, nome) {
  return h('div', { class: 'segmento branco', role: 'group', 'aria-label': rotulo }, itens.map(([v, r]) => h('button', { type: 'button', 'aria-pressed': String(v === atual), 'data-foco': `${nome}:${v}`, onclick: () => usar(v) }, r)));
}
const abrirLetra = async (v) => { await mudarConfig({ letraAberta: v }); avisar('desenhar'); requestAnimationFrame(() => document.querySelector(`[data-foco="${v ? 'letra:min' : 'letra:abrir'}"]`)?.focus({ focusVisible: false })); };
const minimizar = () => abrirLetra(false);
const botaoMin = () => h('button', { type: 'button', class: 'minimizar-letra', 'aria-label': t('procura.minimizar'), title: t('procura.minimizar'), 'data-foco': 'letra:min', onclick: minimizar }, icone('menos', 22, { traco: 2.2 }));
const trocarModo = async (v) => { await mudarConfig({ letraModo: v }); avisar('desenhar'); };

function conteudoDoPainel() {
  if (S.fase === 'lendo') return [];
  if ((S.trabalho && S.fase !== 'editando') || (modelo !== null && !S.letra)) return procurando();
  if (S.fase === 'marcando' && S.marca) return telaMarcar({ m: S.marca, letra: S.letra, redesenhar: refazer, sair: sairDeMarcar, salvar: salvarMarcas });
  if (S.fase === 'opcoes') return opcoes();
  if (S.fase === 'editando') return editor();
  if (!S.letra) return semLetra();
  return comLetra();
}
const NOMES = { lrclib: 'banco', youtube: 'legenda', descricao: 'descricao', ouvir: 'ouvir' };
const ESTADOS = { espera: 'espera', agora: 'agora', 'nao-achei': 'naoAchei', 'nao-tem': 'naoTem', 'sem-internet': 'semInternet', falhou: 'falhou', desligada: 'desligada', duvida: 'duvida', achei: 'achei', parada: 'parada', instrumental: 'naoTem', depois: 'depois' };
function procurando() {
  const j = S.trabalho, vindo = modelo !== null, l = j?.fontes ?? Object.keys(NOMES).map((id) => ({ id, estado: S.ultimo?.fontes?.[id] ?? 'espera' })), n = Math.floor((modelo ?? j?.parte ?? 0) * 100), comBarra = vindo || j?.fase === 'ouvir';
  const linhasF = l.map((f) => { const k = NOMES[f.id], est = f.id === 'ouvir' && vindo ? 'baixando' : ESTADOS[f.estado] ?? 'espera', agora = est === 'agora' || est === 'baixando' || est === 'espera' || est === 'depois'; return h('div', { class: 'fonte-letra', 'data-estado': est }, relogio(agora ? 'M12 7v5l3.5 2' : est === 'achei' ? 'M7.5 12.5l3 3 6-6.500' : 'M8 12h8'), h('div', {}, h('b', {}, t(`procura.${k}`)), h('p', {}, t(`procura.${k}Texto`))), h('span', {}, t(`procura.e.${est}`))); });
  return [h('div', { class: 'procurando-letra' }, h('div', { class: 'topo-procura' }, h('div', {}, h('h2', {}, t('procura.titulo')), h('p', {}, t('procura.texto'))), botaoMin()), h('div', { class: 'fontes-letra', role: 'status' }, linhasF), h('div', { class: 'estica' }),
    h('div', { id: 'parte-letra', class: `parte-letra${comBarra ? '' : ' indo'}`, role: 'progressbar', 'aria-label': t('procura.titulo'), 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': comBarra ? n : null }, h('i', { estilo: { width: comBarra ? `${n}%` : '100%' } })),
    h('div', { class: 'pe-procura' }, h('span', { id: 'texto-parte' }, textoDaParte()), claro(t('procura.parar'), () => (vindo ? O().cancelar() : pedir(M().parar(S.id))), { 'data-foco': 'letra:parar' })))];
}
function relogio(d) {
  const s = icone('xis', 30), p = s.firstChild, c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  for (const [k, v] of Object.entries({ cx: 12, cy: 12, r: 10.5, 'stroke-width': 1.6 })) c.setAttribute(k, v);
  p.setAttribute('d', d); p.setAttribute('stroke-width', 2.2);
  s.prepend(c);
  return s;
}
function opcoes() {
  return [h('div', { class: 'topo-procura' }, h('div', {}, h('h2', {}, t('letra.opcoes')), h('p', {}, t('letra.opcoesTexto'))), botaoMin()),
    h('div', { class: 'lista-opcoes' }, listaOpcoes(S.opcoes, (o) => salvar(o))),
    h('div', { class: 'pe-letra' }, h('span', {}), barraBotoes(claro(t('letra.outroNome'), outroNome), claro(t('letra.nenhuma'), () => { S.fase = 'pronta'; S.falhou = !S.letra; refazer(); })))];
}
export function listaOpcoes(l, usar, marcada) {
  return l.map((o) => h('button', { type: 'button', class: 'opcao-letra', 'data-linha': '', 'aria-pressed': marcada ? String(marcada === o) : null, onclick: () => usar(o) }, h('span', {}, h('b', {}, o.titulo), h('small', {}, [o.artista, o.album].filter(Boolean).join(' · '))), h('span', {}, primeiras(o, 2).join(' / ')), h('small', {}, `${resumo(o)} ${tempo(o.duracao)}`)));
}
function semLetra() {
  const lingua = t(`letra.lingua.${alvoDe(null)}`), campo = h('textarea', { 'aria-label': t('letra.campo'), placeholder: t('letra.dica'), 'data-foco': 'letra:texto', spellcheck: 'false', oninput: (e) => { S.rascunho = e.target.value; } });
  campo.value = S.rascunho;
  const busca = E.config.letraBusca, u = S.ultimo?.fim, semRede = u === 'sem-internet';
  return [h('div', { class: 'sem-letra' }, h('div', { class: 'topo-procura' }, h('div', {}, h('h2', {}, t(S.falhou && !semRede ? 'letra.naoAchei' : 'letra.aindaSem')), h('p', {}, t(semRede ? 'procura.semInternetTexto' : 'procura.podeOuvir'))), botaoMin()), campo,
    h('div', { class: 'linha-google' }, h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: S.traduzir, onchange: (e) => { S.traduzir = e.target.checked; } }), t('letra.traduzirPara', { lingua })), h('div', { class: 'linha' }, S.copiou ? branco(t('procura.colarCopiada'), colarCopiada, { 'data-foco': 'letra:copiada' }) : null, claro(t('procura.google'), google, { 'data-foco': 'letra:google' }))),
    h('div', { class: 'pe-letra solto' }, barraBotoes(claro(t('procura.enviar'), enviarArquivo, { 'data-foco': 'letra:arquivo' }), !busca ? null : claro(t('procura.outroNome'), outroNome, { 'data-foco': 'letra:nome' }), claro(t('procura.ouvir'), ouvirEscrever, { 'data-foco': 'letra:ouvir' })), pilula(t('letra.salvar'), salvarRascunho, { cheia: true, foco: 'letra:salvar' })))];
}
function editor() {
  const e = S.editando, l = S.letra;
  const campo = (k, rot, dica, lang) => { const c = h('textarea', { 'aria-label': rot, placeholder: dica, 'data-foco': `letra:${k}`, wrap: 'off', spellcheck: 'false', lang, oninput: (x) => { e[k] = x.target.value; } }); c.value = e[k]; return c; };
  const o = campo('o', t('letra.campo'), t('letra.dica'), l.idioma), tr = e.para ? campo('t', t('letra.minhaTraducao'), t('letra.minhaTraducao'), e.para) : null;
  // As duas colunas rolam juntas, para cada frase ficar ao lado da sua tradução.
  if (tr) for (const [a, b] of [[o, tr], [tr, o]]) a.addEventListener('scroll', () => { if (Math.abs(b.scrollTop - a.scrollTop) > 1) b.scrollTop = a.scrollTop; });
  const deNovo = async () => {
    const x = l.traducoes[e.para], dele = !x.automatica || x.corrigidas.length;
    if (dele && !(await confirmar(t('letra.trocarTraducao'), t('letra.trocarTraducaoTexto'), t('letra.trocar')))) return;
    S.editando = null; S.fase = 'pronta';
    const f = await pedir(T().falta(l.idioma, e.para));
    if (f?.pares.length) { S.falta = { para: e.para, ...f }; recado(t('erros.sem-modelo')); return refazer(); }
    traduzir(e.para, true);
  };
  return [h('div', {}, h('h2', {}, t('letra.editar')), h('p', {}, t('letra.editarDica'))),
    h('div', { class: `editor${tr ? ' dois-lados' : ''}` }, h('label', {}, h('b', {}, l.idioma ? t('letra.original', { lingua: t(`letra.nome.${l.idioma}`) }) : t('letra.originalSem')), o), tr ? h('label', {}, h('b', {}, t('letra.traducao', { lingua: t(`letra.nome.${e.para}`) })), tr) : null),
    e.erro ? h('p', { class: 'erro', role: 'alert' }, e.erro) : null,
    h('div', { class: 'pe-letra solto' }, barraBotoes(E.config.letraBusca ? claro(t('letra.outraLetra'), outroNome) : null, e.para && l.traducoes[e.para] ? claro(t('letra.traduzirDeNovo'), deNovo) : null, claro(t('letra.apagar'), apagar)), barraBotoes(claro(t('comum.cancelar'), () => { S.editando = null; S.fase = 'pronta'; refazer(); }), pilula(t('letra.salvar'), salvarEdicao, { cheia: true, foco: 'letra:salvar' })))];
}
// O lado direito enquanto não há tradução: diz o que falta e o que fazer.
function ladoDaTraducao() {
  const l = S.letra, para = alvo(), cartao = (tit, texto, ...x) => h('div', { class: 'falta-traducao' }, h('h3', {}, tit), texto ? h('p', {}, texto) : null, barraBotoes(x));
  if (!l.idioma) return cartao(t('letra.qualIdioma'), t('letra.qualIdiomaTexto'), IDIOMAS_LETRA.map((i) => claro(t(`letra.nome.${i}`), () => porIdioma(S.id, i))));
  if (S.traduzindo) return h('div', { class: 'falta-traducao', role: 'status' }, h('h3', { id: 'traduzindo' }, t('letra.traduzindo', { n: Math.round(S.traduzindo.parte * 100) })), h('p', {}, t('letra.esperaTraducao')));
  if (baixando !== null) return h('div', { class: 'falta-traducao', role: 'status' }, h('h3', { id: 'baixando-tradutor' }, t('letra.baixandoTradutor', { n: Math.round(baixando * 100) })), h('p', {}, t('letra.esperaTraducao')), barraBotoes(claro(t('comum.cancelar'), () => T().cancelar())));
  if (S.erroTraducao) return cartao(S.erroTraducao, null, claro(t('letra.traduzirDeNovo'), () => traduzir(para)), claro(t('letra.minhaTraducao'), abrirEditor));
  if (S.falta?.para === para && S.falta.pares.length) return cartao(t('letra.precisa'), t('letra.precisaTexto', { tam: tamanho(S.falta.bytes) }), branco(t('letra.baixarTradutor'), baixarTradutor, { 'data-foco': 'letra:tradutor' }), claro(t('letra.minhaTraducao'), abrirEditor));
  return h('div', { class: 'falta-traducao' });
}
function comLetra() {
  const l = S.letra, dupla = modo() === 'dupla' && !l.instrumental, para = alvo(), tr = dupla ? l.traducoes[para] : null, v = l.instrumental ? { segue: false } : situacao();
  const topo = h('div', { class: 'topo-letra' }, seletor(t('letra.modos'), [['dupla', t('letra.dupla')], ['original', t('letra.so')], ['capa', t('letra.capa')]], modo(), (v) => (v === 'capa' ? minimizar() : trocarModo(v)), 'modo'),
    dupla && l.idioma ? seletor(t('letra.para'), ['pt', 'es', 'en'].filter((x) => paraOnde(l.idioma).includes(x)).map((x) => [x, t(`letra.nome.${x}`)]), para, async (x) => { S.erroTraducao = null; S.falta = null; await mudarConfig({ letraPara: x }); refazer(); }, 'para') : null, botaoMin());
  if (l.instrumental) return [topo, h('div', { class: 'meio-letra' }, h('h2', {}, t('procura.instrumental')), h('p', {}, t('procura.instrumentalTexto'))), h('div', { class: 'pe-letra' }, h('span', {}), barraBotoes(E.config.letraBusca ? claro(t('letra.outroNome'), outroNome) : null, l.origem === 'escrita' ? null : claro(t('procura.ouvir'), ouvirDeNovo), claro(t('letra.colar'), () => { S.letra = null; S.falhou = false; S.ultimo = null; refazer(); })))];
  const caixa = l.tempos && v.modificada && !v.segue && !S.semAviso ? h('div', { class: 'aviso-letra', role: 'status' }, h('div', {}, h('b', {}, t(S.naoDeu ? 'letra.naoDeu' : 'letra.modificada')), h('br'), t(S.naoDeu ? 'letra.naoDeuTexto' : 'letra.modificadaTexto')),
    S.naoDeu ? h('button', { type: 'button', 'data-foco': 'letra:normal', onclick: () => { S.semAviso = true; refazer(); } }, t('letra.voltarTexto')) : h('button', { type: 'button', 'data-foco': 'letra:tentar', onclick: tentar }, t('letra.tentar'))) : null;
  const cab = h('div', { class: 'cab-letra' }, h('button', { type: 'button', title: t('letra.trocarIdioma'), 'aria-label': `${l.idioma ? t('letra.original', { lingua: t(`letra.nome.${l.idioma}`) }) : t('letra.originalSem')}. ${t('letra.trocarIdioma')}`, 'data-foco': 'letra:idioma', onclick: trocarIdioma }, l.idioma ? t('letra.original', { lingua: t(`letra.nome.${l.idioma}`) }) : t('letra.originalSem'), icone('lapis', 14)), dupla && l.idioma ? h('span', {}, t('letra.traducao', { lingua: t(`letra.nome.${para}`) })) : null);
  const escrita = l.origem === 'escrita';
  linhas = l.linhas.map((x, i) => {
    const clica = v.segue && l.tempos[i] !== null && x;
    return h(clica ? 'button' : 'div', { type: clica ? 'button' : null, class: `verso${x ? '' : ' pausa'}`, 'data-linha': clica ? '' : null, onclick: clica ? () => irParaLinha(i) : null }, h('span', { lang: l.idioma }, x, l.conferir?.includes(i) ? (escrita ? h('small', { class: 'confira-linha clica', role: 'button', tabindex: '0', title: t('procura.linha'), onclick: (e) => { e.stopPropagation(); conferirLinha(i); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); conferirLinha(i); } } }, t('sincLetra.confira')) : h('small', { class: 'confira-linha' }, t('sincLetra.confira'))) : null), tr ? h('span', { lang: para }, tr.linhas[i]) : null);
  });
  ativa = -2;
  corpo = h('div', { class: 'versos', 'data-segue': v.segue ? '1' : null, onwheel: rolou, onpointerdown: (e) => { if (e.target === corpo) rolou(); }, onkeydown: rolou, ontouchmove: rolou, tabindex: v.segue ? null : '0' }, linhas);
  const esticada = v.segue && v.modificada, k = l.ajuste.escala;
  const mostraK = (x) => `${(100 / x).toLocaleString(E.config.idioma, { maximumFractionDigits: 1 })}%`, valor = h('span', { class: 'num' }, mostraK(k));
  const base = escalaPara(musicaDaVez(), l.duracao) ?? 1;
  // Para a direita, a letra anda mais rápido: a escala dos tempos diminui.
  const fino = esticada ? h('div', { class: 'fino' }, h('span', {}, t('letra.velocidade')), barra(t('letra.velocidade'), { min: 90, max: 110, valor: Math.max(90, Math.min(110, base / k * 100)), passo: 0.1, classe: 'branca', texto: () => valor.textContent, aoMover: (x) => { valor.textContent = mostraK(base / (x / 100)); ajustar({ escala: base / (x / 100) }); } }), valor, claro(t('letra.voltarTexto'), () => { ajustar({ acompanhar: false }); S.semAviso = false; refazer(); }, { 'data-foco': 'letra:normal' })) : null;
  const anda = S.sinc !== null || modelo !== null, n = Math.floor((modelo ?? S.sinc ?? 0) * 100), marcadas = l.conferir?.length ?? 0;
  const texto = anda ? textoDaParte() : marcadas && v.segue ? t(escrita ? 'procura.faltaConferir' : 'sincLetra.faltaConferir', { n: marcadas }) : escrita && !l.minha ? t('procura.podeErro') : !l.tempos ? t('letra.semTempoAviso') : !v.segue ? t('letra.role') : esticada && Math.abs(k - 1) > 0.001 ? t('letra.ajustada') : t('letra.acompanha');
  return [topo, caixa, cab, h('div', { class: `area-versos${dupla ? ' dupla' : ''}${dupla && !tr ? ' sem-traducao' : ''}` }, corpo, dupla && !tr ? ladoDaTraducao() : null), fino,
    anda ? h('div', { id: 'parte-letra', class: 'parte-letra', role: 'progressbar', 'aria-label': t('sincLetra.botao'), 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': n }, h('i', { estilo: { width: `${n}%` } })) : null,
    h('div', { class: 'pe-letra' }, h('span', {}, h('span', { id: anda ? 'texto-parte' : null, role: anda ? 'status' : null }, texto), tr?.automatica ? h('small', {}, t('letra.automatica')) : null), barraBotoes(v.segue ? [claro(t('letra.atrasar'), () => deslocar(0.5), { 'aria-label': t('letra.atrasarRot'), 'data-foco': 'letra:atrasar' }), claro(t('letra.adiantar'), () => deslocar(-0.5), { 'aria-label': t('letra.adiantarRot'), 'data-foco': 'letra:adiantar' })] : null, anda ? claro(t('comum.cancelar'), () => (modelo !== null ? O().cancelar() : pedir(M().sincParar(S.id))), { 'data-foco': 'letra:sinc-parar' }) : l.tempos ? null : branco(t('sincLetra.botao'), () => sincronizarLetra(S.id), { 'data-foco': 'letra:sinc' }), claro(t('letra.editar'), abrirEditor, { 'data-foco': 'letra:editar' }), claro(icone('pontos', 20), (e) => maisDaLetra(e.currentTarget), { 'data-foco': 'letra:mais', 'aria-label': t('sincLetra.mais'), title: t('sincLetra.mais'), 'aria-haspopup': 'menu' })))];
}
function refazer() {
  if (!painel?.isConnected && E.tela !== 'tocando') return;
  if (!painel) return;
  const foco = painel.contains(document.activeElement) ? document.activeElement.dataset.foco : null, topo = corpo?.isConnected ? corpo.scrollTop : 0, seguia = corpo?.dataset.segue;
  corpo = null; linhas = [];
  painel.replaceChildren(...conteudoDoPainel().filter(Boolean));
  painel.dataset.estado = S.trabalho || modelo !== null ? 'procurando' : S.letra ? 'letra' : S.fase;
  if (foco) painel.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true, focusVisible: false });
  if (corpo && !corpo.dataset.segue && !seguia) corpo.scrollTop = topo;
  seguir();
  garantirTraducao();
}

/* ---------- a tela ---------- */
function comandos() {
  const rep = { nao: 'repetirNao', todas: 'repetirTodas', uma: 'repetirUma' }[P.T.repetir];
  return h('div', { class: 'comandos' }, botao('redondo', t('player.aleatorio'), icone('aleatorio', 21, { traco: 2 }), () => P.aleatorio(), { 'aria-pressed': String(P.T.aleatorio), 'data-foco': 'p:ale' }), botao('medio', t('player.anterior'), icone('anterior', 34), P.anterior, { 'data-foco': 'p:ant' }), botao('enorme', t(P.tocando() ? 'player.pausar' : 'player.tocar'), icone(P.tocando() ? 'pausar' : 'tocar', 34), P.alternar, { 'data-foco': 'p:play' }), botao('medio', t('player.proxima'), icone('proxima', 34), () => P.proxima(), { 'data-foco': 'p:pro' }), botao('redondo repetir', t(`player.${rep}`), [icone('repetir', 21, { traco: 2 }), P.T.repetir === 'uma' ? h('i', {}, '1') : null], P.repetir, { 'aria-pressed': String(P.T.repetir !== 'nao'), 'data-foco': 'p:rep' }));
}
const maisDaMusica = (m) => { const b = botao('redondo', t('musica.opcoes', { titulo: m.titulo }), icone('pontos', 24), () => menuMusica(musica(m.id) ?? m, b, { marcar: {} }), { 'data-foco': 'p:opcoes' }); return b; };
export function tocando() {
  const m = P.atual();
  if (!m) { S = vazio(null); painel = null; return h('div', { class: 'pagina' }, h('header', { class: 'cabeca' }, h('h1', {}, t('menu.tocando'))), h('p', { class: 'vazio-texto' }, t('fila.vazia'))); }
  const so = m.deFora || E.config.letraAberta === false, agora = h('span', {}), fim = h('span', {});
  const pos = barraMusica((p, d) => { agora.textContent = tempo(p); fim.textContent = tempo(d); }, 'branca', 52);
  const vol = barra(t('player.volume'), { valor: P.T.mudo ? 0 : Math.round(P.T.volume * 100), passo: 1, classe: 'branca', aoMover: (v) => P.volume(v / 100) });
  let com = comandos();
  painel = so ? null : h('section', { class: 'painel-letra', 'aria-label': t('letra.regiao') });
  const e = h('div', { class: `tocando${so ? ' so-capa' : ''}` },
    h('section', { class: 'lado-musica', 'aria-label': t('menu.tocando') },
      h('div', { class: 'com-capa' }, capaViva(m, m.deFora ? undefined : escolhaDe(m.id), m.album || m.titulo), m.deFora ? null : h('button', { type: 'button', class: 'mudar-capa', 'aria-label': t('capaviva.abrir'), title: t('capaviva.abrir'), 'data-foco': 'p:capa', onclick: () => avisar('ir', 'capaviva') }, icone('brilho', 20))),
      h('div', { class: 'nome-e-coracao' }, h('div', {}, h('h1', { title: m.titulo }, m.titulo), h('p', { class: 'sub', title: nomesTodos(m) }, nomesComLink(m, true))), coracao(m.id, 24), m.deFora ? null : maisDaMusica(m)),
      h('div', { class: 'tempos' }, agora, pos, fim), com,
      h('div', { class: 'volume-linha' }, botao('redondo', t('player.menos'), icone('somBaixo', 20, { traco: 2 }), () => P.volume(P.T.volume - 0.1), { 'data-foco': 'p:menos' }), vol, botao('redondo', t('player.mais'), icone('som', 22, { traco: 2 }), () => P.volume(P.T.volume + 0.1), { 'data-foco': 'p:mais' }))),
    painel, m.deFora ? h('div', { class: 'nota-fora' }, h('span', {}, t('abrirCom.naoSalva')), pilula(t('abrirCom.importar'), () => avisar('importar-de-fora', [m]), { foco: 'importar' })) : so ? h('button', { type: 'button', class: 'barrinha-letra', 'aria-label': t('procura.maximizar'), 'data-foco': 'letra:abrir', onclick: () => abrirLetra(true) }, h('span', {}, t('letra.campo')), icone('expandir', 22, { traco: 2.2 })) : null);
  e.posicao = () => { pos.atualizar(); if (S.fase === 'marcando') posicaoDeMarcar(); else seguir(); };
  e.volume = () => vol.pintar(P.T.mudo ? 0 : Math.round(P.T.volume * 100));
  // Tocar, pausar ou mexer na fila não redesenha a letra nem reinicia o vídeo.
  const chave = `${m.id}|${m.mtime}|${m.titulo}|${m.artista}`;
  e.mudou = () => { const x = P.atual(); if (!x || `${x.id}|${x.mtime}|${x.titulo}|${x.artista}` !== chave) return false; const n = comandos(); com.replaceWith(n); com = n; conferirCapas(); pos.atualizar(); return true; };
  if (m.deFora) S = vazio(null);
  else if (S.id !== m.id) carregar(m.id); else setTimeout(refazer);
  return e;
}
// Para os testes visuais.
export const estadoLetra = { ver: () => S, por: (v) => { Object.assign(S, v); refazer(); } };
