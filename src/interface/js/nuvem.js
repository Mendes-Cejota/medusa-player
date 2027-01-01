// O YouTube bloqueou: procurar a mesma música no SoundCloud. Só a certa baixa sozinha. Na dúvida, a pessoa ouve e escolhe.
import { E, h, t, tempo, icone } from './nucleo.js';
import { pilula, dialogo, recado, pedir } from './pecas.js';
import { provador } from './provar.js';

const F = window.medusa.fila, nm = (k) => t(`nomes.${k}`);
// Procurar outra vez só faz sentido para a que não foi achada.
const DENOVO = new Set(['nao', 'previa']);
export const textoNuvem = (m) => (m.estado === 'fila' && m.sc && m.sc !== 'baixa' ? t(`nuvem.estado.${m.sc}`) : '');

/** O botão do aviso. m: quando é uma música só. */
export function botaoNuvem(l, m = null) {
  if (E.config.seBloquear === 'esperar') return null;
  if (m?.sc === 'duvida') return pilula(t('nuvem.verOpcoes'), () => escolherDaNuvem(l.id, m), { foco: 'nuvem:opcoes', cheia: true });
  if (m && !m.titulo) return pilula(t('nuvem.procurar'), () => perguntarNome(l), { foco: 'nuvem:procurar' });
  if (!l.procuraveis && !(m ? DENOVO.has(m.sc) : false)) return null;
  return pilula(t(m && m.sc ? 'nuvem.denovo' : 'nuvem.procurar'), () => (m?.sc && l.soLink ? perguntarNome(l, m) : pedir(F.nuvem(l.id))), { foco: 'nuvem:procurar' });
}
// O YouTube bloqueou antes de dizer o nome: quem sabe qual é a música é a pessoa.
async function perguntarNome(l, m = {}) {
  const campo = (k, v) => h('input', { type: 'text', class: 'campo', 'aria-label': t(`nuvem.${k}`), placeholder: t(`nuvem.${k}`), value: v ?? '', maxlength: 200 });
  const a = campo('nome', m.titulo), b = campo('artista', m.artista);
  const r = await dialogo(t('nuvem.qual'), h('div', { class: 'coluna' }, h('p', {}, t('nuvem.qualTexto')), a, b), [{ texto: t('comum.cancelar') }, { texto: t('nuvem.procurarSim'), principal: true, valor: () => ({ titulo: a.value.trim(), artista: b.value.trim() }) }]);
  if (!r) return;
  if (!r.titulo || !r.artista) return recado(t('nuvem.faltaNome'));
  await pedir(F.nuvem(l.id, r));
}
const mini = (o) => {
  const vazio = () => h('span', { class: 'mini-capa', 'aria-hidden': 'true' }, icone('nota', 18)), i = h('img', { class: 'mini-capa', src: `medusa://miniatura/${encodeURIComponent(o.videoId)}`, alt: '', draggable: 'false', decoding: 'async' });
  i.addEventListener('error', () => i.replaceWith(vazio()), { once: true });
  return i;
};
/** Até quatro parecidas. Fechar sem escolher continua esperando o YouTube. */
export async function escolherDaNuvem(id, m) {
  const r = await pedir(F.opcoes(id, m.i));
  if (!r) return;
  if (!r.opcoes.length) return recado(t('nuvem.jaFoi'));
  const { ouvir, fim } = provador((o) => F.trecho(id, m.i, o.videoId));
  const linha = (o) => h('div', { class: 'opcao-nome', role: 'listitem' }, mini(o), h('span', { class: 'nomes' }, h('b', { title: o.titulo }, o.titulo), h('small', {}, [o.quem, o.duracao ? tempo(o.duracao) : ''].filter(Boolean).join(', '))),
    h('button', { type: 'button', class: 'ficha', 'aria-label': `${nm('ouvir')}: ${o.titulo}`, onclick: (e) => ouvir(e.currentTarget, o) }, nm('ouvir')), h('button', { type: 'button', class: 'ficha usar', 'aria-label': `${nm('usar')}: ${o.titulo}`, onclick: () => usar(o) }, nm('usar')));
  let fechar_ = () => {};
  const usar = (o) => fechar_(o.videoId);
  const v = await dialogo(r.titulo, (fechar) => { fechar_ = fechar; return h('div', { class: 'opcoes-nomes' }, h('p', {}, [r.artista, r.duracao ? tempo(r.duracao) : ''].filter(Boolean).join(', ')), h('p', {}, t('nuvem.escolhaTexto')), h('div', { class: 'opcoes-lista', role: 'list' }, r.opcoes.map(linha))); }, [{ texto: t('nuvem.nenhuma') }]);
  fim(); F.calar();
  if (v && (await pedir(F.usar(id, m.i, v))) === false) recado(t('nuvem.jaFoi'));
}
