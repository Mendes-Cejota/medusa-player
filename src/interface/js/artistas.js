// Quem é o artista de cada música. Só contas com nomes, sem tela e sem disco: o processo principal usa as mesmas.
const base = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** BITETTI, Bitetti e "bitetti " são o mesmo. Um nome só de símbolos continua valendo. */
export const chaveArtista = (s) => base(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || base(s).trim();

const PRODUTOR = /\s*[([]?\s*(?:^|(?<=[\s([]))prod(?:\.|uzid[oa]|uced|ução|uction)?\s*(?:by\b|por\b)?\s*[:.]?\s+[^)\]]*[)\]]?/giu;
/** Tira as sobras que não fazem parte do nome: "- Topic", "VEVO" e o produtor. */
export function limparArtista(s) {
  let n = String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  n = n.replace(PRODUTOR, '').replace(/\s*[-–—]\s*(?:topic|t[óo]pico|tema)$/i, '').replace(/(?<=.)\s*VEVO$/i, '').replace(/^[\s,;&/-]+|[\s,;&/-]+$/g, '');
  return /^(?:topic|vevo)$/i.test(n) ? '' : n;
}
// Nomes com vírgula que são de um artista só.
const INTEIROS = new Set(['earth wind fire', 'crosby stills nash', 'crosby stills nash young', 'emerson lake palmer', 'peter paul mary', 'blood sweat tears', 'dave dee dozy beaky mick tich']);
const CONVITE = /\s*[([]?\s*(?<![\p{L}\p{N}])(?:feat(?:uring)?\.?|ft\.?|part(?:icipa[çc][ãa]o)?\.(?:\s*(?:de|esp\.?|especial)\b)?|part(?:icipa[çc][ãa]o)\b(?:\s+(?:de|especial)\b)?)\s+/iu;
const PEDACO = /^(?:\d+|[ivx]+|one|two|three|um|dois|tr[êe]s|uno|dos|tres)$/i;
const fecha = (s) => s.replace(/[)\]]\s*$/, '').trim();
function porVirgula(s) {
  if (INTEIROS.has(chaveArtista(s).replace(/ and /g, ' '))) return [s];
  // "Tyler, The Creator" e "Fulano, Jr." são um nome só.
  const l = s.split(/(?<!\btyler)\s*[,;](?!\s*[js]r\b)\s*|(?<=\btyler)\s*[,;](?!\s*the creator\b)\s*|\s+[×x]\s+|\s+\/\s+/iu).filter(Boolean);
  // "A, B & C" é uma lista. "Jorge & Mateus", sozinho, é uma dupla.
  const u = l.length > 1 && l.length < 9 ? l.at(-1).split(/\s+(?:&|and)\s+/i) : [];
  return u.length === 2 ? [...l.slice(0, -1), ...u] : l;
}
/** "A, B feat. C" → ["A", "B", "C"]. O primeiro é o principal. */
export function separarArtistas(s) {
  const l = String(s ?? '').replace(/\s+/g, ' ').trim().split(CONVITE).flatMap((x, i) => porVirgula(i ? fecha(x) : x)).map(limparArtista).filter(Boolean);
  return unicos(l);
}
/** Os convidados que aparecem no título: "Música (feat. B)", "Música (with B)". */
export function convidados(titulo) {
  const s = String(titulo ?? ''), l = [];
  const m = CONVITE.exec(s);
  if (m) l.push(s.slice(m.index + m[0].length).replace(/\s*[)\]].*$/, '').replace(/\s+[-–—]\s+.*$/, ''));
  const w = /[([]\s*with\s+([^)\]]+)[)\]]/i.exec(s);
  if (w) l.push(w[1]);
  return unicos(l.flatMap(porVirgula).map(limparArtista).filter((x) => x && !PEDACO.test(x)));
}
const unicos = (l) => { const v = new Set(); return l.filter((x) => { const k = chaveArtista(x); return k && !v.has(k) && v.add(k); }); };

/** Os artistas de uma música: o principal primeiro, depois os convidados. */
export function nomesDaMusica(m) {
  const l = Array.isArray(m.artistas) && m.artistas.length ? m.artistas.map(limparArtista).filter(Boolean) : separarArtistas(m.artista);
  return unicos([...l, ...convidados(m.titulo)]);
}
/** Segue as junções: quem foi juntado responde pelo que ficou. */
export function seguir(artistas, k) {
  for (let i = 0; i < 20 && artistas?.[k]?.para && artistas[k].para !== k; i++) k = artistas[k].para;
  return k;
}
/** Todos os artistas da biblioteca, com as músicas de cada um. */
export function indiceArtistas(d) {
  const por = new Map(), daMusica = new Map();
  const ouviu = new Set((d.historico ?? []).map((x) => x.id));
  for (const m of Object.values(d.musicas)) {
    const ks = [];
    for (const nome of nomesDaMusica(m)) {
      const k = seguir(d.artistas, chaveArtista(nome));
      if (ks.includes(k)) continue;
      ks.push(k);
      let a = por.get(k);
      if (!a) por.set(k, a = { k, nome: '', musicas: [], ouvidas: 0, escritas: new Map() });
      a.musicas.push(m.id);
      a.ouvidas += m.ouvidas ?? (ouviu.has(m.id) ? 1 : 0);
      if (chaveArtista(nome) === k) a.escritas.set(nome, (a.escritas.get(nome) ?? 0) + 1);
      else if (!a.escritas.size) a.outra ??= nome;
    }
    daMusica.set(m.id, ks);
  }
  for (const a of por.values()) {
    const e = d.artistas?.[a.k];
    // O jeito de escrever que mais aparece. No empate, o que não está todo em maiúsculas.
    a.nome = e?.nome || [...a.escritas].sort((x, y) => y[1] - x[1] || (x[0] === x[0].toUpperCase()) - (y[0] === y[0].toUpperCase()))[0]?.[0] || a.outra || a.k;
    a.foto = e?.foto ?? null;
    a.minha = Boolean(e?.minha);
    delete a.escritas; delete a.outra;
  }
  return { por, daMusica };
}
/** Um número que não muda para o mesmo nome: escolhe o desenho da capa genérica. */
export function numeroDe(s) { let n = 2166136261; for (const c of chaveArtista(s)) { n ^= c.codePointAt(0); n = Math.imul(n, 16777619) >>> 0; } return n; }
export const letraDe = (nome) => { const m = /[\p{L}\p{N}]/u.exec(String(nome ?? '').normalize('NFC')); return (m ? m[0] : [...String(nome ?? '').trim()][0] ?? '?').toLocaleUpperCase(); };
