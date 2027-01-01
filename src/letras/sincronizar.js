// Descobre quando cada linha da letra é cantada, comparando com as palavras que o programa de escuta ouviu.
// Só saem tempos daqui: o texto da pessoa nunca é tocado. Texto puro, sem disco e sem rede.
import { chave } from '../principal/nomes.js';
import { naoCantada } from '../interface/js/letra-base.js';

const MINIMO = 0.5; // desta parte das linhas para cima, vale aplicar
const VAGO = 0.4; // o tempo por palavra quando não há vizinha para medir
// Sons iguais escritos de outro jeito: gíria, sotaque e o que a escuta costuma trocar.
const som = (s) => chave(s).replace(/ /g, '').replace(/ph/g, 'f').replace(/[çz]|ss|sc(?=[ei])|c(?=[ei])/g, 's').replace(/qu(?=[ei])|[ckq]/g, 'k').replace(/y/g, 'i').replace(/w/g, 'u').replace(/h/g, '').replace(/(.)\1+/g, '$1');
function distancia(a, b) {
  if (a === b) return 0;
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const l = [i]; for (let j = 1; j <= b.length; j++) l[j] = Math.min(ant[j] + 1, l[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); ant = l; }
  return ant[b.length];
}
const parecida = (a, b) => (a && b ? 1 - distancia(a, b) / Math.max(a.length, b.length) : 0);

