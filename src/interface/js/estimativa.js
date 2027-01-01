// Quanto uma fila deve demorar. A mesma conta serve à fila e à tela.
export const PAUSA = [5, 10], PAUSA_LONGA = [10, 20], MUITAS = 50, BAIXAR = 12;
const meio = ([a, b]) => (a + b) / 2;
/** faltam: músicas que ainda vão baixar. total: tamanho da playlist. Em segundos. */
export const segundosPara = (faltam, { total = faltam, devagar = false, cada = BAIXAR } = {}) => (faltam > 0 ? Math.round(faltam * cada + Math.max(0, faltam - 1) * meio(devagar || total > MUITAS ? PAUSA_LONGA : PAUSA)) : 0);
