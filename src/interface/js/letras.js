// O que Baixar e Tocando agora têm em comum sobre letras.
import { E, t } from './nucleo.js';
import { IDIOMAS_LETRA, paraOnde } from './letra-base.js';

export const M = () => window.medusa.letra;
export const doApp = () => ({ 'pt-BR': 'pt', en: 'en', es: 'es' })[E.config.idioma];
// Para qual idioma traduzir: a última escolha, o idioma do app, ou o primeiro possível.
export function alvoDe(idioma) {
  const l = idioma ? paraOnde(idioma) : IDIOMAS_LETRA;
  return [E.config.letraPara, doApp(), 'pt'].find((x) => l.includes(x)) ?? l[0];
}
export const resumo = (l) => (l.instrumental ? t('letra.instrumental') : t(l.idioma ? 'letra.resumo' : 'letra.resumoSem', { lingua: l.idioma ? t(`letra.lingua.${l.idioma}`) : '', tempo: t(l.tempos ? 'letra.comTempo' : 'letra.semTempo') }));
export const primeiras = (l, n = 3) => l.linhas.filter(Boolean).slice(0, n);
export const paraSalvar = (l) => ({ linhas: l.linhas, tempos: l.tempos, instrumental: Boolean(l.instrumental), duracao: l.duracao, origem: l.origem, fonte: l.fonte ?? null, idioma: l.idioma ?? null });
