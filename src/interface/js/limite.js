// Quando o YouTube limita a internet da pessoa: o que aconteceu, quando o app tenta de novo e por quê.
import { h, t, hora } from './nucleo.js';
import { pilula, dialogo, pedir } from './pecas.js';

export const porQue = (foco = 'limite:porque') => h('button', { type: 'button', class: 'porque', 'data-foco': foco, onclick: () => dialogo(t('limite.porque'), h('div', { class: 'porque-texto' }, ['p1', 'p2', 'p3'].map((k) => h('p', {}, t(`limite.${k}`)))), [{ texto: t('comum.ok'), principal: true, valor: () => true }]) }, t('limite.porque'));
/** "Tentar agora" só vale alguns minutos depois da última tentativa. Ele se libera sozinho, sem redesenhar a tela. */
export function tentar({ tentarEm }) {
  const falta = tentarEm - Date.now(), b = pilula(t('limite.tentar'), () => pedir(window.medusa.fila.tentar()), { foco: 'limite:tentar', cheia: true, disabled: falta > 0, title: falta > 0 ? t('limite.tentarEm', { hora: hora(tentarEm) }) : null });
  if (falta > 0) setTimeout(() => { b.disabled = false; b.removeAttribute('title'); document.getElementById('limite-tentar-em')?.remove(); }, falta + 200);
  return b;
}
export const quando = ({ ate, tentarEm }) => [h('b', {}, t('limite.proxima', { hora: hora(ate) })), tentarEm > Date.now() ? h('span', { id: 'limite-tentar-em' }, ` ${t('limite.tentarEm', { hora: hora(tentarEm) })}`) : null];
