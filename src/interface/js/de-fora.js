// "Abrir com > Medusa Player": pergunta o que fazer com músicas que não estão na biblioteca.
import { E, h, t, dados, avisar } from './nucleo.js';
import * as P from './tocador.js';
import { pilula, pedir, recado, aviso } from './pecas.js';
import { importar } from './baixar.js';

const NS = 'http://www.w3.org/2000/svg';
const desenho = (d) => { const e = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); for (const [k, v] of Object.entries({ width: 38, height: 38, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) e.setAttribute(k, v); p.setAttribute('d', d); e.append(p); return e; };
const DESENHOS = { tocar: 'M8 5l11 7-11 7z', importar: 'M12 3v11M7.500 10l4.500 4.500L16.500 10M4 20h16' };

function perguntar(l) {
  const n = l.length, tem = l.filter((m) => m.repetida).length;
  let modo = 'tocar';
  const lembrar = h('input', { type: 'checkbox' }), ir = pilula('.', () => fechar(modo), { cheia: true });
  const b = (k) => h('button', { type: 'button', class: 'modo-abrir', 'data-modo': k, onclick: () => { modo = k; pintar(); }, ondblclick: () => fechar(k) }, desenho(DESENHOS[k]), h('b', {}, t(`abrirCom.${k}`)), h('span', {}, t(`abrirCom.${k}T`)));
  const dois = [b('tocar'), b('importar')];
  const pintar = () => { for (const x of dois) x.setAttribute('aria-pressed', String(x.dataset.modo === modo)); ir.textContent = t(modo === 'tocar' ? 'abrirCom.agora' : 'abrirCom.importarJa'); };
  let r = null;
  const d = h('dialog', { class: 'dialogo abrir-com', 'aria-label': t(n === 1 ? 'abrirCom.titulo' : 'abrirCom.tituloVarias', { n }) }), fechar = (v) => { r = v; d.close(); };
  d.append(...[h('h2', {}, t(n === 1 ? 'abrirCom.titulo' : 'abrirCom.tituloVarias', { n })), h('p', { class: 'sub' }, l.slice(0, 3).map((m) => m.nome).join(', ') + (n > 3 ? t('abrirCom.mais', { n: n - 3 }) : '')),
    h('div', { class: 'modos-abrir' }, dois), tem ? h('p', { class: 'ja-tem', role: 'status' }, n === 1 ? t('abrirCom.jaTem') : t('abrirCom.jaTemN', { n: tem })) : null,
    h('label', { class: 'marcar' }, lembrar, t('abrirCom.sempre')), h('div', { class: 'linha fim' }, pilula(t('comum.cancelar'), () => fechar(null)), ir)].filter(Boolean));
  d.addEventListener('keydown', (e) => { const i = dois.indexOf(document.activeElement); if (i >= 0 && ['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); const x = dois[1 - i]; x.focus({ focusVisible: true }); x.click(); } });
  pintar();
  document.body.append(d);
  d.showModal();
  dois[0].focus({ focusVisible: false });
  return new Promise((ok) => d.addEventListener('close', () => { d.remove(); if (r && lembrar.checked) window.medusa.config({ aoAbrir: r }).then((x) => { if (x.ok) Object.assign(E.config, x.ok); }); ok(r); }));
}

let andando = false;
export async function abrirDeFora() {
  if (andando) return;
  andando = true;
  try {
    for (;;) {
      const r = await pedir(window.medusa.deFora.pegar());
      if (!r || (!r.musicas.length && !r.falhas.length)) return;
      if (r.falhas.length) recado(t('abrirCom.falhou', { nome: r.falhas.slice(0, 3).join(', ') }));
      const l = r.musicas;
      if (!l.length) continue;
      for (const m of l) E.deFora[m.id] = m;
      const modo = E.config.aoAbrir ?? await perguntar(l);
      if (modo === 'tocar') { P.aleatorio(false); P.tocarLista(l.map((m) => m.id), 0); avisar('ir', 'tocando'); } else if (modo === 'importar') importarMusicas(l);
    }
  } finally { andando = false; }
}
export function importarMusicas(l) {
  if (!E.bib) { recado(t('baixar.semBiblioteca')); return avisar('escolher-pasta'); }
  if (!E.bib.disponivel) return recado(t('avisos.foraAgora'));
  const novas = l.filter((m) => !m.repetida || !dados().musicas[m.repetida]), tem = l.length - novas.length;
  if (!novas.length) {
    const id = l[0].repetida;
    return aviso('nada', t('baixar.jaTem'), t(l.length === 1 ? 'abrirCom.jaTemUma' : 'abrirCom.jaTemTodas', { titulo: l[0].titulo }), t('baixar.tocarAgora'), () => P.tocarLista(l.map((m) => m.repetida), l.findIndex((m) => m.repetida === id)));
  }
  if (tem) recado(t('abrirCom.pulei', { n: tem }));
  importar(novas);
}
