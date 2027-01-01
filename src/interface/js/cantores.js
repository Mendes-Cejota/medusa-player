// Vários cantores na mesma música: quem marcar sozinho, quem só mostrar. Só contas com nomes, para músicas novas: nada do que já existe muda.
import { chaveArtista, limparArtista, separarArtistas, convidados, tirarProducao } from './artistas.js';

export const MAXIMO = 10;
// Duplas com nome próprio: são um artista só, mesmo no meio de uma lista.
const DUPLAS = new Set(('jorge mateus|henrique juliano|ze neto cristiano|chitaozinho xororo|bruno marrone|maiara maraisa|simone simaria|matheus kauan|victor leo|vitor leo|fernando sorocaba|cesar menotti fabiano|joao bosco vinicius|zeze di camargo luciano|edson hudson|'
  + 'marcos belutti|munhoz mariano|israel rodolffo|hugo guilherme|clayton romario|diego victor hugo|george henrique rodrigo|guilherme benuto|joao neto frederico|milionario jose rico|tonico tinoco|leandro leonardo|rionegro solimoes|gian giovani|rick renner|joao paulo daniel|'
  + 'christian ralf|matogrosso mathias|fred gustavo|bruno barretto|conrado aleksandro|day lara|julia rafaela|claudinho buchecha|sandy junior|kleiton kledir|sa guarabyra|antonio carlos jocafi|palavra cantada|simon garfunkel|hall oates|sonny cher|ike tina turner|'
  + 'florence the machine|mumford sons|iron wine|angus julia stone|macklemore ryan lewis|chase status|above beyond|dimitri vegas like mike|sam dave|tegan sara|wisin yandel|zion lennox|chino nacho|jesse joy|alexis fido|plan b|rkm ken y|magneto valentino').split('|'));
const LIGA = /\s+(?:&|\+|e|y|[Aa]nd|[Cc]om|[Cc]on|[Ww]ith|x|×)\s+|\s*[,;]\s*|\s+\/\s+/u, LIGA_MAIUSCULA = new RegExp(LIGA.source, 'iu'), MC = /^(?:mc|dj|menor|mano)\s+\S/i;
const semLiga = (n) => chaveArtista(n).replace(/ (?:e|y|and) /g, ' ');
const unicos = (l) => [...new Map(l.map((n) => limparArtista(n)).filter(Boolean).map((n) => [chaveArtista(n), n])).values()];

/** Um nome que pode ser de vários. existe: a biblioteca conhece esse nome? lista: ele veio no fim de "A, B e C". */
function abrir(nome, existe, lista) {
  // "MC Seis E e MC Seis F": a letra maiúscula é do nome, a não ser quando tudo está em maiúsculas.
  const partes = nome.split(nome === nome.toUpperCase() ? LIGA_MAIUSCULA : LIGA).map((n) => n.trim()).filter(Boolean);
  if (partes.length < 2 || DUPLAS.has(semLiga(nome)) || existe(nome)) return { certos: [nome], talvez: [] };
  if (lista || partes.every((n) => MC.test(n)) || partes.every(existe)) return { certos: partes, talvez: [] };
  // "MC A e Fulano": o MC é certo, o outro a pessoa confere.
  const certos = partes.filter((n) => MC.test(n) || existe(n));
  if (certos.length) return { certos, talvez: partes.filter((n) => !certos.includes(n)) };
  return { certos: [nome], talvez: partes };
}
// "Música com MC B" e "Música (com Fulano)". "Café com leite" e "com letra" não dizem o nome de ninguém.
function comQuem(titulo) {
  const s = tirarProducao(titulo).texto, l = [], m = /\s(?:com|con|with)\s+((?:mc|dj)\s[^()[\]|]+)$/iu.exec(s), p = /[([]\s*(?:com|con)\s+([^)\]]+)[)\]]/iu.exec(s);
  if (m) l.push([m[1], true]);
  if (p && !/letra|legenda|lyrics|[áa]udio|v[íi]deo|banda|orquestra|coral|clipe/i.test(p[1])) l.push([p[1], false]);
  return l;
}
/**
 * @param {{titulo?: string, artistas?: string[], artista?: string, producao?: string[], confira?: boolean}} x
 * @param {(nome: string) => boolean} existe
 * @returns {{certos: string[], talvez: string[]}} certos vêm marcados; talvez aparecem sem marcar. Quem produziu nunca vem marcado.
 */
export function cantoresDe({ titulo = '', artistas, artista = '', producao = [], confira = false, lados = false }, existe = () => false) {
  const nomes = artistas?.length ? artistas : separarArtistas(artista), certos = [], talvez = [];
  const por = (n, lista) => { const r = abrir(n, existe, lista); certos.push(...r.certos); talvez.push(...r.talvez); };
  nomes.forEach((n, i) => por(n, nomes.length > 1 && i === nomes.length - 1));
  for (const n of convidados(titulo)) por(n, false);
  for (const [n, certo] of comQuem(titulo)) for (const y of separarArtistas(n)) { if (certo) por(y, false); else if (MC.test(y) || existe(y)) certos.push(y); else talvez.push(y); }
  const prod = new Set(producao.map(chaveArtista)), c = unicos(certos).filter((n) => !prod.has(chaveArtista(n))), ja = new Set(c.map(chaveArtista));
  const t = unicos([...talvez, ...producao]).filter((n) => !ja.has(chaveArtista(n)));
  // O app não tem certeza de quem canta. Uma lista de nomes antes do traço, "MC" e quem já está na biblioteca valem; o resto a pessoa confere.
  const sim = confira && !(lados && c.length > 1) ? c.filter((n) => MC.test(n) || existe(n)) : c;
  return confira ? { certos: sim.slice(0, MAXIMO), talvez: unicos([...c.filter((n) => !sim.includes(n)), ...sim.slice(MAXIMO), ...t]).slice(0, 20) } : { certos: c.slice(0, MAXIMO), talvez: [...c.slice(MAXIMO), ...t].slice(0, 20) };
}
/** O que a pessoa digitou de uma vez: "MC A, MC B, MC C" são três. Um nome só, ou uma dupla, é um. */
export function nomesDigitados(s, existe = () => false) {
  const texto = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (!texto) return [];
  if (existe(texto)) return [texto];
  const l = separarArtistas(texto);
  return unicos(l.flatMap((n, i) => abrir(n, existe, l.length > 1 && i === l.length - 1).certos));
}
