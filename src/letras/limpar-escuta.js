// Limpa o que o programa de escuta escreveu: frases inventadas, laços e trechos sem confiança. Texto puro.
import { idiomaDe, IDIOMAS_LETRA } from '../interface/js/letra-base.js';
import { chaveNome } from './nomes-letra.js';

// Frases que o modelo costuma inventar quando não há voz. Vieram das legendas com que ele foi treinado.
const INVENTADAS = [
  /^(?:legendas?|subt[ií]tulos?|subtitles?|captions?|transcri[cç][aã]o|transcripci[oó]n|tradu[cç][aã]o|traducci[oó]n|translation|revis[aã]o|sincroni[sz]a[cç][aã]o)\s*(?:\S+\s+){0,4}?(?:por|by|pela|pelo|realizados?|:)(?:\s|$)/iu, /amara\s*\.?\s*org/iu, /^a cidade no brasil$/iu,
  /^(?:muito )?(?:obrigad[oa]|gracias|thank(?:s| you))(?: (?:a todos |por |for )?(?:assistir|assistirem|ver(?: el v[ií]deo)?|watching|listening|ouvir)\S*.*)$/iu, /^(?:n[aã]o (?:se )?esque[cç]a|don'?t forget|no olvides).*(?:inscrev|subscribe|suscrib)/iu, /^(?:inscreva-?se|subscribe|suscr[ií]be)\b/iu,
  /^(?:www\.|https?:)/iu, /\b(?:sous-titr|untertitel|ondertitel|napisy)\w*/iu, /^(?:c|©)\s*(?:19|20)\d\d\b/iu, /^(?:m[uú]sica (?:de fundo|instrumental|animada)|(?:background|upbeat) music|música|music|instrumental|aplausos|applause|silêncio|silence|the end|fim|fin|tchau|bye(?:[ -]bye)?|e a[ií]|you|\.+)[.!]?$/iu, /^(?:o que é isso|what is this)\??$/iu
];
const limpar = (s) => String(s ?? '').replace(/\ufffd/g, '').replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ').replace(/[♪♫♬♩]/g, ' ').replace(/^\s*[-–—>]+\s*/, '').replace(/\s+/g, ' ').trim();
export const inventada = (s) => INVENTADAS.some((r) => r.test(s.replace(/[.!…]+$/, '').trim()));

// GRITANDO vira frase comum, e toda frase começa com maiúscula.
export function arrumarCaixa(s) {
  const letras = s.match(/\p{L}/gu) ?? [], altas = letras.filter((x) => x !== x.toLowerCase()).length;
  if (letras.length > 5 && altas / letras.length > 0.8) s = s.toLowerCase().replace(/(?<![\p{L}'])i(?![\p{L}])/gu, 'I');
  return s.replace(/^([^\p{L}]*)(\p{L})/u, (_, a, b) => a + b.toUpperCase());
}

// Frase comprida demais para a tela: corta na pontuação ou, sem ela, no espaço mais perto do meio.
export function repartir(texto, max = 64) {
  const f = /^(.{12,}?[.!?])\s+(\p{Lu}.{11,})$/u.exec(texto);
  if (f) return [...repartir(f[1], max), ...repartir(f[2], max)];
  if (texto.length <= max) return [texto];
  const alvo = texto.length / 2, cortes = [];
  for (const m of texto.matchAll(/[,.;!?]\s+|\s+(?=\p{Lu}\p{Ll})|\s+/gu)) { const i = m.index + m[0].length, forte = /[,.;!?]/.test(m[0]) ? 0 : /^\p{Lu}/u.test(texto[i] ?? '') ? 6 : 16; if (i > 12 && texto.length - i > 12) cortes.push({ i, custo: Math.abs(i - alvo) + forte }); }
  if (!cortes.length) return [texto];
  const { i } = cortes.sort((a, b) => a.custo - b.custo)[0];
  return [...repartir(texto.slice(0, i).trim(), max), ...repartir(texto.slice(i).trim(), max)];
}

const NORMAL = 9; // letras por segundo de um canto comum
/**
 * @param {{ini:number, fim:number, texto:string, p:number}[]} trechos
 * @param {{voz?: [number, number][], duracao?: number, dica?: string}} op  voz: onde o detector ouviu alguém
 */
export function limparEscuta(trechos, { voz = [], duracao = 0, dica = '' } = {}) {
  const comVoz = voz.reduce((n, [a, b]) => n + b - a, 0), confiaNaVoz = duracao > 0 && comVoz / duracao > 0.2;
  const ouviu = (a, b) => voz.some(([x, y]) => y > a - 1 && x < b + 1);
  let l = [];
  for (const x of trechos) {
    const texto = limpar(x.texto), dura = Math.max(0.01, x.fim - x.ini), n = (texto.match(/[\p{L}\p{N}]/gu) ?? []).length;
    if (!n || inventada(texto)) continue;
    if (x.p < 0.45) continue;
    // Poucas letras ocupando quase meio minuto: é o modelo preenchendo silêncio.
    if (dura >= 15 && n / dura < 1.2) continue;
    if (n / dura > 45 && n > 25) continue;
    if (confiaNaVoz && !ouviu(x.ini, x.fim) && x.p < 0.8) continue;
    if (dica && chaveNome(texto) === chaveNome(dica)) continue;
    // Começou a contar antes da voz: o começo certo é perto do fim da frase.
    const justo = Math.max(3, n / NORMAL + 1.5), ini = dura > 10 && dura > justo * 2 ? x.fim - justo : x.ini;
    l.push({ ini, fim: x.fim, texto: arrumarCaixa(texto), p: x.p });
  }
  // Laço: a mesma frase muitas vezes seguidas. Refrão repete; quarenta vezes, não.
  const r = [];
  for (const x of l) {
    const k = chaveNome(x.texto);
    let n = 0;
    for (let i = r.length - 1; i >= 0 && r[i].k === k; i--) n++;
    if (n >= 8 || (n >= 4 && x.p < 0.6)) continue;
    r.push({ ...x, k });
  }
  // Dentro da própria frase também: "na na na" fica, com limite.
  l = r.flatMap((x) => {
    const texto = x.texto.replace(/(\S+(?:\s+\S+){0,3}?)(?:[,\s]+\1){7,}/giu, (m, a) => Array(8).fill(a).join(' '));
    const partes = repartir(texto), total = partes.reduce((n, y) => n + y.length, 0);
    let t = x.ini;
    return partes.map((y) => { const z = { t: Math.round(t * 100) / 100, texto: arrumarCaixa(y.replace(/(?<!\.)[.,;]$/, '')), p: x.p }; t += (x.fim - x.ini) * (y.length / total); return z; });
  });
  return l;
}
// Sobrou letra, ou a música é instrumental?
// Abaixo disto, mais da metade das linhas saiu errada (medido em 10 músicas com letra conhecida). A tela pede para conferir.
export const POUCA_CERTEZA = 0.8;
export function montarLetra(l, { idioma, duracao = 0 } = {}) {
  const palavras = l.flatMap((x) => chaveNome(x.texto).split(' ')).filter(Boolean), diferentes = new Set(palavras);
  if (l.length < 2 || palavras.length < 8 || diferentes.size < 4) return { linhas: [], tempos: null, instrumental: true, idioma: null, duracao, origem: 'escrita' };
  const linhas = [], tempos = [], conferir = [];
  // Uma pausa grande vira uma linha em branco, como em uma letra comum.
  l.forEach((x, i) => { if (i && x.t - l[i - 1].t > 16) { linhas.push(''); tempos.push(null); } if (x.p < POUCA_CERTEZA) conferir.push(linhas.length); linhas.push(x.texto); tempos.push(x.t); });
  return { linhas, tempos, ...(conferir.length ? { conferir } : {}), instrumental: false, idioma: idiomaDe(linhas) ?? (IDIOMAS_LETRA.includes(idioma) ? idioma : null), duracao, origem: 'escrita' };
}
