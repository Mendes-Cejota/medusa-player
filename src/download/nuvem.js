// Procura no SoundCloud a mesma música que o YouTube não deixou baixar. Na dúvida, nunca diz que tem certeza:
// é melhor não achar do que trazer a música errada.
import { chave } from '../principal/nomes.js';
import { lerLink } from './link.js';

export const BUSCAR = 10, OPCOES = 4, PREVIA = 31;
// Outra versão da música. Precisa ser a mesma do nome pedido: nem a mais, nem a menos.
const VERSOES = {
  'ao-vivo': /\b(ao vivo|live|en vivo|en directo|in concert|unplugged|acustico mtv|sessions?)\b/,
  remix: /\b(remix(ed|es)?|rmx|rework|bootleg|mash ?up|vip|extended|flip|edit|edited|dj set|set|megamix|medley|mix|mixed|mixtape|versao funk|versao brega|montagem|mtg|beat ?down|hardstyle|phonk|jersey|drill version|dnb|techno|house version)\b/,
  cover: /\b(covers?|tribute|tributo|style of|made famous|originally|reaction|react|reacao|tutorial|type beat|typebeat|ia|ai)\b/,
  velocidade: /\b(sped|sped ?up|speed(ed)?( ?up)?|nightcore|acelerad[ao]s?|slow(ed)?|reverb|desacelerad[ao]|daycore|chopped|screwed|grave|bass ?boosted|pitch(ed)?)\b/,
  karaoke: /\b(karaoke|instrumental|inst|playback|backing track|minus one|sem voz|acapell?a|a cappella|beat|vocals only)\b/,
  '8d': /\b(8d|9d|16d|24d|432 ?hz)\b/, acustico: /\b(acoustic|acustic[oa]|piano|orchestral|stripped|violao|guitar)\b/, demo: /\b(demo|rehearsal|ensaio|outtake|snippet|preview|previa|teaser|unreleased|leak(ed)?|trecho|intro|outro|loop)\b/
};
const versoes = (k) => new Set(Object.entries(VERSOES).filter(([, r]) => r.test(k)).map(([n]) => n));
const iguais = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

