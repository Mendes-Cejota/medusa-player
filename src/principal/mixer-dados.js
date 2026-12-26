// Ajustes do Medusa Mixer, guardados pelo identificador da música em medusa-dados/mixer.json.
import fs from 'node:fs';
import path from 'node:path';
import { gravarSeguro } from './arquivos.js';

const num = (v, min, max, padrao) => (Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : padrao);
export const FAIXAS = ['grave', 'batida', 'corpo', 'voz', 'brilho'], EFEITOS = ['soco', 'vinil', 'ambiente'];
export function limparAjuste(a) {
  const o = a && typeof a === 'object' ? a : {};
  const r = { estilo: typeof o.estilo === 'string' ? o.estilo.slice(0, 80) : 'Original', giro: [0, 8, 9].includes(o.giro) ? o.giro : 0, tempo: num(o.tempo, 4, 20, 10) };
  for (const f of FAIXAS) r[f] = num(o[f], -12, 12, 0);
  for (const e of EFEITOS) r[e] = num(o[e], 0, 100, 0);
  return r;
}
export function limparMixer(d) {
  const o = d && typeof d === 'object' ? d : {};
  const musicas = {};
  for (const [id, a] of Object.entries(o.musicas ?? {}).slice(0, 20000)) if (/^[\w-]{1,64}$/.test(id) && id !== '__proto__') musicas[id] = limparAjuste(a);
  const minhas = (Array.isArray(o.minhas) ? o.minhas : []).slice(0, 200).filter((m) => m && /^[\w-]{1,64}$/.test(m.id) && typeof m.nome === 'string' && m.nome.trim()).map((m) => ({ id: m.id, nome: m.nome.trim().slice(0, 60), ajuste: limparAjuste(m.ajuste) }));
  return { ligado: o.ligado !== false, geral: limparAjuste(o.geral), musicas, minhas, minha: o.minha ? limparAjuste(o.minha) : null, avisouFone: Boolean(o.avisouFone) };
}

export class MixerDados {
  constructor(pasta) {
    this.arquivo = path.join(pasta, 'mixer.json');
    let d = {};
    try { d = JSON.parse(fs.readFileSync(this.arquivo, 'utf8')); } catch { /* primeira vez: começa em Original */ }
    this.d = limparMixer(d);
    this._vez = Promise.resolve();
  }
  por(d) { this.d = limparMixer(d); clearTimeout(this._t); this._t = setTimeout(() => this.agora(), 300); }
  agora() { clearTimeout(this._t); this._t = null; this._vez = this._vez.then(() => gravarSeguro(this.arquivo, JSON.stringify(this.d, null, 1))).catch((e) => console.error('mixer', e.message)); return this._vez; }
  terminar() { return this._t ? this.agora() : this._vez; }
}
