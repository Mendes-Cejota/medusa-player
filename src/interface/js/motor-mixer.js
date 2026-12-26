// Medusa Mixer: motor de som em Web Audio. Tudo roda no computador, em tempo real.
// O arquivo de música nunca é alterado.
function criarMixer(ctx, destino) {
  const G = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const F = (type, frequency, Q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = frequency; n.Q.value = Q; return n; };
  const liga = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
  const vai = (p, v) => p.setTargetAtTime(v, ctx.currentTime, 0.04); // sem estalos ao mexer
  const entrada = G(), folga = G(), pos = G();
  const eq = { grave: F('lowshelf', 75), batida: F('peaking', 135, 0.9), corpo: F('peaking', 450, 0.8), voz: F('peaking', 2400, 0.8), brilho: F('highshelf', 8000) };
  const soco = ctx.createDynamicsCompressor(); // ataque lento deixa a batida passar inteira
  soco.threshold.value = 0; soco.ratio.value = 1; soco.knee.value = 6; soco.attack.value = 0.03; soco.release.value = 0.14;
  liga(entrada, folga, eq.grave, eq.batida, eq.corpo, eq.voz, eq.brilho, soco, pos);

  // Limitador final: protege o ouvido quando grave e volume sobem juntos.
  const limite = ctx.createDynamicsCompressor();
  limite.threshold.value = -4; limite.ratio.value = 20; limite.knee.value = 0; limite.attack.value = 0.002; limite.release.value = 0.12;
  const saida = G(0.8); liga(limite, saida, destino);
  const direto = G(1); liga(pos, direto, limite);

  // Som girando. O grave fica no centro; o resto dá voltas em torno da cabeça.
  const oscX = ctx.createOscillator(), oscZ = ctx.createOscillator();
  oscX.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0, 0]), new Float32Array([0, 1]), { disableNormalization: true }));
  oscZ.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0, 1]), new Float32Array([0, 0]), { disableNormalization: true }));
  const orbita = (sentido) => {
    const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1; p.rolloffFactor = 0;
    p.positionX.value = 0; p.positionY.value = 0; p.positionZ.value = 0;
    liga(oscX, G(sentido)).connect(p.positionX); liga(oscZ, G(-1)).connect(p.positionZ);
    const lado = ctx.createStereoPanner(); liga(oscX, G(sentido * 0.6)).connect(lado.pan); p.connect(lado); // reforça a passagem de um fone para o outro
    return [p, lado];
  };
  const corte = (tipo, f) => { const a = F(tipo, f), b = F(tipo, f); a.connect(b); return [a, b]; };
  const giro8 = G(0), giro9 = G(0);
  { // 8D: tudo acima do grave gira junto
    const [a, b] = corte('lowpass', 150), [c, d] = corte('highpass', 150), [p, q] = orbita(1);
    pos.connect(a); b.connect(giro8); pos.connect(c); d.connect(p); liga(q, G(1.2), giro8);
  }
  { // 9D: voz e corpo giram para um lado, o brilho gira para o outro
    const [a, b] = corte('lowpass', 150), [c, d] = corte('highpass', 150), [e, f] = corte('lowpass', 3000), [g, h] = corte('highpass', 3000), [p, q] = orbita(1), [r, s] = orbita(-1);
    pos.connect(a); b.connect(giro9); pos.connect(c); d.connect(e); f.connect(p); liga(q, G(1.2), giro9); pos.connect(g); h.connect(r); liga(s, G(1.2), giro9);
  }
  // Giro, eco e chiado só entram no circuito quando usados: parados, gastavam processador à toa.
  const portas = new Map();
  const porta = (no, aberta) => {
    const p = portas.get(no) ?? { ligada: false, espera: null };
    portas.set(no, p); clearTimeout(p.espera);
    if (aberta && !p.ligada) { no.connect(limite); p.ligada = true; }
    if (!aberta && p.ligada) p.espera = setTimeout(() => { no.disconnect(limite); p.ligada = false; }, 500); // depois de sumir, sem estalo
  };
  // Os osciladores seguem vivos em silêncio, para o desenho e o som ficarem no mesmo ponto da volta.
  const vivo = G(0); oscX.connect(vivo); oscZ.connect(vivo); vivo.connect(limite);
  oscX.frequency.value = oscZ.frequency.value = 0.1; oscX.start(); oscZ.start();

  // Ambiente: eco curto de sala, gerado aqui mesmo.
  const sala = ctx.createConvolver(), n = Math.floor(ctx.sampleRate * 1.6), ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
  sala.buffer = ir; const eco = G(0), semGrave = F('highpass', 220); liga(pos, semGrave, sala, eco);

  // Chiado de vinil: ruído baixo com estalos.
  const m = ctx.sampleRate * 4, rb = ctx.createBuffer(1, m, ctx.sampleRate), rd = rb.getChannelData(0);
  for (let i = 0; i < m; i++) rd[i] = (Math.random() * 2 - 1) * 0.05 + (Math.random() < 0.00012 ? Math.random() * 1.6 - 0.8 : 0);
  const ruido = ctx.createBufferSource(); ruido.buffer = rb; ruido.loop = true;
  const vinil = G(0); liga(ruido, F('bandpass', 2600, 0.4), vinil); ruido.start();

  let fase = 0, marca = ctx.currentTime, freq = 0.1;
  const andar = () => { const t = ctx.currentTime; fase = (fase + (t - marca) * freq) % 1; marca = t; return fase; };
  return {
    entrada,
    volta: andar, // de 0 a 1: 0 na frente, 0,25 à direita, 0,5 atrás, 0,75 à esquerda
    ajustar(a) { // {grave,batida,corpo,voz,brilho: -12 a 12 dB; soco,vinil,ambiente: 0 a 100; giro: 0, 8 ou 9; tempo: segundos por volta; ligado}
      const on = a.ligado !== false, k = (x) => (on ? x || 0 : 0);
      let maior = 0;
      for (const b in eq) { const v = Math.max(-12, Math.min(12, k(a[b]))); vai(eq[b].gain, v); maior = Math.max(maior, v); }
      // Em Original nada é reforçado: o limitador continua ligado, mas só age perto do estouro.
      // Com -4 dB fixos, músicas gravadas muito altas perdiam quase 3 dB. Medido em testes/roteiro-som.mjs.
      const neutro = !k(a.giro) && !['grave', 'batida', 'corpo', 'voz', 'brilho', 'soco', 'vinil', 'ambiente'].some((x) => k(a[x]));
      vai(limite.threshold, neutro ? -0.3 : -4); vai(saida.gain, neutro ? 0.98 : 0.8);
      vai(folga.gain, Math.pow(10, -maior * 0.6 / 20)); // abre espaço para o reforço não distorcer
      const s = k(a.soco) / 100; vai(soco.threshold, -26 * s); vai(soco.ratio, 1 + 4 * s);
      const g = k(a.giro); vai(direto.gain, g ? 0 : 1); vai(giro8.gain, g === 8 ? 1 : 0); vai(giro9.gain, g === 9 ? 1 : 0);
      porta(giro8, g === 8); porta(giro9, g === 9); porta(eco, k(a.ambiente) > 0); porta(vinil, k(a.vinil) > 0);
      vai(eco.gain, k(a.ambiente) / 100 * 0.35); vai(vinil.gain, k(a.vinil) / 100 * 0.5);
      andar(); freq = 1 / Math.max(4, a.tempo || 10);
      oscX.frequency.setValueAtTime(freq, ctx.currentTime); oscZ.frequency.setValueAtTime(freq, ctx.currentTime);
    }
  };
}
const ESTILOS = {
  'Original': { grave: 0, batida: 0, corpo: 0, voz: 0, brilho: 0, soco: 0, vinil: 0, ambiente: 0 },
  'Mais grave': { grave: 8, batida: 3, corpo: -1, voz: 0, brilho: 0, soco: 10, vinil: 0, ambiente: 0 },
  'Mais batida': { grave: 3, batida: 7, corpo: -2, voz: 1, brilho: 3, soco: 60, vinil: 0, ambiente: 0 },
  'Boom bap': { grave: 5, batida: 6, corpo: 2, voz: 0, brilho: -4, soco: 45, vinil: 30, ambiente: 6 },
  'Voz na frente': { grave: -3, batida: -2, corpo: 1, voz: 5, brilho: 2, soco: 0, vinil: 0, ambiente: 0 }
};
// Batida de exemplo, gerada na hora, para testar o mixer sem nenhuma música.
function batidaExemplo(ctx, bpm = 90) {
  const r = ctx.sampleRate, q = 60 / bpm, T = q * 8, N = Math.floor(T * r), b = ctx.createBuffer(2, N, r), L = b.getChannelData(0), R = b.getChannelData(1);
  const nota = (t, dur, f, pan) => { const i0 = Math.floor(t * r), n = Math.floor(dur * r); for (let i = 0; i < n; i++) { const s = f(i / r), j = (i0 + i) % N; L[j] += s * Math.min(1, 1 - pan); R[j] += s * Math.min(1, 1 + pan); } };
  const P = Math.PI * 2, rnd = () => Math.random() * 2 - 1;
  for (const t of [0, 1.75, 2.5, 4, 5.5, 6.75]) nota(t * q, .32, (x) => .62 * Math.sin(P * (48 * x + 4.2 * (1 - Math.exp(-x * 28)))) * Math.exp(-x * 11), 0);
  for (const t of [1, 3, 5, 7]) nota(t * q, .22, (x) => (.3 * rnd() * Math.exp(-x * 22) + .28 * Math.sin(P * 190 * x) * Math.exp(-x * 26)), 0);
  for (let t = 0; t < 8; t += .5) { let u = 0; nota((t + (t % 1 ? .07 : 0)) * q, .06, (x) => { const w = rnd(), s = w - u; u = w; return .09 * s * Math.exp(-x * 60); }, .3); }
  [[0, 55, 1.4], [1.75, 55, .6], [2.5, 65.4, 1.2], [4, 43.65, 1.4], [5.5, 49, 2]].forEach(([t, f, d]) => nota(t * q, d * q, (x) => .26 * (Math.sin(P * f * x) + .25 * Math.sin(P * 2 * f * x)) * Math.min(1, x * 90) * Math.min(1, (d * q - x) * 40), 0));
  [[0, [220, 261.6, 329.6, 392]], [4, [174.6, 220, 261.6, 329.6]], [5.5, [196, 246.9, 293.7, 349.2]]].forEach(([t, fs]) => fs.forEach((f, i) => nota(t * q, 2.4, (x) => .06 * (Math.sin(P * f * x) + .3 * Math.sin(P * 4 * f * x) * Math.exp(-x * 9)) * Math.min(1, x * 200) * Math.exp(-x * 1.5), i % 2 ? .5 : -.5)));
  [[.5, 659.3], [1.5, 587.3], [2, 523.3], [3, 440], [4.5, 523.3], [6, 587.3], [6.5, 493.9]].forEach(([t, f]) => nota(t * q, .5, (x) => .11 * (Math.sin(P * f * x + .15 * Math.sin(P * 5 * x)) + .4 * Math.sin(P * 2 * f * x)) * Math.min(1, x * 60) * Math.exp(-x * 4), 0));
  return b;
}

export { criarMixer, ESTILOS, batidaExemplo };