/** As palavras ouvidas, com o tempo de cada uma. t_dtw é o alinhamento fino do whisper, em centésimos. */
export function palavrasOuvidas(transcricao) {
  const r = [];
  for (const s of transcricao ?? []) {
    let p = null, primeira = true;
    for (const k of s.tokens ?? []) {
      if (/^\[_|^<\|/.test(k.text)) continue;
      const nova = /^\s/.test(k.text) || !p, fino = k.t_dtw >= 0 ? k.t_dtw / 100 : null;
      if (nova) { p = { texto: '', ini: k.offsets.from / 1000, fino, fim: k.offsets.to / 1000, p: k.p ?? 1, cabeca: primeira }; r.push(p); }
      p.texto += k.text; p.fim = Math.max(p.fim, k.offsets.to / 1000);
      if (chave(p.texto)) primeira = false;
    }
  }
  return r.map((x) => ({ ...x, s: som(x.texto) })).filter((x) => x.s).map((x) => ({ ...x, t: tempoDe(x) }));
}
// O alinhamento fino marca um pouco depois do começo do som. No começo de uma frase, a marca da própria frase é mais justa, se as duas concordam.
function tempoDe(x) {
  if (x.fino === null) return x.ini;
  const fino = Math.max(0, x.fino - 0.18);
  return x.cabeca && Math.abs(x.ini - fino) < 0.6 ? (x.ini + fino) / 2 : fino;
}

// Alinhamento na ordem, do começo ao fim: cada palavra da letra com a ouvida, ou com nenhuma. Uma pode valer por duas grudadas.
function alinhar(letra, ouvidas, duracao) {
  const n = letra.length, m = ouvidas.length, L = m + 1, nota = new Float32Array((n + 1) * L), veio = new Uint8Array((n + 1) * L), cache = new Map();
  const par = (a, b) => { const k = `${a}|${b}`; let v = cache.get(k); if (v === undefined) cache.set(k, v = parecida(a, b)); return v; };
  const peso = (s) => Math.min(1, 0.35 + s.length * 0.13), ganho = (a, b) => { const v = par(a, b); return v >= 0.5 ? (v * 2 - 0.8) * peso(a) * 1.2 : -0.5; }, FALTA = 0.3, SOBRA = 0.22;
  for (let i = 1; i <= n; i++) { nota[i * L] = -i * FALTA; veio[i * L] = 1; }
  for (let j = 1; j <= m; j++) { nota[j] = -j * SOBRA; veio[j] = 2; }
  for (let i = 1; i <= n; i++) {
    const a = letra[i - 1];
    for (let j = 1; j <= m; j++) {
      const b = ouvidas[j - 1], c = i * L + j;
      // Empate entre refrões iguais: pesa um pouco a posição na música.
      let v = nota[c - L - 1] + ganho(a.s, b.s) - Math.abs(a.pos - b.t / duracao) * 0.12, d = 0;
      if (nota[c - L] - FALTA > v) { v = nota[c - L] - FALTA; d = 1; }
      if (nota[c - 1] - SOBRA > v) { v = nota[c - 1] - SOBRA; d = 2; }
      if (i > 1 && letra[i - 2].linha === a.linha) { const g = nota[c - 2 * L - 1] + ganho(letra[i - 2].s + a.s, b.s) * 1.3; if (g > v) { v = g; d = 3; } }
      if (j > 1) { const g = nota[c - L - 2] + ganho(a.s, ouvidas[j - 2].s + b.s) * 1.1; if (g > v) { v = g; d = 4; } }
      nota[c] = v; veio[c] = d;
    }
  }
  const r = [];
  for (let i = n, j = m; i > 0 && j > 0;) {
    const d = veio[i * L + j];
    if (d === 1) i--; else if (d === 2) j--;
    else if (d === 3) { const q = par(letra[i - 2].s + letra[i - 1].s, ouvidas[j - 1].s); if (q >= 0.5) { r.push([i - 1, j - 1, q, 0.5], [i - 2, j - 1, q, 0]); } i -= 2; j--; }
    else if (d === 4) { const q = par(letra[i - 1].s, ouvidas[j - 2].s + ouvidas[j - 1].s); if (q >= 0.5) r.push([i - 1, j - 2, q, 0]); i--; j -= 2; }
    else { const q = par(letra[i - 1].s, ouvidas[j - 1].s); if (q >= 0.5) r.push([i - 1, j - 1, q, 0]); i--; j--; }
  }
  return r.reverse();
}

// As palavras de uma linha caem juntas. Uma perdida longe das outras é coincidência.
function juntas(l, palavras) {
  const limite = Math.max(5, palavras * 1.1);
  let melhor = [];
  for (let a = 0; a < l.length; a++) { const g = [l[a]]; for (let b = a + 1; b < l.length && l[b].t - g.at(-1).t < 3 && l[b].t - l[a].t < limite; b++) g.push(l[b]); if (g.reduce((n, x) => n + x.q * x.n, 0) > melhor.reduce((n, x) => n + x.q * x.n, 0)) melhor = g; }
  return melhor;
}

/**
 * @param {string[]} linhas  a letra da pessoa
 * @param {object[]} ouvidas  de palavrasOuvidas
 * @param {{voz?: [number, number][], duracao: number}} op  voz: onde o detector ouviu alguém
 * @returns {{tempos: (number|null)[], achadas: number, total: number, conferir: number[], serve: boolean}}
 */
export function sincronizar(linhas, ouvidas, { voz = [], duracao }) {
  const cantadas = linhas.map((_, i) => i).filter((i) => !naoCantada(linhas[i])), total = cantadas.length, tempos = linhas.map(() => null);
  const nada = { tempos, achadas: 0, total, conferir: cantadas, serve: false };
  if (!total || !ouvidas.length || !(duracao > 0)) return nada;
  const letra = cantadas.flatMap((i) => chave(linhas[i]).split(' ').map((p, k) => ({ linha: i, k, s: som(p) })).filter((x) => x.s));
  const letras = letra.reduce((n, x) => n + x.s.length, 0), comeco = ouvidas[0].t / duracao, resto = ouvidas.at(-1).t / duracao - comeco;
  let soma = 0;
  for (const x of letra) { x.pos = comeco + resto * (soma / letras); soma += x.s.length; }
  const doDe = new Map(cantadas.map((i) => [i, []])), quantas = new Map();
  for (const x of letra) quantas.set(x.linha, { n: (quantas.get(x.linha)?.n ?? 0) + 1, letras: (quantas.get(x.linha)?.letras ?? 0) + x.s.length });
  for (const [a, b, q, meio] of alinhar(letra, ouvidas, duracao)) { const x = letra[a], o = ouvidas[b]; doDe.get(x.linha).push({ k: x.k, j: b, q, n: x.s.length, t: o.t + (meio ? (o.fim - o.ini) * meio : 0), fim: o.fim }); }

  /* ---------- as linhas ouvidas ---------- */
  const fim = linhas.map(() => null), certas = [];
  let antes = { t: -1, j: -1, fim: 0 };
  for (const i of cantadas) {
    const { n, letras: q } = quantas.get(i) ?? { n: 0, letras: 0 }, l = juntas(doDe.get(i), n), parte = l.reduce((s, x) => s + x.n * x.q, 0) / (q || 1);
    if (!l.length || parte < (n <= 2 ? 0.7 : 0.42)) continue;
    let t = l[0].t;
    // O começo foi ouvido errado: volta pelas palavras ouvidas logo antes, sem entrar na linha anterior.
    if (l[0].k > 0) {
      const ritmo = l.length > 1 && l.at(-1).k > l[0].k ? Math.min(0.7, Math.max(0.12, (l.at(-1).t - l[0].t) / (l.at(-1).k - l[0].k))) : VAGO;
      let j = l[0].j;
      for (let v = l[0].k; v > 0 && j - 1 > antes.j && ouvidas[j].t - ouvidas[j - 1].t < 1; v--) j--;
      const estimado = l[0].t - l[0].k * ritmo;
      t = j < l[0].j && Math.abs(ouvidas[j].t - estimado) < 1 ? ouvidas[j].t : estimado;
      t = Math.max(t, antes.t < 0 ? 0 : Math.min(antes.fim, l[0].t - 0.05));
    }
    // Uma palavrinha sozinha, bem antes das outras: a escuta a põe no silêncio antes da frase.
    else if (l.length > 1 && l[0].n <= 4 && l[1].t - l[0].t > 1.3) t = l[1].t - 0.5;
    if (t <= antes.t) continue;
    tempos[i] = t; fim[i] = Math.max(l.at(-1).fim, l.at(-1).t + 0.2); certas.push(i);
    antes = { t, j: l.at(-1).j, fim: Math.min(fim[i], l.at(-1).t + 1) };
  }
  const achadas = certas.length;
  if (achadas < 2) return { ...nada, achadas };

  /* ---------- as que faltaram: entre as vizinhas, só onde há voz ---------- */
  const marcas = ouvidas.map((o) => [o.t, Math.max(o.t + 0.25, Math.min(o.fim, o.t + 1.5))]), comVoz = voz.reduce((n, [a, b]) => n + b - a, 0);
  // O detector de voz se perde em música com muito grave: aí vale onde o programa ouviu palavras.
  const sons = comVoz / duracao > 0.15 ? voz : marcas, tamanho = (i) => Math.max(4, chave(linhas[i]).length);
  for (let p = 0; p <= certas.length; p++) {
    const a = p ? certas[p - 1] : -1, b = p < certas.length ? certas[p] : linhas.length, faltam = cantadas.filter((i) => i > a && i < b);
    if (!faltam.length) continue;
    const ate = b < linhas.length ? tempos[b] : duracao, de = a < 0 ? 0 : Math.min(Math.max(fim[a], tempos[a] + 0.3), ate);
    let pedacos = sons.map(([x, y]) => [Math.max(x, de), Math.min(y, ate)]).filter(([x, y]) => y - x > 0.15);
    const letrasF = faltam.reduce((n, i) => n + tamanho(i), 0), precisa = letrasF / 28;
    let cabe = pedacos.reduce((n, [x, y]) => n + y - x, 0);
    // Um restinho de voz logo depois da linha anterior é o fim dela, e não o começo desta.
    const [p0] = pedacos;
    if (a >= 0 && pedacos.length > 1 && p0[0] === de && p0[1] - de < 1.2 && cabe - (p0[1] - de) >= precisa) { pedacos.shift(); cabe -= p0[1] - de; }
    // Duas linhas quase juntas: a voz da falha pode estar colada na vizinha.
    if (cabe < precisa && ate - de >= precisa && ate - de < precisa * 4) { pedacos = [[de, ate]]; cabe = ate - de; }
    // Não há onde cantar tudo isto: é parte que a música não tem. Ficam sem tempo, e o resto não sai do lugar.
    if (cabe < precisa) continue;
    // Antes da primeira e depois da última, as linhas ficam perto da vizinha, no ritmo de um canto comum.
    const comum = letrasF / 11;
    if (cabe > comum * 1.8) { if (a < 0) { let s = comum * 1.5; const r = []; for (const [x, y] of [...pedacos].reverse()) { if (s <= 0) break; r.unshift([Math.max(x, y - s), y]); s -= y - x; } pedacos = r; } else if (b >= linhas.length) { let s = comum * 1.5; const r = []; for (const [x, y] of pedacos) { if (s <= 0) break; r.push([x, Math.min(y, x + s)]); s -= y - x; } pedacos = r; } cabe = pedacos.reduce((n, [x, y]) => n + y - x, 0); }
    let andou = 0;
    for (const i of faltam) {
      let s = (andou / letrasF) * cabe;
      for (const [x, y] of pedacos) { if (s <= y - x) { tempos[i] = x + s; break; } s -= y - x; }
      andou += tamanho(i);
    }
  }
  /* ---------- linha vazia: a pausa começa quando a frase termina ---------- */
  for (let i = 1; i < linhas.length; i++) {
    if (chave(linhas[i]) || linhas[i] || tempos[i - 1] === null) continue;
    const prox = tempos.findIndex((x, k) => k > i && x !== null), t = Math.max(tempos[i - 1] + 0.5, (fim[i - 1] ?? tempos[i - 1] + tamanho(i - 1) / 11) + 0.4);
    if (t < (prox < 0 ? duracao : tempos[prox]) - 2.5) tempos[i] = t;
  }
  // Sempre crescendo, e nenhum depois do fim.
  let u = -1;
  for (let i = 0; i < tempos.length; i++) {
    if (tempos[i] === null) continue;
    const t = Math.round(Math.max(0, tempos[i]) * 100) / 100;
    if (t >= duracao || t <= u) { tempos[i] = t >= duracao || u + 0.05 >= duracao ? null : Math.round((u + 0.05) * 100) / 100; } else tempos[i] = t;
    if (tempos[i] !== null) u = tempos[i];
  }
  const ok = new Set(certas);
  return { tempos, achadas, total, conferir: cantadas.filter((i) => !ok.has(i) || tempos[i] === null), serve: achadas / total >= MINIMO };
}
