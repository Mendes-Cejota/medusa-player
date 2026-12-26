// Atualização: avisa que existe, mostra o que mudou e só baixa com o clique da pessoa.
import { E, h, t } from './nucleo.js';
import { aviso, recado, pedir, pilula } from './pecas.js';

const A = window.medusa.atualizar, S = { estado: 'parado', pct: 0 };
let janela = null;
const x = (k, v) => t(`atualizar.${k}`, v);
const conteudo = () => {
  const { estado } = S, fecha = () => janela.close();
  const [tit, texto] = { nova: ['tem', 'temTexto'], baixando: ['fazendo', S.pct >= 99 ? 'testando' : 'fazendoTexto'], pronta: ['pronta', 'prontaTexto'] }[estado];
  const n = h('div', { class: 'atu-numero', role: 'status' }, `${S.pct}%`), l = h('div', { class: 'atu-linha', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': S.pct, 'aria-label': x('fazendo'), estilo: { '--p': `${S.pct}%` } });
  return [h('div', { class: 'atu-arte' }, h('img', { src: 'arte/medusa/m_fone.webp', alt: '', draggable: 'false' })),
    h('div', { class: 'atu-texto' }, h('h2', {}, x(tit)), h('p', {}, x(texto, { atual: E.versao, nova: S.versao })),
      estado === 'nova' && S.mudou?.length ? h('div', { class: 'atu-mudou' }, h('h3', {}, x('mudou')), h('ul', {}, S.mudou.map((m) => h('li', {}, m)))) : null,
      estado === 'baixando' ? h('div', { class: 'atu-pct' }, n, l) : null,
      S.erro ? h('p', { class: 'atu-erro', role: 'alert' }, t(`erros.${S.erro}`)) : null,
      h('div', { class: 'linha fim' }, estado === 'baixando' ? pilula(x('esconder'), fecha, { foco: 'atu:some' }) : [pilula(x('depois'), () => { if (estado === 'nova') A.depois(); fecha(); }, { foco: 'atu:depois' }), pilula(x(estado === 'nova' ? 'agora' : 'reabrir'), estado === 'nova' ? baixar : () => pedir(A.reabrir()), { cheia: true, foco: 'atu:vai' })]))];
};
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
async function baixar() {
  Object.assign(S, { estado: 'baixando', pct: 0, erro: null });
  refazer();
  const r = await A.baixar();
  Object.assign(S, r.ok ?? { estado: 'nova', erro: r.erro });
  if (janela) refazer();
  else if (r.ok) aviso('atualiza', x('pronta'), x('prontaTexto'), x('reabrir'), () => pedir(A.reabrir()), { fica: true });
  else aviso('atualiza', x('tem'), t(`erros.${r.erro}`), x('ver'), abrirAtualizacao);
}
export async function procurarAtualizacao(e) {
  const b = e?.currentTarget;
  if (S.estado === 'baixando' || S.estado === 'pronta') return abrirAtualizacao();
  if (b) b.disabled = true;
  const r = await A.procurar();
  if (b?.isConnected) { b.disabled = false; b.focus({ focusVisible: false }); }
  if (r.erro) return recado(t(`erros.${r.erro}`));
  Object.assign(S, r.ok, { erro: null });
  if (r.ok.estado === 'igual') return recado(x('igual', { v: E.versao }));
  abrirAtualizacao();
}
window.medusa.ao.atualizacao((p) => {
  if (p.voltou) return aviso('atualiza', x('voltei'), x('volteiTexto', { ruim: p.voltou, v: E.versao }), x('entendi'), () => {}, { fica: true });
  Object.assign(S, p);
  if (p.sozinho) return aviso('atualiza', x('tem'), x('temTexto', { atual: E.versao, nova: p.versao }), x('ver'), abrirAtualizacao);
  if (!janela || p.estado !== 'baixando') return;
  const n = janela.querySelector('.atu-numero');
  if (!n || p.pct >= 99) return refazer();
  n.textContent = `${p.pct}%`;
  const l = janela.querySelector('.atu-linha');
  l.style.setProperty('--p', `${p.pct}%`); l.setAttribute('aria-valuenow', p.pct);
});
