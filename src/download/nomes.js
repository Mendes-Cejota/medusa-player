// Lê só os nomes de uma lista do Spotify ou do Apple Music, na página pública. Nenhum áudio, conta, senha, cookie ou chave.
// Também entende listas em CSV e TXT.
const erro = (codigo, detalhe) => Object.assign(new Error(codigo), { codigo, detalhe });
const texto = (s, n = 300) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u00a0]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const LIMITE_NOMES = 5000;
const MAXIMO = 20e6;

/** Pega uma página pública. Só devolve o que veio do próprio site. */
async function pagina(url, { buscar, sinal }) {
  let r;
  const tempo = AbortSignal.timeout(30000);
  try { r = await buscar(url, { headers: { Accept: 'text/html' }, signal: sinal ? AbortSignal.any([sinal, tempo]) : tempo }); } catch { throw erro(sinal?.aborted ? 'cancelado' : 'sem-internet'); }
  if (r.url && new URL(r.url).hostname !== new URL(url).hostname) throw erro('nomes-fora');
  if (r.status === 429) throw erro('site-espere');
  if ([401, 403, 404, 410].includes(r.status)) throw erro('nomes-fora');
  if (!r.ok) throw erro(r.status >= 500 ? 'sem-internet' : 'nomes-mudou', `resposta ${r.status}`);
  if (Number(r.headers.get('content-length')) > MAXIMO) throw erro('nomes-mudou', 'página grande demais');
  let t;
  try { t = await r.text(); } catch { throw erro(sinal?.aborted ? 'cancelado' : 'sem-internet'); }
  return t.slice(0, MAXIMO);
}
export function dentroDe(html, id) { const m = new RegExp(`<script[^>]*\\bid="?${id}"?[^>]*>([\\s\\S]*?)</script>`).exec(html); return m ? m[1].trim() : null; }
const json = (s) => { try { return JSON.parse(s); } catch { return null; } };
const totalDaPagina = (html) => Number(/(?:name|property)="music:song_count"\s+content="(\d{1,6})"/.exec(html)?.[1]) || null;
const uma = (x) => ({ titulo: texto(x.titulo), artistas: (x.artistas ?? []).map((a) => texto(a, 120)).filter(Boolean), album: texto(x.album), duracao: x.duracao > 0 ? Math.round(x.duracao * 1000) / 1000 : 0, faixa: Number(x.faixa) || 0, isrc: /^[A-Z]{2}[A-Z\d]{3}\d{7}$/i.test(x.isrc ?? '') ? x.isrc.toUpperCase() : '', motivo: x.motivo ?? null });

/* ---------- Spotify ---------- */
const separar = (s) => String(s ?? '').split(/,\u00a0/);
export function doSpotify(lista, embutida, inteira) {
  const e = embutida && json(dentroDe(embutida, '__NEXT_DATA__'))?.props?.pageProps, ent = e?.state?.data?.entity;
  if (e?.status === 404) throw erro('nomes-fora');
  // A página comum mostra menos músicas, mas diz o total e o álbum das primeiras.
  const cru = inteira && dentroDe(inteira, 'initialState'), guardados = cru ? json(Buffer.from(cru, 'base64').toString('utf8'))?.entities?.items ?? {} : {};
  const dela = Object.values(guardados)[0] ?? null;
  if (lista.tipo === 'musica') {
    const titulo = ent?.title ?? dela?.name, artistas = ent?.artists?.map((a) => a.name) ?? dela?.firstArtist?.items?.map((a) => a.profile?.name);
    if (!titulo || !artistas?.length) throw erro('nomes-mudou');
    return { titulo: texto(titulo), artista: '', total: 1, itens: [uma({ titulo, artistas, album: dela?.albumOfTrack?.name, duracao: (ent?.duration ?? dela?.duration?.totalMilliseconds ?? 0) / 1000 })] };
  }
  const primeiras = (dela?.content?.items ?? []).map((x) => x.itemV3?.data?.identityTrait ? { t: x.itemV3.data.identityTrait, s: x.itemV3.data.consumptionExperienceTrait?.duration?.seconds, tipo: x.itemV3.data.entityTypeTrait?.type } : null);
  let itens;
  if (Array.isArray(ent?.trackList)) {
    itens = ent.trackList.map((x, i) => {
      const a = primeiras[i]?.t, album = lista.album ? ent.title : a && a.name === x.title ? a.contentHierarchyParent?.identityTrait?.name : '';
      return uma({ titulo: x.title, artistas: separar(x.subtitle), album, duracao: x.duration / 1000, faixa: lista.album ? i + 1 : 0, motivo: x.entityType && x.entityType !== 'track' ? 'nao-musica' : null });
    });
  } else {
    itens = primeiras.filter(Boolean).map(({ t, s, tipo }) => uma({ titulo: t.name, artistas: t.contributors?.items?.map((a) => a.name), album: t.contentHierarchyParent?.identityTrait?.name, duracao: s, motivo: tipo && !/TRACK/.test(tipo) ? 'nao-musica' : null }));
    if (!itens.length && !dela) throw erro('nomes-mudou');
  }
  const total = dela?.content?.totalCount ?? dela?.tracksV2?.totalCount ?? (inteira ? totalDaPagina(inteira) : null);
  return { titulo: texto(ent?.title ?? dela?.name), artista: lista.album ? separar(ent?.subtitle).map((a) => texto(a, 120)).filter(Boolean)[0] ?? '' : '', total: Number.isInteger(total) ? total : null, itens };
}

