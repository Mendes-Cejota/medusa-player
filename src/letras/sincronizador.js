// Sincronizar letra: ouve a música, alinha com a letra da pessoa e guarda só os tempos. Anda em segundo plano, uma música por vez.
import { palavrasOuvidas, sincronizar } from './sincronizar.js';

const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
const partes = (l) => ({ tempos: l.tempos, conferir: l.conferir ?? [], duracao: l.duracao, ajuste: l.ajuste });

export class Sincronizador {
  /** @param {{bib: () => object, disponivel: () => boolean, escuta: object, avisar: (p: object) => void}} op */
  constructor(op) { Object.assign(this, op); this.andam = new Map(); this.voltas = new Map(); }
  trabalhando() { return this.andam.size > 0; }
  estado(id) { const a = this.andam.get(id); return { parte: a ? a.parte : null, desfazer: this.voltas.has(id) }; }

  /** Começa e volta logo. O andamento e o fim chegam por avisar. */
  async comecar(id) {
    const b = this.bib(), m = b?.dados.musicas[id];
    if (!m || !this.disponivel()) throw erro('disco-fora');
    if (this.andam.has(id)) return this.estado(id);
    const l = await b.letras.ler(id);
    if (!l?.linhas.some(Boolean)) throw erro('letra-vazia');
    if (!(await this.escuta.temPrograma())) throw erro('escuta-sem-programa');
    if (!(await this.escuta.pronta())) throw erro('sem-modelo-escuta');
    if (this.andam.has(id)) return this.estado(id);
    const c = new AbortController(), eu = { c, parte: 0 };
    this.andam.set(id, eu);
    eu.fim = this._fazer(b, id, m, l, eu).then((r) => r, (e) => ({ fim: e.codigo === 'cancelado' ? 'parada' : 'falhou', ...(e.codigo === 'cancelado' ? {} : { erro: e.codigo ?? 'erro', detalhe: e.detalhe }) }))
      .then((r) => { this.andam.delete(id); if (r.erro) console.error('sincronizar', r.erro, r.detalhe ?? ''); this.avisar({ id, ...r }); return r; });
    return this.estado(id);
  }
  async _fazer(b, id, m, l, eu) {
    let n = -1;
    const o = await this.escuta.palavras({ arquivo: b.abs(m.caminho), idioma: l.idioma, sinal: eu.c.signal, aoProgresso: (p) => { eu.parte = p; const x = Math.floor(p * 100); if (x !== n) { n = x; this.avisar({ id, parte: p }); } } });
    const r = sincronizar(l.linhas, palavrasOuvidas(o.transcricao), { voz: o.voz, duracao: Math.min(o.duracao, m.duracao || Infinity) }), conta = { achadas: r.achadas, total: r.total, marcadas: r.conferir.length };
    if (!r.serve) return { fim: 'poucas', ...conta };
    if (eu.c.signal.aborted) throw erro('cancelado');
    const nova = await b.letras.porTempos(id, l.linhas, { tempos: r.tempos, conferir: r.conferir, duracao: m.duracao });
    this._lembrar(id, l);
    return { fim: 'pronta', ...conta, letra: nova };
  }
  _lembrar(id, l) { this.voltas.delete(id); this.voltas.set(id, { linhas: l.linhas, ...partes(l) }); if (this.voltas.size > 30) this.voltas.delete(this.voltas.keys().next().value); }
  /** O que a pessoa marcou na mão. */
  async marcar(id, linhas, { tempos, conferir }) {
    const b = this.bib(), l = await b.letras.ler(id), n = await b.letras.porTempos(id, linhas, { tempos, conferir, duracao: b.dados.musicas[id].duracao });
    this._lembrar(id, l);
    return n;
  }
  async desfazer(id) {
    const v = this.voltas.get(id);
    if (!v) throw erro('nao-existe');
    const { linhas, ...resto } = v, n = await this.bib().letras.porTempos(id, linhas, resto);
    this.voltas.delete(id);
    return n;
  }
  parar(id) { this.andam.get(id)?.c.abort(); }
  async encerrar() { const l = [...this.andam.values()]; for (const a of l) a.c.abort(); await Promise.all(l.map((a) => a.fim)); }
}
