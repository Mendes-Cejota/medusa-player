// O único caminho até o YouTube. Um pedido de cada vez no app inteiro e, quando o site limita a internet da pessoa, nenhum.
// A espera cresce a cada bloqueio, fica guardada ao fechar o app e só volta ao começo quando uma música baixa.
import fs from 'node:fs';
import path from 'node:path';

const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
// Um bloqueio que este controle já contou: quem recebe o erro não conta de novo.
const preso = (codigo) => Object.assign(erro(codigo), { contado: true });
const ESPERAS = [5, 15, 30, 60, 120], BOTAO = 3, DEVAGAR = 30, ESQUECE = 24 * 60; // minutos
const PESO = { pessoa: 0, fila: 1, fundo: 2 };
/** O YouTube limitou a internet da pessoa. Não é vídeo removido, falta de internet nem módulo antigo. */
export const LIMITOU = new Set(['youtube-bloqueou', 'site-espere']);

export class Controle {
  /** @param {{pasta?: string|null, minuto?: number, folga?: number[], ocupado?: () => boolean}} op  ocupado: ainda há downloads do YouTube? */
  constructor(op = {}) {
    Object.assign(this, { pasta: null, minuto: 60000, folga: [5000, 10000], ocupado: () => false }, op);
    this.arquivo = this.pasta && path.join(this.pasta, 'espera-youtube.json');
    this.d = { vezes: 0, ultima: 0, ate: 0, devagarAte: 0 };
    if (this.arquivo) try { const g = JSON.parse(fs.readFileSync(this.arquivo, 'utf8')); for (const k of Object.keys(this.d)) if (Number.isFinite(g[k]) && g[k] >= 0) this.d[k] = g[k]; } catch { /* nunca bloqueou */ }
    // Relógio do computador mexido: a espera nunca passa da maior.
    this.d.ate = Math.min(this.d.ate, Date.now() + ESPERAS.at(-1) * this.minuto);
    this.fila = []; this.andando = false; this.ultimoPedido = 0; this.ouvintes = { mudou: [], livre: [] };
    if (this.bloqueado()) this._marcar();
  }
  ao(ev, f) { this.ouvintes[ev].push(f); }
  _avisar(ev) { for (const f of this.ouvintes[ev]) f(); }
  _guardar() {
    if (!this.arquivo) return;
    try { fs.writeFileSync(`${this.arquivo}.tmp`, JSON.stringify(this.d)); fs.renameSync(`${this.arquivo}.tmp`, this.arquivo); } catch (e) { console.error('controle', e.message); }
  }

  /* ---------- bloqueio ---------- */
  bloqueado() { return Date.now() < this.d.ate; }
  falta() { return Math.max(0, this.d.ate - Date.now()); }
  /** Depois de liberar, o app continua mais devagar por um tempo. */
  devagar() { return this.d.vezes > 0 || Date.now() < this.d.devagarAte; }
  /** Nulo quando está liberado. tentarEm: a partir de quando o botão "Tentar agora" vale. */
  situacao() { return this.bloqueado() ? { ate: this.d.ate, tentarEm: Math.min(this.d.ate, this.d.ultima + BOTAO * this.minuto) } : null; }
  bloqueou() {
    if (this.bloqueado()) return;
    const agora = Date.now();
    if (agora - this.d.ultima > ESQUECE * this.minuto) this.d.vezes = 0;
    this.d.ultima = agora;
    this.d.ate = agora + ESPERAS[Math.min(this.d.vezes++, ESPERAS.length - 1)] * this.minuto;
    this._guardar();
    this._marcar();
    // Quem esperava a vez não chega a pedir.
    for (const x of this.fila.splice(0)) x.falha(preso(x.peso === PESO.fundo ? 'youtube-depois' : 'youtube-bloqueou'));
    this._avisar('mudou');
  }
  tentarAgora() {
    const s = this.situacao();
    if (!s) return;
    if (Date.now() < s.tentarEm) throw erro('pedido-invalido');
    this._liberar();
  }
  /** Uma música baixou até o fim. */
  baixou() {
    if (!this.d.vezes && !this.d.ate) return;
    Object.assign(this.d, { vezes: 0, ate: 0, devagarAte: Date.now() + DEVAGAR * this.minuto });
    clearTimeout(this._t);
    this._guardar();
    this._avisar('mudou');
  }
  _liberar() { clearTimeout(this._t); this.d.ate = 0; this._guardar(); this._avisar('mudou'); this.talvezLivre(); }
  // Em passos curtos: o computador pode dormir no meio, e um relógio comprido acordaria atrasado.
  _marcar() { clearTimeout(this._t); this._t = setTimeout(() => (this.bloqueado() ? this._marcar() : this._liberar()), Math.min(this.falta(), 30000) + 1); this._t.unref?.(); }

  /* ---------- a vez de cada um ---------- */
  /** Letra e foto só falam com o YouTube sem bloqueio e sem downloads pela frente. */
  podeFundo() { return !this.bloqueado() && !this.ocupado(); }
  talvezLivre() { if (this.podeFundo()) this._avisar('livre'); }
  /**
   * Faz um pedido ao YouTube quando chegar a vez dele. prioridade: 'pessoa' (está olhando), 'fila' (downloads) ou 'fundo' (letra e foto).
   * Bloqueado, devolve o erro na hora, sem nenhum pedido.
   */
  async usar(f, { sinal, prioridade = 'pessoa' } = {}) {
    const fundo = prioridade === 'fundo', conferir = () => {
      if (sinal?.aborted) throw erro('cancelado');
      if (fundo && !this.podeFundo()) throw erro('youtube-depois');
      if (this.bloqueado()) throw preso('youtube-bloqueou');
    };
    conferir();
    if (fundo) { const [de, ate] = this.folga, falta = this.ultimoPedido + de + Math.random() * (ate - de) - Date.now(); if (falta > 0) { await dormir(falta, sinal); conferir(); } }
    await this._vez(PESO[prioridade] ?? 0, sinal);
    try {
      conferir();
      return await f();
    } catch (e) {
      if (LIMITOU.has(e.codigo) && !e.contado) { this.bloqueou(); e.contado = true; }
      throw e;
    } finally { this.ultimoPedido = Date.now(); this._passar(); }
  }
  _vez(peso, sinal) {
    if (!this.andando) { this.andando = true; return Promise.resolve(); }
    return new Promise((ok, falha) => {
      const x = { peso, ok: () => { sinal?.removeEventListener('abort', sair); ok(); }, falha: (e) => { sinal?.removeEventListener('abort', sair); falha(e); } };
      const sair = () => { const i = this.fila.indexOf(x); if (i >= 0) { this.fila.splice(i, 1); falha(erro('cancelado')); } };
      sinal?.addEventListener('abort', sair, { once: true });
      const onde = this.fila.findIndex((y) => y.peso > peso);
      if (onde < 0) this.fila.push(x); else this.fila.splice(onde, 0, x);
    });
  }
  _passar() { const x = this.fila.shift(); if (x) x.ok(); else this.andando = false; }
  parar() { clearTimeout(this._t); }
}
const dormir = (ms, sinal) => new Promise((ok) => { const t = setTimeout(ok, ms); sinal?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
