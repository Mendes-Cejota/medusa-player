// Contas de lugar da bolinha. Sem janelas aqui, para poder testar com qualquer arranjo de monitores.
export const LADOS = ['esq', 'topo', 'dir'];
const MARGEM = 12, SEM_FONE = 27, SEM_PERSONAGEM = 32;
// A janela tem só o tamanho do que aparece, para não bloquear cliques em volta.
// quem: há personagem em cima da linha de progresso da gavetinha.
export function tamanho(lado, aberta, fone, area, quem = true) {
  if (lado === 'topo') return aberta ? { w: Math.min(820, area.width - 24), h: 168 - (quem ? 0 : SEM_PERSONAGEM), raio: 0 } : { w: 56, h: 30, raio: 0 };
  return aberta ? { w: 84, h: 383 - (fone ? 0 : SEM_FONE), raio: 42 } : { w: 54, h: 54, raio: 27 };
}

export function posicao({ lado, y = 0.5 }, aberta, fone, area, quem = true) {
  const t = tamanho(lado, aberta, fone, area, quem);
  if (lado === 'topo') return { x: Math.round(area.x + (area.width - t.w) / 2), y: area.y, width: t.w, height: t.h, raio: t.raio };
  const centro = area.y + area.height * y;
  return { x: lado === 'esq' ? area.x + MARGEM : area.x + area.width - t.w - MARGEM, y: Math.round(Math.max(area.y + 4, Math.min(area.y + area.height - t.h - 4, centro - t.h / 2))), width: t.w, height: t.h, raio: t.raio };
}

// As três áreas de encaixe de um monitor.
export function zonas(area) {
  const h = Math.min(350, area.height - 180), y = Math.round(area.y + (area.height - h) / 2), w = Math.min(450, area.width - 340);
  return {
    esq: { x: area.x + 14, y, width: 130, height: h }, dir: { x: area.x + area.width - 144, y, width: 130, height: h },
    topo: { x: Math.round(area.x + (area.width - w) / 2), y: area.y + 12, width: w, height: 96 }
  };
}
const distancia = (r, p) => Math.hypot(Math.max(r.x - p.x, 0, p.x - r.x - r.width), Math.max(r.y - p.y, 0, p.y - r.y - r.height));
export const telaDoPonto = (telas, p) => [...telas].sort((a, b) => distancia(a.bounds, p) - distancia(b.bounds, p))[0];
export function encaixe(telas, p) {
  const tela = telaDoPonto(telas, p), z = zonas(tela.area);
  const lado = LADOS.map((l) => [l, distancia(z[l], p)]).sort((a, b) => a[1] - b[1])[0][0];
  return { tela, lado, y: alturaDe(tela.area, p.y) };
}
export const alturaDe = (area, y) => Math.max(0.04, Math.min(0.96, (y - area.y) / area.height));
// Onde a janela do app abre: no lugar de antes, se a faixa de cima dela aparece em algum monitor; senão, no centro do escolhido.
export function lugarDaJanela(j, telas, tela) {
  const width = Math.min(j.width, tela.area.width), height = Math.min(j.height, tela.area.height);
  if (Number.isFinite(j.x) && Number.isFinite(j.y)) {
    const visivel = telas.some(({ bounds: b }) => Math.min(j.x + j.width, b.x + b.width) - Math.max(j.x, b.x) >= 120 && j.y >= b.y - 8 && j.y <= b.y + b.height - 60);
    if (visivel) return { x: j.x, y: j.y, width: j.width, height: j.height };
  }
  return { x: Math.round(tela.area.x + (tela.area.width - width) / 2), y: Math.round(tela.area.y + (tela.area.height - height) / 2), width, height };
}
