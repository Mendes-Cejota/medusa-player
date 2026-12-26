// Medusa Player: descobre a velocidade (BPM) e onde cai a batida. Roda uma vez por música, no próprio computador.
// Acrescentado ao motor original: o campo clareza e a linha export.
// amostras: Float32Array mono; taxa: amostras por segundo. Bastam 30 a 60 segundos do meio da música.
function acharRitmo(amostras, taxa) {
  const passo = Math.round(taxa / 100), fps = taxa / passo, n = Math.floor(amostras.length / passo), grave = new Float32Array(n), tudo = new Float32Array(n);
  let lp = 0; const k = 1 - Math.exp(-2 * Math.PI * 150 / taxa);
  for (let i = 0; i < n; i++) { let g = 0, t = 0; for (let j = i * passo; j < (i + 1) * passo; j++) { const x = amostras[j]; lp += k * (x - lp); g += lp * lp; t += (x - lp) * (x - lp); } grave[i] = Math.log(1e-7 + g / passo); tudo[i] = Math.log(1e-7 + t / passo); }
  const o = new Float32Array(n); for (let i = 1; i < n; i++) o[i] = Math.max(0, grave[i] - grave[i - 1]) + 1.2 * Math.max(0, tudo[i] - tudo[i - 1]);
  let m = 0; for (const x of o) m += x / n; for (let i = 0; i < n; i++) o[i] = Math.min(o[i], m * 12) - m;
  const ac = (d) => { let s = 0; const a = Math.floor(d), f = d - a; for (let i = a + 1; i < n; i++) s += o[i] * (o[i - a] * (1 - f) + o[i - a - 1] * f); return s / (n - a - 1); };
  let melhor = [-1e9, 100];
  for (let b = 65; b <= 175; b += .25) { const d = fps * 60 / b, s = (.7 * ac(d / 2) + .6 * ac(d) + ac(2 * d) + ac(4 * d) + .6 * ac(8 * d)) * Math.exp(-.5 * Math.pow(Math.log2(b / 105) / .75, 2)); if (s > melhor[0]) melhor = [s, b]; }
  const bpm = melhor[1], d = fps * 60 / bpm; let p = [-1e9, 0];
  for (let f = 0; f < d; f++) { let s = 0; for (let t = f; t < n; t += d) s += o[Math.round(t)] ?? 0; if (s > p[0]) p = [s, f]; }
  // Clareza: quanto a batida se repete, comparada com a energia total. Perto de zero, não há batida.
  let e = 0; for (const x of o) e += x * x / n;
  const clareza = e > 0 ? Math.max(ac(d), ac(2 * d), ac(4 * d)) / e : 0;
  return { bpm, inicio: p[1] / fps, clareza };
}
// Quadro da boneca: 8 quadros são 2 batidas, com a cabeça descendo em cada batida.
function quadroDaBoneca(segundos, ritmo) { const b = (segundos - ritmo.inicio) * ritmo.bpm / 60; return Math.floor((((b / 2) % 1) + 1) % 1 * 8); }

// Cada quadro redesenhado custa processador. Quem se mexe na tela acorda no mesmo passo de 50 ms, para dividir o quadro.
const noPasso = (f, passo = 50) => setTimeout(f, passo - performance.now() % passo);
// Diz se vale redesenhar a barra: a cabeça mudou, a música pulou ou já faz um quarto de segundo.
function poupador() {
  let q = -1, p = -9, quando = 0;
  return (quadro, pos, forcar = false) => {
    const t = performance.now();
    if (!forcar && quadro === q && Math.abs(pos - p) < 0.6 && t - quando < 240) return false;
    q = quadro; p = pos; quando = t;
    return true;
  };
}
export { acharRitmo, quadroDaBoneca, noPasso, poupador };
