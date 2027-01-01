// Base da interface: textos, elementos, ícones e estado.
let textos = {};
export const definirTextos = (d) => { textos = d; };
const achar = (k) => k.split('.').reduce((o, p) => o?.[p], textos);

export function t(chave, v = {}) {
  let s = achar(chave);
  if (typeof s !== 'string' && 'n' in v) s = achar(`${chave}_${v.n === 1 ? 'um' : 'outros'}`);
  if (typeof s !== 'string') return Array.isArray(s) ? s : chave;
  return s.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));
}
export const hora = (ms) => new Date(ms).toLocaleTimeString(E.config.idioma, { hour: '2-digit', minute: '2-digit' });
/** O YouTube limitou a internet da pessoa. Não é um erro da música nem do app. */
export const limitou = (r) => ['youtube-bloqueou', 'site-espere'].includes(r?.erro) && Boolean(r.ate);
export const textoErro = (r) => (limitou(r) ? t('limite.erro', { hora: hora(r.ate) }) : t(`erros.${r.erro}`, { detalhe: r.detalhe ?? '' }).trim());

// Cria elementos sem HTML em texto: nada do que vem dos arquivos vira código.
export function h(marca, props = {}, ...filhos) {
  const e = document.createElement(marca);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'estilo') for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...filhos.flat(Infinity).filter((f) => f !== null && f !== undefined && f !== false));
  return e;
}

