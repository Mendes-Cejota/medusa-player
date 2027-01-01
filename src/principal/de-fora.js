// Músicas abertas pelo gerenciador de arquivos ("Abrir com"). Ficam só na memória: nada vai para a biblioteca, o índice ou o disco.
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseFile } from 'music-metadata';
import { EXTENSOES, videoDasEtiquetas } from './biblioteca.js';

// Os tipos do .desktop. O app aparece em "Abrir com", e quem abre por padrão continua o mesmo.
export const TIPOS_DE_AUDIO = ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/flac', 'audio/x-flac', 'audio/ogg', 'audio/x-vorbis+ogg', 'audio/x-opus+ogg', 'audio/opus', 'audio/wav', 'audio/x-wav', 'audio/vnd.wave'];
const LIMITE = 300;

// Tudo o que não for opção (--algo) é um arquivo. Aceita caminho e file://.
export function arquivosDosArgumentos(args, onde = '/') {
  const l = [];
  for (const a of args) {
    if (typeof a !== 'string' || !a || a.startsWith('--')) continue;
    let p = a;
    if (/^file:/i.test(a)) { try { p = fileURLToPath(a); } catch { continue; } } else if (/^[a-z][a-z\d+.-]+:\/\//i.test(a)) continue;
    if (EXTENSOES.has(path.extname(p).toLowerCase())) l.push(path.resolve(onde, p));
  }
  return [...new Set(l)].slice(0, LIMITE);
}

export class DeFora {
  constructor() { this.musicas = new Map(); this.espera = []; }
  chegaram(l) { this.espera.push(...l.filter((p) => !this.espera.includes(p))); return l.length > 0; }
  caminho(id) { return this.musicas.get(id)?.arquivo ?? null; }
  publica(m) { const { arquivo, ...x } = m; return x; }

  async pegar(repetida = () => null) {
    const l = this.espera.splice(0), saida = [], falhas = [];
    for (const arquivo of l) {
      try {
        const st = await fsp.stat(arquivo);
        if (!st.isFile()) throw new Error('nao-e-arquivo');
        const m = await this.ler(arquivo, st);
        this.musicas.set(m.id, m);
        saida.push({ ...this.publica(m), repetida: repetida(m) });
      } catch { falhas.push(path.basename(arquivo)); }
    }
    return { musicas: saida, falhas };
  }

  async ler(arquivo, st) {
    const nome = path.basename(arquivo), base = path.basename(arquivo, path.extname(arquivo)).normalize('NFC');
    let c = {}, f = {}, videoId = null;
    try { const r = await parseFile(arquivo, { duration: true }); c = r.common; f = r.format; videoId = videoDasEtiquetas(r); } catch { /* sem informações dentro: vale o nome do arquivo */ }
    const partes = base.replace(/^\d{1,3}[\s._-]+(?=\S)/, '').split(' - ');
    return {
      id: `fora-${crypto.randomBytes(6).toString('hex')}`, deFora: true, arquivo, nome, tamanho: st.size, mtime: Math.round(st.mtimeMs),
      titulo: c.title?.trim() || (partes.length > 1 ? partes.slice(1).join(' - ') : partes[0]).trim() || base, artista: (c.artist || (partes.length > 1 ? partes[0] : '')).trim(),
      album: (c.album || '').trim(), genero: ((c.genres ?? c.genre)?.[0] || '').trim(), duracao: f.duration || 0, faixa: Number(c.trackNumber ?? c.track?.no) || 0, ano: c.year ? String(c.year) : '', capa: Boolean(c.picture?.length), videoId
    };
  }

  // A capa sai de dentro do arquivo a cada pedido e não é guardada.
  async capa(id) {
    const m = this.musicas.get(id);
    if (!m?.capa) return null;
    const p = (await parseFile(m.arquivo, { duration: false })).common.picture?.[0];
    return p ? { dados: Buffer.from(p.data), tipo: /^image\/[\w.+-]+$/.test(p.format) ? p.format : 'image/jpeg' } : null;
  }

  /** Copia para a biblioteca. O original fica onde está. Para de verdade se o disco encher ou sair. */
  async importar(bib, ids, r, { aoProgresso, sinal } = {}) {
    const novas = [], repetidas = [], falhas = [], um = ids.length === 1;
    for (const [i, id] of ids.entries()) {
      if (sinal?.aborted) break;
      const m = this.musicas.get(id);
      aoProgresso?.({ fase: 'copiando', parte: i / ids.length, n: i + 1, total: ids.length });
      if (!m) continue;
      const meta = { titulo: um ? r.titulo : m.titulo, artista: um ? r.artista : m.artista, ...(um && r.artistas ? bib.artistasCertos({ titulo: r.titulo, artistas: r.artistas, marcados: true }) : {}), genero: r.genero, album: r.album === '*' ? m.album : r.album, playlists: r.playlists, geral: r.geral, duracao: m.duracao, faixa: m.faixa, ano: m.ano, capa: m.capa, videoId: m.videoId };
      try { novas.push(await bib.adicionarArquivo(m.arquivo, meta, { copiar: true })); } catch (e) {
        if (e.codigo === 'repetida') { repetidas.push(e.id); continue; }
        if (e.code === 'ENOSPC' || e.codigo === 'disco-fora' || um) { if (!novas.length) throw e; falhas.push({ nome: m.nome, erro: e.codigo ?? (e.code === 'ENOSPC' ? 'disco-cheio' : 'erro') }); break; }
        falhas.push({ nome: m.nome, erro: e.codigo ?? 'erro' });
      }
    }
    return { novas, repetidas, falhas };
  }
}
