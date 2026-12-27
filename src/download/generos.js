// Qual gênero sugerir: o que a pessoa já usa para o artista, o que o site informa e o MusicBrainz. Na dúvida, nenhum.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { chave } from '../principal/nomes.js';
import { gravarSeguro } from '../principal/arquivos.js';

// Famílias: nomes diferentes para o mesmo gênero. O primeiro nome é o usado para criar a pasta.
const FAMILIAS = {
  samba: [['Samba'], ['samba', 'samba enredo', 'samba rock', 'samba de roda', 'samba cancao', 'partido alto']],
  pagode: [['Pagode'], ['pagode', 'pagode baiano', 'pagode romantico']],
  mpb: [['MPB'], ['mpb', 'musica popular brasileira', 'brazilian popular music', 'tropicalia', 'nova mpb']],
  bossa: [['Bossa Nova'], ['bossa nova', 'bossa']],
  forro: [['Forró'], ['forro', 'forro eletronico', 'forro universitario', 'piseiro', 'baiao', 'xote', 'pe de serra']],
  sertanejo: [['Sertanejo'], ['sertanejo', 'sertanejo universitario', 'musica sertaneja', 'sertaneja', 'modao', 'moda de viola', 'agronejo']],
  funkbr: [['Funk'], ['funk', 'funk carioca', 'baile funk', 'funk brasileiro', 'brazilian funk', 'mandelao', 'phonk brasileiro']],
  axe: [['Axé'], ['axe', 'axe music']],
  brega: [['Brega'], ['brega', 'tecnobrega', 'arrocha', 'brega funk']],
  rap: [['Rap'], ['rap', 'hip hop', 'hiphop', 'hip hop rap', 'rap hip hop', 'rap nacional', 'trap', 'drill', 'conscious hip hop', 'brazilian hip hop', 'gangsta rap', 'boom bap', 'east coast hip hop', 'west coast hip hop', 'southern hip hop', 'pop rap', 'alternative hip hop', 'hardcore hip hop']],
  rock: [['Rock'], ['rock', 'alternative', 'alternative rock', 'indie rock', 'classic rock', 'hard rock', 'pop rock', 'soft rock', 'folk rock', 'punk', 'punk rock', 'pop punk', 'post punk', 'grunge', 'progressive rock', 'psychedelic rock', 'art rock', 'glam rock', 'garage rock', 'rock nacional', 'brazilian rock', 'arena rock', 'rock and roll', 'rock n roll', 'blues rock', 'emo', 'shoegaze', 'post rock', 'britpop', 'new wave', 'indie']],
  metal: [['Metal'], ['metal', 'heavy metal', 'thrash metal', 'death metal', 'black metal', 'power metal', 'metalcore', 'nu metal', 'doom metal', 'progressive metal', 'alternative metal', 'folk metal', 'symphonic metal']],
  pop: [['Pop'], ['pop', 'dance pop', 'electropop', 'synth pop', 'synthpop', 'indie pop', 'teen pop', 'art pop', 'alternative pop', 'indie pop rock', 'europop', 'bedroom pop', 'dream pop']],
  kpop: [['K-Pop'], ['k pop', 'kpop', 'korean pop']],
  jpop: [['J-Pop'], ['j pop', 'jpop', 'japanese pop', 'anime', 'vocaloid', 'j rock']],
  eletronica: [['Eletrônica', 'Electronic', 'Electrónica'], ['eletronica', 'electronic', 'electronica', 'electro', 'edm', 'dance', 'house', 'deep house', 'tech house', 'progressive house', 'electro house', 'techno', 'trance', 'dubstep', 'drum and bass', 'drum bass', 'dnb', 'breakbeat', 'idm', 'synthwave', 'dance edm', 'future bass', 'hardstyle', 'phonk', 'downtempo', 'trip hop', 'chillout', 'big beat', 'jungle']],
  ambiente: [['Ambiente', 'Ambient', 'Ambiental'], ['ambiente', 'ambient', 'ambiental', 'new age', 'drone', 'dark ambient']],
  lofi: [['Lo-fi'], ['lo fi', 'lofi', 'lo fi hip hop', 'lofi hip hop', 'chillhop']],
  classica: [['Clássica', 'Classical', 'Clásica'], ['classica', 'classical', 'clasica', 'musica classica', 'romantic classical', 'baroque', 'opera', 'orchestral', 'modern classical', 'neoclassical', 'contemporary classical', 'classical crossover', 'chamber music']],
  trilha: [['Trilha sonora', 'Soundtrack', 'Banda sonora'], ['trilha sonora', 'soundtrack', 'banda sonora', 'score', 'film score', 'video game music', 'cinematic', 'film soundtrack', 'cinematic classical']],
  jazz: [['Jazz'], ['jazz', 'smooth jazz', 'swing', 'bebop', 'hard bop', 'cool jazz', 'jazz fusion', 'vocal jazz', 'big band', 'latin jazz', 'acid jazz']],
  blues: [['Blues'], ['blues', 'electric blues', 'delta blues', 'chicago blues']],
  rnb: [['R&B'], ['r b', 'rnb', 'r and b', 'r b soul', 'rhythm and blues', 'rhythm blues', 'contemporary r b', 'alternative r b', 'neo soul']],
  soul: [['Soul'], ['soul', 'motown', 'southern soul', 'disco', 'funk soul', 'philly soul']],
  reggae: [['Reggae'], ['reggae', 'roots reggae', 'dub', 'ska', 'dancehall', 'reggae rock', 'rocksteady']],
  reggaeton: [['Reggaeton'], ['reggaeton', 'latin trap', 'urbano', 'urbano latino', 'dembow']],
  latina: [['Latina', 'Latin', 'Latina'], ['latina', 'latin', 'latino', 'latin pop', 'salsa', 'bachata', 'cumbia', 'merengue', 'tango', 'bolero', 'mariachi', 'ranchera']],
  country: [['Country'], ['country', 'country pop', 'country rock', 'bluegrass', 'americana', 'outlaw country', 'nashville sound']],
  folk: [['Folk'], ['folk', 'indie folk', 'singer songwriter', 'folk singer songwriter', 'acoustic', 'contemporary folk']],
  gospel: [['Gospel'], ['gospel', 'christian', 'worship', 'contemporary christian', 'religious', 'praise worship', 'louvor', 'musica gospel']],
  infantil: [['Infantil', 'Kids', 'Infantil'], ['infantil', 'kids', 'children', 'children s music', 'childrens music']]
};
const DE = new Map(Object.entries(FAMILIAS).flatMap(([f, [, l]]) => l.map((x) => [x, f])));
const IDIOMA = { 'pt-BR': 0, en: 1, es: 2 };
// "Funk" sozinho quer dizer uma coisa no Brasil e outra lá fora: vindo de um serviço internacional, não vale.
const AMBIGUO = new Set(['funk', 'urbano', 'alternative', 'indie', 'dance']);
export const familia = (nome) => DE.get(chave(nome)) ?? null;
export const nomeDaFamilia = (f, idioma = 'pt-BR') => { const [l] = FAMILIAS[f] ?? [[]]; return l[IDIOMA[idioma] ?? 0] ?? l[0] ?? null; };

