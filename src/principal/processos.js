import { spawn } from 'node:child_process';
import os from 'node:os';

// Ambiente limpo para programas externos: sem as bibliotecas do AppImage no caminho.
export function ambienteLimpo(extra = {}) {
  const e = { ...process.env, ...extra };
  if (process.env.APPDIR) {
    for (const k of ['LD_LIBRARY_PATH', 'PATH', 'XDG_DATA_DIRS']) {
      const v = (e[k] || '').split(':').filter((p) => p && !p.startsWith(process.env.APPDIR)).join(':');
      if (v) e[k] = v; else delete e[k];
    }
    delete e.GSETTINGS_SCHEMA_DIR;
  }
  delete e.ELECTRON_RUN_AS_NODE;
  return { ...e, ...extra };
}

// Para abrir outra cópia do app: ela descobre sozinha onde está.
export function ambienteDeFora(extra = {}) {
  const e = ambienteLimpo(extra);
  for (const k of ['APPIMAGE', 'APPDIR', 'ARGV0', 'OWD', 'MEDUSA_DADOS']) if (!(k in extra)) delete e[k];
  return e;
}
export function abrirSolto(programa, args = [], extra = {}) {
  return new Promise((ok, falha) => {
    const p = spawn(programa, args, { shell: false, detached: true, stdio: 'ignore', env: ambienteDeFora(extra) });
    p.once('error', falha);
    p.once('spawn', () => { p.unref(); ok(p.pid); });
  });
}

// Sempre lista de argumentos, nunca shell.
export function rodar(comando, args, { tempo = 0, env, sinal, aoLinha, aoErro, prioridade = 0, limite = 64 * 1024 * 1024 } = {}) {
  return new Promise((ok, falha) => {
    if (sinal?.aborted) return falha(Object.assign(new Error('cancelado'), { codigo: 'cancelado' }));
    const p = spawn(comando, args, { shell: false, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: env ?? ambienteLimpo() });
    if (prioridade && p.pid) try { os.setPriority(p.pid, prioridade); } catch { /* fica na prioridade comum */ }
    const matar = () => { try { process.kill(-p.pid, 'SIGTERM'); } catch { /* já saiu */ } };
    let saida = '', erro = '', resto = '', estourou = false;
    const relogio = tempo ? setTimeout(() => { estourou = true; matar(); }, tempo) : null;
    sinal?.addEventListener('abort', matar, { once: true });
    p.stdout.setEncoding('utf8');
    p.stderr.setEncoding('utf8');
    p.stdout.on('data', (d) => {
      if (aoLinha) {
        resto += d;
        const l = resto.split(/\r?\n|\r/);
        resto = l.pop();
        l.forEach(aoLinha);
      } else if (saida.length < limite) saida += d;
    });
    p.stderr.on('data', (d) => { erro = (erro + d).slice(-20000); aoErro?.(d); });
    const fim = () => { clearTimeout(relogio); sinal?.removeEventListener('abort', matar); };
    p.on('error', (e) => { fim(); falha(e); });
    p.on('close', (codigo) => {
      fim();
      if (resto && aoLinha) aoLinha(resto);
      if (sinal?.aborted) return falha(Object.assign(new Error('cancelado'), { codigo: 'cancelado' }));
      if (codigo === 0) return ok({ saida, erro });
      falha(Object.assign(new Error(`${comando} saiu com ${codigo}`), { saidaErro: erro, estourou, status: codigo }));
    });
  });
}
