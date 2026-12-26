// Pinta o cabelo de uma tira de 8 quadros e devolve um canvas pronto para desenhar.
// Não usa mask-image nem mix-blend-mode: a cor nunca sai achatada, deslocada ou sem efeito.
// base e cabelo: <img> já carregadas (use await img.decode()). cor: qualquer cor CSS resolvida, como '#8ba6c4'.
function pintarCabelo(base, cabelo, cor) {
  const w = base.naturalWidth, h = base.naturalHeight;
  const novo = () => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const tinta = novo(), t = tinta.getContext('2d');
  t.drawImage(base, 0, 0);
  t.globalCompositeOperation = 'multiply';
  t.fillStyle = cor;
  t.fillRect(0, 0, w, h);
  t.globalCompositeOperation = 'destination-in';
  t.drawImage(cabelo, 0, 0, w, h);
  const saida = novo(), s = saida.getContext('2d');
  s.drawImage(base, 0, 0);
  s.globalCompositeOperation = 'source-atop';
  s.drawImage(tinta, 0, 0);
  return saida;
}

// Desenha um quadro (0 a 7) no canvas da barra. O pé da personagem fica no pé do canvas.
function desenharQuadro(canvas, tira, quadro) {
  const c = canvas.getContext('2d'), w = tira.width / 8, h = tira.height;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.imageSmoothingQuality = 'high';
  c.drawImage(tira, quadro * w, 0, w, h, 0, 0, canvas.width, canvas.height);
}

if (typeof module !== 'undefined') module.exports = { pintarCabelo, desenharQuadro };

export { pintarCabelo, desenharQuadro };
