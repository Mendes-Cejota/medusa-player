// Links do YouTube e do SoundCloud: um vídeo, uma faixa ou uma playlist. Vale o endereço exato, e não um parecido.
const CASAS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);
const NUVEM = new Set(['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com']), CURTO = 'on.soundcloud.com';
const ID = /^[\w-]{11}$/, PARTE = /^[a-z\d_-]{1,255}$/i, SEGREDO = /^s-[a-z\d]{4,40}$/i;
// Endereços do próprio site, que não são de um artista, e páginas de um perfil.
const DO_SITE = new Set(['you', 'discover', 'search', 'stream', 'feed', 'charts', 'stations', 'upload', 'pages', 'settings', 'messages', 'notifications', 'signin', 'login', 'logout', 'jobs', 'imprint', 'terms-of-use', 'people', 'tags', 'mobile', 'popular', 'tracks', 'playlists']);
const DO_PERFIL = new Set(['sets', 'tracks', 'popular-tracks', 'albums', 'reposts', 'likes', 'followers', 'following', 'comments', 'spotlight', 'recommended', 'toptracks']);

function nuvem(u) {
  const p = u.pathname.split('/').filter(Boolean);
  if (!p.length) return { erro: 'link-invalido' };
  if (!p.every((x) => PARTE.test(x))) return { erro: 'link-invalido' };
  const [quem, faixa, terceiro] = p.map((x) => x.toLowerCase());
  if (DO_SITE.has(quem)) return { erro: 'link-varias' };
  if (!faixa || DO_PERFIL.has(faixa)) return { erro: 'link-varias' };
  const segredo = [p[2], u.searchParams.get('secret_token')].find((x) => SEGREDO.test(x ?? '')) ?? '';
  if (p.length > 3 || (terceiro && !segredo && terceiro !== 'recommended')) return { erro: 'link-invalido' };
  return { site: 'soundcloud', id: `sc:${quem}/${faixa}`, url: `https://soundcloud.com/${quem}/${faixa}${segredo ? `/${segredo}` : ''}` };
}

export function lerLink(texto) {
  let u;
  const t = String(texto ?? '').trim();
  try { u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); } catch { return { erro: 'link-invalido' }; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) return { erro: 'link-invalido' };
  const casa = u.hostname.toLowerCase();
  if (NUVEM.has(casa)) return nuvem(u);
  if (casa === CURTO) return /^\/[\w-]{4,64}\/?$/.test(u.pathname) ? { site: 'soundcloud', curto: `https://${CURTO}${u.pathname}` } : { erro: 'link-invalido' };
  let id = null;
  if (casa === 'youtu.be') id = u.pathname.split('/')[1];
  else if (CASAS.has(casa)) {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else id = /^\/(?:shorts|live|embed)\/([^/]+)/.exec(u.pathname)?.[1];
    if (!id && (u.pathname === '/playlist' || u.searchParams.has('list'))) return { erro: 'link-playlist' };
  } else return { erro: 'link-outro-site' };
  return ID.test(id ?? '') ? { site: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}` } : { erro: 'link-invalido' };
}

const LISTA_YT = /^[\w-]{2,80}$/, ALBUM_YT = /^MPREb_[\w-]{4,40}$/;
function listaDoYouTube(u) {
  const album = /^\/browse\/([^/]+)\/?$/.exec(u.pathname)?.[1];
  if (album) return ALBUM_YT.test(album) ? { site: 'youtube', id: album, url: `https://music.youtube.com/browse/${album}`, album: true, mix: false } : null;
  let id = u.searchParams.get('list') ?? '';
  if (/^VL/.test(id)) id = id.slice(2);
  if (!LISTA_YT.test(id)) return null;
  // "RD" é o Mix, que o YouTube inventa na hora e não tem fim. "RDCLAK" é uma playlist comum do YouTube Music.
  const mix = /^RD(?!CLAK)/.test(id), v = [u.searchParams.get('v'), u.hostname === 'youtu.be' ? u.pathname.slice(1) : '', id.slice(-11)].find((x) => ID.test(x ?? ''));
  return { site: 'youtube', id, url: mix && v ? `https://www.youtube.com/watch?v=${v}&list=${id}` : `https://www.youtube.com/playlist?list=${id}`, album: /^OLAK5uy_/.test(id), mix };
}
function listaDaNuvem(caminho, segredo) {
  const p = String(caminho ?? '').split('/').filter(Boolean);
  if (p.length < 3 || p.length > 4 || p[1].toLowerCase() !== 'sets' || !p.every((x) => PARTE.test(x)) || DO_SITE.has(p[0].toLowerCase())) return null;
  const s = [p[3], segredo].find((x) => SEGREDO.test(x ?? '')) ?? '';
  if (p[3] && !s) return null;
  const id = `${p[0]}/sets/${p[2]}`.toLowerCase();
  return { site: 'soundcloud', id: `sc:${id}`, url: `https://soundcloud.com/${id}${s ? `/${s}` : ''}`, album: false, mix: false };
}

/** O que a pessoa colou: {musica}, {lista}, os dois (música dentro de uma playlist), {curto} ou {erro}. */
export function lerEntrada(texto) {
  const m = lerLink(texto);
  if (m.curto) return { curto: m.curto };
  if (['link-invalido', 'link-outro-site'].includes(m.erro) && !/(youtube\.com|youtu\.be|soundcloud\.com)/i.test(texto)) return { erro: m.erro };
  let u;
  const t = String(texto ?? '').trim();
  try { u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); } catch { return { erro: 'link-invalido' }; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port) return { erro: 'link-invalido' };
  const casa = u.hostname.toLowerCase();
  let lista = null;
  if (casa === 'youtu.be' || CASAS.has(casa)) lista = listaDoYouTube(u);
  else if (NUVEM.has(casa)) lista = m.erro ? listaDaNuvem(u.pathname, u.searchParams.get('secret_token')) : listaDaNuvem(u.searchParams.get('in'));
  if (!m.erro) return lista ? { musica: m, lista } : { musica: m };
  return lista ? { lista } : { erro: m.erro };
}

// O link curto leva a outro endereço. Cada passo é conferido antes de seguir.
export async function seguirCurto(url, buscar = fetch, ler = lerLink) {
  let aqui = url;
  for (let i = 0; i < 5; i++) {
    let r;
    try { r = await buscar(aqui, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(20000) }); } catch { return { erro: 'sem-internet' }; }
    await r.body?.cancel().catch(() => {});
    const vai = r.headers.get('location');
    if (!vai) return { erro: r.status === 404 ? 'sc-removida' : 'link-invalido' };
    let l;
    try { l = ler(new URL(vai, aqui).href); } catch { return { erro: 'link-invalido' }; }
    if (l.erro || !l.curto) return l;
    aqui = l.curto;
  }
  return { erro: 'link-invalido' };
}
