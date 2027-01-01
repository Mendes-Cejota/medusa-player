// Regras da letra, sem tela e sem disco: ler LRC, limpar nomes, reconhecer versão modificada, idioma e linha atual.
// Tudo aqui é texto puro. Serve à interface, ao processo principal e aos testes.
export const LIMITE = { linhas: 1500, linha: 500, texto: 300000 };
const limparLinha = (s) => String(s).normalize('NFC').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060\ufeff]/g, '').replace(/\t/g, ' ').trim().slice(0, LIMITE.linha);
export function emLinhas(texto) {
  const l = String(texto ?? '').slice(0, LIMITE.texto).split(/\r\n|\r|\n/).slice(0, LIMITE.linhas).map(limparLinha);
  while (l.length && !l[0]) l.shift();
  while (l.length && !l.at(-1)) l.pop();
  return l;
}
// Sem tirar nada das pontas: cada linha continua na posição dela.
export const linhasCruas = (texto) => String(texto ?? '').slice(0, LIMITE.texto).split(/\r\n|\r|\n/).map(limparLinha);
const MARCA = /^\s*\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/, ETIQUETA = /^\s*\[(ar|ti|al|au|by|re|ve|tool|length|offset|la|id|#)\s*:([^\]]*)\]\s*$/i, QUASE = /^\s*\[\d[^\]]*\]?/;

// Lê LRC ou texto comum. Marca de tempo com erro não derruba a letra: a frase fica, sem tempo.
export function lerLetra(texto) {
  const linhas = [];
  let desloca = 0, duracao = 0, erros = 0, marcas = 0;
  for (let l of emLinhas(texto)) {
    const e = ETIQUETA.exec(l);
    if (e) {
      if (/offset/i.test(e[1]) && Number.isFinite(Number(e[2])) && Math.abs(Number(e[2])) < 60000) desloca = Number(e[2]) / 1000;
      const d = /length/i.test(e[1]) && /(\d+):(\d+)/.exec(e[2]);
      if (d) duracao = Number(d[1]) * 60 + Number(d[2]);
      continue;
    }
    const ts = [];
    for (let m; (m = MARCA.exec(l)); l = l.slice(m[0].length)) {
      if (Number(m[2]) < 60) ts.push(Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(`0.${m[3]}`) : 0)); else erros++;
    }
    if (QUASE.test(l)) { erros++; l = l.replace(QUASE, ''); }
    l = l.replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim();
    marcas += ts.length;
    if (ts.length) for (const t of ts) linhas.push({ t, l }); else linhas.push({ t: null, l });
  }
  const validas = linhas.filter((x) => x.t !== null && x.l).length;
  // Com menos de duas frases marcadas não dá para acompanhar.
  if (validas < 2) return { linhas: aparar(linhas.map((x) => x.l)), tempos: null, duracao, erros: marcas ? erros : 0 };
  // Refrão com vários tempos entra em ordem. Frase sem tempo fica logo depois da anterior.
  let antes = 0;
  const ordem = linhas.map((x, i) => ({ ...x, i, o: x.t === null ? antes : (antes = x.t) })).filter((x) => x.l || x.t !== null).sort((a, b) => a.o - b.o || a.i - b.i);
  while (ordem.length && !ordem[0].l) ordem.shift();
  const fim = ordem.slice(0, LIMITE.linhas);
  return { linhas: fim.map((x) => x.l), tempos: fim.map((x) => (x.t === null ? null : Math.max(0, Math.round((x.t - desloca) * 100) / 100))), duracao, erros };
}
const aparar = (l) => { const s = l.filter((x, i) => x || l[i - 1]); while (s.length && !s.at(-1)) s.pop(); return s; };

/* ---------- nome da música ---------- */
// Sem dúvida, em qualquer lugar do nome. "slow", "reverb" e "acelerada" sozinhas também são palavras de títulos normais ("Slow Dancing"): só contam nos extras.
const CLARA = String.raw`slow(?:ed)?\s*(?:down|\+|&|and|e|n|x)?\s*reverb(?:ed)?|(?:super\s*|ultra\s*)?slowed|sped[\s-]*up|speed(?:ed)?[\s-]*up|nightcore|daycore|vers[aã]o\s+(?:des)?acelerad[ao]|lent[ao]\s*\+\s*reverb`;
const VELOCIDADE = String.raw`${CLARA}|slow|(?:des)?acelerad[ao]|reverb(?:ed)?`;
const MONTAGEM = String.raw`remix(?:ed)?|rmx|mash[\s-]*up|bootleg|vip\s*mix|club\s*mix|extended(?:\s*(?:mix|version))?|megamix|medley|montagem|mtg|cover|live|ao\s*vivo|en\s*vivo|en\s*directo|unplugged|ac[uú]stic[ao]|acoustic|instrumental|karaok[eê]`;
const ENFEITE = String.raw`official|oficial|clipe|clip|video|v[ií]deo|lyrics?|letra|legendad[ao]|tradu[cç][aã]o|audio|[aá]udio|visuali[sz]er|hd|hq|4k|m\/?v|free\s*(?:to\s*use|download|dl)|creative\s*commons|no\s*copyright|copyright\s*free|prod\.?|out\s*now|bass\s*boosted|8d|radio\s*edit|edit|remaster(?:ed|izad[ao])?|explicit|clean`;
const borda = (s) => `(?<![\\p{L}\\p{N}])(?:${s})(?![\\p{L}\\p{N}])`;
const RE = { vel: new RegExp(borda(VELOCIDADE), 'iu'), clara: new RegExp(borda(CLARA), 'iu'), mont: new RegExp(borda(MONTAGEM), 'iu'), tudo: new RegExp(borda(`${VELOCIDADE}|${MONTAGEM}|${ENFEITE}`), 'iu'), velG: new RegExp(borda(CLARA), 'giu'), claroG: new RegExp(borda(String.raw`remix(?:ed)?|rmx|mash[\s-]*up|nightcore|official\s*(?:music\s*)?(?:video|audio|lyric\s*video)`), 'giu') };
// "live" e parecidos também são palavras de títulos normais: só contam entre parênteses ou depois de um traço.
const extras = (s) => [...s.matchAll(/[([{]([^)\]}]*)[)\]}]/g)].map((m) => m[1]).concat(s.split(/\s+[-–—|~]\s+/).slice(1)).join(' ; ');

