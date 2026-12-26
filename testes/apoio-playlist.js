// yt-dlp de mentira para as playlists: entrega as respostas gravadas dos sites, com nomes inventados.
import fs from 'node:fs';
import path from 'node:path';
import fsp from 'node:fs/promises';
import { RAIZ } from './apoio.js';
import { classificar } from '../src/download/youtube.js';

export const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
export const amostra = (n) => fs.readFileSync(path.join(RAIZ, 'testes/playlists', `${n}.jsonl`), 'utf8').trim().split('\n');
/** respostas: {url: linhas[] | texto de erro | {plana, detalhes, erros}} */
export function siteFalso(respostas) {
  const y = { pedidos: [], buscar: async () => { throw new Error('sem rede no teste'); } };
  y._ytdlp = async (args, { aoLinha, aoErro, sinal } = {}) => {
    const url = args.at(-1), plana = args.includes('--flat-playlist'), r = respostas[url];
    y.pedidos.push(args);
    if (r === undefined) throw new Error(`link que não estava no teste: ${url}`);
    if (typeof r === 'string') throw erro(classificar(r));
    const l = Array.isArray(r) ? r : plana ? r.plana : r.detalhes, fim = args.includes('--playlist-end') ? Number(args[args.indexOf('--playlist-end') + 1]) : Infinity;
    for (const x of l.slice(0, fim)) { if (sinal?.aborted) throw erro('cancelado'); aoLinha(x); await null; }
    if (!plana && r.erros) { for (const e of r.erros) aoErro(`${e}\n`); throw erro('falha-download'); }
    return { saida: '' };
  };
  return y;
}
export const esperar = async (f, ms = 8000, oque = '') => { const fim = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > fim) throw new Error(`demorou demais ${oque}`); await new Promise((r) => setTimeout(r, 10)); } };
export const pastas = async (p) => (await fsp.readdir(p, { recursive: true }).catch(() => [])).sort();
