// Os artistas da biblioteca, para as telas, e os nomes que levam à página de cada um.
import { E, h, dados, avisar } from './nucleo.js';
import { indiceArtistas, separarArtistas, chaveArtista, seguir } from './artistas.js';

let guardado = { de: null, i: null };
/** Refeito só quando a biblioteca muda. */
export function artistas() {
  const d = dados();
  if (guardado.de !== d.musicas) guardado = { de: d.musicas, i: indiceArtistas(d) };
  return guardado.i;
}
export const esquecerArtistas = () => { guardado = { de: null, i: null }; };
export const artistaDaChave = (k) => artistas().por.get(seguir(dados().artistas, k));
export const artistaDoNome = (n) => artistaDaChave(chaveArtista(n));
export function abrirArtista(k) {
  if (!artistaDaChave(k)) return;
  if (E.tela !== 'artistas') E.dados.artistaDe = E.tela;
  E.dados.artista = seguir(dados().artistas, k);
  avisar('ir', 'artistas');
}
/** O texto do artista, com cada nome levando à página dele. */
export function nomesComLink(m, teclado = false) {
  const s = m?.artista ?? '';
  if (!s || m.deFora) return s;
  const { por } = artistas(), l = [], partes = m.artistas?.length ? [...m.artistas] : separarArtistas(s);
  let i = 0;
  for (const n of partes) {
    const j = s.indexOf(n, i), k = seguir(dados().artistas, chaveArtista(n));
    if (j < 0 || !por.has(k)) continue;
    if (j > i) l.push(s.slice(i, j));
    l.push(h('span', { class: 'nome-artista', 'data-artista': k, ...(teclado ? { role: 'link', tabindex: '0', 'data-foco': `quem:${k}` } : {}) }, n));
    i = j + n.length;
  }
  if (i < s.length) l.push(s.slice(i));
  return l;
}
// Um clique no nome abre o artista, mesmo dentro de um botão que toca a música.
addEventListener('click', (e) => { const k = e.target.closest?.('[data-artista]')?.dataset.artista; if (k) { e.preventDefault(); e.stopPropagation(); abrirArtista(k); } }, true);
addEventListener('keydown', (e) => { const k = e.key === 'Enter' && e.target.closest?.('[data-artista]')?.dataset.artista; if (k) { e.preventDefault(); e.stopPropagation(); abrirArtista(k); } }, true);
