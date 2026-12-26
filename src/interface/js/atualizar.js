// Atualização: um clique procura, baixa, confere e instala. Sozinha, só conta o que mudou na abertura seguinte.
import { E, h, t } from './nucleo.js';
import { aviso, recado, pedir, pilula } from './pecas.js';

const A = window.medusa.atualizar, S = { estado: 'parado', pct: 0 };
let janela = null, pedida = false;
const x = (k, v) => t(`atualizar.${k}`, v);
const conteudo = () => {
  const { estado } = S, fecha = () => janela.close(), anda = ['esperando', 'baixando', 'guardada'].includes(estado);
  const [tit, texto] = { nova: ['tem', 'temTexto'], esperando: ['fazendo', 'esperando'], baixando: ['fazendo', S.pct >= 99 ? 'testando' : 'fazendoTexto'], guardada: ['fazendo', 'testando'], pronta: ['pronta', 'prontaTexto'], mudou: ['trocou', 'trocouTexto'] }[estado];
  const n = h('div', { class: 'atu-numero', role: 'status' }, `${S.pct}%`), l = h('div', { class: 'atu-linha', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': S.pct, 'aria-label': x('fazendo'), estilo: { '--p': `${S.pct}%` } });
  const botoes = estado === 'mudou' ? pilula(x('entendi'), fecha, { cheia: true, foco: 'atu:ok' }) : anda ? pilula(x('esconder'), fecha, { foco: 'atu:some' })
    : [pilula(x('depois'), () => { if (estado === 'nova') A.depois(); fecha(); }, { foco: 'atu:depois' }), S.solto ? pilula(x('abrirPagina'), () => { pedir(A.pagina()); fecha(); }, { cheia: true, foco: 'atu:vai' }) : pilula(x(estado === 'nova' ? S.erro ? 'denovo' : 'agora' : 'reabrir'), estado === 'nova' ? fazerTudo : reabrir, { cheia: true, foco: 'atu:vai' })];
  return [h('div', { class: 'atu-arte' }, h('img', { src: 'arte/medusa/m_fone.webp', alt: '', draggable: 'false' })),
    h('div', { class: 'atu-texto' }, h('h2', {}, x(tit)), h('p', {}, x(estado === 'nova' && S.solto ? 'temSolto' : texto, { atual: estado === 'mudou' ? S.antes : E.versao, nova: S.versao })),
      anda && estado !== 'esperando' ? h('div', { class: 'atu-pct' }, n, l) : null,
      S.mudou?.length ? h('div', { class: 'atu-mudou' }, h('h3', {}, x('mudou')), h('ul', {}, S.mudou.map((m) => h('li', {}, m)))) : null,
      S.erro ? h('p', { class: 'atu-erro', role: 'alert' }, t(`erros.${S.erro}`)) : null,
      h('div', { class: 'linha fim' }, botoes))];
};
const reabrir = () => pedir(A.reabrir());
function refazer() {
  if (!janela) return;
  const foco = document.activeElement?.dataset?.foco;
  janela.replaceChildren(...conteudo());
  (janela.querySelector(`[data-foco="${foco}"]`) ?? janela.querySelector('.cheia') ?? janela.querySelector('.pilula'))?.focus({ focusVisible: false });
}
export function abrirAtualizacao() {
  if (janela) return refazer();
  janela = h('dialog', { class: 'dialogo atualizacao', 'aria-label': x('tem') });
  janela.addEventListener('close', () => { janela.remove(); janela = null; });
  document.body.append(janela);
  janela.showModal();
  refazer();
}
async function fazerTudo() {
  Object.assign(S, { estado: S.estado === 'esperando' ? 'esperando' : 'baixando', pct: 0, erro: null });
  abrirAtualizacao();
  const r = await A.tudo();
  terminou(r);
}
function terminou(r) {
  Object.assign(S, r.ok ?? { estado: 'nova', erro: r.erro });
  if (r.ok?.estado === 'igual') { janela?.close(); return recado(x('igual', { v: E.versao })); }
  if (janela) refazer();
  else if (r.ok) aviso('atualiza', x('pronta'), x('prontaTexto'), x('reabrir'), reabrir, { fica: true });
  else aviso('atualiza', x('tem'), t(`erros.${r.erro}`), x('ver'), abrirAtualizacao);
}
/** O botão de Ajustes. Um clique faz tudo, e a janela só abre se houver versão nova. */
export async function procurarAtualizacao(e) {
  const b = e?.currentTarget;
  if (['esperando', 'baixando', 'pronta'].includes(S.estado)) return abrirAtualizacao();
  if (b) b.disabled = true;
  recado(x('procurando'));
  S.erro = null;
  pedida = true;
  const r = await A.tudo();
  pedida = false;
  if (b?.isConnected) { b.disabled = false; b.focus({ focusVisible: false }); }
  if (r.erro && !janela && S.estado !== 'nova') return recado(t(`erros.${r.erro}`));
  if (r.ok?.solto) { Object.assign(S, r.ok, { erro: null }); return abrirAtualizacao(); }
  terminou(r);
}
/** Depois de uma troca feita ao fechar, mostra uma vez o que mudou. */
export async function contarNovidade() {
  const r = await A.novidade(), n = r.ok;
  if (n?.voltou) voltou(n.voltou);
  if (!n?.trocou) return;
  const ver = () => { Object.assign(S, { estado: 'mudou', erro: null, versao: n.trocou.versao, antes: n.trocou.antes, mudou: n.trocou.mudou }); abrirAtualizacao(); janela.addEventListener('close', () => { Object.assign(S, { estado: 'parado', mudou: null }); }); };
  if (document.querySelector('dialog[open]')) aviso('atualiza', x('trocou'), x('trocouTexto', { nova: n.trocou.versao, atual: n.trocou.antes }), x('ver'), ver, { fica: true }); else ver();
}
const voltou = (v) => aviso('atualiza', x('voltei'), x('volteiTexto', { ruim: v, v: E.versao }), x('entendi'), () => {}, { fica: true });
window.medusa.ao.atualizacao((p) => {
  if (p.falhou) return aviso('atualiza', x('naoDeu'), `${t(`erros.${p.falhou}`)} ${x('tentoDepois')}`, x('entendi'), () => {});
  if (p.sozinho) { Object.assign(S, p, { erro: null }); return aviso('atualiza', x('tem'), x(p.solto ? 'temSolto' : 'temTexto', { atual: E.versao, nova: p.versao }), x('ver'), abrirAtualizacao); }
  if (p.quieto) return;
  const antes = S.estado;
  if (S.estado === 'mudou') return;
  Object.assign(S, p);
  // O clique em Procurar achou versão nova: a janela mostra o caminho todo.
  if (pedida && !janela && ['esperando', 'baixando'].includes(p.estado) && antes !== p.estado) return abrirAtualizacao();
  if (!janela) return;
  const n = janela.querySelector('.atu-numero');
  if (!n || p.pct >= 99 || antes !== p.estado) return refazer();
  n.textContent = `${p.pct}%`;
  const l = janela.querySelector('.atu-linha');
  l.style.setProperty('--p', `${p.pct}%`); l.setAttribute('aria-valuenow', p.pct);
});
