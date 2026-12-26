// Pede a medida do ritmo uma vez por música e guarda as correções feitas na mão.
import { E, musica, pode, avisar } from './nucleo.js';
import * as P from './tocador.js';
import { RITMO_PADRAO } from './ouvinte.js';

export const ritmoAtual = () => P.atual()?.ritmo ?? RITMO_PADRAO;
const pedidos = new Set();
let medindo = null;
export const estaMedindo = () => medindo !== null && medindo === P.atual()?.id;

export async function garantir() {
  const m = P.atual();
  if (!m || m.deFora || m.ritmo || pedidos.has(m.id) || !pode(m)) return;
  pedidos.add(m.id);
  await pedir(m.id, 'medir');
}
export async function pedir(id, jeito) {
  if (jeito === 'medir') medindo = id;
  const r = await window.medusa.ritmo(id, jeito);
  if (medindo === id) medindo = null;
  if (r?.ok && musica(id)) { musica(id).ritmo = r.ok; pedidos.add(id); }
  avisar('ritmo');
  return r;
}
