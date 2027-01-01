// Ouvir e escrever: o whisper.cpp roda neste computador. O áudio nunca sai daqui; da internet vem só o modelo, uma vez.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { rodar, ambienteLimpo } from '../principal/processos.js';
import { limparEscuta, montarLetra } from './limpar-escuta.js';

export const MODELOS = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'modelos-escuta.json'), 'utf8'));
const erro = (codigo, detalhe) => Object.assign(new Error(codigo), { codigo, detalhe });
const NOVO = ['avx2', 'fma', 'f16c', 'bmi2'];

// O que este computador aguenta. Processador antigo usa o programa comum e o modelo menor.
export function verMaquina({ cpu = null, memoria = os.totalmem(), nucleos = os.cpus().length } = {}) {
  if (cpu === null) try { cpu = fs.readFileSync('/proc/cpuinfo', 'utf8'); } catch { cpu = ''; }
  const f = new Set((/^flags\s*:\s*(.+)$/m.exec(cpu)?.[1] ?? '').split(' ')), novo = NOVO.every((x) => f.has(x));
  return { programa: novo ? 'novo' : 'antigo', modelo: novo && memoria >= 7e9 && nucleos >= 6 ? 'maior' : 'menor', linhas: Math.max(1, Math.min(8, Math.floor(nucleos / 2))), lento: !novo || nucleos < 4 };
}

export class Escuta {
  constructor({ programas, pasta, temporaria, audio, buscar = fetch, maquina = verMaquina(), modelos = MODELOS, escolha = () => null }) { Object.assign(this, { programas, pasta, temporaria, audio, buscar, maquina, modelos, escolha }); this._vez = Promise.resolve(); }

  // O menor serve em qualquer computador. O maior, só no que aguenta. O trabalho que já começou termina com o modelo dele.
  get qual() { return this.emUso ?? (this.maquina.modelo === 'maior' && this.escolha() === 'menor' ? 'menor' : this.maquina.modelo); }
  get modelo() { return this.modelos[this.qual]; }
  get arquivoModelo() { return path.join(this.pasta, this.modelo.arquivo); }
  _programa(n) { return path.join(this.programas, this.maquina.programa, n); }
  async temPrograma() { return fsp.access(this._programa('whisper-cli'), fs.constants.X_OK).then(() => true, () => false); }
  async pronta(qual = this.qual) { const m = this.modelos[qual]; return fsp.stat(path.join(this.pasta, m.arquivo)).then((s) => s.size === m.bytes, () => false); }
  async estado() {
    const guardado = await fsp.stat(`${this.arquivoModelo}.parte`).then((s) => s.size, () => 0);
    return { serve: await this.temPrograma(), pronta: await this.pronta(), bytes: this.modelo.bytes, guardado, baixando: Boolean(this.baixando), qual: this.qual, lento: this.maquina.lento,
      opcoes: this.maquina.modelo === 'maior' ? await Promise.all(['maior', 'menor'].map(async (k) => ({ qual: k, bytes: this.modelos[k].bytes, pronta: await this.pronta(k) }))) : null };
  }