// Só para procurar. O nome salvo não muda.
export function limparBusca(nome) {
  const original = String(nome ?? '').trim();
  let s = original.replace(/\s*[([{]([^)\]}]*)[)\]}]/g, (tudo, dentro) => (RE.tudo.test(dentro) || /^\s*(?:feat|ft|with|com)\b/i.test(dentro) ? ' ' : tudo));
  const [ini, ...resto] = s.split(/\s+[-–—|~]\s+/);
  s = [ini, ...resto.filter((x) => !RE.tudo.test(x))].join(' - ');
  s = s.replace(RE.claroG, ' ').replace(RE.velG, ' ').replace(/\s(?:feat|ft)\.?\s.+$/i, ' ').replace(/[#@]\S+/g, ' ');
  return s.replace(/\s*[+&]\s*$/, '').replace(/\s+/g, ' ').replace(/^[\s\-–—|~+]+|[\s\-–—|~+]+$/g, '').trim() || original;
}
// null, 'velocidade' (a música inteira mudou) ou 'montagem' (partes trocadas, ao vivo).
export function termoDeVersao(nome) {
  const s = String(nome ?? '');
  if (/(?<!\p{L})(?:remix(?:ed)?|rmx|mash[\s-]*up|bootleg|montagem|mtg)(?!\p{L})/iu.test(s) || RE.mont.test(extras(s))) return 'montagem';
  return RE.clara.test(s) || RE.vel.test(extras(s)) ? 'velocidade' : null;
}
export const TOLERANCIA = 3;
// O que dá para dizer da versão que está tocando, comparada com a da letra.
export function versao({ titulo, duracao }, original) {
  const termo = termoDeVersao(titulo), dif = original && duracao ? Math.abs(duracao - original) : 0;
  return { modificada: Boolean(termo) || dif > TOLERANCIA, termo, dif, original: original || 0 };
}
// Esticar só funciona quando a música inteira mudou de velocidade.
export function escalaPara({ titulo, duracao }, original) {
  const v = versao({ titulo, duracao }, original);
  // Sem a duração da letra não há o que comparar: tenta como está, e a pessoa ajusta.
  if (!original || !duracao) return 1;
  if (v.dif <= TOLERANCIA) return 1;
  const k = duracao / original;
  return v.termo === 'montagem' || k < 0.55 || k > 1.8 ? null : k;
}

/* ---------- acompanhar ---------- */
export const AJUSTE = { atraso: 0, escala: 1, acompanhar: false };
export const quandoToca = (t, a = AJUSTE) => t * (a.escala || 1) + (a.atraso || 0);
// Índice da frase cantada, ou -1 antes da primeira. Usa a posição real da música.
export function linhaAtual(tempos, pos, ajuste = AJUSTE) {
  let i = -1;
  for (let k = 0; k < (tempos?.length ?? 0); k++) if (tempos[k] !== null) { if (quandoToca(tempos[k], ajuste) <= pos + 0.05) i = k; else break; }
  return i;
}
// "[Refrão]", "(Verso 2)", "Refrão:": marcações, e não canto.
const PARTE_DA_LETRA = /^\s*(?:\[[^\]]*\]|[({]?\s*(?:refr[aã]o|pr[eé]-?refr[aã]o|verso|ponte|intro|outro|coro|chorus|pre-?chorus|verse|bridge|hook|estribillo|estrofa|puente|solo|instrumental)\s*(?:\d+|x\d+|final)?\s*[)}]?\s*:?)\s*$/i;
export const naoCantada = (s) => !/[\p{L}\p{N}]/u.test(s) || PARTE_DA_LETRA.test(s);

