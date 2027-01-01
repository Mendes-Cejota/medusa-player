// Marcar na mão: a música toca, a linha da vez fica em destaque, e Espaço diz que ela começou.
import { h, t } from './nucleo.js';
import * as P from './tocador.js';
import { botao, pilula, recado } from './pecas.js';
import { emOrdem, naoCantada } from './letra-base.js';

const PASSO = 0.2, ANTES = 2.5;
/** tempos: em segundos da música. quais: as linhas que passam pela vez. so: só as que faltava conferir. */
export function comecarMarcas({ tempos, quais, so }) {
  const m = { tempos: [...tempos], quais, so, n: 0, minhas: new Set() };
  if (so) chegar(m); else P.mover(0);
  if (!P.tocando()) P.tocar();
  return m;
}
const tocarDe = (s) => { P.mover(Math.max(0, s)); if (!P.tocando()) P.tocar(); };
// Um pouco antes da linha, para dar tempo de ouvir ela chegando.
function chegar(m) {
  const i = m.quais[m.n];
  let s = m.tempos[i];
  for (let k = i - 1; s === null && k >= 0; k--) s = m.tempos[k];
  tocarDe((s ?? 0) - ANTES);
}
function marcarAgora(m) {
  const i = m.quais[m.n];
  if (i === undefined) return;
  if (!P.tocando()) return P.tocar();
  m.tempos[i] = Math.round(P.posicaoOuvida() * 100) / 100; m.minhas.add(i); m.n++;
  const prox = m.quais[m.n];
  // Só as marcadas: pula para perto da próxima, se ela estiver longe.
  if (m.so && prox !== undefined && !(prox === i + 1 || (m.tempos[prox] !== null && m.tempos[prox] - P.posicao() < 6 && m.tempos[prox] > P.posicao()))) chegar(m);
}
function voltar(m) { if (!m.n) return tocarDe((m.tempos[m.quais[0]] ?? 0) - ANTES); m.n--; chegar(m); }
/** Devolve true quando a tecla é deste modo. */
export function teclaDeMarcar(e, m, redesenhar) {
  if (e.ctrlKey || e.altKey || e.metaKey) return false;
  if (e.key === ' ') { if (!e.repeat) { marcarAgora(m); redesenhar(); } return true; }
  if (e.key === 'ArrowUp') { voltar(m); redesenhar(); return true; }
  return false;
}
// A música não passa para a próxima no meio do trabalho.
export function posicaoDeMarcar() { if (P.tocando() && P.duracao() > 5 && P.duracao() - P.posicao() < 0.7) P.pausar(); }
const relogio = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

export function telaMarcar({ m, letra, redesenhar, sair, salvar }) {
  const vez = m.quais[m.n], dentro = new Set(m.quais);
  const mexer = (i, d) => { m.tempos[i] = Math.max(0, Math.round((m.tempos[i] + d) * 100) / 100); m.minhas.add(i); redesenhar(); };
  const guardar = () => {
    const tempos = emOrdem(m.tempos, [...m.minhas], P.duracao());
    if (tempos.filter((x) => x !== null).length < 2) return recado(t('sincLetra.poucasMarcas'));
    const antes = letra.conferir ?? [];
    salvar({ tempos, conferir: letra.linhas.map((_, i) => i).filter((i) => !naoCantada(letra.linhas[i]) && !m.minhas.has(i) && (tempos[i] === null || antes.includes(i))) });
  };
  const linhas = letra.linhas.map((x, i) => {
    if (!dentro.has(i)) return h('div', { class: `verso marca-fora${x ? '' : ' pausa'}` }, x);
    const s = m.tempos[i], tem = s !== null, rot = (k) => `${t(`sincLetra.${k}`)}: ${x}`;
    return h('div', { class: 'verso marca-linha', 'aria-current': i === vez ? 'true' : null, 'data-minha': m.minhas.has(i) ? '' : null }, h('span', { class: 'marca-texto', lang: letra.idioma }, x), h('span', { class: 'num' }, tem ? relogio(s) : ''),
      tem ? [botao('marca-botao', rot('antes'), '−', () => mexer(i, -PASSO), { 'data-foco': `marca:menos:${i}` }), botao('marca-botao', rot('depois'), '+', () => mexer(i, PASSO), { 'data-foco': `marca:mais:${i}` }), botao('marca-botao largo', rot('ouvir'), t('sincLetra.ouvir'), () => tocarDe(s - 1), { 'data-foco': `marca:ouvir:${i}` })] : null);
  });
  const corpo = h('div', { class: 'versos marcando' }, linhas);
  // A linha da vez sempre no meio.
  const alvo = linhas[vez ?? m.quais.at(-1)];
  requestAnimationFrame(() => { if (corpo.isConnected) corpo.scrollTop = alvo.offsetTop - (corpo.clientHeight - alvo.offsetHeight) / 2; });
  const claro = (texto, clique, foco) => h('button', { type: 'button', class: 'contorno-branco', onclick: clique, 'data-foco': foco }, texto);
  return [h('div', { class: 'topo-marcar' }, h('h2', {}, t('sincLetra.naMao')), h('p', {}, t(vez === undefined ? 'sincLetra.fimMarcas' : 'sincLetra.comoMarcar'))), h('div', { class: 'area-versos' }, corpo),
    h('div', { class: 'pe-letra' }, h('span', { role: 'status' }, t('sincLetra.contaMarcas', { n: Math.min(m.n, m.quais.length), total: m.quais.length })), h('div', { class: 'linha botoes-letra' }, claro(t('sincLetra.linhaAntes'), () => { voltar(m); redesenhar(); }, 'marca:volta'), vez === undefined ? null : claro(t('sincLetra.comecouAgora'), () => { marcarAgora(m); redesenhar(); }, 'marca:agora'), claro(t('comum.cancelar'), sair, 'marca:cancelar'), pilula(t('sincLetra.salvar'), guardar, { cheia: true, foco: 'marca:salvar', disabled: !m.minhas.size })))];
}