  // Continua de onde parou. O arquivo só entra em uso depois que a soma SHA-256 bate.
  async baixar(aoProgresso) {
    if (this.baixando) throw erro('modelo-ocupado');
    if (await this.pronta()) return;
    const c = this.baixando = new AbortController(), m = this.modelo, destino = this.arquivoModelo, parte = `${destino}.parte`;
    let f = null;
    try {
      await fsp.mkdir(this.pasta, { recursive: true });
      const { bavail, bsize } = await fsp.statfs(this.pasta);
      let n = await fsp.stat(parte).then((s) => s.size, () => 0);
      if (n > m.bytes) { await fsp.rm(parte, { force: true }); n = 0; }
      if (bavail * bsize < m.bytes - n + 50e6) throw erro('disco-cheio');
      if (n < m.bytes) {
        let r;
        // Sem dados por um minuto: a internet caiu.
        let relogio; const parado = new AbortController(), viva = () => { clearTimeout(relogio); relogio = setTimeout(() => parado.abort(), 60000); };
        try {
          viva();
          r = await this.buscar(this.modelos.base + m.arquivo, { headers: n ? { Range: `bytes=${n}-` } : {}, signal: AbortSignal.any([c.signal, parado.signal]) });
          if (!r.ok) throw erro('modelo-falhou', `HTTP ${r.status}`);
          if (n && r.status !== 206) n = 0;
          f = await fsp.open(parte, n ? 'a' : 'w');
          for await (const x of r.body) {
            viva();
            n += x.length;
            if (n > m.bytes) throw erro('soma-errada');
            await f.writeFile(x);
            aoProgresso?.(n / m.bytes);
          }
          await f.sync();
        } catch (e) { throw c.signal.aborted ? erro('cancelado') : e.codigo || e.code === 'ENOSPC' ? e : erro('sem-internet-modelo'); } finally { clearTimeout(relogio); await f?.close(); }
        if (n < m.bytes) throw erro('sem-internet-modelo');
      }
      const h = crypto.createHash('sha256');
      for await (const x of fs.createReadStream(parte)) h.update(x);
      if (h.digest('hex') !== m.sha256) throw erro('soma-errada');
      await fsp.rename(parte, destino);
    } catch (e) {
      if (e.codigo === 'soma-errada') await fsp.rm(parte, { force: true });
      throw e;
    } finally { this.baixando = null; }
  }
  cancelarModelo() { this.baixando?.abort(); }
  async apagar() { this.cancelarModelo(); this.parar(); await fsp.rm(this.pasta, { recursive: true, force: true }); }
  parar() { this.sinal?.abort(); }

  // Prioridade baixa: a música e o resto do computador passam na frente.
  async _rodar(nome, args, op) { return rodar(this._programa(nome), args, { ...op, env: ambienteLimpo(), prioridade: 15 }); }

  // Uma música por vez, para qualquer trabalho. f recebe o som já preparado em uma pasta temporária, que some no fim.
  _comSom({ arquivo, sinal, aoProgresso, melhor = false }, f) {
    const p = this._vez.then(async () => {
      if (sinal?.aborted) throw erro('cancelado');
      if (!(await this.temPrograma())) throw erro('escuta-sem-programa');
      const usar = melhor && (await this.pronta(this.maquina.modelo)) ? this.maquina.modelo : this.qual;
      if (!(await this.pronta(usar))) throw erro('sem-modelo-escuta');
      const c = this.sinal = new AbortController(), s = sinal ? AbortSignal.any([sinal, c.signal]) : c.signal;
      await fsp.mkdir(this.temporaria, { recursive: true });
      this.emUso = usar;
      const pasta = await fsp.mkdtemp(path.join(this.temporaria, 'ouvir-')), wav = path.join(pasta, 'som.wav');
      try {
        aoProgresso?.(0);
        await this.audio.ffmpeg(['-v', 'error', '-i', arquivo, '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-t', '3600', wav], { sinal: s, tempo: 300000 });
        const total = ((await fsp.stat(wav)).size - 44) / 32000;
        aoProgresso?.(0.02);
        return await f({ wav, pasta, total, sinal: s });
      } catch (e) {
        if (s.aborted) throw erro('cancelado');
        if (e.codigo) throw e;
        if (e.code === 'ENOSPC') throw erro('disco-cheio');
        throw erro('escuta-falhou', String(e.saidaErro ?? e.message).split('\n').filter(Boolean).pop()?.slice(0, 200));
      } finally { this.emUso = null; await fsp.rm(pasta, { recursive: true, force: true }); if (this.sinal === c) this.sinal = null; }
    });
    this._vez = p.catch(() => {});
    return p;
  }
  async _ouvir(wav, sai, idioma, extra, { sinal, aoProgresso, de }) {
    await this._rodar('whisper-cli', ['-m', this.arquivoModelo, '-f', wav, '-l', idioma, '-t', String(this.maquina.linhas), '-mc', '0', '-sns', '-ojf', '-of', sai, '-np', '-pp', ...extra], {
      sinal, aoErro: (d) => { for (const m of String(d).matchAll(/progress\s*=\s*(\d+)%/g)) aoProgresso?.(de + (1 - de) * Math.min(100, Number(m[1])) / 100); }
    });
    return JSON.parse(await fsp.readFile(`${sai}.json`, 'utf8')).transcription ?? [];
  }

