// A procura das fotos dos artistas: um por vez, em segundo plano, sem segurar os downloads.
import { LIMITOU } from '../download/controle.js';
import { indiceArtistas, seguir, chaveArtista, limparArtista } from '../interface/js/artistas.js';

const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
const ACABOU = new Set(['achei', 'nao', 'duvida', 'depois', 'pulou']);

export class FotosArtistas {
  /** @param {{fotos: object, bib: () => object, reduzir: (b: Buffer) => Buffer|null, avisar: (p: object) => void, lembrar: (l: object[]) => void}} op */
  constructor(op) { Object.assign(this, { minuto: 60000 }, op); this.itens = new Map(); this.andando = false; this.c = null; this.vezes = 0; }

  _publico(x) { return { k: x.k, nome: x.nome, estado: x.estado, de: x.de ?? '', volta: x.volta ?? null, motivo: x.motivo ?? null, sozinho: Boolean(x.sozinho), opcoes: (x.opcoes ?? []).map(({ nome, de, sobre, mini }) => ({ nome, de, sobre, imagem: mini })) }; }
  ver() { return [...this.itens.values()].map((x) => this._publico(x)); }
  _mudou(x) { this.avisar(x ? { item: this._publico(x) } : { tudo: this.ver() }); }

  /** l: [{nome, musicas?}]. trocar: a pessoa pediu esta foto de propósito, e a atual pode mudar. */
  procurar(l, { trocar = false } = {}) {
    const b = this.bib();
    if (!b) throw erro('sem-biblioteca');
    // O que já terminou sai da lista, menos o que ainda espera uma resposta da pessoa.
    if (!this.andando) for (const [k, x] of this.itens) if (['achei', 'pulou'].includes(x.estado)) this.itens.delete(k);
    for (const a of l) {
      const nome = limparArtista(a.nome), k = seguir(b.dados.artistas, chaveArtista(nome));
      if (!k || (!trocar && b.dados.artistas?.[k]?.foto)) continue;
      const ja = this.itens.get(k);
      if (ja && !ACABOU.has(ja.estado)) continue;
      this.itens.set(k, { k, nome, musicas: a.musicas ?? [], trocar, estado: 'fila', bib: b });
    }
    this._mudou();
    this._andar();
  }
  // As músicas que servem de prova, com as que já estão na biblioteca.
  _provas(x) {
    const b = this.bib(), l = (indiceArtistas(b.dados).por.get(x.k)?.musicas ?? []).map((id) => b.dados.musicas[id]).filter(Boolean), dele = (m) => chaveArtista(m.artistas?.[0] ?? m.artista) === x.k;
    return [...x.musicas, ...[...l].sort((p, q) => dele(q) - dele(p)).map(({ titulo, album, videoId }) => ({ titulo, album, videoId }))].slice(0, 6);
  }
  async _andar() {
    if (this.andando) return;
    this.andando = true;
    for (;;) {
      const x = [...this.itens.values()].find((y) => y.estado === 'fila');
      if (!x) break;
      const c = this.c = new AbortController();
      x.estado = 'procurando';
      this._mudou(x);
      try {
        const r = await this.fotos.procurar({ nome: x.nome, musicas: this._provas(x) }, { sinal: c.signal });
        if (c.signal.aborted || x.estado !== 'procurando') continue;
        if (r.certa) {
          const jpg = this.reduzir(r.certa.imagem);
          // Uma foto que a pessoa pôs enquanto isso não é trocada.
          const p = jpg && x.bib === this.bib() ? await x.bib.porFoto(x.k, jpg, { de: r.certa.de, seFaltar: !x.trocar }) : null;
          Object.assign(x, p ? { estado: 'achei', de: r.certa.de, volta: p.volta } : { estado: jpg ? 'pulou' : 'nao' });
        } else if (r.opcoes) {
          x.opcoes = r.opcoes.map((o) => ({ ...o, jpg: this.reduzir(o.imagem) })).filter((o) => o.jpg).map((o) => ({ nome: o.nome, de: o.de, sobre: o.sobre, jpg: o.jpg, mini: `data:image/jpeg;base64,${o.jpg.toString('base64')}` }));
          x.estado = x.opcoes.length ? 'duvida' : 'nao';
        } else x.estado = 'nao';
      } catch (e) {
        if (c.signal.aborted || e.codigo === 'cancelado') { if (x.estado === 'procurando') x.estado = 'pulou'; } else if (e.codigo === 'youtube-depois' || LIMITOU.has(e.codigo)) {
          // Há downloads, ou o YouTube está limitando: continua sozinho quando liberar (voltar).
          for (const y of this.itens.values()) if (['fila', 'procurando'].includes(y.estado)) Object.assign(y, { estado: 'depois', motivo: 'youtube', sozinho: true });
          this._mudou();
          break;
        } else if (['sem-internet', 'mb-ocupado', 'disco-fora'].includes(e.codigo)) {
          // Só o MusicBrainz está cheio: os outros ainda podem ter a foto no canal do link.
          if (e.codigo === 'mb-ocupado') { Object.assign(x, { estado: 'depois', motivo: e.codigo }); this._mudou(x); continue; }
          // Sem rede ou sem o disco, os outros também ficam para depois: insistir não ajuda.
          for (const y of this.itens.values()) if (['fila', 'procurando'].includes(y.estado)) Object.assign(y, { estado: 'depois', motivo: e.codigo });
          this._mudou();
          break;
        } else { console.error('foto', e.codigo ?? e); x.estado = 'nao'; }
      }
      this._mudou(x);
    }
    this.andando = false;
    this.c = null;
    // Chegou alguém entre o fim da busca e agora.
    if ([...this.itens.values()].some((y) => y.estado === 'fila')) return this._andar();
    this._maisTarde();
    this.avisar({ fim: true });
  }
  // O serviço estava cheio: tenta de novo sozinho, cada vez mais tarde, até três vezes. Depois pergunta à pessoa.
  _maisTarde() {
    clearTimeout(this._t);
    const l = [...this.itens.values()].filter((x) => x.estado === 'depois' && x.motivo === 'mb-ocupado');
    if (!l.length) { this.vezes = 0; return; }
    const vai = this.vezes < 3;
    for (const x of l) x.sozinho = vai;
    this._mudou();
    if (!vai) return;
    this._t = setTimeout(() => { for (const x of l) if (x.estado === 'depois' && this.itens.get(x.k) === x) Object.assign(x, { estado: 'fila', motivo: null, sozinho: false }); this._mudou(); this._andar(); }, [5, 15, 30][this.vezes++] * this.minuto);
    this._t.unref?.();
  }
  /** Os downloads acabaram e não há bloqueio: procura as que esperavam pelo YouTube. */
  voltar() {
    const l = [...this.itens.values()].filter((x) => x.estado === 'depois' && x.motivo === 'youtube');
    if (!l.length) return;
    for (const x of l) Object.assign(x, { estado: 'fila', motivo: null, sozinho: false });
    this._mudou();
    this._andar();
  }
  _item(k) { const x = this.itens.get(k); if (!x) throw erro('nao-existe'); return x; }
  /** A pessoa disse qual das fotos é a certa. */
  async usar(k, n) {
    const x = this._item(k), o = x.opcoes?.[n];
    if (!o || x.bib !== this.bib()) throw erro('pedido-invalido');
    const p = await x.bib.porFoto(k, o.jpg, { minha: true, de: o.de });
    Object.assign(x, { estado: 'achei', de: o.de, volta: p.volta, opcoes: [] });
    this._mudou(x);
    return p;
  }
  pular(k) { const x = this._item(k); x.opcoes = []; if (x.estado === 'procurando') { x.estado = 'pulou'; this.c?.abort(); } else x.estado = 'pulou'; this._mudou(x); }
  cancelar() { for (const x of this.itens.values()) if (['fila', 'procurando'].includes(x.estado)) x.estado = 'pulou'; this.c?.abort(); this._mudou(); }
  fechar() { if ([...this.itens.values()].every((x) => ACABOU.has(x.estado))) { this.itens.clear(); this._mudou(); } }
  /** "Procuro depois": guarda os nomes. A procura volta quando houver internet ou na próxima vez que o app abrir. */
  depois() {
    const l = [...this.itens.values()].filter((x) => x.estado === 'depois');
    this.lembrar(l.map((x) => ({ nome: x.nome, musicas: x.musicas })));
    for (const x of l) this.itens.delete(x.k);
    this._mudou();
  }
  outraBiblioteca() { clearTimeout(this._t); this.vezes = 0; this.c?.abort(); this.itens.clear(); this._mudou(); }
  // Fechando o app: as que esperavam pelo YouTube voltam na próxima vez.
  parar() { clearTimeout(this._t); const l = [...this.itens.values()].filter((x) => x.estado === 'depois' && x.motivo === 'youtube'); if (l.length) this.lembrar(l.map((x) => ({ nome: x.nome, musicas: x.musicas }))); for (const x of this.itens.values()) if (x.estado === 'fila') x.estado = 'pulou'; this.c?.abort(); }
}
