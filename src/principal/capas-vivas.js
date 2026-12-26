// Capas animadas: a escolha e a cópia leve ficam em .medusa/capas. A capa dentro do áudio e o arquivo original não mudam.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { OCULTA } from './biblioteca.js';
import { gravarSeguro } from './arquivos.js';

export const PASTA_CAPAS = `${OCULTA}/capas`;
export const ACEITA = ['.gif', '.webp', '.mp4', '.webm'];
export const MAXIMO = 15;
const LADO = 640;
const erro = (codigo, detalhe) => Object.assign(new Error(codigo), { codigo, detalhe });
const MODOS = ['parada', 'movimento', 'clipe', 'video'], NOME = /^[\w-]{1,80}\.webm$/;
// arquivo: o GIF ou vídeo da pessoa. clipe: o trecho do vídeo da música.
const nome = (n) => (NOME.test(n ?? '') ? n : null);
const umaEscolha = (e) => {
  const r = { modo: 'parada', arquivo: nome(e?.arquivo), clipe: nome(e?.clipe) };
  if (MODOS.includes(e?.modo) && (e.modo !== 'video' || r.arquivo) && (e.modo !== 'clipe' || r.clipe)) r.modo = e.modo;
  return r;
};

/* ---------- ffmpeg ---------- */
// GIF e WebP nem sempre dizem a duração: aí o ffmpeg passa pelo arquivo e conta.
export async function examinar(audio, arquivo) {
  const ext = path.extname(arquivo).toLowerCase();
  if (!ACEITA.includes(ext)) throw erro('video-formato');
  const s = await audio.sondar(arquivo).catch(() => { throw erro('video-ruim'); });
  const v = s.streams?.find((x) => x.codec_type === 'video' && !x.disposition?.attached_pic);
  if (!v) throw erro('video-ruim');
  let duracao = Number(s.format?.duration) || Number(v.duration) || 0, quadros = Number(v.nb_frames) || 0;
  if (!duracao || (!quadros && ACEITA.indexOf(ext) < 2)) {
    await audio.ffmpeg(['-v', 'error', '-i', arquivo, '-an', '-progress', 'pipe:1', '-nostats', '-f', 'null', '-'], { tempo: 120000, aoLinha: (l) => { const m = /^(out_time_us|frame)=(\d+)/.exec(l); if (m) { if (m[1] === 'frame') quadros = Number(m[2]); else duracao = Math.max(duracao, Number(m[2]) / 1e6); } } }).catch(() => { throw erro('video-ruim'); });
  }
  if (duracao < 0.08 || quadros === 1) throw erro('video-parado');
  return { duracao };
}
const QUADRADO = `crop='min(iw,ih)':'min(iw,ih)'`;
const lento = (arquivo) => /\.(gif|webp)$/i.test(arquivo);
const recorte = (arquivo, inicio, duracao) => (lento(arquivo) ? ['-i', arquivo, '-ss', String(inicio), ...(duracao ? ['-t', String(duracao)] : [])] : ['-ss', String(inicio), ...(duracao ? ['-t', String(duracao)] : []), '-i', arquivo]);
export async function quadro(audio, arquivo, inicio, destino) {
  await audio.ffmpeg(['-v', 'error', ...recorte(arquivo, inicio), '-an', '-frames:v', '1', '-update', '1', '-vf', `${QUADRADO},scale=360:360`, '-q:v', '4', destino], { tempo: 60000 }).catch(() => { throw erro('video-ruim'); });
  return fsp.readFile(destino);
}
export async function prepararCopia(audio, arquivo, { inicio, duracao, destino, sinal, aoProgresso }) {
  // O que for transparente vira fundo preto, em vez de cores estranhas.
  const filtro = `${QUADRADO},scale=${LADO}:${LADO}:flags=lanczos,fps=24,format=gbrap,premultiply=inplace=1,format=yuv420p`;
  await audio.ffmpeg(['-v', 'error', ...recorte(arquivo, inicio, duracao), '-an', '-sn', '-map_metadata', '-1', '-vf', filtro, '-c:v', 'libvpx-vp9', '-deadline', 'good', '-cpu-used', '5', '-row-mt', '1', '-b:v', '0', '-crf', '33', '-g', '48', '-progress', 'pipe:1', '-nostats', '-f', 'webm', destino], {
    sinal, tempo: 300000, aoLinha: (l) => { const m = /^out_time_us=(\d+)/.exec(l); if (m) aoProgresso?.(Math.min(1, Number(m[1]) / 1e6 / duracao)); }
  }).catch((e) => { throw e.codigo === 'cancelado' ? e : erro('video-ruim'); });
  if (!(await fsp.stat(destino)).size) throw erro('video-ruim');
}

