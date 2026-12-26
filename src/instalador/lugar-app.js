// Onde o aplicativo fica. Confere a pasta antes de aceitar: existe espaço, dá para gravar e o disco deixa abrir programas.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { rodar } from '../principal/processos.js';
import { lugares, lerRegistro } from '../principal/onde.js';

const olhar = (p) => fsp.stat(p).catch(() => null);
const vazia = async (p) => (await fsp.readdir(p).catch(() => ['?'])).length === 0;
const nossa = async (p, atual) => p === atual && Boolean(await olhar(path.join(p, 'MedusaPlayer.AppImage')));

// Pergunta ao próprio disco: grava um programa minúsculo, tenta abrir e apaga.
async function experimentar(pasta) {
  const p = path.join(pasta, `.medusa-teste-${crypto.randomBytes(4).toString('hex')}`);
  try { await fsp.writeFile(p, '#!/bin/sh\necho medusa\n', { mode: 0o700, flag: 'wx' }); } catch { return { grava: false, executa: false }; }
  try {
    await fsp.chmod(p, 0o700).catch(() => {});
    return { grava: true, executa: (await rodar(p, [], { tempo: 5000 })).saida.trim() === 'medusa' };
  } catch { return { grava: true, executa: false }; } finally { await fsp.rm(p, { force: true }).catch(() => {}); }
}

/** Tudo o que a tela precisa dizer sobre o lugar do aplicativo. problema: '', 'grava', 'executa' ou 'cabe'. */
export async function olharApp(pasta, { discos, tamanho, env = process.env }) {
  const l = lugares(env), atual = lerRegistro(env) ? l.app : null;
  let alvo = path.resolve(pasta), dentro = false;
  // Pasta com coisas da pessoa: o app ganha uma só dele.
  if (alvo !== l.padrao && (await olhar(alvo)) && !(await vazia(alvo)) && !(await nossa(alvo, atual))) {
    dentro = true;
    const base = path.join(alvo, 'medusa-player');
    alvo = base;
    for (let n = 2; (await olhar(alvo)) && !(await vazia(alvo)) && !(await nossa(alvo, atual)); n++) alvo = `${base}-${n}`;
  }
  let perto = alvo;
  while (!(await olhar(perto))) perto = path.dirname(perto);
  const f = await fsp.statfs(perto).catch(() => null), livre = f ? f.bavail * f.bsize : null;
  const d = await discos.descrever(perto).catch(() => null), disco = d?.uuid ? (await discos.listar().catch(() => [])).find((x) => x.uuid === d.uuid) : null;
  const t = (await olhar(perto)).isDirectory() ? await experimentar(perto) : { grava: false, executa: false };
  const externo = Boolean(disco?.externo) || Boolean(d && !disco && /^\/(run\/media|media|mnt)(\/|$)/.test(d.ponto));
  return {
    caminho: alvo, dentro, padrao: alvo === l.padrao, tamanho, livre, externo, disco: disco && !disco.sistema ? disco.rotulo || disco.modelo || path.basename(d.ponto) : externo ? path.basename(d.ponto) : '',
    muda: Boolean(atual && atual !== alvo), problema: !t.grava ? 'grava' : !t.executa ? 'executa' : livre !== null && livre < tamanho * 1.2 ? 'cabe' : ''
  };
}
