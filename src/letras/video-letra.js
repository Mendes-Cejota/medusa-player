// Letra a partir do vídeo do YouTube: legenda feita por uma pessoa, ou o trecho de letra na descrição.
import { emLinhas, idiomaDe, IDIOMAS_LETRA } from '../interface/js/letra-base.js';
import { chaveNome } from './nomes-letra.js';

const base = (k) => String(k).toLowerCase().split(/[-_]/)[0];
// Legenda de verdade: 'subtitles'. As automáticas ficam em 'automatic_captions' e não servem.
export function escolherLegendas(info, quer = 'pt') {
  const l = Object.keys(info?.subtitles ?? {}).filter((k) => k !== 'live_chat' && !/-orig$/i.test(k) && Array.isArray(info.subtitles[k]) && info.subtitles[k].some((f) => /json3|vtt|srv\d/.test(f.ext ?? '')));
  if (!l.length) return null;
  const achar = (i) => l.find((k) => k.toLowerCase() === i) ?? l.find((k) => base(k) === i);
  const falado = info.language ? achar(base(info.language)) : null;
  // Sem o idioma do vídeo: o do título e da descrição; depois, o que não é o da pessoa.
  const doTexto = idiomaDe([info.title ?? '', ...String(info.description ?? '').split('\n').slice(0, 12)]);
  const original = falado ?? (l.length === 1 ? l[0] : (doTexto && achar(doTexto)) || l.find((k) => base(k) !== quer) || l[0]);
  const outra = base(original) === quer ? null : achar(quer) ?? null;
  return { original, traducao: outra };
}

const SONS = String.raw`m[uú]sicas?|music|m[uú]sica\s+\S+|aplausos?|applause|risos?|laughter|risas|instrumental|inaudible|inaud[ií]vel|sil[eê]ncio|silence|cheering|gritos|assobios?|whistl\w+|solo(?:\s+\S+){0,3}|refr[aã]o|chorus|verse(?:\s*\d+)?|verso(?:\s*\d+)?|ponte|bridge|intro|outro|estribillo|coro`;
const SOM = new RegExp(`[[(]\\s*(?:${SONS})\\s*[\\])]`, 'giu');
export const limparFala = (s) => String(s ?? '').replace(/<[^>]*>/g, '').replace(/\{\\[^}]*\}/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&(?:#39|apos);/g, "'").replace(/&quot;/g, '"')
  .replace(/\[[^\]]*\]/g, ' ').replace(SOM, ' ').replace(/[♪♫♬♩🎵🎶]/gu, ' ').replace(/\\[Nn]/g, ' ').replace(/^\s*(?:>>+|[-–—])\s*/, '').replace(/\s+/g, ' ').trim();

