// Os seis passos da primeira abertura. Também abre em Ajuda.
import { E, h, t } from './nucleo.js';
import { miniatura } from './ouvinte.js';

const x = (k, v) => t(`introducao.${k}`, v), NS = 'http://www.w3.org/2000/svg';
function monitor() {
  const s = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ width: 330, height: 230, viewBox: '0 0 330 230', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  s.setAttribute('class', 'intro-monitor');
  s.innerHTML = '<rect x="8" y="8" width="314" height="186" rx="20" class="tela" stroke-width="4"/><path d="M130 220h70M165 196v22" class="pe" stroke-width="5" stroke-linecap="round"/><g class="bola"><circle cx="165" cy="26" r="13"/><circle cx="26" cy="101" r="13"/><circle cx="304" cy="101" r="13"/></g>';
  return s;
}
const medusa = (n) => h('img', { class: 'intro-medusa', src: `arte/medusa/m_${n}.webp`, alt: '', draggable: 'false' });
const ARTES = [
  () => medusa('pisca'),
  () => h('div', { class: 'intro-link' }, h('div', {}, x('cole')), h('p', {}, h('span', {}, 'YouTube'), h('span', {}, 'SoundCloud'))),
  () => h('div', { class: 'intro-letra' }, h('img', { src: 'arte/capas-exemplo/mare.jpg', alt: '' }), h('p', {}, h('b', { lang: E.config.idioma === 'en' ? 'pt-BR' : 'en' }, x('verso')), h('br', {}), x('versoTraduzido'))),
  monitor,
  () => h('div', { class: 'intro-quem' }, (E.personagens?.ouvintes ?? []).map((q) => miniatura(q, 150))),
  () => medusa('fone')
];

/** Resolve quando fecha. avisar: guarda se é para mostrar de novo na próxima abertura. */
export function introducao({ avisar = true } = {}) {
  return new Promise((ok) => {
    let n = 0, pulou = false;
    const nao = h('input', { type: 'checkbox', 'data-foco': 'nao' }), d = h('dialog', { class: 'dialogo introducao', 'aria-labelledby': 'intro-titulo' }), passos = x('passos');
    const ir = (k) => { n = k; desenhar(); };
    const fim = () => d.close();
    function desenhar() {
      const foco = document.activeElement?.dataset?.foco, ultimo = n === passos.length - 1;
      const liso = (texto, f, k) => h('button', { type: 'button', class: 'intro-liso', onclick: f, 'data-foco': k }, texto);
      d.replaceChildren(h('div', { class: 'intro-arte', 'aria-hidden': 'true' }, ARTES[n]()),
        h('div', { class: 'intro-lado' },
          h('div', { class: 'intro-topo' }, h('span', { role: 'status' }, x('conta', { n: n + 1, total: passos.length })), ultimo ? null : liso(x('pular'), () => { pulou = true; ir(passos.length - 1); }, 'pular')),
          h('h2', { id: 'intro-titulo' }, passos[n][0]), h('p', { class: 'intro-texto' }, passos[n][1]), h('div', { class: 'estica' }),
          avisar ? h('label', { class: 'marcar' }, nao, x('nao')) : null,
          h('div', { class: 'intro-pe' }, h('div', { class: 'intro-pontos', 'aria-hidden': 'true' }, passos.map((_, i) => h('i', { class: i === n ? 'aqui' : null }))),
            h('div', {}, n ? liso(x('voltar'), () => { pulou = false; ir(n - 1); }, 'voltar') : null, h('button', { type: 'button', class: 'pilula cheia', 'data-foco': 'segue', onclick: () => (ultimo ? fim() : ir(n + 1)) }, x(ultimo ? 'comecar' : 'proximo'))))));
      (d.querySelector(`[data-foco="${foco}"]`) ?? d.querySelector('[data-foco=segue]')).focus({ focusVisible: false });
    }
    d.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'ArrowRight' && n < passos.length - 1) { e.preventDefault(); ir(n + 1); }
      if (e.key === 'ArrowLeft' && n) { e.preventDefault(); ir(n - 1); }
    });
    // Esc é o mesmo que pular.
    d.addEventListener('cancel', () => { pulou = true; });
    d.addEventListener('close', () => {
      d.remove();
      // Quem vem de uma versão anterior vê uma vez só.
      if (avisar && (nao.checked || !pulou || E.config.introducao === 'anterior')) { E.config.introducao = 'vista'; window.medusa.config({ introducao: 'vista' }); }
      ok();
    });
    document.body.append(d);
    d.showModal();
    desenhar();
  });
}
