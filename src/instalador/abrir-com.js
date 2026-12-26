// "Abrir com": o app entra na lista dos programas de áudio, mas quem abre por padrão continua o mesmo.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { rodar, ambienteLimpo } from '../principal/processos.js';
import { TIPOS_DE_AUDIO } from '../principal/de-fora.js';

const NOSSO = 'medusa-player.desktop', LISTA = 'mimeapps.list', MARCA = '# Medusa Player: guarda o programa que já abria estas músicas';
const le = (p) => fsp.readFile(p, 'utf8').catch(() => null);
const envDe = (env) => ambienteLimpo(Object.fromEntries(['HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'XDG_DATA_DIRS', 'XDG_CONFIG_DIRS', 'XDG_CURRENT_DESKTOP'].filter((k) => env[k]).map((k) => [k, env[k]])));
async function padrao(tipo, env) {
  const e = envDe(env);
  try { const m = /: (\S+\.desktop)/.exec((await rodar('gio', ['mime', tipo], { tempo: 5000, env: { ...e, LC_ALL: 'C' } })).saida.split('\n')[0]); if (m) return m[1]; } catch { /* sem gio */ }
  try { return (await rodar('xdg-mime', ['query', 'default', tipo], { tempo: 5000, env: e })).saida.trim().split(';')[0] || null; } catch { return null; }
}
export const padroes = async (env) => Object.fromEntries(await Promise.all(TIPOS_DE_AUDIO.map(async (t) => [t, await padrao(t, env)])));
export async function refazerLista(pasta) { await rodar('update-desktop-database', [pasta], { tempo: 20000 }).catch(() => {}); }

// As listas que o sistema monta sozinho. As que nasceram com o app saem com ele, se ficarem só com o cabeçalho.
const LISTAS = ['mimeinfo.cache', 'intent.cache'];
export const listasDe = async (pasta) => Object.fromEntries(await Promise.all(LISTAS.map(async (n) => [n, await le(path.join(pasta, n))])));
export async function tirarListasVazias(pasta, quais = []) {
  for (const n of LISTAS.filter((x) => quais.includes(x))) if (/^\s*\[[^\]]+\]\s*$/.test((await le(path.join(pasta, n))) ?? '')) await fsp.rm(path.join(pasta, n), { force: true });
}

/** Depois de criar o .desktop: se o Medusa tomou o lugar de alguém, devolve. Escreve na lista do usuário, sem tocar em ~/.config. */
export async function manterPadrao(pasta, antes, env, gravar) {
  await refazerLista(pasta);
  const agora = await padroes(env), devolver = TIPOS_DE_AUDIO.filter((t) => agora[t] === NOSSO && antes[t] && antes[t] !== NOSSO);
  if (!devolver.length) return { linhas: [], cabecalho: false };
  const p = path.join(pasta, LISTA), linhas = devolver.map((t) => `${t}=${antes[t]};`), texto = (await le(p)) ?? '', bloco = [MARCA, ...linhas];
  const l = texto.replace(/\n*$/, texto ? '\n' : '').split('\n'), i = l.findIndex((x) => x.trim() === '[Default Applications]');
  if (i < 0) l.splice(Math.max(0, l.length - 1), 0, '[Default Applications]', ...bloco); else l.splice(i + 1, 0, ...bloco);
  await gravar(p, l.join('\n'));
  return { linhas, cabecalho: i < 0 };
}
export async function soltarPadrao(pasta, { linhas = [], cabecalho = false }) {
  const p = path.join(pasta, LISTA), t = await le(p);
  if (t === null || !linhas.length || !t.includes(MARCA)) return;
  // Sai só o bloco que o instalador escreveu.
  const l = t.split('\n'), i = l.indexOf(MARCA);
  let n = 1;
  while (linhas.includes(l[i + n])) n++;
  l.splice(i, n);
  if (cabecalho && l[i - 1]?.trim() === '[Default Applications]' && (l[i] === undefined || l[i] === '' || l[i].startsWith('['))) l.splice(i - 1, 1);
  const novo = l.join('\n');
  if (/^\s*(\[Default Applications\]\s*)?$/.test(novo)) await fsp.rm(p, { force: true }); else await fsp.writeFile(p, novo);
}