// Lê json3 ou vtt e devolve [{t, fim, linhas}].
export function lerLegenda(texto) {
  const s = String(texto ?? '').replace(/^\ufeff/, ''), l = [];
  if (/^\s*\{/.test(s)) {
    let j; try { j = JSON.parse(s); } catch { return []; }
    for (const e of j.events ?? []) if (e.segs && Number.isFinite(e.tStartMs)) l.push({ t: e.tStartMs / 1000, fim: (e.tStartMs + (e.dDurationMs ?? 2000)) / 1000, linhas: e.segs.map((x) => x.utf8 ?? '').join('').split('\n') });
  } else {
    const seg = (x) => { const p = x.replace(',', '.').split(':').map(Number); return p.reduce((n, v) => n * 60 + v, 0); };
    for (const b of s.split(/\r?\n\r?\n/)) {
      const m = /((?:\d+:)?\d{1,2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{3})[^\n]*\n([\s\S]*)/.exec(b);
      if (m) l.push({ t: seg(m[1]), fim: seg(m[2]), linhas: m[3].split(/\r?\n/) });
    }
  }
  return l.sort((a, b) => a.t - b.t);
}
// Legendas viram frases. Cada linha da tela é um verso; as repetições de rolagem somem, as do refrão ficam.
export function frases(cenas) {
  const saida = [];
  for (const c of cenas) {
    const l = c.linhas.map(limparFala).filter((x) => /[\p{L}\p{N}]/u.test(x));
    if (!l.length) continue;
    const total = l.reduce((n, x) => n + x.length, 0);
    let t = c.t;
    for (const x of l) {
      const dura = (c.fim - c.t) * (x.length / total), antes = saida.slice(-3).find((y) => chaveNome(y.texto) === chaveNome(x) && y.fim >= t - 0.12);
      if (antes) antes.fim = Math.max(antes.fim, t + dura); else saida.push({ t: Math.round(t * 100) / 100, fim: t + dura, texto: x });
      t += dura;
    }
  }
  return saida;
}
// A tradução é casada pelo tempo: cada frase traduzida vai para a frase original que está na tela com ela.
export function casar(original, traducao) {
  if (original.length === traducao.length && original.every((x, i) => Math.abs(x.t - traducao[i].t) < 3)) return traducao.map((x) => x.texto);
  const r = original.map(() => []);
  for (const y of traducao) {
    let qual = -1, melhor = -Infinity;
    original.forEach((x, i) => { const v = Math.min(x.fim, y.fim) - Math.max(x.t, y.t); if (v > melhor + 1e-6) { melhor = v; qual = i; } });
    if (qual >= 0 && melhor > -2) r[qual].push(y.texto);
  }
  return r.map((x) => x.join(' '));
}
export function deLegendas(original, traducao, { codigo, para = 'pt' } = {}) {
  const f = frases(lerLegenda(original));
  const linhas = f.map((x) => x.texto), palavras = linhas.join(' ').split(/\s+/).length;
  if (linhas.length < 4 || palavras < 12 || new Set(linhas.map(chaveNome)).size < 3 || linhas.some((x) => x.length > 400)) return null;
  const cod = base(codigo ?? ''), idioma = IDIOMAS_LETRA.includes(cod) ? cod : idiomaDe(linhas), r = { linhas, tempos: f.map((x) => x.t), instrumental: false, idioma, origem: 'youtube' };
  const g = traducao ? frases(lerLegenda(traducao)) : [];
  if (g.length >= 3 && idioma !== para) { const t = casar(f, g); if (t.filter(Boolean).length >= linhas.length * 0.6) r.traducoes = { [para]: { linhas: t, automatica: false, corrigidas: [], legenda: true } }; }
  return r;
}

/* ---------- descrição ---------- */
const TITULO = /^[\s\W_]*(?:letra(?:\s+(?:da\s+m[uú]sica|de\s+la\s+canci[oó]n|completa|oficial|original))?|lyrics?|letras?|full\s+lyrics|song\s+lyrics)(?:\s*[-–—:|]\s*[^\n]{0,60})?[\s\W_]*$/iu;
const COM_TITULO = /^[\s\W_]*(?:[“"'«]?[^:]{1,50}[”"'»]?\s+)?(?:letra|lyrics?)\s*:?[\s\W_]*$/iu;
const LIXO = /https?:|www\.|\.com\b|\.br\b|@[\w.]{2,}|#[\p{L}\d]+|©|℗|™/iu;
const CREDITO = /^[\s\W_]*(?:(?:composi[cç][aã]o|composi[ct]or(?:es)?|composer|written|writers?|music|m[uú]sica|letra|lyrics?|produ[cç][aã]o|produ[cz]i\w+|producer|produtor\w*|mix(?:agem|ed|ing)?|master\w*|dire[cç][aã]o|direct\w+|editor\w*|guitarr?a|baixo|bass|bateria|drums|voz|vocals?|teclados?|keyboards?|gravad[ao]|recorded|artista|artist|[aá]lbum|gravadora|label|distribu\w+|c[aâ]mera|roteiro|fotografia|figurino|maquiagem|elenco|cast|agradecimentos|special\s+thanks|copyright)\b[^\n]{0,40}?(?::|\bby\b|\bpor\b)|(?:inscrev|subscribe|suscr[ií]b|siga|follow|s[ií]gue(?:me|nos)|curta|like\s|compartilh|share\b|ative\s+o|ou[cç]a|listen|escucha|stream|download|baixe|instagram|facebook|twitter|tiktok|spotify|deezer|apple\s+music|youtube|contato|contact|contrata|shows?:|booking|provided\s+to|auto-generated|released\s+on|todos\s+os\s+direitos|all\s+rights))/iu;
const verso = (l) => l.length <= 90 && !LIXO.test(l) && !CREDITO.test(l) && l.split(/\s+/).length <= 16;

export function letraNaDescricao(texto) {
  const l = emLinhas(texto);
  for (let i = 0; i < l.length; i++) {
    if (!TITULO.test(l[i]) && !COM_TITULO.test(l[i])) continue;
    const r = [];
    let vazias = 0, ruins = 0;
    for (const x of l.slice(i + 1)) {
      if (!x) { if (++vazias > 2 && r.length) break; if (r.length && r.at(-1)) r.push(''); continue; }
      vazias = 0;
      const semSom = limparFala(x);
      if (/^[\s\-_=*•.~]{3,}$/.test(x)) { if (r.filter(Boolean).length >= 6) break; continue; }
      if (!semSom) continue;
      // Link, crédito ou rede social: a letra acabou.
      if (!verso(semSom)) { if (++ruins && r.length) break; if (ruins > 1) break; continue; }
      r.push(semSom);
    }
    while (r.length && !r.at(-1)) r.pop();
    const c = r.filter(Boolean), media = c.reduce((n, x) => n + x.length, 0) / (c.length || 1);
    // Lista de faixas e de horários também tem linhas curtas.
    const tempos = c.filter((x) => /^\W*\d{1,2}:\d{2}|\d{1,2}:\d{2}\W*$/.test(x)).length, letras = c.filter((x) => /\p{L}{2}/u.test(x)).length;
    if (c.length >= 6 && media >= 8 && media <= 65 && tempos < 2 && letras >= c.length * 0.9 && c.join(' ').split(/\s+/).length >= 25 && new Set(c.map(chaveNome)).size >= 4) return { linhas: r, tempos: null, instrumental: false, idioma: idiomaDe(r), origem: 'descricao' };
  }
  return null;
}
