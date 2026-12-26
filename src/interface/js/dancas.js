// As danças da Medusa: nomes, arquivos e a conta do quadro pela batida. Sem tela, para dar para testar.
// Cada dança tem 144 quadros de 480 x 480, em 3 folhas de 8 colunas por 6 linhas, e vale 4 batidas.
export const QUADROS = 144, POR_FOLHA = 48, COLUNAS = 8, LADO = 480, POR_BATIDA = 36;
export const DANCAS = ['medusa-hakari', 'medusa-halloween', 'medusa-coracao', 'medusa-gravata-preta'];
export const TODAS = 'medusa-todas';
export const eDanca = (a) => a === TODAS || DANCAS.includes(a);
export const dancasDe = (a) => (a === TODAS ? DANCAS : DANCAS.includes(a) ? [a] : []);
// A partir da pasta da interface: o preparo roda em outro lugar, com outro endereço de base.
export const folhaDe = (d, qual) => `/arte/dancas/${d}-${qual}.webp`;
// O que a boneca ocupa no quadro, somando os 144: esquerda, topo, direita e pé.
export const CAIXAS = { 'medusa-hakari': [110, 57, 354, 441], 'medusa-halloween': [78, 55, 394, 442], 'medusa-coracao': [93, 52, 373, 441], 'medusa-gravata-preta': [92, 58, 371, 441] };
export const formaDe = (d) => { const [a, b, c, e] = CAIXAS[d]; return { x: a / LADO, y: b / LADO, w: (c - a) / LADO, h: (e - b) / LADO, prop: (c - a) / (e - b) }; };
/**
 * O pedaço guardado de cada quadro, em pontos do monitor, quando o quadro inteiro tem este lado: só a boneca e a sombra dela.
 * ox e oy dizem onde ele começa dentro do quadro. Tudo em números inteiros, para o desenho não tremer nem borrar.
 */
export function medidaDe(d, lado) {
  const k = lado / LADO, s = lado / 360, [a, b, c, e] = CAIXAS[d], borra = 14 * s, longe = 2.4 * borra, desce = 8 * s;
  const ox = Math.floor(a * k - longe), oy = Math.floor(b * k - longe + desce);
  return { lado, ox, oy, w: Math.ceil(c * k + longe) - ox, h: Math.ceil(e * k + longe + desce) - oy, sombra: `drop-shadow(0 ${desce.toFixed(2)}px ${borra.toFixed(2)}px rgba(6,8,12,.35))` };
}
// Quanto a dança ocupa na memória, em bytes.
export const pesoDe = (d, lado, saltar = 1) => { const m = medidaDe(d, lado); return m.w * m.h * 4 * QUADROS / saltar; };

// Até a batida da música ser medida.
export const SEM_RITMO = { bpm: 100, inicio: 0 };
const resto = (x, n) => ((x % n) + n) % n;
// Música rápida demais dança na metade; lenta demais, no dobro.
export const passoDa = (bpm) => (bpm > 170 ? 0.5 : bpm < 85 ? 2 : 1);
// Ponto da dança, de 0 a 144, com fração.
export const pontoDaDanca = (segundos, { bpm, inicio }) => resto((segundos - inicio) * bpm / 60 * passoDa(bpm) * POR_BATIDA, QUADROS);
export const quadroDe = (ponto, batidas = 0) => Math.floor(resto(ponto + batidas * POR_BATIDA + 1e-6, QUADROS));

/**
 * Leva a dança de um instante ao outro da música. Se o ritmo ou a música mudou, ela alcança a batida nova
 * acelerando ou segurando um pouco, sem pular quadro nem andar para trás.
 * e: { ponto, vel, antes } da última vez, ou null. dt: segundos passados, usado só quando a música pulou.
 */
export function andar(e, segundos, ritmo, dt) {
  const alvo = pontoDaDanca(segundos, ritmo), vel = ritmo.bpm / 60 * passoDa(ritmo.bpm) * POR_BATIDA;
  if (!e) return { ponto: alvo, vel, antes: segundos };
  const d = segundos - e.antes, t = Math.max(0, d >= 0 && d < 0.5 ? d : Math.min(dt, 0.5));
  const v = vel + (e.vel - vel) * Math.exp(-t / 0.4), livre = e.ponto + v * t;
  // Basta cair na mesma batida: a diferença nunca passa de meia batida da dança.
  const falta = resto(alvo - livre + POR_BATIDA / 2, POR_BATIDA) - POR_BATIDA / 2;
  const ajuste = Math.max(-0.7 * v * t, Math.min(0.7 * v * t, falta * (1 - Math.exp(-t / 0.25))));
  return { ponto: resto(livre + ajuste, QUADROS), vel: v, antes: segundos };
}

