// Prepara as danças fora da tela, em segundo plano: cada quadro é reduzido uma vez para o tamanho exato em que aparece,
// já com a sombra, e guardado em folhas menores. As folhas grandes saem da memória logo depois.
import { QUADROS, COLUNAS, LADO, POR_FOLHA, CAIXAS, folhaDe, medidaDe } from './dancas.js';

let valendo = 0;
const PEQ = 90, POUCOS = 48;
const abrir = async (url, op) => { const r = await fetch(url); if (!r.ok) throw new Error('sem arquivo'); return createImageBitmap(await r.blob(), op); };
const canto = (i) => [(i % COLUNAS) * LADO, Math.floor(i / COLUNAS) * LADO];

// Alguns pontos da boneca, para saber se ela está escondida atrás de um painel.
async function pontosDe(folha, [x0, y0, x1, y1]) {
  const o = new OffscreenCanvas(PEQ, PEQ), c = o.getContext('2d', { willReadFrequently: true }), l = [], v = (n) => n / LADO * PEQ;
  c.drawImage(folha, 0, 0, LADO, LADO, 0, 0, PEQ, PEQ);
  const { data } = c.getImageData(0, 0, PEQ, PEQ);
  for (let y = 2; y < PEQ; y += 5) for (let x = 2; x < PEQ; x += 5) if (data[(y * PEQ + x) * 4 + 3] >= 128) l.push([(x - v(x0)) / v(x1 - x0), (y - v(y0)) / v(y1 - y0)]);
  return l;
}

async function dancar({ vez, danca, lados, saltar, parada }) {
  const saida = lados.map((lado) => ({ ...medidaDe(danca, lado), folhas: [] }));
  let pontos = null;
  for (let f = 0; f < (parada ? 1 : QUADROS / POR_FOLHA); f++) {
    if (vez !== valendo) return null;
    const folha = await abrir(folhaDe(danca, f + 1));
    pontos ??= await pontosDe(folha, CAIXAS[danca]);
    const quais = parada ? [0] : Array.from({ length: POR_FOLHA / saltar }, (_, i) => i * saltar);
    const telas = saida.map((s) => { const o = new OffscreenCanvas(s.w * Math.min(COLUNAS, quais.length), s.h * Math.ceil(quais.length / COLUNAS)); return [o, o.getContext('2d')]; });
    for (const [n, q] of quais.entries()) {
      if (vez !== valendo) { folha.close(); return null; }
      const [x, y] = canto(q);
      await Promise.all(saida.map(async (s, i) => {
        // O recorte vem antes da redução: o quadro vizinho nunca entra na conta.
        const b = await createImageBitmap(folha, x, y, LADO, LADO, s.lado === LADO ? {} : { resizeWidth: s.lado, resizeHeight: s.lado, resizeQuality: 'high' });
        const c = telas[i][1], px = (n % COLUNAS) * s.w, py = Math.floor(n / COLUNAS) * s.h;
        c.save();
        c.beginPath(); c.rect(px, py, s.w, s.h); c.clip();
        c.filter = s.sombra;
        c.drawImage(b, px - s.ox, py - s.oy);
        c.restore();
        b.close();
      }));
    }
    folha.close();
    telas.forEach(([o], i) => saida[i].folhas.push(o.transferToImageBitmap()));
  }
  return { pontos, medidas: saida };
}

// As miniaturas de Temas: uma folha pequena, com um de cada três quadros.
async function miniatura({ danca, n }) {
  const o = new OffscreenCanvas(n * COLUNAS, n * POUCOS / COLUNAS), c = o.getContext('2d');
  for (let f = 0; f < QUADROS / POR_FOLHA; f++) {
    const folha = await abrir(folhaDe(danca, f + 1), { resizeWidth: n * COLUNAS, resizeQuality: 'high' }), cada = QUADROS / POUCOS;
    for (let q = 0; q < POR_FOLHA; q += cada) { const i = (f * POR_FOLHA + q) / cada; c.drawImage(folha, (q % COLUNAS) * n, Math.floor(q / COLUNAS) * n, n, n, (i % COLUNAS) * n, Math.floor(i / COLUNAS) * n, n, n); }
    folha.close();
  }
  return o.transferToImageBitmap();
}

let fila = Promise.resolve();
onmessage = ({ data: d }) => {
  if (d.tipo === 'parar') { valendo = 0; return; }
  if (d.tipo === 'dancas') valendo = d.vez;
  // Uma de cada vez: "Todas juntas" nunca abre as quatro folhas grandes ao mesmo tempo.
  fila = fila.then(async () => {
    try {
      if (d.tipo === 'mini') { const img = await miniatura(d); return postMessage({ tipo: 'mini', id: d.id, img }, [img]); }
      const r = d.vez === valendo ? await dancar(d) : null;
      if (r) postMessage({ tipo: 'danca', vez: d.vez, danca: d.danca, ...r }, r.medidas.flatMap((m) => m.folhas)); else postMessage({ tipo: 'nada', vez: d.vez });
    } catch (e) { postMessage({ tipo: 'erro', vez: d.vez, id: d.id, danca: d.danca, erro: e.message }); }
  });
};
