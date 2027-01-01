// Os artistas da biblioteca, para as telas, e os nomes que levam à página de cada um.
import { E, h, t, dados, avisar } from './nucleo.js';
import { indiceArtistas, chaveArtista, seguir } from './artistas.js';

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
// Quem a pessoa marcou vem lado a lado. Quem o app só achou vem depois de "com".
const partes = (m, q) => { const c = artistas().confirmados(m); return [[q.principal, ...q.convidados.filter((a) => c.has(a.k))], q.convidados.filter((a) => !c.has(a.k))]; };
/** Os outros artistas que têm esta música na página deles. */
export const outrosDaMusica = (m, k) => { const q = artistas().quem.get(m.id); return q?.principal ? partes(m, q)[0].filter((a) => a.k !== (k ?? q.principal.k)) : []; };
/** "Bromelito, com 10.Marte": quem canta e quem participa. Produtor não entra. */
export function nomesTodos(m) {
  const q = m && !m.deFora && artistas().quem.get(m.id);
  if (!q?.principal) return m?.artista ?? '';
  const [cantam, com] = partes(m, q), nome = cantam.map((a) => a.nome).join(', ');
  return com.length ? t('artistas.com', { nome, outros: com.map((a) => a.nome).join(', ') }) : nome;
}
const nomeLink = (a, texto, teclado) => (artistas().por.has(a.k) ? h('span', { class: 'nome-artista', 'data-artista': a.k, ...(teclado ? { role: 'link', tabindex: '0', 'data-foco': `quem:${a.k}` } : {}) }, texto) : texto);
/** O mesmo texto, com cada nome que tem página levando a ela. */
export function nomesComLink(m, teclado = false) {
  const s = m?.artista ?? '';
  if (!m || m.deFora) return s;
  const q = artistas().quem.get(m.id);
  // O artista de um álbum é um nome só, sem música.
  if (!q) { const a = s && artistaDoNome(s); return a ? [nomeLink(a, s, teclado)] : s; }
  const [antes, meio, fim] = t('artistas.com', { nome: '\n', outros: '\n' }).split('\n'), l = m.confira ? [h('span', { class: 'confira', 'data-confira': m.id, title: t('sinc.confiraTexto'), ...(teclado ? { role: 'button', tabindex: '0' } : {}) }, t('sinc.confira')), ' '] : [];
  if (!q.principal) return [...l, s];
  const [cantam, com] = partes(m, q), nomes = (y) => y.flatMap((a, i) => [i ? ', ' : '', nomeLink(a, a.nome, teclado)]);
  return com.length ? [...l, antes, ...nomes(cantam), meio, ...nomes(com), fim] : [...l, ...nomes(cantam)];
}
// Um clique no nome abre o artista, mesmo dentro de um botão que toca a música.
addEventListener('click', (e) => { const k = e.target.closest?.('[data-artista]')?.dataset.artista; if (k) { e.preventDefault(); e.stopPropagation(); abrirArtista(k); } }, true);
addEventListener('keydown', (e) => { const k = e.key === 'Enter' && e.target.closest?.('[data-artista]')?.dataset.artista; if (k) { e.preventDefault(); e.stopPropagation(); abrirArtista(k); } }, true);
