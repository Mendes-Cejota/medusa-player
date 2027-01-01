// Tira a capa de dentro do áudio e guarda uma cópia reduzida só no cache do app.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';

export class Capas {
  constructor(pasta, reduzir) { this.pasta = pasta; this.reduzir = reduzir; this.andando = new Map(); this.vagas = 4; this.espera = []; }

  async de(m, arquivo) {
    if (!m?.capa) return null;
    // A pessoa trocou a capa: vale a que ela escolheu, mesmo antes de entrar no arquivo.
    if (m.capaFoto && this.escolhida) { const p = this.escolhida(m.capaFoto); if (p && (await fsp.access(p).then(() => true, () => false))) return p; }
    const destino = path.join(this.pasta, `${m.id}-${m.mtime}.jpg`);
    if (await fsp.access(destino).then(() => true, () => false)) return destino;
    if (!arquivo) {
      // Disco fora: serve qualquer cópia antiga da mesma música.
      const n = (await fsp.readdir(this.pasta).catch(() => [])).find((x) => x.startsWith(`${m.id}-`));
      return n ? path.join(this.pasta, n) : null;
    }
    if (!this.andando.has(destino)) this.andando.set(destino, this._tirar(arquivo, destino).finally(() => this.andando.delete(destino)));
    return this.andando.get(destino);
  }

  async _tirar(arquivo, destino) {
    if (this.vagas > 0) this.vagas--; else await new Promise((r) => this.espera.push(r));
    try {
      const r = await parseFile(arquivo, { duration: false });
      const p = r.common.picture?.[0];
      if (!p) return null;
      await fsp.mkdir(this.pasta, { recursive: true });
      const dados = this.reduzir(Buffer.from(p.data)) ?? Buffer.from(p.data);
      await fsp.writeFile(`${destino}.tmp`, dados);
      await fsp.rename(`${destino}.tmp`, destino);
      return destino;
    } finally {
      const prox = this.espera.shift();
      if (prox) prox(); else this.vagas++;
    }
  }
}
