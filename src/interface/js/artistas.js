// Quem é o artista de cada música. Só contas com nomes, sem tela e sem disco: o processo principal usa as mesmas.
const base = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** BITETTI, Bitetti e "bitetti " são o mesmo. Um nome só de símbolos continua valendo. */
export const chaveArtista = (s) => base(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || base(s).trim();

/* ---------- produção: "[Prod.Nome]", "prod by Nome", "beat por Nome", "mix e master: Nome" ---------- */
const PROD = 'prod(?:uzid[oa]s?|ucid[oa]s?|uced|u[çc][ãa]o|ucci[óo]n|uction|ucer|uctor|utora?|s)?', MESA = '(?:mix(?:ed|ad[oa]|agem)?|master(?:ed|ing|izad[oa]|iza[çc][ãa]o)?)';
const PAPEL = `(?:${PROD}|${MESA}|beats?)(?![\\p{L}\\p{N}])`, PAPEIS = `${PAPEL}(?:\\s*(?:&|\\be\\b|\\band\\b|\\by\\b|\\+|,|/)\\s*${PAPEL})*`, LIGA = '\\s*[.:]*\\s*(?:(?:by|por|de)(?![\\p{L}\\p{N}])\\s*[.:]?\\s*)?';
const DENTRO = new RegExp(`\\s*[(\\[{]\\s*(${PAPEIS})(${LIGA})([^()\\[\\]{}]*)[)\\]}]?`, 'giu');
const SOLTO = new RegExp(`(?<![\\p{L}\\p{N}'’])(${PAPEIS})(${LIGA})([^()\\[\\]{}|]*?)(?=\\s*(?:$|[()\\[\\]{}|]|\\s[-–—]\\s|(?<![\\p{L}\\p{N}])(?:feat|ft|part)[.\\s]))`, 'giu');
const COMECO = new RegExp(`^${PAPEIS}${LIGA}`, 'iu'), TALVEZ = /prod|beat|mix|master/i;
// "(Mix Version)", "(Master 2024)" e "Produção Independente" não dizem o nome de ninguém.
const NAO_E_NOME = /^(?:vers|edit|tape|final|original|ao vivo|live|independente|pr[óo]pria|musical|\d)/i;
function valeProducao(papeis, liga, nomes, dentro) {
  if (!/[\p{L}\p{N}]/u.test(nomes)) return false;
  if (/by|por|:/i.test(liga)) return true;
  if (NAO_E_NOME.test(nomes.trim())) return false;
  // "prod" sozinho já basta. As palavras inteiras, e mix ou master, só dentro de parênteses.
  if (/(?<!\p{L})prod(?!\p{L})/iu.test(papeis)) return true;
  return dentro && !/^beats?$/i.test(papeis);
}
const nomesProducao = (s) => s.split(/\s*[,;&+/]\s*|\s+(?:e|and|y|x|×)\s+/iu).map((n) => n.replace(COMECO, '').replace(/^[\s"“”'.:@-]+|[\s"“”',:-]+$/g, '').trim()).filter((n) => /[\p{L}\p{N}]/u.test(n) && n.length < 80);
/** Separa a produção do resto do texto. Vem antes de ler o "feat.". */
export function tirarProducao(s) {
  let texto = String(s ?? '');
  const producao = [];
  if (!TALVEZ.test(texto)) return { texto, producao };
  for (const [re, dentro] of [[DENTRO, true], [SOLTO, false]]) texto = texto.replace(re, (tudo, papeis, liga, nomes) => { if (!valeProducao(papeis, liga, nomes, dentro)) return tudo; producao.push(...nomesProducao(nomes)); return ' '; });
  return { texto: texto.replace(/\s+/g, ' ').trim(), producao: unicos(producao) };
}
/** Tira as sobras que não fazem parte do nome: "- Topic", "VEVO" e o produtor. */
export function limparArtista(s) {
  let n = String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  n = tirarProducao(n).texto.replace(/\s*[-–—]\s*(?:topic|t[óo]pico|tema)$/i, '').replace(/(?<=.)\s*VEVO$/i, '').replace(/^[\s,;&/-]+|[\s,;&/-]+$/g, '');
  return /^(?:topic|vevo)$/i.test(n) ? '' : n;
}
// Nomes com vírgula que são de um artista só.
const INTEIROS = new Set(['earth wind fire', 'crosby stills nash', 'crosby stills nash young', 'emerson lake palmer', 'peter paul mary', 'blood sweat tears', 'dave dee dozy beaky mick tich']);
const CONVITE = /\s*[([]?\s*(?<![\p{L}\p{N}])(?:(?:feat|ft|part(?:icipa[çc][ãa]o)?)\.(?:\s*(?:de|esp\.?|especial)\b)?\s*|(?:feat(?:uring)?|ft|part(?:icipa[çc][ãa]o)\b(?:\s+(?:de|especial)\b)?)\s+)(?=\S)/iu;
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
  const l = tirarProducao(String(s ?? '').replace(/\s+/g, ' ').trim()).texto.split(CONVITE).flatMap((x, i) => porVirgula(i ? fecha(x) : x)).map(limparArtista).filter(Boolean);
  return unicos(l);
}
/** Os convidados que aparecem no título: "Música (feat. B)", "Música (with B)". */
export function convidados(titulo) {
  const s = tirarProducao(titulo).texto, l = [];
  const m = CONVITE.exec(s);
  if (m) l.push(s.slice(m.index + m[0].length).replace(/\s*[)\]].*$/, '').replace(/\s+[-–—]\s+.*$/, ''));
  const w = /[([]\s*with\s+([^)\]]+)[)\]]/i.exec(s);
  if (w) l.push(w[1]);
  return unicos(l.flatMap(porVirgula).map(limparArtista).filter((x) => x && !PEDACO.test(x)));
}
const unicos = (l) => { const v = new Set(); return l.filter((x) => { const k = chaveArtista(x); return k && !v.has(k) && v.add(k); }); };

/* ---------- quem é quem em uma música ---------- */
const eDJ = (n) => /^dj\b/i.test(n), eMC = (n) => /^mc\b/i.test(n);
const menos = (l, ...fora) => { const f = new Set(fora.flat().map(chaveArtista)); return l.filter((n) => !f.has(chaveArtista(n))); };
const vistas = new WeakMap();
// O que a própria música diz. "ditos" são os convidados escritos com "feat.": ninguém os rebaixa.
function analisar(m) {
  const a = vistas.get(m);
  if (a && a.t === m.titulo && a.a === m.artista && a.l === m.artistas && a.p === m.producao && a.u === m.meu && a.c === m.marcados) return a.r;
  const campo = tirarProducao(m.artista), lista = Array.isArray(m.artistas) && m.artistas.length ? m.artistas.map(tirarProducao) : null, titulo = tirarProducao(m.titulo);
  const nomes = unicos(lista ? lista.map((x) => limparArtista(x.texto)).filter(Boolean) : separarArtistas(campo.texto));
  const partes = campo.texto.split(CONVITE), ditos = unicos([...partes.slice(1).flatMap((x) => porVirgula(fecha(x))).map(limparArtista), ...convidados(titulo.texto)].filter(Boolean));
  let producao = unicos([...(m.producao ?? []), ...titulo.producao, ...campo.producao, ...(lista ?? []).flatMap((x) => x.producao)].map(limparArtista).filter(Boolean)), principal, resto;
  // A pessoa marcou um por um: vale a lista dela, sem acrescentar quem só está no título.
  if (m.marcados) {
    const r = { principal: nomes[0] ?? '', convidados: nomes.slice(1), producao: menos(producao, nomes), ditos: [] };
    vistas.set(m, { t: m.titulo, a: m.artista, l: m.artistas, p: m.producao, u: m.meu, c: m.marcados, r });
    return r;
  }
  if (m.meu && nomes.length) { principal = nomes[0]; resto = nomes.slice(1); } else {
    const cantam = menos(nomes, producao);
    // Só há produtor: aí o artista é ele.
    principal = cantam[0] ?? nomes[0] ?? '';
    resto = cantam.slice(1);
    const soltos = menos(resto, ditos);
    // "DJ Fulano, MC Beltrano": o principal é quem canta.
    if (eDJ(principal)) { const canta = soltos.find(eMC) ?? soltos.find((n) => !eDJ(n)); if (canta) { producao = [...producao, principal]; resto = menos(resto, canta); principal = canta; } }
    if (eMC(principal)) { const djs = soltos.filter(eDJ); producao = [...producao, ...djs]; resto = menos(resto, djs); }
  }
  producao = menos(unicos(producao), principal);
  const r = { principal, convidados: menos(unicos([...resto, ...ditos]), principal, m.meu ? [] : producao), producao, ditos };
  if (m.meu) r.producao = menos(r.producao, r.convidados);
  vistas.set(m, { t: m.titulo, a: m.artista, l: m.artistas, p: m.producao, u: m.meu, c: m.marcados, r });
  return r;
}
/** Os artistas de uma música: o principal primeiro, depois os convidados. Produtor não entra. */
export const nomesDaMusica = (m) => { const { principal, convidados: c } = analisar(m); return principal ? [principal, ...c] : c; };
/** Segue as junções: quem foi juntado responde pelo que ficou. */
export function seguir(artistas, k) {
  for (let i = 0; i < 20 && artistas?.[k]?.para && artistas[k].para !== k; i++) k = artistas[k].para;
  return k;
}
// O que as outras músicas ensinam: quem é produtor de cada cantor, e o que a pessoa já respondeu.
function contexto(d) {
  const prod = new Map(), conv = new Map(), produtores = new Set(), k = (n) => seguir(d.artistas, chaveArtista(n)), por = (m, a, b) => { if (!m.has(a)) m.set(a, new Set()); m.get(a).add(b); };
  for (const m of Object.values(d.musicas)) {
    const r = analisar(m);
    if (r.producao.length && r.principal) { const p = k(r.principal); for (const n of r.producao) { por(prod, p, k(n)); produtores.add(k(n)); } }
  }
  for (const r of Object.values(d.regras ?? {})) { const p = seguir(d.artistas, r.cantor); if (r.papel === 'producao') { por(prod, p, r.k); produtores.add(r.k); } else if (r.papel === 'convidado') por(conv, p, r.k); }
  return { prod, conv, produtores, k };
}
/** O principal, os convidados e a produção, já com o que a biblioteca sabe. O que a pessoa escolheu não muda. */
function creditar(m, c) {
  const r = analisar(m);
  if (m.meu || m.marcados || !r.convidados.length) return r;
  let { principal, convidados: resto, producao } = r;
  const soltos = menos(resto, r.ditos), p = c.k(principal), ele = soltos.find((n) => { const q = c.k(n); return q !== p && (c.prod.get(q)?.has(p) || c.conv.get(q)?.has(p)) && !c.prod.get(p)?.has(q); });
  if (ele) { resto = menos(resto, ele); if (c.prod.get(c.k(ele))?.has(p)) producao = [...producao, principal]; else resto = [principal, ...resto]; principal = ele; }
  const dele = c.prod.get(c.k(principal)), saem = dele ? menos(resto, r.ditos).filter((n) => dele.has(c.k(n))) : [];
  return ele || saem.length ? { principal, convidados: menos(resto, saem), producao: unicos([...producao, ...saem]), ditos: r.ditos } : r;
}
/**
 * Todos os artistas da biblioteca. Ganha cartão (por) quem é o principal de alguma música ou foi marcado pela pessoa (marcados).
 * "participa" são as músicas em que o app só achou que ele é convidado.
 * quem.get(id) diz quem é quem em uma música, com a chave e o nome de cada um.
 */
export function indiceArtistas(d) {
  const c = contexto(d), todos = new Map(), quem = new Map(), daMusica = new Map(), ouviu = new Set((d.historico ?? []).map((x) => x.id));
  const pessoa = (nome) => {
    const cru = chaveArtista(nome), k = seguir(d.artistas, cru);
    let a = todos.get(k);
    if (!a) todos.set(k, a = { k, nome: '', musicas: [], participa: [], produz: [], ouvidas: 0, escritas: new Map() });
    if (cru === k) a.escritas.set(nome, (a.escritas.get(nome) ?? 0) + 1); else a.outra ??= nome;
    return a;
  };
  // marcados: true quando a pessoa conferiu todos, ou só as chaves dos que ela acrescentou.
  const nenhum = new Set(), confirmados = (m, conv) => (!m.marcados ? nenhum : new Set(m.marcados === true ? conv.map((a) => a.k) : m.marcados.map((k) => seguir(d.artistas, k))));
  for (const m of Object.values(d.musicas)) {
    const r = creditar(m, c), p = r.principal ? pessoa(r.principal) : null, vistos = new Set(p ? [p.k] : []), outros = (l) => l.map(pessoa).filter((a) => !vistos.has(a.k) && vistos.add(a.k));
    const conv = outros(r.convidados), prod = outros(r.producao);
    const conf = confirmados(m, conv);
    for (const a of [...(p ? [p] : []), ...conv.filter((c) => conf.has(c.k))]) { a.musicas.push(m.id); a.ouvidas += m.ouvidas ?? (ouviu.has(m.id) ? 1 : 0); }
    for (const a of conv) if (!conf.has(a.k)) a.participa.push(m.id);
    for (const a of prod) a.produz.push(m.id);
    quem.set(m.id, { principal: p, convidados: conv, producao: prod });
    daMusica.set(m.id, [...(p ? [p.k] : []), ...conv.map((a) => a.k)]);
  }
  for (const a of todos.values()) {
    const e = d.artistas?.[a.k];
    // O jeito de escrever que mais aparece. No empate, o que não está todo em maiúsculas.
    a.nome = e?.nome || [...a.escritas].sort((x, y) => y[1] - x[1] || (x[0] === x[0].toUpperCase()) - (y[0] === y[0].toUpperCase()))[0]?.[0] || a.outra || a.k;
    a.foto = e?.foto ?? null;
    a.minha = Boolean(e?.minha);
    delete a.escritas; delete a.outra;
  }
  const por = new Map([...todos].filter(([, a]) => a.musicas.length));
  return { por, todos, quem, daMusica, produtores: c.produtores, produzDe: (cantor, k) => Boolean(c.prod.get(cantor)?.has(k)), creditar: (m) => creditar(m, c), confirmados: (m) => confirmados(m, quem.get(m.id)?.convidados ?? []) };
}

/* ---------- a mesma música, o mesmo artista ---------- */
const VERSAO = /ao vivo|\blive\b|en vivo|remix|ac[úu]stic|unplugged|acelerad|sped|speed|slowed|reverb|instrumental|karaok|cover|demo|vers[ãa]o|versi[óo]n|version|\bmix\b|\bedit\b/i;
/** O nome da música sem produção, "feat.", aspas, maiúsculas e acentos. "Ao vivo", remix e parecidos continuam diferentes. */
export function chaveTitulo(t) {
  let s = tirarProducao(t).texto.replace(/[([]\s*with\s+[^)\]]+[)\]]/gi, ' ');
  const m = CONVITE.exec(s);
  if (m) { const depois = s.slice(m.index + m[0].length), abre = /[([]/.test(m[0]), fim = abre ? depois.search(/[)\]]/) + 1 || depois.length : ((n) => (n < 0 ? depois.length : n))(depois.search(/[([]|\s[-–—]\s/)); s = `${s.slice(0, m.index)} ${depois.slice(fim)}`; }
  s = s.replace(/[([]([^)\]]*)[)\]]/g, (x, y) => (/\b(?:official|oficial|clipe|v[íi]deo|lyrics?|letra|[áa]udio|visualizer|hd|4k)\b/i.test(y) && !VERSAO.test(y) ? ' ' : x));
  return chaveArtista(s) || chaveArtista(t);
}
/** Duração quase igual. Sem saber uma delas, não dá para dizer que são diferentes. */
export const duracaoIgual = (a, b, naDuvida = true) => (a > 0 && b > 0 ? Math.abs(a - b) <= Math.max(3, Math.max(a, b) * 0.015) : naDuvida);
const compacto = (n) => chaveArtista(n).replace(/\b(?:oficial|official|canal|channel|music|musica|vevo|topic)\b/g, '').replace(/\s+/g, '').replace(/(.)\1+/gu, '$1').replace(/y/g, 'i');
/** O mesmo nome escrito de outro jeito: "Bitetti Oficial", "Bittetti". */
export const nomesParecidos = (a, b) => { const x = compacto(a), y = compacto(b); return x.length > 2 && x === y; };
export const parDe = (a, b) => [a, b].sort().join('|');
const COMUNS = new Set(['ao vivo', 'live', 'singles', 'single', 'acustico', 'acoustic', 'greatest hits', 'the best of', 'album desconhecido', 'unknown album', 'remixes', 'demo', 'demos', 'ep']);
/** Pares que parecem o mesmo artista. É só uma sugestão: nada muda sem a pessoa confirmar. */
export function mesmosArtistas(d, i = indiceArtistas(d)) {
  const nao = new Set(d.diferentes ?? []), l = new Map(), nomes = new Map(), discos = new Map(), por = (a, b) => { const p = parDe(a.k, b.k); if (a !== b && !nao.has(p) && !l.has(p)) l.set(p, a.musicas.length >= b.musicas.length ? [a.k, b.k] : [b.k, a.k]); };
  for (const a of i.por.values()) { const c = compacto(a.nome); if (c.length < 3) continue; if (nomes.has(c)) por(nomes.get(c), a); else nomes.set(c, a); }
  for (const al of Object.values(d.albuns ?? {})) {
    const n = chaveArtista(al.nome);
    if (!n || COMUNS.has(n)) continue;
    if (!discos.has(n)) discos.set(n, new Set());
    for (const id of al.musicas) { const p = i.quem.get(id)?.principal; if (p) discos.get(n).add(p); }
  }
  // O mesmo álbum nos dois, e um deles quase não tem músicas ou é o produtor do outro. Com vários cantores, é uma coletânea.
  for (const s of discos.values()) {
    if (s.size !== 2) continue;
    const [a, b] = [...s].sort((x, y) => y.musicas.length - x.musicas.length);
    if ((b.musicas.length <= 2 && a.musicas.length >= 3) || i.produzDe(a.k, b.k) || i.produzDe(b.k, a.k)) por(a, b);
  }
  return [...l.values()];
}
/** Músicas que parecem repetidas: mesmo cantor, mesmo nome e duração quase igual. */
export function musicasRepetidas(d, i = indiceArtistas(d)) {
  const nao = new Set(d.diferentes ?? []), g = new Map(), l = [];
  for (const m of Object.values(d.musicas)) { const p = i.quem.get(m.id)?.principal; if (!p || !(m.duracao > 0) || m.ausente) continue; const k = `${p.k}|${chaveTitulo(m.titulo)}`; if (g.has(k)) g.get(k).push(m); else g.set(k, [m]); }
  for (const ms of g.values()) {
    if (ms.length < 2) continue;
    ms.sort((a, b) => a.duracao - b.duracao);
    for (let n = 1; n < ms.length; n++) if (duracaoIgual(ms[n - 1].duracao, ms[n].duracao, false) && !nao.has(parDe(ms[n - 1].id, ms[n].id))) l.push([ms[n - 1].id, ms[n].id]);
  }
  return l;
}
/** Numa lista em que quase todas são do mesmo cantor, as que vieram com outro nome. l: [{i, artista}] com o principal de cada uma. */
export function doConjunto(l) {
  const c = new Map();
  for (const { artista } of l) { const k = chaveArtista(artista); if (k) c.set(k, { n: (c.get(k)?.n ?? 0) + 1, nome: c.get(k)?.nome ?? artista }); }
  const [k, m] = [...c].sort((a, b) => b[1].n - a[1].n)[0] ?? [];
  if (!k || l.length < 4 || m.n < 3 || m.n / l.length < 0.7 || m.n === l.length) return null;
  return { nome: m.nome, i: l.filter((x) => chaveArtista(x.artista) !== k).map((x) => x.i) };
}
/** Um número que não muda para o mesmo nome: escolhe o desenho da capa genérica. */
export function numeroDe(s) { let n = 2166136261; for (const c of chaveArtista(s)) { n ^= c.codePointAt(0); n = Math.imul(n, 16777619) >>> 0; } return n; }
export const letraDe = (nome) => { const m = /[\p{L}\p{N}]/u.exec(String(nome ?? '').normalize('NFC')); return (m ? m[0] : [...String(nome ?? '').trim()][0] ?? '?').toLocaleUpperCase(); };
