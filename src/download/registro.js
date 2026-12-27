// Guarda, só neste computador, o erro completo de cada download que falhou. Sem isto não dá para descobrir a causa depois.
import fsp from 'node:fs/promises';
import path from 'node:path';

const LIMITE = 600000;
export class Registro {
  constructor(pasta) { this.arquivo = path.join(pasta, 'downloads.txt'); this._vez = Promise.resolve(); }
  /** @param {{etapa: string, codigo: string, texto: string, link?: string, modulo?: string, vez?: number}} x */
  anotar({ etapa, codigo, texto, link = '', modulo = '', vez = 1 }) {
    const l = `${new Date().toISOString()}  etapa: ${etapa}  tentativa: ${vez}  resultado: ${codigo}  módulo: ${modulo}\n${link}\n${String(texto ?? '').trim().slice(-8000)}\n${'-'.repeat(60)}\n`;
    this._vez = this._vez.then(async () => {
      await fsp.mkdir(path.dirname(this.arquivo), { recursive: true });
      const { size } = await fsp.stat(this.arquivo).catch(() => ({ size: 0 }));
      if (size > LIMITE) await fsp.rename(this.arquivo, `${this.arquivo}.anterior`);
      await fsp.appendFile(this.arquivo, l, { mode: 0o600 });
    }).catch((e) => console.error('registro', e.message));
    return this._vez;
  }
}