/* ---------- onde cada uma dança ---------- */
// x, y e altura em % da janela; lado -1 espelha; fase 1 começa na metade do GIF. Os 8 primeiros são do layout.
export const PONTOS = [[21.5, 18, 21, 1, 0], [35.5, 20, 14, -1, 1], [70, 17, 17, 1, 1], [86, 14, 25, -1, 0], [27, 65, 24, -1, 1], [40.5, 72, 16, 1, 0], [65, 71, 17, -1, 0], [80.5, 64, 25, 1, 1], [53, 14, 13, 1, 1]];
export const QUAIS = { poucas: [0, 3, 5], medio: [0, 3, 4, 7, 8], muitas: [0, 1, 2, 3, 4, 5, 6, 7] };
// Ponto da dança de cada lugar, em batidas inteiras: vizinhas em poses diferentes, sempre na mesma batida.
export const BATIDAS = [0, 1, 2, 1, 3, 2, 3, 2, 2];
// Em "Todas juntas": quem dança em cada lugar, na ordem de QUAIS, sem duas iguais lado a lado.
const QUEM = { poucas: [0, 1, 2], medio: [0, 3, 1, 2, 1], muitas: [0, 1, 2, 3, 0, 1, 2, 3] };
export const quemDanca = (a, quantos, ordem) => (a !== TODAS ? a : DANCAS[(QUEM[quantos] ?? QUEM.medio)[ordem]]);
// A boneca ocupa só o meio do quadro. O lugar do layout vale para ela, e o quadro cresce em volta.
// Alturas quase iguais viram a mesma: as bonecas dividem os mesmos quadros prontos.
const IGUAIS = { 24: 25, 16: 17 };
export const lugarDe = ([x, y, a]) => { const alt = IGUAIS[a] ?? a; return [x - alt * 0.12, y - alt * 0.16 - (alt - a) / 2, alt * 1.32]; };

/* ---------- "Única": uma só, no lugar que a pessoa escolher ---------- */
// x e y vão de 0 (encostada em um lado) a 1 (encostada no outro), e alt é a altura dela, em parte da janela.
// Assim ela fica no mesmo canto em qualquer tamanho de janela e nunca sai da tela.
export const ALT = { min: 0.15, max: 0.65, normal: 0.36 };
const entre = (v, a, b) => Math.max(a, Math.min(b, v));
export const unicaValida = (u) => Boolean(u) && ['x', 'y', 'alt'].every((k) => Number.isFinite(u[k])) && u.x >= 0 && u.x <= 1 && u.y >= 0 && u.y <= 1 && u.alt >= ALT.min && u.alt <= ALT.max;
export const UNICA = { x: 0.97, y: 0.74, alt: ALT.normal };
// Caixa da boneca na janela, em pontos. forma: largura dividida pela altura.
export function caixaDa({ x, y, alt }, w, a, forma) {
  const h = Math.min(entre(alt, ALT.min, ALT.max) * a, a, w / forma), l = h * forma;
  return { x: entre(x, 0, 1) * (w - l), y: entre(y, 0, 1) * (a - h), w: l, h };
}
// O contrário: de um canto em pontos para o que é guardado.
export function deCaixa(px, py, alt, w, a, forma) {
  const c = caixaDa({ x: 0, y: 0, alt }, w, a, forma), f = (v, n) => (n > 0.5 ? entre(v / n, 0, 1) : 0);
  return { x: f(px, w - c.w), y: f(py, a - c.h), alt: entre(alt, ALT.min, ALT.max) };
}
// Muda o tamanho sem tirar o meio do lugar, até onde a janela deixa.
export function comAltura(u, alt, w, a, forma) {
  const c = caixaDa(u, w, a, forma), n = caixaDa({ ...u, alt }, w, a, forma);
  return deCaixa(c.x + (c.w - n.w) / 2, c.y + (c.h - n.h) / 2, alt, w, a, forma);
}
// Os seis lugares, dentro de uma área da janela: três colunas e duas linhas.
export function lugarNaArea(col, lin, area, alt, w, a, forma) {
  const c = caixaDa({ x: 0, y: 0, alt }, w, a, forma);
  return deCaixa(area.x + (area.w - c.w) * col / 2, area.y + (area.h - c.h) * lin, alt, w, a, forma);
}