/* ---------- Apple Music ---------- */
const segundosIso = (s) => { const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/.exec(s ?? ''); return m ? (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0) : 0; };
export function doApple(lista, html) {
  const d = json(dentroDe(html, 'serialized-server-data')), secoes = (Array.isArray(d) ? d[0] : d?.data?.[0])?.data?.sections;
  if (!Array.isArray(secoes)) throw erro('nomes-mudou');
  const faixas = secoes.filter((s) => s.itemKind === 'trackLockup').flatMap((s) => s.items ?? []), topo = secoes.find((s) => s.itemKind === 'containerDetailHeaderLockup')?.items?.[0];
  const nomes = (l) => (l ?? []).map((x) => x.title).filter(Boolean);
  const ler = (x) => uma({ titulo: x.title, artistas: nomes(x.subtitleLinks).length ? nomes(x.subtitleLinks) : [x.artistName], album: lista.tipo === 'playlist' ? nomes(x.tertiaryLinks)[0]?.replace(/ - (Single|EP)$/, '') : topo?.title, duracao: x.duration / 1000, faixa: x.trackNumber, isrc: x.isrc, motivo: x.contentDescriptor?.kind && x.contentDescriptor.kind !== 'song' ? 'nao-musica' : null });
  if (lista.tipo === 'musica') {
    if (lista.faixa) {
      const x = faixas.find((f) => f.contentDescriptor?.identifiers?.storeAdamID === lista.faixa);
      if (!x) throw erro('nomes-fora');
      return { titulo: texto(x.title), artista: '', total: 1, itens: [ler(x)] };
    }
    const x = secoes.flatMap((s) => s.items ?? []).find((i) => i.artistName && i.name && 'albumName' in i), ld = json(dentroDe(html, 'schema:song'));
    if (!x) throw erro('nomes-mudou');
    return { titulo: texto(x.name), artista: '', total: 1, itens: [uma({ titulo: x.name, artistas: [x.artistName], album: x.albumName, duracao: segundosIso(ld?.audio?.duration ?? ld?.timeRequired) })] };
  }
  if (!topo && !faixas.length) throw erro('nomes-mudou');
  return { titulo: texto(topo?.title), artista: lista.album ? texto(nomes(topo?.subtitleLinks)[0], 120) : '', total: totalDaPagina(html), itens: faixas.map(ler) };
}

/** @returns {Promise<{titulo, artista, total: number|null, itens: object[]}>} total fica null quando o site não diz quantas são. */
export async function lerNomes({ lista, buscar = fetch, sinal }) {
  const op = { buscar, sinal };
  let r;
  if (lista.site === 'spotify') {
    const [a, b] = await Promise.allSettled([pagina(lista.embutida, op), pagina(lista.url, op)]);
    if (a.status === 'rejected' && (b.status === 'rejected' || a.reason.codigo === 'nomes-fora')) throw a.reason;
    r = doSpotify(lista, a.value ?? null, b.value ?? null);
  } else r = doApple(lista, await pagina(lista.url, op));
  if (!r.itens.length) throw erro(r.total ? 'nomes-mudou' : 'lista-vazia');
  r.itens = r.itens.slice(0, LIMITE_NOMES);
  if (r.total !== null && r.total < r.itens.length) r.total = r.itens.length;
  return r;
}

