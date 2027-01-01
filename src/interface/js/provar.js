// Ouvir um pedaço antes de escolher. Uma opção por vez, e a música que tocava volta depois.
import { t, textoErro } from './nucleo.js';
import * as P from './tocador.js';
import { recado } from './pecas.js';

/** @param {(o: object) => Promise<{ok?: string, erro?: string}>} trecho  prepara o pedaço e devolve o nome dele */
export function provador(trecho) {
  const som = new Audio(), tocava = P.tocando(), nm = (k) => t(`nomes.${k}`);
  let vez = null, relogio = 0;
  const calar = () => { clearTimeout(relogio); som.pause(); if (vez) { vez.textContent = nm('ouvir'); vez.removeAttribute('aria-pressed'); vez = null; } };
  const ouvir = async (b, o) => {
    if (vez === b) return calar();
    calar();
    vez = b; b.textContent = nm('carregando'); b.setAttribute('aria-pressed', 'true');
    const v = await trecho(o);
    if (vez !== b) return;
    if (v.erro) { calar(); if (v.erro !== 'cancelado') recado(textoErro(v)); return; }
    if (P.tocando()) P.pausar();
    som.src = `medusa://trecho/${v.ok}`; som.volume = P.T.mudo ? 0 : P.T.volume;
    // O meio da música diz mais do que o começo.
    som.onloadedmetadata = () => { if (Number.isFinite(som.duration)) som.currentTime = Math.min(60, som.duration * 0.3); };
    som.onended = calar; som.onerror = () => { if (vez === b) { calar(); recado(t('erros.falha-download')); } };
    try { await som.play(); } catch { return; }
    if (vez !== b) return som.pause();
    b.textContent = nm('parar'); relogio = setTimeout(calar, 20000);
  };
  return { ouvir, fim: () => { calar(); som.removeAttribute('src'); if (tocava && !P.tocando()) P.tocar(); } };
}
