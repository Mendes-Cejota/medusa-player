// Com alguém dançando atrás, o vidro dos painéis seria embaçado de novo a cada quadro, na janela inteira.
// Aqui o fundo é embaçado uma vez só, e os painéis mostram o pedaço que está atrás deles.
import { FLORES } from './flores.js';

const MENOR = 10, EMBACA = 28;
let atual = '', url = null, vez = 0;

function largar() {
  vez++; atual = '';
  document.documentElement.classList.remove('vidro-fixo');
  document.documentElement.style.removeProperty('--camada');
  if (url) URL.revokeObjectURL(url);
  url = null;
}
const abrir = (src) => new Promise((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = falha; i.src = src; });

async function pintar(cor, img) {
  const w = Math.max(8, Math.round(innerWidth / MENOR)), a = Math.max(8, Math.round(innerHeight / MENOR)), folga = Math.ceil(EMBACA / MENOR * 3);
  // A sobra em volta evita borda escura no embaçado.
  const o = new OffscreenCanvas(w + 2 * folga, a + 2 * folga), c = o.getContext('2d');
  c.fillStyle = cor('--fd'); c.fillRect(0, 0, o.width, o.height);
  let i = img;
  if (!i) {
    const g = c.createLinearGradient(0, 0, o.width, o.height);
    g.addColorStop(0, cor('--fd')); g.addColorStop(1, cor('--br'));
    c.fillStyle = g; c.fillRect(0, 0, o.width, o.height);
    const estilo = ['ac', 'po', 'pt', 'pc'].map((n) => `.f-${n}{fill:${cor(`--${n}`)}}`).join(''), s = `${FLORES.slice(0, FLORES.indexOf('</g>') + 4)}</svg>`.replace('>', ` width="1600" height="1000"><style>${estilo}</style>`), u = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' }));
    try { i = await abrir(u); } finally { URL.revokeObjectURL(u); }
  }
  // Como na tela: 5% maior de cada lado, cobrindo tudo.
  const lw = i.naturalWidth || 1600, la = i.naturalHeight || 1000, k = Math.max(w * 1.1 / lw, a * 1.1 / la);
  c.drawImage(i, folga + (w - lw * k) / 2, folga + (a - la * k) / 2, lw * k, la * k);
  c.fillStyle = cor('--veu'); c.fillRect(0, 0, o.width, o.height);
  const p = new OffscreenCanvas(w, a), x = p.getContext('2d');
  x.filter = `blur(${EMBACA / MENOR}px) saturate(1.35)`;
  x.drawImage(o, -folga, -folga);
  return p.convertToBlob();
}

export async function vidroFixo(ligado) {
  if (!ligado) { if (atual) largar(); return; }
  const e = getComputedStyle(document.documentElement), cor = (n) => e.getPropertyValue(n).trim(), img = document.querySelector('#fundo>img');
  const marca = [innerWidth, innerHeight, img?.src ?? 'flores', ...['--fd', '--br', '--ac', '--po', '--pt', '--pc', '--veu'].map(cor)].join('|');
  if (marca === atual) return;
  atual = marca;
  const eu = ++vez;
  try {
    if (img && !(img.complete && img.naturalWidth)) await img.decode();
    const nova = URL.createObjectURL(await pintar(cor, img));
    await abrir(nova);
    if (eu !== vez) return URL.revokeObjectURL(nova);
    document.documentElement.style.setProperty('--camada', `url("${nova}") 0 0/100vw 100vh fixed`);
    document.documentElement.classList.add('vidro-fixo');
    if (url) URL.revokeObjectURL(url);
    url = nova;
  } catch (x) { if (eu === vez) { console.error('vidro', x?.message ?? 'imagem'); largar(); } }
}