/* ---------- arquivo ou texto colado ---------- */
export function decodificar(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}
export function lerCsv(t, sep) {
  const linhas = [];
  let campo = '', linha = [], aspas = false;
  const fecha = () => { linha.push(campo); campo = ''; }, acaba = () => { fecha(); if (linha.some((x) => x.trim())) linhas.push(linha); linha = []; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) { if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c; } else if (c === '"' && !campo.trim()) { campo = ''; aspas = true; } else if (c === sep) fecha(); else if (c === '\n') acaba(); else if (c !== '\r') campo += c;
  }
  acaba();
  return linhas;
}
const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z\d]+/g, ' ').trim();
// Os nomes das colunas nos programas mais comuns: Exportify, TuneMyMusic, Soundiiz, FreeYourMusic e o próprio app Música.
const COLUNAS = {
  titulo: ['track name', 'title', 'name', 'song', 'song name', 'song title', 'track', 'track title', 'titulo', 'nome', 'musica', 'nome da musica', 'faixa', 'cancion', 'nombre'],
  artista: ['artist name s', 'artist names', 'artist name', 'artist', 'artists', 'track artist', 'artista', 'artistas', 'nome do artista'],
  album: ['album name', 'album', 'album title', 'release', 'nome do album'],
  duracao: ['duration ms', 'track duration ms', 'duration', 'time', 'length', 'track duration', 'duracao', 'tempo', 'total time', 'duracion'],
  isrc: ['isrc', 'track isrc']
};
export function lerDuracao(v, nome = '') {
  const s = String(v ?? '').trim(), m = /^(?:(\d+):)?(\d{1,3}):(\d{2})(?:\.\d+)?$/.exec(s);
  if (m) return (Number(m[1]) || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  const n = Number(s.replace(',', '.'));
  return !s || !Number.isFinite(n) || n <= 0 ? 0 : / ms$/.test(nome) || n > 10000 ? n / 1000 : n;
}
const TRACO = /\s+[-–—]\s+/;
function daLinha(l) {
  let s = texto(l.replace(/^\s*(?:\d{1,4}\s*[.)\]:]\s+|[-•*·]\s+)/, ''), 400), duracao = 0;
  const f = /\s+[[(]?(\d{1,2}:\d{2}(?::\d{2})?)[\])]?$/.exec(s);
  if (f) { duracao = lerDuracao(f[1]); s = s.slice(0, f.index).replace(/\s+[-–—]$/, ''); }
  if (!s) return null;
  const p = TRACO.exec(s);
  return p ? { artistas: [s.slice(0, p.index)], titulo: s.slice(p.index + p[0].length), duracao } : { artistas: [], titulo: s, duracao };
}
/** Lista em CSV ou TXT, uma música por linha. */
export function lerListaEscrita(cru, nome = '') {
  const t = String(cru ?? '').replace(/^\ufeff/, ''), primeira = t.split(/\r?\n/).find((l) => l.trim()) ?? '';
  const sep = ['\t', ';', ','].map((s) => [s, lerCsv(`${primeira}\n`, s)[0]?.length ?? 0]).sort((a, b) => b[1] - a[1])[0];
  let itens = [];
  const cab = sep[1] > 1 ? lerCsv(primeira, sep[0])[0].map(semAcento) : [], achar = (k) => { for (const n of COLUNAS[k]) { const i = cab.indexOf(n); if (i >= 0) return i; } return -1; };
  const c = Object.fromEntries(Object.keys(COLUNAS).map((k) => [k, achar(k)]));
  if (c.titulo >= 0 && c.artista >= 0) {
    itens = lerCsv(t, sep[0]).slice(1).map((l) => uma({ titulo: l[c.titulo], artistas: /;/.test(l[c.artista] ?? '') ? l[c.artista].split(/\s*;\s*/) : [l[c.artista]], album: l[c.album], duracao: lerDuracao(l[c.duracao], cab[c.duracao]), isrc: l[c.isrc]?.trim() }));
  } else {
    // Um CSV sem nomes nas colunas: "Artista,Música".
    const duas = /\.csv$/i.test(nome) && sep[1] >= 2 && !TRACO.test(primeira) ? lerCsv(t, sep[0]) : null;
    itens = duas ? duas.map((l) => uma({ artistas: [l[0]], titulo: l[1], album: l[2] })) : t.split(/\r?\n/).filter((l) => l.trim() && !/^\s*#/.test(l)).map(daLinha).filter(Boolean).map(uma);
  }
  itens = itens.filter((x) => x.titulo);
  if (!itens.length) throw erro('nomes-arquivo');
  const total = itens.length;
  return { titulo: texto(nome.replace(/\.[^.]{1,5}$/, '').replace(/_+/g, ' '), 120), artista: '', total, itens: itens.slice(0, LIMITE_NOMES).map((x) => ({ ...x, incerto: true })) };
}
