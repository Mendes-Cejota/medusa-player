// Apagar as músicas junto com o app, só quando a pessoa escolhe.
// Regras: só o que está no índice, um arquivo por vez, sem seguir atalhos e sem apagar pasta que não esteja vazia.
import fsp from 'node:fs/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { indiceDe, OCULTA, VELHO } from '../principal/biblioteca.js';
import { lerMontagens } from '../principal/discos.js';

const PASTAS = ['Generos', 'Albuns', 'Playlists'];
const devDe = async (p) => (await fsp.stat(p)).dev;
const olhar = (p) => fsp.lstat(p).catch(() => null);

/* ---------- lixeira (padrão do FreeDesktop, o mesmo dos gerenciadores de arquivos) ---------- */
export async function acharLixeira(pasta, { env = process.env, dev = devDe, pontos } = {}) {
  const casa = path.join(env.XDG_DATA_HOME && path.isAbsolute(env.XDG_DATA_HOME) ? env.XDG_DATA_HOME : path.join(env.HOME || os.homedir(), '.local/share'), 'Trash');
  const meu = await dev(pasta);
  let perto = casa;
  while (!(await olhar(perto))) perto = path.dirname(perto);
  if ((await dev(perto)) === meu) return podeGravar(perto) ? { pasta: casa, topo: null } : null;
  let topo = path.resolve(pasta);
  while (path.dirname(topo) !== topo && (await dev(path.dirname(topo))) === meu) topo = path.dirname(topo);
  pontos ??= lerMontagens(await fsp.readFile('/proc/self/mountinfo', 'utf8')).map((m) => m.ponto);
  if (!pontos.includes(topo)) return null;
  const comum = await olhar(path.join(topo, '.Trash'));
  if (comum?.isDirectory() && comum.mode & 0o1000) {
    const p = path.join(topo, '.Trash', String(process.getuid())), st = await olhar(p);
    if (st ? st.isDirectory() && podeGravar(p) : podeGravar(path.join(topo, '.Trash'))) return { pasta: p, topo };
  }
  const p = path.join(topo, `.Trash-${process.getuid()}`), st = await olhar(p);
  return (st ? st.isDirectory() && podeGravar(p) : podeGravar(topo)) ? { pasta: p, topo } : null;
}
const podeGravar = (p) => { try { fs.accessSync(p, fs.constants.W_OK); return true; } catch { return false; } };