// Dez quadros ao longo do vídeo, para a tira de escolher o trecho. Se forem todos iguais, o "clipe" é uma imagem parada.
export async function tira(audio, arquivo, duracao, pasta, { n = 10, sinal } = {}) {
  const l = Array.from({ length: n }, (_, i) => i), saida = [], cinza = [];
  await Promise.all([0, 1, 2].map(async (k) => {
    for (const i of l.filter((x) => x % 3 === k)) {
      const t = duracao * (i + 0.5) / n, a = path.join(pasta, `q${i}.jpg`), b = path.join(pasta, `q${i}.gray`);
      await audio.ffmpeg(['-v', 'error', '-ss', String(t), '-i', arquivo, '-an', '-filter_complex', `[0:v]split[x][y];[x]${QUADRADO},scale=160:160[a];[y]scale=48:48,format=gray[b]`, '-map', '[a]', '-frames:v', '1', '-update', '1', '-q:v', '5', a, '-map', '[b]', '-frames:v', '1', '-f', 'rawvideo', b], { tempo: 60000, sinal }).catch((e) => { throw e.codigo === 'cancelado' ? e : erro('video-ruim'); });
      saida[i] = (await fsp.readFile(a)).toString('base64');
      cinza[i] = await fsp.readFile(b);
    }
  }));
  let maior = 0;
  for (let i = 1; i < n; i++) { let s = 0; for (let j = 0; j < cinza[i].length; j++) s += Math.abs(cinza[i][j] - cinza[i - 1][j]); maior = Math.max(maior, s / cinza[i].length); }
  return { quadros: saida, parado: maior < 1.5, mudanca: maior };
}

/* ---------- escolhas ---------- */
export class CapasVivas {
  constructor(biblioteca) { this.b = biblioteca; this.d = null; }
  _abs(n) { return this.b.abs(`${PASTA_CAPAS}/${n}`); }
  async ler() {
    let x = null;
    try { x = JSON.parse(await this.b.fs.readFile(this._abs('escolhas.json'), 'utf8')); } catch { /* ainda não escolheu nada */ }
    const musicas = {};
    for (const [id, e] of Object.entries(x?.musicas ?? {})) if (this.b.dados.musicas[id]) musicas[id] = umaEscolha(e);
    this.d = { todas: umaEscolha(x?.todas), musicas };
    return this.d;
  }
  arquivo(nome) { return NOME.test(nome) ? this._abs(nome) : null; }
  _mudar(f) {
    return this.b._emFila(async () => {
      await this.b.exigirDisco();
      const d = structuredClone(await this.ler()), velhos = await f(d) ?? [];
      await this.b.pastaOculta('capas');
      await gravarSeguro(this._abs('escolhas.json'), JSON.stringify({ versao: 1, ...d }, null, 1), { fs: this.b.fs });
      this.d = d;
      const usados = new Set([d.todas, ...Object.values(d.musicas)].flatMap((e) => [e.arquivo, e.clipe]));
      for (const n of velhos) if (n && !usados.has(n)) await this.b.fs.rm(this._abs(n), { force: true }).catch(() => {});
      return d;
    });
  }
  _achar(d, id) { if (id && !this.b.dados.musicas[id]) throw erro('nao-existe'); return id ? d.musicas[id] ?? { modo: 'parada', arquivo: null, clipe: null } : d.todas; }
  // id vazio vale para todas as músicas. modo null volta a seguir a de todas.
  por(id, modo) {
    return this._mudar((d) => {
      const e = this._achar(d, id);
      if (modo === null && id) { delete d.musicas[id]; return [e.arquivo, e.clipe]; }
      if (!MODOS.includes(modo) || (modo === 'clipe' && !id)) throw erro('pedido-invalido');
      if ((modo === 'video' && !e.arquivo) || (modo === 'clipe' && !e.clipe)) throw erro('sem-video');
      const n = { ...e, modo };
      if (id) d.musicas[id] = n; else d.todas = n;
    });
  }
  porVideo(id, copia, modo = 'video') {
    return this._mudar(async (d) => {
      const e = this._achar(d, id), campo = modo === 'clipe' ? 'clipe' : 'arquivo', arquivo = `${id || 'todas'}-${modo === 'clipe' ? 'clipe-' : ''}${Date.now().toString(36)}.webm`;
      if (modo === 'clipe' && !id) throw erro('pedido-invalido');
      await this.b.pastaOculta('capas');
      await this.b.fs.copyFile(copia, this._abs(`${arquivo}.tmp`));
      await this.b.fs.rename(this._abs(`${arquivo}.tmp`), this._abs(arquivo));
      const n = { ...e, modo, [campo]: arquivo };
      if (id) d.musicas[id] = n; else d.todas = n;
      return [e[campo]];
    });
  }
}