// O que a pessoa marcou vale. As outras cedem: os tempos sempre crescem, e nenhum passa do fim.
export function emOrdem(tempos, minhas, duracao) {
  const r = tempos.map((t) => (t === null || t < 0 || t >= duracao ? null : Math.round(t * 100) / 100)), das = new Set(minhas);
  for (const i of [...das].sort((a, b) => a - b)) {
    if (r[i] === null) continue;
    for (let k = i - 1; k >= 0; k--) if (r[k] !== null && !das.has(k) && r[k] >= r[i]) r[k] = null;
    for (let k = i + 1; k < r.length; k++) if (r[k] !== null && !das.has(k) && r[k] <= r[i]) r[k] = null;
  }
  let u = -1;
  return r.map((t) => { if (t === null || t <= u) return null; u = t; return t; });
}
// Depois de editar o texto: para cada frase nova, a posição que ela tinha antes, ou -1 se é nova.
export function mapaDeLinhas(velhas, novas) {
  if (velhas.length === novas.length) return novas.map((_, i) => i);
  const n = velhas.length, m = novas.length, t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = velhas[i] === novas[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const r = novas.map(() => -1);
  for (let i = 0, j = 0; i < n && j < m;) { if (velhas[i] === novas[j]) r[j++] = i++; else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++; }
  return r;
}
// Cada frase que continua igual leva o tempo dela.
export function realinhar(velhas, tempos, novas) {
  if (!tempos) return null;
  const r = mapaDeLinhas(velhas, novas).map((i) => (i < 0 ? null : tempos[i]));
  return r.filter((x) => x !== null).length > 1 ? r : null;
}
// A tradução colada fica ao lado da frase da mesma posição. Linhas vazias não contam. null = quantidade diferente.
export function encaixar(linhas, colada) {
  const cheias = colada.filter(Boolean);
  if (cheias.length !== linhas.filter(Boolean).length) return null;
  let i = 0;
  return linhas.map((l) => (l ? cheias[i++] : ''));
}

/* ---------- idioma ---------- */
export const IDIOMAS_LETRA = ['en', 'pt', 'es'];
const PALAVRAS = {
  en: 'the and you i my me to of in it is on that your we for with all this be but not are so what no when just like know now do if get was can they have oh she he her his from up out down never got there will love baby don\'t i\'m it\'s you\'re i\'ll can\'t',
  pt: 'o a e que de não eu você um uma é meu minha com no na do da em se por pra pro mais mas te os as dos das nos seu sua quando está tá foi só vou ele ela tudo sem já bem muito como isso esse essa quem meus num numa ao aos também até são tem coração saudade noite',
  es: 'el la y que de no yo tú un una es mi con en se por para más pero te los las del al lo su cuando está fue solo voy él ella todo sin ya bien muy como eso ese esa quien mis me nos si hay soy eres tu porque aquí corazón noche quiero esta este'
};
const SOS = Object.fromEntries(Object.entries(PALAVRAS).map(([k, v]) => [k, new Set(v.split(' '))]));
const donos = (p) => IDIOMAS_LETRA.filter((k) => SOS[k].has(p));
// 'en', 'pt', 'es' ou null quando não dá para ter certeza. A pessoa pode corrigir.
export function idiomaDe(linhas) {
  const texto = [...new Set(linhas)].join('\n').toLowerCase(), p = texto.match(/\p{L}+(?:'\p{L}+)?/gu) ?? [];
  if (!p.length) return null;
  const soma = { en: 0, pt: 0, es: 0 };
  let achou = 0;
  for (const x of p) { const d = donos(x); if (d.length) achou++; for (const k of d) soma[k] += 1 / d.length; }
  soma.pt += (texto.match(/[ãõç]|lh|nh/g) ?? []).length * 0.8;
  soma.es += (texto.match(/[ñ¿¡]|ción|ll/g) ?? []).length * 0.5;
  const [[a, x], [, y]] = Object.entries(soma).sort((m, n) => n[1] - m[1]);
  return achou / p.length < 0.12 || x < 1 || x < y * 1.12 ? null : a;
}
export const paraOnde = (de) => IDIOMAS_LETRA.filter((x) => x !== de);