const ABRE = '[([{【]', FECHA = '[)\\]}】]';
const FEAT = '(?:feat|ft|featuring|part|participa[cç][aã]o|with|com)', PROD = '(?:prod(?:uced)?(?:\\s+by|\\s+por)?|beat by|produzid[ao] por)';
const entre = (p, g = 'gi') => new RegExp(`\\s*${ABRE}\\s*${p}(?![a-z])[.:]?\\s*([^)\\]}】]*)${FECHA}`, g);
// Solto no fim: "Nome feat. Fulano", "Nome prod kold x outro". "com" e "part" soltos podem fazer parte do nome.
const solto = (p) => new RegExp(`\\s+${p}(?![a-z])[.:]?\\s*([^()[\\]{}|]+?)(?=\\s*(?:$|[([{|]|\\s[-–—]\\s))`, 'gi');
// Não muda a música: "(Official Video)", "[Áudio Oficial]", "(2012 Remaster)", "(Radio Edit)".
const ENFEITE = new RegExp(`\\s*(?:${ABRE}\\s*(?:(?:official|oficial|music|lyrics?|video|v[ií]deo|[aá]udio|clipe?|videoclipe|visuali[sz]er|letra|hd|hq|4k|explicit|clean|original|\\d{4}|digital|remaster(?:ed|izad[oa])?|version|vers[aã]o|album|single|radio edit|free|download|dl)[\\s.,/|+-]*)+${FECHA}|\\s[-–—|]\\s*(?:(?:official|oficial|music|lyrics?|video|v[ií]deo|[aá]udio|clipe?|visuali[sz]er|remaster(?:ed|izad[oa])?|\\d{4}|radio edit|single version|album version)\\s*)+$)`, 'gi');
const semEmoji = (s) => String(s ?? '').replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, ' ').replace(/[“”„"]/g, '"').replace(/\s+/g, ' ').trim();
const junta = (s) => chave(s).replace(/\b(e|and|y|n)\b/g, ' ').replace(/ /g, '');
const nomes = (s) => String(s ?? '').split(/\s*(?:,|，|;|\/|&|\+|\||\be\b|\band\b|\bx\b|\bvs\.?\b|\b(?:feat|ft|part)\b\.?)\s*/i).map((x) => x.trim()).filter(Boolean);
const oficial = (s) => junta(chave(s).replace(/\b(oficial|official|music|musica|vevo|topic|archive)\b/g, ' '));

/** Separa o nome do que só acompanha: convidados, produção e enfeites. */
export function despir(texto) {
  let s = semEmoji(texto).replace(ENFEITE, ' ');
  const feat = [], prod = [], pegar = (l) => (_, q) => { l.push(...nomes(String(q).replace(/@/g, ''))); return ' '; };
  s = s.replace(entre(FEAT), pegar(feat)).replace(entre(PROD), pegar(prod)).replace(solto(PROD), pegar(prod)).replace(solto('(?:feat|ft|featuring)'), pegar(feat));
  return { nome: s.replace(/\s+/g, ' ').replace(/^\s*\d{1,2}\.\s+/, '').trim(), feat, prod };
}
// As leituras possíveis de um título: inteiro, ou "Artista - Nome", "Nome - Artista" e 'Artista "Nome"'.
function leituras(texto, quem) {
  const d = despir(texto), l = [{ nome: d.nome, lado: '' }], eDele = (s) => nomes(s).some((n) => quem.includes(oficial(n)));
  for (const m of d.nome.matchAll(/\s*[-–—|]+\s*|:\s/g)) { const a = d.nome.slice(0, m.index).trim(), b = d.nome.slice(m.index + m[0].length).trim(); if (a && b) { if (eDele(a)) l.push({ nome: b, lado: a }); if (eDele(b)) l.push({ nome: a, lado: b }); } }
  const aspas = /^(.+?)\s*"([^"]+)"\s*$/.exec(d.nome); if (aspas && eDele(aspas[1])) l.push({ nome: aspas[2], lado: aspas[1] });
  return { ...d, l: l.map((x) => ({ ...x, k: junta(x.nome) })).filter((x) => x.k) };
}
export const folga = (s) => (s > 300 ? s * 0.02 : 3);
const cruza = (a, b) => !a.length || !b.length || a.some((x) => b.some((y) => { const p = junta(x), q = junta(y); return p && q && (p.includes(q) || q.includes(p)); }));

// Nome, artista e duração iguais não bastam quando quem publicou é outra pessoa: no teste de verdade, uma cópia assim
// tinha outro som. Certeza, só no perfil do próprio artista. O resto a pessoa ouve e escolhe.
/**
 * @param {{titulo: string, artistas: string[], duracao: number}} x  o pedido
 * @param {object} c  ver resultado()
 */
