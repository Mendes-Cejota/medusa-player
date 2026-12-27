// Procura a foto de um artista. Primeiro, o canal dele, a partir do link baixado. Depois, o MusicBrainz, que confirma
// quem é o artista por uma música ou um álbum e diz qual é o canal oficial; a última opção é o Wikimedia Commons, só com fotos livres.
// Só saem do computador o nome do artista e o de uma música ou álbum. Nenhuma conta, chave ou cookie.
import { chaveArtista, limparArtista } from '../interface/js/artistas.js';
import { tituloLimpo } from './achar.js';
import { chave } from '../principal/nomes.js';

const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
const CASAS = /(^|\.)(ytimg\.com|googleusercontent\.com|ggpht\.com|sndcdn\.com|wikimedia\.org)$/;
const MAXIMO = 12e6;
// Gravadora, divulgação e fã têm outro nome. Só estas palavras podem sobrar.
const SOBRA = /\b(?:oficial|official|vevo|canal|channel|music|musica|youtube)\b/g;
/** O canal é do próprio artista? O nome precisa ser o mesmo, e "- Topic" é feito por máquina. */
export function canalServe(canal, artista) {
  if (!canal || /\s-\s(?:topic|t[óo]pico|tema)\s*$/i.test(canal)) return false;
  const a = chaveArtista(limparArtista(artista)), c = chaveArtista(canal), sem = (s) => s.replace(/[^\p{L}\p{N}]+/gu, '');
  if (!a) return false;
  return c === a || sem(c.replace(/vevo$/, '')) === sem(a) || c.replace(SOBRA, ' ').replace(/\s+/g, ' ').trim() === a;
}
const mesma = (a, b) => { const x = chave(tituloLimpo(a ?? '')), y = chave(tituloLimpo(b ?? '')); return Boolean(x) && x === y; };

export class Fotos {
  /** @param {{youtube: object, mb: object, buscar?: Function, agente?: string}} op */
  constructor(op) { Object.assign(this, { buscar: fetch }, op); }

