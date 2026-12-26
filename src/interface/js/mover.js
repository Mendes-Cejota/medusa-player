import { E, h, t, icone, definirTextos } from './nucleo.js';
import { carregarCores, aplicarTema } from './temas.js';

const raiz = document.getElementById('raiz');
let pronto = false, ultimo = null;
const px = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, `${v}px`]));
const nomes = { esq: 'bolinha.esquerda', topo: 'bolinha.areaTopo', dir: 'bolinha.direita' };
let zonas = {}, fantasma, dica;
function desenhar(d) {
  ultimo = d;
  if (!pronto) return;
  for (const [l, r] of Object.entries(d.zonas)) {
    if (!zonas[l]) { zonas[l] = h('div', { class: 'zona' }, t(nomes[l])); raiz.append(zonas[l]); }
    Object.assign(zonas[l].style, px({ left: r.x, top: r.y, width: r.width, height: r.height }));
    zonas[l].classList.toggle('alvo', l === d.alvo);
  }
  if (!fantasma) { fantasma = h('div', { class: 'fantasma' }, icone('musica', 29, { traco: 2.2 })); dica = h('div', { class: 'dica' }, t('bolinha.solte')); raiz.append(fantasma, dica); }
  for (const x of [fantasma, dica]) { x.hidden = !d.ponto; x.style.display = d.ponto ? '' : 'none'; if (d.ponto) Object.assign(x.style, px({ left: d.ponto.x, top: d.ponto.y })); }
}
window.medusa.ao.mover(desenhar);
const r = (await window.medusa.inicio()).ok;
E.config = r.config;
definirTextos(await (await fetch(`idiomas/${E.config.idioma}.json`)).json());
await carregarCores();
aplicarTema();
pronto = true;
if (ultimo) desenhar(ultimo);
