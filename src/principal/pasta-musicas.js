// Onde ficam as músicas: sugere, olha e registra uma pasta. Aqui só se lê. Nunca move, copia nem apaga nada.
// Serve à janela do instalador, ao terminal e à primeira abertura.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { rodar, ambienteLimpo } from './processos.js';
import { indiceDe } from './biblioteca.js';

const AUDIO = /\.(mp3|m4a|flac|ogg|opus|wav)$/i, LIMITE = 20000;
const existe = (p) => fsp.stat(p).then((s) => s, () => null);

// "Medusa" dentro da pasta de músicas do sistema, qualquer que seja o nome dela.
export async function sugerida(casa, env = process.env) {
  let m = null;
  try { m = (await rodar('xdg-user-dir', ['MUSIC'], { tempo: 3000, env: ambienteLimpo({ HOME: casa, ...(env.XDG_CONFIG_HOME ? { XDG_CONFIG_HOME: env.XDG_CONFIG_HOME } : {}) }) })).saida.trim(); } catch { /* sem o programa */ }
  // Sem pasta de músicas definida, o sistema responde a própria pasta pessoal.
  return path.join(m && path.isAbsolute(m) ? m : casa, 'Medusa');
}

// Quantas músicas existem de verdade na biblioteca desta pasta. Nulo: não é uma biblioteca.
export async function contar(pasta) {
  const idx = await indiceDe(pasta).catch(() => null), l = Object.values(idx?.musicas ?? {});
  if (!idx) return null;
  let n = 0;
  for (let i = 0; i < l.length; i += 64) n += (await Promise.all(l.slice(i, i + 64).map((m) => existe(path.resolve(pasta, m.caminho))))).filter(Boolean).length;
  return n;
}
async function oQueHa(pasta) {
  let arquivos = 0, audios = 0;
  const fila = [pasta];
  while (fila.length && arquivos < LIMITE) {
    const p = fila.shift();
    for (const x of await fsp.readdir(p, { withFileTypes: true }).catch(() => [])) {
      if (x.isDirectory()) { if (!x.name.startsWith('.')) fila.push(path.join(p, x.name)); } else { arquivos++; if (AUDIO.test(x.name)) audios++; }
    }
  }
  return { arquivos, audios };
}

/** Tudo o que a tela precisa dizer sobre uma pasta que existe ou que ainda vai ser criada. */
export async function olhar(pasta, discos) {
  const st = await existe(pasta);
  let base = pasta;
  while (!(await existe(base))) base = path.dirname(base);
  let grava = st ? st.isDirectory() : (await existe(base)).isDirectory();
  if (grava) grava = await fsp.access(base, fs.constants.W_OK | fs.constants.X_OK).then(() => true, () => false);
  const f = await fsp.statfs(base).catch(() => null), d = await discos.descrever(base).catch(() => null);
  const disco = d?.uuid ? (await discos.listar().catch(() => [])).find((x) => x.uuid === d.uuid) : null;
  const musicas = st ? await contar(pasta) : null, ha = st && musicas === null ? await oQueHa(pasta) : { arquivos: 0, audios: 0 };
  return { caminho: pasta, existe: Boolean(st), grava, livre: f ? f.bavail * f.bsize : null, sistema: disco ? disco.sistema : d?.ponto === '/', disco: disco && !disco.sistema ? disco.rotulo || disco.modelo || path.basename(disco.ponto ?? d.ponto) : d && d.ponto !== '/' && !disco ? path.basename(d.ponto) : '', biblioteca: musicas, ...ha };
}

/** A biblioteca que os ajustes já usam. Nulo se não houver. */
export async function daConfig(c, discos) {
  const b = (c?.bibliotecas ?? []).find((x) => x.id === c.atual && !x.demo) ?? (c?.bibliotecas ?? []).find((x) => !x.demo);
  if (!b) return null;
  const p = await discos.localizar(b).catch(() => null);
  return p ? { ligada: true, caminho: p, total: (await contar(p).catch(() => null)) ?? 0 } : { ligada: false, caminho: b.caminho, nome: b.nome || b.caminho, total: b.total ?? 0 };
}

/** Anota a pasta (que já existe) como biblioteca em uso. As outras continuam na lista. */
export async function registrar(c, pasta, discos, extra = {}) {
  const d = await discos.descrever(pasta);
  c.bibliotecas ??= [];
  let reg = c.bibliotecas.find((b) => (d.uuid && b.uuid ? b.uuid === d.uuid && b.rel === d.rel : b.caminho === d.caminho && !(d.uuid && b.uuid)));
  if (!reg) {
    const disco = (await discos.listar().catch(() => [])).find((x) => x.uuid === d.uuid);
    reg = { id: `b${Date.now().toString(36)}`, uuid: d.uuid, rel: d.rel, raizFs: d.raizFs, caminho: d.caminho, nome: disco?.sistema ? '' : disco?.rotulo || disco?.modelo || path.basename(d.ponto), total: 0, ...extra };
    c.bibliotecas.push(reg);
  }
  reg.caminho = d.caminho;
  return reg;
}
