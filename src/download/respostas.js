// O que o YouTube já respondeu sobre cada vídeo. Serve para baixar, para a letra (descrição e legendas) e para a foto (canal), sem perguntar de novo.
// Fica só neste computador, e sai sozinho depois de uma semana.
import fsp from 'node:fs/promises';
import path from 'node:path';

const MINUTO = 60000, GUARDA = 7 * 864e5, MAXIMO = 400, SEM_PRAZO = 10 * MINUTO, MARGEM = 15 * MINUTO;
const ID = /^[\w-]{11}$/;
const prazo = (url) => Number(/[?&/]expire[=/](\d{10})(?!\d)/.exec(url ?? '')?.[1]) * 1000 || null;
/** Até quando os endereços da resposta valem. Sem prazo escrito neles, só alguns minutos. */
export function venceEm(j, em = Date.now()) {
  const l = (j.formats ?? []).map((f) => prazo(f.url ?? f.manifest_url)).filter(Boolean);
  return l.length ? Math.min(...l) - MARGEM : em + SEM_PRAZO;
}
/** As legendas têm prazo próprio. */
export const legendaVale = (j, k) => { const l = (j.subtitles?.[k] ?? []).map((f) => prazo(f.url)).filter(Boolean); return l.length > 0 && Math.min(...l) - MINUTO > Date.now(); };

export class Respostas {
  constructor(pasta) { this.pasta = pasta; this.n = 0; }
  arquivo(id) { return path.join(this.pasta, `${id}.json`); }
  async guardar(j) {
    if (!ID.test(j?.id ?? '') || j.is_live) return;
    try {
      await fsp.mkdir(this.pasta, { recursive: true });
      // As legendas automáticas são enormes e não servem para nada aqui.
      const { automatic_captions, requested_subtitles, heatmap, ...resto } = j, p = this.arquivo(j.id), tmp = `${p}.${++this.n}.tmp`;
      await fsp.writeFile(tmp, JSON.stringify({ ...resto, medusa: { em: Date.now(), vence: venceEm(j) } }));
      await fsp.rename(tmp, p);
      if (this.n % 50 === 0) await this.limpar();
    } catch (e) { console.error('respostas', e.message); }
  }
  /** A última resposta, mesmo vencida: descrição, canal e nomes das legendas continuam valendo. */
  async ler(id) {
    if (!ID.test(id ?? '')) return null;
    try { const j = JSON.parse(await fsp.readFile(this.arquivo(id), 'utf8')); return j.id === id && Number.isFinite(j.medusa?.em) && Date.now() - j.medusa.em < GUARDA ? j : null; } catch { return null; }
  }
  /** Só a que ainda serve para baixar. */
  async viva(id) { const j = await this.ler(id); return j && !j.medusa.curta && Date.now() < j.medusa.vence ? j : null; }
  async limpar() {
    const l = [];
    for (const n of await fsp.readdir(this.pasta).catch(() => [])) {
      const p = path.join(this.pasta, n);
      if (!ID.test(n.replace(/\.json$/, ''))) { if (n.endsWith('.tmp')) { const s = await fsp.stat(p).catch(() => null); if (s && Date.now() - s.mtimeMs > 36e5) await fsp.rm(p, { force: true }); } continue; }
      const j = await this.ler(n.slice(0, -5));
      if (!j) { await fsp.rm(p, { force: true }); continue; }
      l.push([j.medusa.em, p]);
      // Vencida, os endereços do áudio só ocupam espaço.
      if (!j.medusa.curta && Date.now() > j.medusa.vence) { const { formats, requested_formats, requested_downloads, ...resto } = j; await fsp.writeFile(p, JSON.stringify({ ...resto, medusa: { ...j.medusa, curta: true } })).catch(() => {}); }
    }
    for (const [, p] of l.sort((a, b) => b[0] - a[0]).slice(MAXIMO)) await fsp.rm(p, { force: true });
  }
}