/** O nome que a pessoa já usa para este gênero. Se ela não tem nenhum parecido, o nome da família. Desconhecido: nulo. */
export function converter(nome, meus, idioma = 'pt-BR') {
  const k = chave(nome);
  if (!k || k === 'geral' || /^(music|musica|other|outros|unknown|podcast|entertainment)$/.test(k)) return null;
  const igual = meus.find((g) => chave(g) === k);
  if (igual) return igual;
  const f = familia(nome);
  if (!f) return null;
  return meus.find((g) => familia(g) === f) ?? nomeDaFamilia(f, idioma);
}

// "Caju Norte feat. Lia Prado" procura também só por "Caju Norte". Duplas com "&" ou "e" ficam inteiras.
export function artistasDe(artista) {
  const s = String(artista ?? '').trim(), um = s.split(/\s*[,;/]\s*|\s+\(?(?:feat|ft|part|featuring)\.?\s+/i)[0]?.trim();
  return [...new Set([s, um].filter((x) => chave(x)))];
}
/** O gênero que a pessoa mais usa para cada artista. Só vale se for a maioria. Devolve uma função. */
export function daBiblioteca(musicas) {
  const c = new Map();
  for (const m of musicas) {
    if (!m.genero) continue;
    for (const k of new Set(artistasDe(m.artista).map(chave))) { const g = c.get(k) ?? new Map(); g.set(m.genero, (g.get(m.genero) ?? 0) + 1); c.set(k, g); }
  }
  return (artista) => {
    for (const nome of artistasDe(artista)) {
      const g = [...(c.get(chave(nome)) ?? [])].sort((a, b) => b[1] - a[1]);
      if (g.length && g[0][1] * 2 > g.reduce((n, x) => n + x[1], 0)) return g[0][0];
    }
    return null;
  };
}

/** Lê a resposta do MusicBrainz. Só responde com o artista certo e uma família bem na frente das outras. */
export function lerMusicBrainz(resposta, artista) {
  const k = chave(artista), l = (resposta?.artists ?? []).filter((a) => Number(a.score) >= 90 && (chave(a.name) === k || (a.aliases ?? []).some((x) => chave(x.name) === k)));
  // Dois artistas com o mesmo nome: só vale se um deles for muito mais provável.
  const [a, b] = l.sort((x, y) => Number(y.score) - Number(x.score));
  if (!a) return null;
  const votos = (x) => (x.tags ?? []).reduce((n, t) => n + Math.max(0, Number(t.count) || 0), 0);
  if (b && Number(b.score) > Number(a.score) - 5 && chave(b.name) === chave(a.name)) {
    const [mais, menos] = votos(a) >= votos(b) ? [a, b] : [b, a];
    if (votos(mais) < 5 || votos(mais) < votos(menos) * 5) return null;
    return contar(mais);
  }
  return contar(a);
}
function contar(a) {
  const c = new Map();
  let total = 0;
  for (const t of a.tags ?? []) {
    const f = familia(t.name), n = Number(t.count) || 0;
    if (!f || n <= 0 || AMBIGUO.has(chave(t.name))) continue;
    c.set(f, (c.get(f) ?? 0) + n);
    total += n;
  }
  const [x, y] = [...c].sort((p, q) => q[1] - p[1]);
  if (!x || x[1] / total < 0.4 || (y && x[1] <= y[1] * 1.2)) return null;
  return x[0];
}

const DIA = 864e5, dormir = (ms, sinal) => new Promise((r) => { const t = setTimeout(r, ms); sinal?.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); });
export class MusicBrainz {
  /** Regras do serviço: dizer quem é o app, no máximo um pedido por segundo e guardar as respostas. */
  constructor({ versao, pasta, buscar = fetch, espera = 1100, recuo = 5000 }) {
    Object.assign(this, { pasta, buscar, espera, recuo, livre: 0, filas: [[], []], andando: false, pedidos: new Map(), desiste: 0 });
    this.agente = `MedusaPlayer/${versao} ( https://github.com/Mendes-Cejota/medusa-player )`;
    this.arquivo = path.join(pasta, 'musicbrainz.json');
  }
  async _memoria() {
    this._m ??= fsp.readFile(this.arquivo, 'utf8').then((t) => { const d = JSON.parse(t); return d && typeof d === 'object' ? d : {}; }).catch(() => ({}));
    return this._m;
  }
  _guardar() {
    clearTimeout(this._t);
    this._t = setTimeout(async () => { const m = await this._memoria(); await fsp.mkdir(this.pasta, { recursive: true }).then(() => gravarSeguro(this.arquivo, JSON.stringify(m))).catch(() => {}); }, 1500);
    this._t.unref?.();
  }
  /** A família do artista, ou nulo. Lança só se o serviço não respondeu: aí nada é guardado. */
  async familia(artista, { urgente = false } = {}) {
    for (const nome of artistasDe(artista)) {
      const k = chave(nome), m = await this._memoria(), g = m[k];
      if (g && Date.now() - g[1] < (g[0] ? 180 : 30) * DIA) { if (g[0]) return g[0]; continue; }
      const f = await this._perguntar(k, nome, urgente);
      if (f) return f;
    }
    return null;
  }
  _perguntar(k, nome, urgente) {
    const ja = this.pedidos.get(k);
    if (ja) { if (urgente && this.filas[1].includes(ja)) { this.filas[1].splice(this.filas[1].indexOf(ja), 1); this.filas[0].push(ja); } return ja.fim; }
    const p = { k, nome };
    p.fim = new Promise((ok, falha) => Object.assign(p, { ok, falha })).finally(() => this.pedidos.delete(k));
    p.fim.catch(() => {});
    this.pedidos.set(k, p);
    this.filas[urgente ? 0 : 1].push(p);
    this._andar();
    return p.fim;
  }
  async _andar() {
    if (this.andando) return;
    this.andando = true;
    for (;;) {
      const p = this.filas[0].shift() ?? this.filas[1].shift();
      if (!p) break;
      if (p.fazer) { try { p.ok(await p.fazer()); } catch (e) { p.falha(e); } continue; }
      try { const f = await this._pedir(p.nome), m = await this._memoria(); m[p.k] = [f, Date.now()]; this._guardar(); p.ok(f); } catch (e) { p.falha(e); }
    }
    this.andando = false;
  }
  async _pedir(nome) {
    const u = new URL('https://musicbrainz.org/ws/2/artist'), q = nome.replace(/["\\]/g, ' ').slice(0, 120);
    u.searchParams.set('query', `artist:"${q}" OR alias:"${q}"`); u.searchParams.set('fmt', 'json'); u.searchParams.set('limit', '5');
    const j = await this._json(u);
    return j && lerMusicBrainz(j, nome);
  }
  /** Outra pergunta ao serviço, na mesma fila e com o mesmo respeito de um pedido por segundo. Nulo: não existe. */
  consultar(caminho, campos, { sinal } = {}) {
    const u = new URL(`https://musicbrainz.org/ws/2/${caminho}`);
    for (const [k, v] of Object.entries({ ...campos, fmt: 'json' })) u.searchParams.set(k, v);
    return new Promise((ok, falha) => {
      this.filas[1].push({ ok, falha, fazer: () => { if (sinal?.aborted) throw Object.assign(new Error('cancelado'), { codigo: 'cancelado' }); return this._json(u, { vezes: 3, sinal, semRede: true }); } });
      this._andar();
    });
  }
  async _json(u, { vezes = 4, sinal, semRede = false } = {}) {
    // Fora do ar há pouco: não insiste a cada artista.
    if (Date.now() < this.desiste) throw Object.assign(new Error('ocupado'), { codigo: 'mb-ocupado' });
    for (let i = 0; i < vezes; i++) {
      await dormir(Math.max(0, this.livre - Date.now()), sinal);
      if (sinal?.aborted) throw Object.assign(new Error('cancelado'), { codigo: 'cancelado' });
      let r = null;
      const tempo = AbortSignal.timeout(15000);
      try { r = await this.buscar(u, { headers: { 'User-Agent': this.agente, Accept: 'application/json' }, signal: sinal ? AbortSignal.any([sinal, tempo]) : tempo, redirect: 'error' }); } catch { /* sem internet */ } finally { this.livre = Date.now() + this.espera; }
      if (r?.ok) { const j = await r.json().catch(() => null); if (j && !j.error) return j; }
      if (r && r.status < 500 && r.status !== 429 && !r.ok) return null;
      if (!r && semRede) throw Object.assign(new Error('rede'), { codigo: sinal?.aborted ? 'cancelado' : 'sem-internet' });
      this.livre = Date.now() + Math.max(this.espera, Math.min(60, Number(r?.headers.get('retry-after')) || 0) * 1000, this.recuo * 2 ** i);
    }
    this.desiste = Date.now() + 5 * 60000;
    throw Object.assign(new Error('ocupado'), { codigo: 'mb-ocupado' });
  }
}

/**
 * Sugere o gênero de cada item: primeiro o que a pessoa já usa para o artista, depois o site e, por fim, o MusicBrainz.
 * aoAchar recebe [{i, genero}] ('' quando fica em Geral). Nunca mexe no que a pessoa escolheu: quem chama confere.
 */
export async function sugerir({ itens, musicas, meus, mb, idioma, aoAchar, vale = () => true }) {
  const nomes = [...meus], usar = (g) => { if (g && !nomes.includes(g)) nomes.push(g); return g; }, falta = new Map(), ja = [];
  const doArtista = daBiblioteca(musicas);
  for (const x of itens) {
    const k = chave(x.artista), g = doArtista(x.artista) ?? usar(converter(x.genero, nomes, idioma));
    if (g) ja.push({ i: x.i, genero: g }); else if (k) falta.set(k, [...(falta.get(k) ?? []), x]); else ja.push({ i: x.i, genero: '' });
  }
  if (ja.length) aoAchar(ja);
  for (const l of falta.values()) {
    if (!vale()) return;
    let g = null;
    try { const f = await mb.familia(l[0].artista); g = f && usar(converter(nomeDaFamilia(f, idioma), nomes, idioma)); } catch { /* o serviço não respondeu: fica em Geral */ }
    if (!vale()) return;
    aoAchar(l.map((x) => ({ i: x.i, genero: g ?? '' })));
  }
}