export function comparar(x, c) {
  const pedidos = x.artistas.flatMap((a) => [a, ...nomes(a)]), quem = [...new Set(pedidos.map(oficial).filter(Boolean))];
  const p = leituras(x.titulo, quem), t = leituras(c.titulo, quem), alvo = new Set(p.l.map((y) => y.k));
  const achou = t.l.find((y) => alvo.has(y.k)), nome = Boolean(achou);
  const perfil = quem.includes(oficial(c.quem)), noCampo = (c.artistas ?? []).flatMap(nomes).some((n) => quem.includes(oficial(n))), noTitulo = t.l.some((y) => y.lado) || t.feat.some((n) => quem.includes(oficial(n)));
  const artista = perfil || noCampo || noTitulo, citado = artista || quem.some((a) => a.length > 2 && junta(c.titulo).includes(a));
  // O nome do perfil também entrega: "fulano sped up", "Karaokê Brasil".
  const limpo = (s) => chave(semEmoji(s).replace(ENFEITE, ' ')), versao = iguais(versoes(limpo(x.titulo)), versoes(limpo(c.titulo))) && (perfil || ![...versoes(chave(c.quem))].some((v) => ['velocidade', 'karaoke', '8d', 'cover'].includes(v) && !versoes(limpo(x.titulo)).has(v)));
  const dif = x.duracao > 0 && c.duracao > 0 ? c.duracao - x.duracao : null, tempo = dif !== null && Math.abs(dif) <= folga(x.duracao);
  const previa = c.previa === true || (c.duracao > 0 && c.duracao <= PREVIA && x.duracao > PREVIA + 15);
  const gente = cruza(p.feat, t.feat) && cruza(p.prod, t.prod);
  const pal = (k) => chave(k).split(' ').filter((w) => w.length > 1), q = pal(p.l.at(-1).nome), tem = new Set(pal(c.titulo)), parecido = nome ? 1 : q.length ? q.filter((w) => tem.has(w)).length / q.length : 0;
  return { nome, artista, versao, tempo, previa, gente, dif, parecido, perfil, certeza: nome && perfil && versao && tempo && gente && !previa, serve: !previa && citado && parecido >= 0.6 && (dif === null || Math.abs(dif) <= Math.max(45, x.duracao * 0.35)),
    nota: (nome ? 40 : parecido * 30) + (perfil ? 20 : artista ? 12 : 0) + (versao ? 15 : 0) + (tempo ? 20 : dif === null ? 0 : -Math.min(20, Math.abs(dif) / 3)) + Math.min(6, Math.log10((c.vistas || 0) + 1)) };
}
/** {certeza: 'certeza'|'duvida'|'previa'|'nao', melhor, opcoes} */
export function escolher(x, resultados) {
  const l = resultados.map((c) => ({ c, ...comparar(x, c) })).sort((a, b) => b.nota - a.nota), certos = l.filter((o) => o.certeza), serve = l.filter((o) => o.serve);
  const so = l.find((o) => o.previa && o.nome && o.artista && o.versao);
  return { certeza: certos.length ? 'certeza' : so && !serve.some((o) => o.nome) ? 'previa' : serve.length ? 'duvida' : so ? 'previa' : 'nao', certos: certos.map((o) => o.c), melhor: (certos[0] ?? so ?? serve[0])?.c ?? null, opcoes: serve.slice(0, OPCOES).map((o) => o.c) };
}
export function resultado(j) {
  const url = String(j.webpage_url ?? '');
  if (!/^\d{1,20}$/.test(String(j.id ?? '')) || !j.title || !/^https:\/\/soundcloud\.com\/[\w-]+\/[\w-]+$/i.test(url)) return null;
  const capa = (j.thumbnails ?? []).find((t) => t.id === 't300x300' || t.id === 't500x500')?.url ?? j.thumbnail ?? '';
  const l = lerLink(url);
  if (l.erro || l.site !== 'soundcloud') return null;
  return { id: String(j.id), videoId: l.id, url: l.url, titulo: String(j.title).slice(0, 200), quem: String(j.uploader ?? '').slice(0, 120), artistas: (j.artists ?? (j.artist ? [j.artist] : [])).map((a) => String(a).slice(0, 200)).slice(0, 8), duracao: Number(j.duration) || 0, vistas: Number(j.view_count) || 0, capa };
}
export const pergunta = (x) => `${x.artistas[0] ?? ''} ${despir(x.titulo).nome}`.replace(/[\u0000-\u001f"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);

/** Uma busca só, no site público, sem conta. fora: as que já não serviram. */
export async function procurar(youtube, x, { sinal, fora = [] } = {}) {
  const r = [];
  await youtube._ytdlp(['--flat-playlist', '--yes-playlist', '--no-warnings', '-j', '--', `scsearch${BUSCAR}:${pergunta(x)}`], { tempo: 60000, sinal, site: 'soundcloud', etapa: 'nuvem', aoLinha: (l) => { if (l[0] !== '{') return; try { const c = resultado(JSON.parse(l)); if (c && !fora.includes(c.videoId)) r.push(c); } catch { /* linha pela metade */ } } });
  return escolher(x, r);
}
