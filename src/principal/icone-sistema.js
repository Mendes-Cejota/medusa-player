// O ícone do sistema operacional, no pé do menu. Só lê arquivos deste computador: nunca procura na internet.
// Ordem: o ícone com o nome da distro, a logo que vem no app, o genérico posto pela própria distro e, por fim, o pinguim.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { LOGOS, PINGUIM } from '../interface/js/distros.js';

const TAMANHOS = ['scalable', '512x512', '256x256', '192x192', '128x128', '96x96', '64x64', '48x48', '32x32'];
const GENERICO = /^(distributor-logo|start-here)(-symbolic)?$/i;
// Ambientes gráficos não são o sistema operacional.
const AMBIENTE = /^(xfce|xfwm|xfdesktop|gnome|kde|plasma|cinnamon|mate|lxqt|lxde|hypr|hyprland|budgie|pantheon|enlightenment|sway|cosmic|desktop)\d*$/;
const pedacos = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const deAmbiente = (nome, id) => { const p = pedacos(nome); return p.some((x) => AMBIENTE.test(x)) && !(id && nome.toLowerCase().includes(id)); };
const semFim = (f) => path.basename(f).replace(/\.(svg|png)$/i, '');

/** O arquivo de verdade, se ele serve. Um atalho pode levar ao ícone de um ambiente gráfico. */
async function serve(f, { id, casas, generico }) {
  try {
    const real = await fsp.realpath(f);
    if (!/\.(svg|png)$/i.test(real) || !(await fsp.stat(real)).isFile()) return false;
    const daCasa = casas.some((c) => real.startsWith(c + path.sep));
    // De passagem em passagem: nenhum dos nomes pode ser de um ambiente.
    for (let p = f, n = 0; n < 10; n++) {
      if (deAmbiente(semFim(p), id)) return false;
      const para = await fsp.readlink(p).catch(() => null);
      if (!para) break;
      p = path.resolve(path.dirname(p), para);
    }
    if (deAmbiente(semFim(real), id)) return false;
    // O genérico só vale quando é da própria distro, nunca de um tema de ícones.
    if ((generico || GENERICO.test(semFim(real))) && !daCasa) return false;
    // Uma cópia com outro nome: o desenho costuma dizer de quem é.
    if (generico && /\.svg$/i.test(real)) {
      const s = (await fsp.readFile(real, 'utf8')).slice(0, 65536);
      for (const m of s.matchAll(/docname="([^"]{1,200})"|<(?:dc:)?title[^>]*>([^<]{1,200})</gi)) if (deAmbiente(m[1] ?? m[2], id)) return false;
    }
    return true;
  } catch { return false; }
}

/**
 * @param {Record<string, string>} d  o os-release
 * @param {{raiz?: string, logos: string}} op  raiz: outra pasta no lugar de "/", nos testes. logos: as que vêm no app.
 * @returns {Promise<string>} o caminho do ícone
 */
export async function acharIcone(d, { raiz = '/', logos }) {
  const limpo = (s) => (/^[\w.+-]+$/.test(s ?? '') ? s.replace(/\.(svg|png)$/i, '') : ''), id = limpo(d.ID).toLowerCase(), logo = limpo(d.LOGO);
  const icones = path.join(raiz, 'usr/share/icons'), pixmaps = path.join(raiz, 'usr/share/pixmaps'), hicolor = path.join(icones, 'hicolor');
  const casas = await Promise.all([hicolor, pixmaps].map((p) => fsp.realpath(p).catch(() => p)));
  const daDistro = [pixmaps, ...TAMANHOS.flatMap((t) => ['apps', 'places'].map((c) => path.join(hicolor, t, c)))];
  const temas = [];
  for (const t of (await fsp.readdir(icones).catch(() => [])).sort()) if (t !== 'hicolor') for (const s of ['scalable', '64x64', '64', '48x48', '48']) for (const c of ['places', 'apps']) temas.push(path.join(icones, t, s, c), path.join(icones, t, c, s));
  const procurar = async (nomes, pastas, generico = false) => {
    for (const n of new Set(nomes.filter(Boolean))) for (const p of pastas) for (const e of ['.svg', '.png']) { const f = path.join(p, n + e); if (await serve(f, { id, casas, generico })) return f; }
    return null;
  };
  const proprios = [GENERICO.test(logo) ? '' : logo, ...(id ? [`distributor-logo-${id}`, `${id}-logo`, `${id}-logo-icon`] : [])];
  // O ID sozinho é uma palavra comum em alguns temas ("void", "pop"): só vale na pasta da própria distro.
  return await procurar([...proprios, id], daDistro) ?? await procurar(proprios, temas)
    ?? (Object.hasOwn(LOGOS, id) ? path.join(logos, `${id}.svg`) : null)
    ?? await procurar(['distributor-logo'], daDistro, true)
    ?? path.join(logos, `${PINGUIM}.svg`);
}
