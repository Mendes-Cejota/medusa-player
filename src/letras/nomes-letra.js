// Nomes para procurar a letra e notas de semelhança. Texto puro, sem rede e sem disco.
import { termoDeVersao } from '../interface/js/letra-base.js';

const borda = (s) => `(?<![\\p{L}\\p{N}])(?:${s})(?![\\p{L}\\p{N}])`;
// Estas palavras mudam a letra ou o tempo: ficam no nome.
const FICA = String.raw`remix(?:ed)?|rmx|mash[\s-]*up|bootleg|ao\s+vivo|live|en\s+vivo|en\s+directo|unplugged|ac[uú]stic[ao]|acoustic|vers[aã]o|versi[oó]n|version|cover|medley|slowed|sped\s*up|nightcore`;
const VIDEO = String.raw`v[ií]deo\s*clipe|videoclipe?|v[ií]deo|clipe|clip|audio|[aá]udio`;
const SAI = [
  String.raw`(?:official|oficial)\s*(?:(?:music|lyrics?|hd|4k)\s*)*(?:${VIDEO}|visuali[sz]er)`, String.raw`(?:music|lyrics?|letra)\s*(?:${VIDEO})`, String.raw`(?:${VIDEO})\s*(?:oficial|official|lyrics?|letra|com\s+letra|legendado)`,
  String.raw`videoclipe?|v[ií]deo\s*clipe|visuali[sz]er|lyrics?|(?:com|with|con)\s+(?:letra|lyrics?)|legendad[ao]|subtitulad[ao]|tradu[cç][aã]o|traducido`, String.raw`(?:full\s*)?(?:hd|hq|uhd|4k|8k|1080p|720p)|m\/v`, String.raw`(?:digital(?:ly)?\s*)?remaster(?:ed|izad[ao])?(?:\s*(?:em|in|version|vers[aã]o)?\s*(?:19|20)\d\d)?`, String.raw`(?:19|20)\d\d\s*(?:digital\s*)?remaster(?:ed|izad[ao])?`
];
const RE = { oficial: new RegExp(borda('canal\\s+oficial|official|oficial'), 'giu'), fica: new RegExp(borda(FICA), 'iu'), sai: new RegExp(borda(SAI.join('|')), 'giu'), feat: /[\s,(]+(?:feat|ft|part|participa[cç][aã]o)\b\.?\s.+$/iu, prod: /[\s,|]+prod(?:uced)?\b\.?\s*(?:by|por|de)?\s*.*$/iu };
const aparar = (s) => s.replace(/\s+/g, ' ').replace(/^[\s\-–—|~+,.:]+|[\s\-–—|~+,:]+$/g, '').trim();
export const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
export const chaveNome = (s) => semAcento(s).toLowerCase().replace(/&/g, ' e ').replace(/['’`´]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Tira os enfeites. Parênteses somem, a não ser que digam qual é a versão.
export function limparTitulo(nome) {
  const original = String(nome ?? '').normalize('NFC').replace(/[“”"«»]/g, ' ').trim();
  const enxuto = (s) => aparar(s.replace(RE.sai, ' ').replace(RE.prod, ' ').replace(RE.feat, ' '));
  let s = original.replace(/[([{【]([^)\]}】]*)[)\]}】]/g, (_, d) => (RE.fica.test(d) ? ` (${enxuto(d)}) ` : ' '));
  s = enxuto(s).replace(/\s*[|•]\s*.*$/u, (r) => (RE.fica.test(r) ? r : '')).replace(/[#@][\p{L}\p{N}_]+/gu, ' ');
  // Título que é só parênteses, ou só enfeites: melhor o nome como veio, sem os sinais.
  return aparar(s.replace(/\(\s*\)/g, ' ')) || aparar(original.replace(/[()[\]{}【】]/g, ' ')) || original;
}
export const limparArtista = (a) => aparar(String(a ?? '').normalize('NFC').replace(/\s*-\s*topic$/i, '').replace(/vevo$/i, '').replace(RE.feat, ' ').replace(RE.oficial, ' '));
export const primeiroArtista = (a) => aparar(limparArtista(a).split(/\s*(?:,|;|&|\/|\s+x\s+|\s+e\s+|\s+y\s+|\s+and\s+|\s+com\s+|\s+with\s+)\s*/iu)[0] ?? '');
// A parte que nomeia a música sem o rótulo da versão: "Canção (Ao Vivo)" também aparece como "Canção".
export const semVersao = (t) => aparar(String(t).replace(/\([^)]*\)/g, ' ').replace(/\s+[-–—]\s+[^-–—]*$/u, (r) => (RE.fica.test(r) ? '' : r))) || t;

// As combinações de título e artista, da mais provável para a menos.
export function candidatos({ titulo, artista }) {
  const l = [], vistos = new Set();
  const por = (t, a, certeza) => { t = aparar(t ?? ''); a = aparar(a ?? ''); const k = `${chaveNome(t)}|${chaveNome(a)}`; if (!chaveNome(t) || vistos.has(k)) return; vistos.add(k); l.push({ titulo: t, artista: a, certeza }); };
  const limpo = limparTitulo(titulo), a = limparArtista(artista), a1 = primeiroArtista(artista);
  const m = /^(.+?)\s+[-–—]\s+(.+)$/u.exec(limpo), partes = m && !RE.fica.test(m[2].replace(/\(.*$/, '')) ? [aparar(m[1]), aparar(m[2])] : null;
  if (partes) {
    const [x, y] = partes, ka = chaveNome(a);
    // Se um dos lados é o artista que já conhecemos, o outro é a música.
    if (ka && parecido(x, a) >= 0.8) por(y, x, 3);
    if (ka && parecido(y, a) >= 0.8) por(x, y, 3);
    por(y, x, 2); por(x, y, 2);
    if (ka) { por(y, a, 1); por(x, a, 1); }
    por(limpo, a, 1);
  } else {
    por(limpo, a, 3);
    if (a1 !== a) por(limpo, a1, 3);
    if (semVersao(limpo) !== limpo) por(semVersao(limpo), a1, 2);
  }
  // Título com parênteses que fazem parte do nome.
  const inteiro = aparar(String(titulo ?? '').replace(/[()[\]{}]/g, ' ').replace(RE.sai, ' '));
  if (!partes && /[([]/.test(String(titulo)) && inteiro !== limpo) por(inteiro, a1, 2);
  return l;
}

const pares = (s) => { const m = new Map(), x = ` ${s} `; for (let i = 0; i < x.length - 1; i++) { const p = x.slice(i, i + 2); m.set(p, (m.get(p) ?? 0) + 1); } return m; };
// De 0 a 1. Ignora acento, maiúscula e pontuação.
export function parecido(a, b) {
  const x = chaveNome(a), y = chaveNome(b);
  if (!x || !y) return 0;
  if (x === y || x.replace(/ /g, '') === y.replace(/ /g, '')) return 1;
  const p = pares(x), q = pares(y);
  let i = 0, n = 0;
  for (const [k, v] of p) { i += Math.min(v, q.get(k) ?? 0); n += v; }
  for (const v of q.values()) n += v;
  return (2 * i) / n;
}
export function artistaBate(a, b) {
  if (!chaveNome(a) || !chaveNome(b)) return 0;
  const separar = (s) => [s, ...String(s).split(/\s*(?:,|;|&|\/|\bfeat\b\.?|\bft\b\.?|\bpart\b\.?|\s+x\s+|\s+e\s+|\s+y\s+|\s+and\s+)\s*/iu)].filter((z) => chaveNome(z));
  let m = 0;
  for (const p of separar(a)) for (const q of separar(b)) m = Math.max(m, parecido(p, q));
  return m;
}

// Nota de uma resposta para um nome procurado.
export function nota(r, alvo, duracao) {
  const versaoR = termoDeVersao(r.titulo), versaoA = termoDeVersao(alvo.titulo);
  const t = Math.max(parecido(limparTitulo(r.titulo), alvo.titulo), 0.97 * parecido(semVersao(limparTitulo(r.titulo)), semVersao(alvo.titulo)));
  const a = alvo.artista ? artistaBate(r.artista, alvo.artista) : null;
  const dif = duracao && r.duracao ? Math.abs(r.duracao - duracao) : null;
  const d = dif === null ? 0.4 : dif <= 2 ? 1 : dif <= 5 ? 0.8 : dif <= 15 ? 0.5 : dif <= 45 ? 0.25 : 0;
  return { titulo: t, artista: a, dif, outraVersao: versaoR !== versaoA, palavras: chaveNome(alvo.titulo).split(' ').length, total: (a === null ? t * 0.7 : t * 0.45 + a * 0.35) + d * 0.2 - (versaoR && versaoR !== versaoA ? 0.08 : 0) + (r.tempos ? 0.02 : 0) };
}
// Letra errada é pior que nenhuma: sem artista igual, só com o tempo da música batendo também.
export const confiavel = (n) => n.titulo >= 0.86 && (n.artista === null ? n.titulo >= 0.97 && !n.outraVersao && n.palavras > 1 && n.dif !== null && n.dif <= 2 : n.artista >= 0.8 || (n.artista >= 0.6 && n.titulo >= 0.97 && n.dif !== null && n.dif <= 2));

const palavras = (l) => new Set(chaveNome(l.linhas.join(' ')).split(' ').filter((x) => x.length > 2));
export function mesmaLetra(a, b) {
  if (a.instrumental || b.instrumental) return a.instrumental === b.instrumental;
  const x = palavras(a), y = palavras(b);
  if (!x.size || !y.size) return false;
  let i = 0;
  for (const p of x) if (y.has(p)) i++;
  return i / Math.min(x.size, y.size) >= 0.7;
}
// Escolhe entre as respostas, ou devolve a lista para a pessoa decidir.
export function escolher(respostas, alvos, duracao) {
  const l = [];
  for (const r of respostas) {
    let melhor = null;
    for (const a of alvos) { const n = nota(r, a, duracao); if (a.certeza < 2 && n.artista !== null) n.total -= 0.03; if (!melhor || n.total > melhor.total) melhor = n; }
    if (melhor) l.push({ r, n: melhor });
  }
  l.sort((x, y) => y.n.total - x.n.total);
  const boas = l.filter((x) => confiavel(x.n));
  const opcoes = l.filter((x) => x.n.titulo >= 0.55 && (x.n.artista === null || x.n.artista >= 0.35 || x.n.titulo >= 0.9)).map((x) => x.r);
  if (!boas.length) return { achada: null, opcoes: opcoes.slice(0, 12) };
  const [p] = boas, rivais = boas.filter((x) => x !== p && p.n.total - x.n.total < 0.12);
  const semArtista = alvos.filter((a) => a.certeza > 1).every((a) => !a.artista);
  // Uma cópia sem letra não é dúvida; duas letras diferentes para o mesmo nome, sim.
  const cantadas = [p, ...rivais].filter((x) => !x.r.instrumental), dona = cantadas[0] ?? p;
  if (cantadas.length !== rivais.length + 1 && cantadas.length && p.r.instrumental && p.n.dif !== null && p.n.dif <= 2 && cantadas[0].n.dif > 5) return { achada: null, opcoes: opcoes.slice(0, 12) };
  if (cantadas.some((x) => !mesmaLetra(x.r, dona.r))) return { achada: null, opcoes: opcoes.slice(0, 12) };
  if (semArtista && new Set(boas.map((x) => chaveNome(primeiroArtista(x.r.artista)))).size > 1) return { achada: null, opcoes: opcoes.slice(0, 12) };
  // Mesma letra em várias cópias: primeiro a que tem tempo, e entre elas a duração mais perto.
  const iguais = boas.filter((x) => dona.n.total - x.n.total < 0.2 && (x.r.instrumental === dona.r.instrumental) && (x === dona || mesmaLetra(x.r, dona.r)));
  const peso = (x) => (x.r.tempos ? 0 : 1000) + (x.n.dif ?? 30);
  return { achada: iguais.sort((x, y) => peso(x) - peso(y))[0].r, opcoes: [] };
}