  async _imagem(url, sinal) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !CASAS.test(u.hostname)) return null;
    const r = await this._pegar(u, sinal), tipo = r?.headers.get('content-type') ?? '';
    if (!r?.ok || !/^image\/(jpeg|png|webp)/.test(tipo) || Number(r.headers.get('content-length')) > MAXIMO) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length && b.length < MAXIMO ? b : null;
  }
  async _pegar(u, sinal, tipo = '*/*') {
    const tempo = AbortSignal.timeout(20000);
    try { return await this.buscar(u, { headers: { 'User-Agent': this.mb.agente, Accept: tipo }, signal: sinal ? AbortSignal.any([sinal, tempo]) : tempo }); } catch { throw erro(sinal?.aborted ? 'cancelado' : 'sem-internet'); }
  }
  async _json(u, sinal) { const r = await this._pegar(u, sinal, 'application/json'); return r?.ok ? r.json().catch(() => null) : null; }

  /* ---------- canais ---------- */
  async _doYouTube(url, sinal) {
    const { saida } = await this.youtube._ytdlp(['-J', '--flat-playlist', '--playlist-items', '0', '--', url], { tempo: 60000, sinal });
    const j = JSON.parse(saida), l = (j.thumbnails ?? []).filter((x) => /^https:/.test(x.url ?? '') && !/banner/i.test(x.id ?? ''));
    const f = l.filter((x) => x.width && x.width === x.height).sort((a, b) => b.width - a.width)[0] ?? l.find((x) => x.id === 'avatar_uncropped');
    if (!f) return null;
    return { nome: j.channel || j.uploader || j.title || '', url: f.url.replace(/=s\d+-c/, '=s800-c'), de: 'YouTube' };
  }
  async _doSoundCloud(dono, sinal) {
    if (!/^[\w-]{2,60}$/.test(dono)) return null;
    const r = await this._pegar(new URL(`https://soundcloud.com/${dono}`), sinal, 'text/html');
    if (!r?.ok) return null;
    const t = (await r.text()).slice(0, 3e6), meta = (k) => new RegExp(`<meta property="og:${k}" content="([^"]*)"`).exec(t)?.[1]?.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"');
    const url = meta('image');
    return url && !/default_avatar/.test(url) ? { nome: meta('title') ?? '', url, de: 'SoundCloud' } : null;
  }
  // Um canal que não abre não derruba a busca: tenta o próximo lugar. Sem internet, para.
  async _tenta(f) { try { return await f(); } catch (e) { if (['cancelado', 'sem-internet', 'mb-ocupado'].includes(e.codigo)) throw e; return null; } }

  async _doLink(nome, musicas, sinal) {
    const vistos = new Set();
    for (const m of musicas.filter((x) => x.videoId).slice(0, 2)) {
      if (m.videoId.startsWith('sc:')) {
        const dono = m.videoId.slice(3).split('/')[0];
        if (vistos.has(dono)) continue;
        vistos.add(dono);
        const c = await this._tenta(() => this._doSoundCloud(dono, sinal));
        if (c && canalServe(c.nome, nome)) return c;
        continue;
      }
      let canal = m.canal;
      if (!canal?.id) canal = await this._tenta(async () => { const j = JSON.parse((await this.youtube._ytdlp(['-J', '--skip-download', '--', `https://www.youtube.com/watch?v=${m.videoId}`], { tempo: 60000, sinal })).saida); return { id: j.channel_id, nome: j.channel ?? j.uploader }; });
      if (!canal || !/^UC[\w-]{22}$/.test(canal.id ?? '') || vistos.has(canal.id) || !canalServe(canal.nome, nome)) continue;
      vistos.add(canal.id);
      const c = await this._tenta(() => this._doYouTube(`https://www.youtube.com/channel/${canal.id}`, sinal));
      if (c && canalServe(c.nome, nome)) return c;
    }
    return null;
  }

  /* ---------- MusicBrainz e Wikimedia ---------- */
  // Quem é o artista: precisa do mesmo nome e de pelo menos uma música ou um álbum dele.
  async _quem(nome, musicas, sinal) {
    const q = (s) => `"${String(s).replace(/["\\]/g, ' ').slice(0, 120)}"`, k = chaveArtista(nome), provas = new Map(), nomesDe = new Map();
    const ver = (creditos, certo) => { for (const c of creditos ?? []) { const a = c.artist; if (!a?.id || ![a.name, c.name, ...(a.aliases ?? []).map((x) => x.name)].some((n) => chaveArtista(n) === k)) continue; nomesDe.set(a.id, { id: a.id, nome: a.name, sobre: a.disambiguation ?? '' }); if (certo) provas.set(a.id, (provas.get(a.id) ?? 0) + 1); } };
    const titulos = [...new Set(musicas.map((m) => tituloLimpo(m.titulo ?? '')).filter(Boolean))].slice(0, 2), discos = [...new Set(musicas.map((m) => m.album).filter(Boolean))].slice(0, 1);
    for (const [caminho, campo, l] of [['recording', 'recording', titulos], ['release-group', 'releasegroup', discos]]) {
      for (const x of l) {
        if (provas.size) break;
        const j = await this.mb.consultar(caminho, { query: `${campo}:${q(x)} AND artist:${q(nome)}`, limit: '10' }, { sinal });
        for (const r of j?.recordings ?? j?.['release-groups'] ?? []) ver(r['artist-credit'], mesma(r.title, x));
      }
    }
    if (provas.size) return { certos: [...provas.keys()].map((id) => nomesDe.get(id)), todos: [] };
    const j = await this.mb.consultar('artist', { query: `artist:${q(nome)} OR alias:${q(nome)}`, limit: '8' }, { sinal });
    for (const a of j?.artists ?? []) if (Number(a.score) >= 80) ver([{ artist: { ...a, disambiguation: a.disambiguation || a.area?.name || '' } }], false);
    return { certos: [], todos: [...nomesDe.values()] };
  }
  async _fotoDe(a, sinal) {
    const j = await this.mb.consultar(`artist/${a.id}`, { inc: 'url-rels' }, { sinal });
    const l = (j?.relations ?? []).filter((r) => !r.ended && r.url?.resource).map((r) => [r.type, r.url.resource]);
    for (const [, u] of l.filter(([t, u]) => t === 'youtube' && /^https:\/\/www\.youtube\.com\/(channel\/|@|user\/|c\/)[\w.%@-]+$/.test(u)).slice(0, 2)) {
      const c = await this._tenta(() => this._doYouTube(u, sinal));
      if (c && canalServe(c.nome, a.nome)) return c;
    }
    const sc = l.find(([t]) => t === 'soundcloud')?.[1], dono = /^https:\/\/soundcloud\.com\/([\w-]+)\/?$/.exec(sc ?? '')?.[1];
    if (dono) { const c = await this._tenta(() => this._doSoundCloud(dono, sinal)); if (c) return c; }
    let arquivo = /^https:\/\/commons\.wikimedia\.org\/wiki\/File:(.+)$/.exec(l.find(([t]) => t === 'image')?.[1] ?? '')?.[1];
    const wd = /\/(Q\d+)$/.exec(l.find(([t]) => t === 'wikidata')?.[1] ?? '')?.[1];
    if (arquivo) arquivo = decodeURIComponent(arquivo);
    else if (wd) { const d = await this._json(new URL(`https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${wd}&property=P18&format=json`), sinal), c = d?.claims?.P18 ?? []; arquivo = (c.find((x) => x.rank === 'preferred') ?? c[0])?.mainsnak?.datavalue?.value; }
    if (!arquivo) return null;
    const u = new URL('https://commons.wikimedia.org/w/api.php');
    for (const [k, v] of Object.entries({ action: 'query', titles: `File:${arquivo}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960', iiextmetadatafilter: 'LicenseShortName|Artist', format: 'json' })) u.searchParams.set(k, v);
    const i = Object.values((await this._json(u, sinal))?.query?.pages ?? {})[0]?.imageinfo?.[0];
    if (!i?.thumburl) return null;
    const autor = String(i.extmetadata?.Artist?.value ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80), licenca = i.extmetadata?.LicenseShortName?.value ?? '';
    return { nome: a.nome, url: i.thumburl, de: ['Wikimedia Commons', [autor, licenca].filter(Boolean).join(', ')].filter(Boolean).join(': ') };
  }

  /**
   * @param {{nome: string, musicas: {titulo: string, album?: string, videoId?: string, canal?: {id: string, nome: string}}[]}} a
   * Devolve {certa: {nome, de, imagem}}, {opcoes: [...]} quando há dúvida, ou {} quando não achou.
   */
  async procurar({ nome, musicas }, { sinal } = {}) {
    nome = limparArtista(nome);
    const pronta = async (c) => { const imagem = c && await this._imagem(c.url, sinal); return imagem ? { nome: c.nome, de: c.de, imagem } : null; };
    const dele = await pronta(await this._doLink(nome, musicas, sinal));
    if (dele) return { certa: dele };
    const { certos, todos } = await this._quem(nome, musicas, sinal);
    if (certos.length === 1) { const f = await pronta(await this._fotoDe(certos[0], sinal)); return f ? { certa: f } : {}; }
    const opcoes = [];
    for (const a of [...certos, ...todos].slice(0, 6)) {
      const f = await pronta(await this._fotoDe(a, sinal));
      if (f) opcoes.push({ ...f, sobre: a.sobre });
      if (opcoes.length === 4) break;
    }
    return opcoes.length ? { opcoes } : {};
  }
}
