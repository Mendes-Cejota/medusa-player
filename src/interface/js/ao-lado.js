// A caixinha que abre ao lado de uma setinha: usada para gênero, álbum e artista.
import { h, t, icone } from './nucleo.js';
import { botao } from './pecas.js';

/**
 * @param {HTMLElement} ancora o botão que abriu
 * @param {{titulo: string, rotulo: string, classe?: string, montar: (fechar: () => void) => any[], foco?: () => HTMLElement|null}} op
 * Devolve nulo quando era um segundo clique na mesma setinha.
 */
export function abrirAoLado(ancora, { titulo, rotulo, classe = '', montar, foco }) {
  const aberto = document.querySelector('.menu-flutuante');
  if (aberto) { const mesma = aberto.ancora === ancora; aberto.fechar(); if (mesma) return null; }
  const caixa = h('div', { class: `menu-flutuante escolher-genero ${classe}`, role: 'dialog', 'aria-label': rotulo },
    h('div', { class: 'generos-topo' }, h('b', { title: titulo }, titulo), botao('redondo', t('comum.fechar'), icone('xis', 18, { traco: 2.4 }), () => fechar())), montar(fechar));
  const fora = (e) => { if (!caixa.contains(e.target) && !ancora.contains(e.target) && !document.querySelector('dialog[open]')) fechar(); };
  const rolou = (e) => { if (!caixa.contains(e.target) && !document.querySelector('dialog[open]')) fechar(); };
  function fechar() {
    caixa.remove();
    removeEventListener('pointerdown', fora, true); removeEventListener('wheel', rolou, true); removeEventListener('resize', fechar);
    // A tela pode ter sido redesenhada: volta para o botão que ocupa o mesmo lugar.
    const a = ancora.isConnected ? ancora : document.querySelector(`[data-foco="${CSS.escape(ancora.dataset.foco ?? '')}"]`);
    if (a) { a.setAttribute('aria-expanded', 'false'); a.focus({ focusVisible: false, preventScroll: true }); }
  }
  Object.assign(caixa, { fechar, ancora });
  // Tab fica dentro da caixa.
  caixa.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const l = [...caixa.querySelectorAll('button,input')].filter((x) => x.offsetParent), i = l.indexOf(document.activeElement);
    e.preventDefault();
    l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus({ focusVisible: true });
  });
  document.body.append(caixa);
  ancora.setAttribute('aria-expanded', 'true');
  // Ao lado do botão. Nunca sai da janela, nem na última linha.
  const a = ancora.getBoundingClientRect(), l = caixa.offsetWidth, alt = caixa.offsetHeight, m = 12;
  const esq = a.left - l - m >= m ? a.left - l - m : a.right + l + m * 2 <= innerWidth ? a.right + m : Math.max(m, innerWidth - l - m);
  caixa.style.left = `${esq}px`;
  caixa.style.top = `${Math.max(m, Math.min(a.top - 40, innerHeight - alt - m))}px`;
  addEventListener('pointerdown', fora, true); addEventListener('wheel', rolou, true); addEventListener('resize', fechar);
  const f = foco?.() ?? caixa.querySelector('[aria-pressed=true]') ?? caixa.querySelector('input,button');
  f?.focus({ focusVisible: ancora.matches(':focus-visible') });
  f?.scrollIntoView({ block: 'nearest' });
  return caixa;
}