const D = {
  tocando: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', video: 'M3 6h12v12H3zM15 11l6-4v10l-6-4', brilho: 'M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800zM18.500 15v5M16 17.500h5',
  elo: 'M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1',
  artistas: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.500 20.500c.5-4 3.500-6 7.500-6s7 2 7.500 6', camera: 'M3 8h4l1.800-3h6.400L17 8h4v11H3zM12 10a3.300 3.300 0 1 0 0 6.600 3.300 3.300 0 0 0 0-6.600z',
  inicio: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', buscar: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5', generos: 'M3 5h6l2 3h10v11H3z',
  albuns: 'M4 9h16v12H4zM6 6h12M8 3h8', playlists: 'M4 6h12M4 11h12M4 16h7M19 7v10M19 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', fila: 'M4 6h16M4 12h9M4 18h9M17 11v8l5-4z',
  baixar: 'M12 3v12M7 10l5 5 5-5M4 20h16', discos: 'M3 14h18v6H3zM3 14l3-10h12l3 10M17 17h.01', temas: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.4.3-2.8 1.8-2.800H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10zM7.5 11.500h.01M10.5 7.500h.01M15 7.500h.01',
  papel: 'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 5M16 8.500h.01', esquerda: 'M14 6l-6 6 6 6', direita: 'M10 6l6 6-6 6', aleatorio: 'M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3',
  repetir: 'M4 12V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 12v3a3 3 0 0 1-3 3H4M7 21l-3-3 3-3', som: 'M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6M19.5 6a8 8 0 0 1 0 12', somBaixo: 'M7 9v6h4l5 4V5l-5 4z',
  terminal: 'M3 5h18v14H3zM7 10l3 2.500L7 15M12.5 15H16', lateral: 'M20 5v14M14 12H3M7 8l-4 4 4 4', expandir: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7', coracao: 'M12 20S4 15 4 9.200A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.200C20 15 12 20 12 20z',
  hd: 'M4 4h16v16H4zM4 15h16M16 17.500h.01M8 17.500h3', usb: 'M8 9h8v12H8zM10 9V3h4v6M12 13v4', fora: 'M4 4h16v16H4zM9 9l6 6M15 9l-6 6', mais: 'M12 5v14M5 12h14', xis: 'M6 6l12 12M18 6L6 18', cima: 'M6 14l6-6 6 6', baixo: 'M6 10l6 6 6-6',
  mixer: 'M6 3v7M6 14v7M12 3v3M12 10v11M18 3v10M18 17v4M3.5 12h5M9.5 8h5M15.5 15h5', mudo: 'M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5', lapis: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', musica: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  menos: 'M6 12h12', sair: 'M10 4H5v16h5M9.5 12H20M16 8l4 4-4 4', ninguem: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM6.4 6.400l11.200 11.200',
  sincronizar: 'M4 12a8 8 0 0 1 13.700-5.600L20 8.500M20 4v4.500h-4.500M20 12a8 8 0 0 1-13.700 5.600L4 15.500M4 20v-4.500h4.500', monitor: 'M4 4.500h16v11.500H4zM12 16v4M8.500 20h7', raio: 'M13 2.500L4.500 13.500H11l-1 8L18.500 10H12z', pasta: 'M3.500 7a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z', sobre: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01', certo: 'M5 12.500l4.500 4.500L19 7', flor: 'M12 9.500a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM12 9.500c-2-2-2-6 0-6s2 4 0 6zM12 14.500c-2 2-2 6 0 6s2-4 0-6zM9.500 12c-2-2-6-2-6 0s4 2 6 0zM14.500 12c2-2 6-2 6 0s-4 2-6 0z', parado: 'M9 6v12M15 6v12',
  porAlbum: 'M4 7h11M4 12h7M4 17h7M17 11v8M13 15h8', mover: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  ajustes: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 14.500a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', pontos: 'M5 12h.01M12 12h.01M19 12h.01', nota: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z'
};
const CHEIO = {
  anterior: 'M12 6v12L3 12zM21 6v12l-9-6z', proxima: 'M12 6v12l9-6zM3 6v12l9-6z', pausar: 'M7 5h4v14H7zM13 5h4v14h-4z', tocar: 'M8 5l11 7-11 7z', parar: 'M6 6h12v12H6z',
  fone: 'M3 7a4 4 0 0 1 8 0v13a1.5 1.5 0 0 1-3 0v-9H7a4 4 0 0 1-4-4zM21 7a4 4 0 0 0-8 0v13a1.5 1.5 0 0 0 3 0v-9h1a4 4 0 0 0 4-4z'
};
const NS = 'http://www.w3.org/2000/svg';
export function icone(nome, tam = 20, { traco = 1.9, cheio = false, rotulo } = {}) {
  const s = document.createElementNS(NS, 'svg');
  const c = nome in CHEIO;
  const a = { width: tam, height: tam, viewBox: '0 0 24 24', fill: c || cheio ? 'currentColor' : 'none' };
  if (!c) Object.assign(a, { stroke: 'currentColor', 'stroke-width': nome === 'pontos' ? 3 : traco, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  if (rotulo) Object.assign(a, { role: 'img', 'aria-label': rotulo }); else a['aria-hidden'] = 'true';
  for (const [k, v] of Object.entries(a)) s.setAttribute(k, v);
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', c ? CHEIO[nome] : D[nome]);
  s.append(p);
  return s;
}

export const tempo = (s) => { s = Math.max(0, Math.floor(s || 0)); const hh = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${hh ? `${hh}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`; };
export const chave = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
export function tamanho(b) {
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (b >= 999.5 && i < 4) { b /= 1000; i++; }
  return `${b.toLocaleString(E.config.idioma, { maximumFractionDigits: b < 10 && i > 2 ? 1 : 0 })} ${u[i]}`;
}
export function embaralhar(l) {
  const a = [...l];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* Estado único da interface */
export const E = { deFora: {}, config: {}, bib: null, distro: { nome: '' }, fone: null, tela: 'inicio', dados: {}, versao: '' };
export const dados = () => E.bib?.dados ?? { musicas: {}, albuns: {}, playlists: {}, favoritos: [], historico: [] };
// E.deFora: músicas abertas por "Abrir com", que não estão na biblioteca.
export const musica = (id) => dados().musicas[id] ?? E.deFora[id];
export const pode = (m) => Boolean(m && (m.deFora || (E.bib?.disponivel && !m.ausente)));
export const total = () => Object.keys(dados().musicas).length;
export const ordemNome = (campo) => (a, b) => String(a[campo]).localeCompare(String(b[campo]), E.config.idioma, { sensitivity: 'base', numeric: true });
/** A capa de uma música. Trocou a capa, troca o endereço. */
export const urlCapa = (m) => `medusa://capa/${m.id}?v=${m.capaFoto ?? m.mtime}`;
export const artistaDe = (a) => (a.artista === '*' ? t('albuns.varios') : a.artista);

const ouvintes = {};
export const ao = (ev, f) => { (ouvintes[ev] ??= []).push(f); };
export const avisar = (ev, ...a) => { (ouvintes[ev] ?? []).forEach((f) => f(...a)); };
