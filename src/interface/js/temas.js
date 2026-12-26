// Aplica tema, cor de destaque e papel de parede. Contas iguais às do layout aprovado.
import { E } from './nucleo.js';
import { animacao, flores, temGif } from './flores.js';

// O fundo animado se liga aqui. A bolinha usa os temas sem ele.
let aoAplicar = () => {};
export const ligarFundo = (f) => { aoAplicar = f; };
// Quem desenha em canvas precisa saber quando a cor mudou.
const avisados = [];
export const aoMudarTema = (f) => { avisados.push(f); };

let CORES;
export const carregarCores = async () => { CORES = (await (await fetch('cores.json')).json()).temas; };
export const MEDUSAS = ['Noite', 'Nord', 'Azul', 'Amarelo', 'Verde', 'Vermelho', 'Roxo', 'Rosa'];
export const CLASSICOS = ['Vidro', 'Colloid', 'Preto', 'Nord', 'Dracula', 'Gruvbox', 'Everforest', 'Catppuccin'];
export const temClaro = (tema) => Boolean(CORES[tema]?.claro);

const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
const mix = (x, y, k) => `rgb(${rgb(x).map((n, i) => Math.round(n * k + rgb(y)[i] * (1 - k))).join(',')})`;
const lum = (x) => { const [r, g, b] = rgb(x).map((n) => { n /= 255; return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export function coresDe(tema, claro, cor) {
  const base = CORES[tema] ?? CORES['Medusa Noite'];
  const c = claro && Boolean(base.claro);
  const { variaveis, destaques } = base[c ? 'claro' : 'escuro'];
  const v = { ...variaveis };
  if (cor >= 0 && destaques[cor]) {
    const ac = destaques[cor], at = lum(ac) > 0.18 ? '#14121a' : '#ffffff';
    Object.assign(v, { ac, at, sel: ac, selt: at, pt: mix(ac, v.fd, c ? 0.3 : 0.36), po: c ? mix(ac, v.fd, 0.55) : v.po, pc: c ? '#ffffff' : ac });
  }
  return { v, destaques, claro: c, puro: tema === 'Vidro' && !c };
}

export function aplicarTema() {
  const { tema, claro, cor, fundo, escurecer, embacado, papelV } = E.config;
  const k = coresDe(tema, claro, cor);
  const raiz = document.documentElement;
  for (const [n, x] of Object.entries(k.v)) raiz.style.setProperty(`--${n}`, x);
  raiz.style.colorScheme = k.claro ? 'light' : 'dark';
  raiz.classList.toggle('claro', k.claro);
  avisados.forEach((f) => f());
  const flor = fundo === 'Flores';
  const base = flor ? 0.06 : k.puro ? 0 : k.claro ? 0.66 : 0.5;
  raiz.style.setProperty('--veu', `rgba(${rgb(k.v.fd).join(',')},${(base + (1 - base) * (escurecer / 100) * (k.puro ? 1 : 0.4)).toFixed(2)})`);
  raiz.style.setProperty('--embacado', `${embacado}px`);
  const area = document.getElementById('fundo');
  if (!area) return k;
  const lisa = flor && animacao() !== 'parado';
  const marca = flor ? `flores${lisa}` : `${fundo}${fundo === 'Minha' ? papelV : ''}`;
  if (area.dataset.marca !== marca) {
    area.dataset.marca = marca;
    if (flor) area.replaceChildren(flores({ lisa }));
    else {
      const i = new Image();
      i.alt = '';
      i.src = fundo === 'Minha' ? `medusa://papel/${papelV}` : `arte/fundos/w_${fundo.toLowerCase()}.svg`;
      area.replaceChildren(i);
    }
  }
  raiz.classList.toggle('danca', temGif());
  aoAplicar();
  return k;
}
export { flores };
