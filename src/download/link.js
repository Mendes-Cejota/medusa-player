// Links do YouTube e do SoundCloud: um vídeo ou uma faixa por vez. Vale o endereço exato, e não um parecido.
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

// O link curto leva a outro endereço. Cada passo é conferido antes de seguir.
export async function seguirCurto(url, buscar = fetch) {
  let aqui = url;
  for (let i = 0; i < 5; i++) {
    let r;
    try { r = await buscar(aqui, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(20000) }); } catch { return { erro: 'sem-internet' }; }
    await r.body?.cancel().catch(() => {});
    const vai = r.headers.get('location');
    if (!vai) return { erro: r.status === 404 ? 'sc-removida' : 'link-invalido' };
    let l;
    try { l = lerLink(new URL(vai, aqui).href); } catch { return { erro: 'link-invalido' }; }
    if (l.erro || !l.curto) return l;
    aqui = l.curto;
  }
  return { erro: 'link-invalido' };
}
