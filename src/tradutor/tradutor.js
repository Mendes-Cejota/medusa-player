// Cuida dos modelos (baixar, conferir, apagar) e chama o motor, que traduz em outro processo.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { fork } from 'node:child_process';
import { ambienteLimpo } from '../principal/processos.js';

const BASE = 'https://firefox-settings-attachments.cdn.mozilla.net/';
const AQUI = import.meta.dirname;
export const MODELOS = JSON.parse(fs.readFileSync(path.join(AQUI, 'modelos.json'), 'utf8'));
const abrir = promisify(zlib.zstdDecompress), PARTES = ['model', 'lex', 'vocab'];
const erro = (codigo, detalhe) => Object.assign(new Error(codigo), { codigo, detalhe });
const soma = (b) => crypto.createHash('sha256').update(b).digest('hex');

// Um passo, ou dois passando pelo inglês.
export function caminho(de, para) {
  if (de === para) return null;
  if (MODELOS[de + para]) return [de + para];
  return MODELOS[`${de}en`] && MODELOS[`en${para}`] ? [`${de}en`, `en${para}`] : null;
}

export class Tradutor {
  constructor({ pasta, buscar = fetch, base = BASE, modelos = MODELOS }) { Object.assign(this, { pasta, buscar, base, modelos }); this._vez = Promise.resolve(); this.processo = null; }

  _arq(par, k) { return path.join(this.pasta, `${par}.${k}`); }
  async _tem(par) {
    const t = await Promise.all(PARTES.map((k) => fsp.stat(this._arq(par, k)).then((s) => s.size === this.modelos[par][k].solto.bytes, () => false)));
    return t.every(Boolean);
  }
  tamanho(pares) { return pares.reduce((n, p) => n + PARTES.reduce((s, k) => s + this.modelos[p][k].bytes, 0), 0); }
  async estado() {
    const prontos = [];
    let bytes = 0;
    for (const p of Object.keys(this.modelos)) if (await this._tem(p)) prontos.push(p);
    for (const n of await fsp.readdir(this.pasta).catch(() => [])) bytes += await fsp.stat(path.join(this.pasta, n)).then((s) => s.size, () => 0);
    return { prontos, bytes, baixando: Boolean(this.baixando) };
  }
  async falta(de, para) {
    const c = caminho(de, para);
    if (!c) throw erro('sem-traducao');
    const pares = [];
    for (const p of c) if (!(await this._tem(p))) pares.push(p);
    return { pares, bytes: this.tamanho(pares) };
  }

  async baixar(pares, aoProgresso) {
    if (this.baixando) throw erro('tradutor-ocupado');
    const c = this.baixando = new AbortController(), total = this.tamanho(pares);
    let feito = 0;
    try {
      await fsp.mkdir(this.pasta, { recursive: true });
      for (const par of pares) for (const k of PARTES) {
        const m = this.modelos[par][k], destino = this._arq(par, k), partes = [];
        let n = 0, r;
        try {
          r = await this.buscar(this.base + m.local, { signal: AbortSignal.any([c.signal, AbortSignal.timeout(600000)]) });
          if (!r.ok) throw erro('modelo-falhou', `HTTP ${r.status}`);
          for await (const x of r.body) {
            n += x.length;
            if (n > m.bytes) throw erro('soma-errada');
            partes.push(x);
            aoProgresso?.((feito + n) / total);
          }
        } catch (e) { throw c.signal.aborted ? erro('cancelado') : e.codigo ? e : erro('sem-internet-modelo'); }
        const b = Buffer.concat(partes);
        if (n !== m.bytes || soma(b) !== m.sha256) throw erro('soma-errada');
        const solto = await abrir(b, { maxOutputLength: m.solto.bytes + 1 }).catch(() => { throw erro('soma-errada'); });
        if (solto.length !== m.solto.bytes || soma(solto) !== m.solto.sha256) throw erro('soma-errada');
        await fsp.writeFile(`${destino}.novo`, solto);
        await fsp.rename(`${destino}.novo`, destino);
        feito += m.bytes;
      }
    } finally {
      this.baixando = null;
      for (const p of pares) for (const k of PARTES) await fsp.rm(`${this._arq(p, k)}.novo`, { force: true }).catch(() => {});
    }
  }
  cancelar() { this.baixando?.abort(); }
  async apagar() { this.cancelar(); this.parar(); await fsp.rm(this.pasta, { recursive: true, force: true }); }
  parar() { this.processo?.kill('SIGKILL'); }

  // Devolve a mesma quantidade de linhas que recebeu. Uma tradução por vez.
  traduzir(linhas, de, para, aoProgresso) {
    const p = this._vez.then(async () => {
      const c = caminho(de, para);
      if (!c) throw erro('sem-traducao');
      if ((await this.falta(de, para)).pares.length) throw erro('sem-modelo');
      const modelos = c.map((x) => ({ de: x.slice(0, 2), para: x.slice(2), ...Object.fromEntries(PARTES.map((k) => [k, this._arq(x, k)])) }));
      const r = await new Promise((ok, falha) => {
        const f = this.processo = fork(path.join(AQUI, 'motor.cjs'), [], { execPath: process.execPath, execArgv: [], stdio: ['ignore', 'ignore', 'pipe', 'ipc'], env: ambienteLimpo({ ELECTRON_RUN_AS_NODE: '1' }) });
        let queixa = '', parado = null;
        // O tempo conta sem avanço, e não no total: letra longa em computador lento não é cortada.
        const vigia = () => { clearTimeout(parado); parado = setTimeout(() => f.kill('SIGKILL'), 120000); };
        vigia();
        f.stderr.setEncoding('utf8').on('data', (d) => { queixa = (queixa + d).slice(-2000); });
        f.on('message', (m) => { vigia(); if (m.parte !== undefined) aoProgresso?.(m.parte); else if (m.linhas) ok(m.linhas); else falha(erro('traducao-falhou', m.erro)); });
        f.on('error', (e) => falha(erro('traducao-falhou', e.message)));
        f.on('exit', (n, s) => { clearTimeout(parado); if (this.processo === f) this.processo = null; falha(erro('traducao-falhou', (queixa.split('\n').filter(Boolean).pop() ?? s ?? `código ${n}`).slice(0, 200))); });
        f.send({ modelos, linhas });
      });
      if (!Array.isArray(r) || r.length !== linhas.length) throw erro('traducao-falhou', 'quantidade de linhas diferente');
      return r;
    });
    this._vez = p.catch(() => {});
    return p;
  }
}