  /** O tempo de cada palavra ouvida, no idioma da letra da pessoa. A conta com a letra é de sincronizar.js. */
  palavras(op) {
    // Sincronizar usa sempre o melhor que já está baixado.
    return this._comSom({ ...op, melhor: true }, async ({ wav, pasta, total, sinal }) => {
      if (total < 1) return { transcricao: [], voz: [], duracao: total };
      const voz = await this._voz(wav, sinal);
      op.aoProgresso?.(0.04);
      // O alinhamento fino só existe sem a atenção rápida, e cada modelo tem o seu.
      const transcricao = await this._ouvir(wav, path.join(pasta, 'palavras'), op.idioma ?? 'auto', ['-nfa', '-dtw', this.modelo.alinhar], { sinal, aoProgresso: op.aoProgresso, de: 0.04 });
      op.aoProgresso?.(1);
      return { transcricao, voz, duracao: total };
    });
  }

  // Devolve a letra com tempo, ou {instrumental: true}.
  escrever({ arquivo, duracao, titulo = '', artista = '', sinal, aoProgresso }) {
    return this._comSom({ arquivo, sinal, aoProgresso }, async ({ wav, pasta, total, sinal: s }) => {
        if (total < 1) return montarLetra([], { duracao });
        const voz = await this._voz(wav, s);
        aoProgresso?.(0.04);
        const { idioma, certeza } = await this._idioma(wav, pasta, total, s);
        aoProgresso?.(0.08);
        // Ninguém detectado e nenhum idioma reconhecido: não há o que escrever.
        if (certeza < 0.45 && voz.reduce((n, [a, b]) => n + b - a, 0) < total * 0.03) return montarLetra([], { duracao: total });
        const dica = [titulo, artista].filter(Boolean).join(', ').replace(/\s+/g, ' ').slice(0, 120), sai = path.join(pasta, 'letra');
        const trechos = (await this._ouvir(wav, sai, idioma, dica ? ['--prompt', dica] : [], { sinal: s, aoProgresso, de: 0.08 })).map((x) => { const q = (x.tokens ?? []).filter((y) => !/^\[_|^<\|/.test(y.text)).map((y) => y.p); return { ini: x.offsets.from / 1000, fim: Math.min(total, x.offsets.to / 1000), texto: x.text, p: q.length ? q.reduce((a, b) => a + b, 0) / q.length : 0 }; });
        this.ultima = { idioma, certeza, voz, trechos };
        aoProgresso?.(1);
        return montarLetra(limparEscuta(trechos, { voz, duracao: total, dica }), { idioma, duracao: total });
    });
  }

  async _voz(wav, sinal) {
    try {
      const { saida } = await this._rodar('whisper-vad-speech-segments', ['-np', '-t', '4', '-vm', path.join(this.programas, 'ggml-silero-v6.2.0.bin'), '-vt', '0.35', '-f', wav], { sinal, tempo: 300000 });
      return [...saida.matchAll(/start = ([\d.]+), end = ([\d.]+)/g)].map((m) => [m[1] / 100, m[2] / 100]);
    } catch (e) { if (sinal.aborted) throw e; return []; }
  }
  // O começo costuma ser só instrumental: o idioma sai de pedaços espalhados pela música.
  async _idioma(wav, pasta, total, sinal) {
    const arq = path.join(pasta, 'pedacos.wav');
    if (total > 45) {
      const n = 6, f = Array.from({ length: n }, (_, i) => `[0:a]atrim=start=${(total * (0.2 + 0.12 * i)).toFixed(2)}:duration=5,asetpts=PTS-STARTPTS[p${i}]`);
      await this.audio.ffmpeg(['-v', 'error', '-i', wav, '-filter_complex', `${f.join(';')};${Array.from({ length: n }, (_, i) => `[p${i}]`).join('')}concat=n=${n}:v=0:a=1[o]`, '-map', '[o]', arq], { sinal, tempo: 60000 });
    }
    const { erro: e } = await this._rodar('whisper-cli', ['-m', this.arquivoModelo, '-t', String(this.maquina.linhas), '-l', 'auto', '-dl', '-f', total > 45 ? arq : wav], { sinal, tempo: 600000 });
    const m = /auto-detected language: (\w+) \(p = ([\d.]+)\)/.exec(e);
    return m ? { idioma: m[1], certeza: Number(m[2]) } : { idioma: 'auto', certeza: 0 };
  }
}