export async function paraLixeira(arquivo, lix) {
  await fsp.mkdir(lix.pasta, { recursive: true, mode: 0o700 });
  for (const d of ['files', 'info']) await fsp.mkdir(path.join(lix.pasta, d), { recursive: true, mode: 0o700 });
  const ext = path.extname(arquivo), base = path.basename(arquivo, ext), agora = new Date();
  const caminho = (lix.topo ? path.relative(lix.topo, arquivo) : arquivo).split('/').map(encodeURIComponent).join('/');
  const quando = new Date(agora - agora.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  for (let n = 1; ; n++) {
    const nome = n === 1 ? `${base}${ext}` : `${base}.${n}${ext}`, info = path.join(lix.pasta, 'info', `${nome}.trashinfo`), destino = path.join(lix.pasta, 'files', nome);
    if (await olhar(destino)) continue;
    try { await fsp.writeFile(info, `[Trash Info]\nPath=${caminho}\nDeletionDate=${quando}\n`, { flag: 'wx', mode: 0o600 }); } catch (e) { if (e.code === 'EEXIST') continue; throw e; }
    try { await fsp.rename(arquivo, destino); } catch (e) { await fsp.rm(info, { force: true }); throw e; }
    return destino;
  }
}

/* ---------- o que dá para apagar ---------- */
// Confere cada pedaço do caminho: se houver um atalho no meio, o arquivo está em outro lugar e fica.
async function examinar(raiz, rel) {
  if (typeof rel !== 'string' || !rel || path.isAbsolute(rel)) return { fora: true, abs: String(rel) };
  const partes = rel.split('/');
  if (partes.some((x) => !x || x === '.' || x === '..')) return { fora: true, abs: path.resolve(raiz, rel) };
  let atual = raiz;
  for (const [i, x] of partes.entries()) {
    atual = path.join(atual, x);
    const st = await olhar(atual);
    if (!st) return { falta: true, abs: atual };
    if (i === partes.length - 1) return st.isFile() ? { abs: atual, tamanho: st.size } : st.isSymbolicLink() ? { atalho: true, fora: true, abs: atual } : { falta: true, abs: atual };
    if (st.isSymbolicLink()) return { fora: true, abs: path.join(raiz, rel) };
    if (!st.isDirectory()) return { falta: true, abs: atual };
  }
}
// Letras e capas animadas: arquivos soltos em .medusa/letras e .medusa/capas.
async function extrasDe(raiz) {
  const l = [];
  for (const d of ['letras', 'capas']) {
    const pasta = `${OCULTA}/${d}`, st = await olhar(path.join(raiz, OCULTA)), sd = await olhar(path.join(raiz, pasta));
    if (!st?.isDirectory() || !sd?.isDirectory()) continue;
    for (const n of await fsp.readdir(path.join(raiz, pasta))) { const abs = path.join(raiz, pasta, n), s = await olhar(abs); if (s?.isFile()) l.push({ abs, tipo: d, conta: d === 'letras' ? n.endsWith('.json') && n !== 'procura.json' : n.endsWith('.webm') }); }
  }
  return l;
}
async function tirarExtras(raiz, op, r, falhou) {
  const lix = await acharLixeira(raiz, op).catch(() => null);
  for (const x of await extrasDe(raiz)) {
    try { if (lix) await paraLixeira(x.abs, lix); else await fsp.unlink(x.abs); if (x.conta) r[x.tipo]++; } catch (e) { falhou(x.abs, e); }
  }
  for (const d of ['letras', 'capas']) await fsp.rmdir(path.join(raiz, OCULTA, d)).catch(() => {});
}
/** As músicas ficam; saem só as letras e as capas animadas, para a lixeira quando há uma. */
export async function apagarExtras(regs, localizar, op = {}) {
  const r = { letras: 0, capas: 0, falhas: [] };
  for (const reg of minhas(regs)) {
    const raiz = await localizar(reg).catch(() => null);
    if (raiz) await tirarExtras(raiz, op, r, (p, e) => r.falhas.push({ p, motivo: e.codigo ?? e.code ?? e.message }));
  }
  return r;
}
const minhas = (regs) => (regs ?? []).filter((r) => !r.demo);

/** O que a tela mostra antes de perguntar. @param {(reg) => Promise<string|null>} localizar */
export async function levantar(regs, localizar, op = {}) {
  const saida = [], vistos = new Set();
  for (const r of minhas(regs)) {
    const raiz = await localizar(r).catch(() => null), x = { id: r.id, nome: r.nome || '', raiz: raiz ?? r.caminho, ligado: Boolean(raiz), n: 0, bytes: 0, fora: [], lixeira: true, total: r.total ?? 0, letras: 0, capas: 0 };
    const idx = raiz && (await indiceDe(raiz));
    for (const m of Object.values(idx?.musicas ?? {})) {
      const a = await examinar(raiz, m.caminho);
      if (a.falta || vistos.has(a.abs)) continue;
      vistos.add(a.abs);
      if (a.fora) x.fora.push(a.abs); else { x.n++; x.bytes += a.tamanho; }
    }
    if (raiz) for (const e of await extrasDe(raiz)) if (e.conta) x[e.tipo]++;
    if (raiz && x.n) x.lixeira = Boolean(await acharLixeira(raiz, op).catch(() => null));
    if (x.n || x.letras || x.capas || x.fora.length || (!x.ligado && x.total)) saida.push(x);
  }
  return saida;
}

/**
 * Apaga as músicas do índice, os atalhos, as listas e a pasta oculta. Nunca para no meio: junta as falhas.
 * @param {boolean} op.definitivo a pessoa aceitou apagar de vez onde não há lixeira
 */
export async function apagarMusicas(regs, localizar, op = {}) {
  const r = { letras: 0, capas: 0, lixeira: 0, definitivas: 0, bytes: 0, atalhos: 0, listas: 0, pastas: 0, falhas: [], fora: [], desligadas: [], lugares: [] };
  const falhou = (p, e) => r.falhas.push({ p, motivo: e.codigo ?? e.code ?? e.message });
  for (const reg of minhas(regs)) {
    const raiz = await localizar(reg).catch(() => null);
    if (!raiz) { if (reg.total) r.desligadas.push({ nome: reg.nome || reg.caminho, total: reg.total }); continue; }
    const idx = await indiceDe(raiz);
    if (!idx) continue;
    const pastas = new Set(typeof idx.geral === 'string' && !/[/\\]|^\.*$/.test(idx.geral) ? [...PASTAS, idx.geral] : PASTAS), antes = r.falhas.length, caixas = new Map();
    const subir = (rel) => { for (let d = path.posix.dirname(rel); d !== '.'; d = path.posix.dirname(d)) pastas.add(d); };
    for (const m of Object.values(idx.musicas)) {
      const a = await examinar(raiz, m.caminho);
      if (a.fora) { r.fora.push(a.abs); continue; }
      if (a.falta) { subir(path.posix.normalize(m.caminho)); continue; }
      try {
        const dir = path.dirname(a.abs);
        if (!caixas.has(dir)) caixas.set(dir, await acharLixeira(dir, op).catch(() => null));
        const lix = caixas.get(dir);
        if (lix) { await paraLixeira(a.abs, lix); r.lixeira++; } else if (op.definitivo) { await fsp.unlink(a.abs); r.definitivas++; } else throw Object.assign(new Error('sem-lixeira'), { codigo: 'sem-lixeira' });
        r.bytes += a.tamanho;
        subir(m.caminho);
      } catch (e) { falhou(a.abs, e); }
    }
    for (const e of [...Object.values(idx.albuns), ...Object.values(idx.playlists)]) {
      if (!/^(Albuns|Playlists)\/[^/]+$/.test(e.pasta ?? '')) continue;
      pastas.add(e.pasta);
      for (const n of e.atalhos ?? []) {
        const a = await examinar(raiz, `${e.pasta}/${n}`);
        // Remove o atalho, e não o que está do outro lado.
        if (a.atalho) await fsp.unlink(a.abs).then(() => r.atalhos++, (x) => falhou(a.abs, x));
      }
      const l = e.lista && (await examinar(raiz, `${e.pasta}/${e.lista}`));
      if (l && !l.fora && !l.falta && l.abs.endsWith('.m3u8')) await fsp.unlink(l.abs).then(() => r.listas++, (x) => falhou(l.abs, x));
    }
    // Com alguma falha, o índice fica: ele diz o que ainda está ali.
    if (r.falhas.length === antes) {
      await tirarExtras(raiz, op, r, falhou);
      const o = await olhar(path.join(raiz, OCULTA));
      if (o?.isDirectory()) await fsp.rm(path.join(raiz, OCULTA), { recursive: true, force: true }).catch((x) => falhou(path.join(raiz, OCULTA), x));
      for (const v of VELHO) await fsp.rm(path.join(raiz, v), { force: true }).catch((x) => falhou(path.join(raiz, v), x));
    }
    // rmdir só apaga pasta vazia, e não entra em atalho. A pasta escolhida pela pessoa fica.
    for (const d of [...pastas].sort((a, b) => b.split('/').length - a.split('/').length)) {
      if (d.split('/').some((x) => !x || x === '..')) continue;
      const pai = path.posix.dirname(d);
      if (pai !== '.' && !(await caminhoLimpo(raiz, pai))) continue;
      await fsp.rmdir(path.join(raiz, d)).then(() => r.pastas++, () => {});
    }
    r.lugares.push(raiz);
  }
  return r;
}
async function caminhoLimpo(raiz, rel) {
  let atual = raiz;
  for (const x of rel.split('/')) { atual = path.join(atual, x); if (!(await olhar(atual))?.isDirectory()) return false; }
  return true;
}
