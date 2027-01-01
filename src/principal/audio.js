// Conversão e etiquetas com o ffmpeg embutido.
import path from 'node:path';
import fsp from 'node:fs/promises';
import { rodar, ambienteLimpo } from './processos.js';

export class Audio {
  constructor(pasta) { this.pasta = pasta; }

  _rodar(nome, args, op = {}) {
    return rodar(path.join(this.pasta, nome), args, { ...op, env: ambienteLimpo({ LD_LIBRARY_PATH: this.pasta }) });
  }

  ffmpeg(args, op) { return this._rodar('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], op); }

  async sondar(arquivo) {
    const { saida } = await this._rodar('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', arquivo], { tempo: 30000 });
    return JSON.parse(saida);
  }

  async capaQuadrada(entrada, saida) {
    await this.ffmpeg(['-v', 'error', '-i', entrada, '-vf', "crop='min(iw,ih)':'min(iw,ih)',scale='min(1000,iw)':-2", '-frames:v', '1', '-update', '1', '-pix_fmt', 'yuvj420p', '-q:v', '2', saida], { tempo: 60000 });
    return saida;
  }

  // Gera MP3 ou M4A já com informações e capa dentro.
  async converter({ entrada, capa, meta = {}, formato = 'mp3', saida, aoProgresso, sinal }) {
    const sonda = await this.sondar(entrada);
    const faixa = sonda.streams.find((s) => s.codec_type === 'audio');
    if (!faixa) throw Object.assign(new Error('sem áudio'), { codigo: 'sem-audio' });
    const total = Number(sonda.format.duration || faixa.duration || 0);
    const a = ['-v', 'error', '-i', entrada];
    if (capa) a.push('-i', capa);
    a.push('-map', '0:a:0');
    if (capa) a.push('-map', '1:v:0', '-c:v', 'copy', '-disposition:v:0', 'attached_pic', '-metadata:s:v', 'title=Album cover', '-metadata:s:v', 'comment=Cover (front)');
    a.push('-map_metadata', '-1');
    if (formato === 'm4a') a.push(...(faixa.codec_name === 'aac' ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '256k']), '-movflags', '+faststart', '-f', 'ipod');
    else a.push('-c:a', 'libmp3lame', '-q:a', '0', '-id3v2_version', '3', '-write_id3v1', '1', '-f', 'mp3');
    const campos = { title: meta.titulo, artist: meta.artista, album: meta.album, album_artist: meta.artistaAlbum, genre: meta.genero, track: meta.faixa, date: meta.ano, comment: meta.comentario, producer: meta.producao?.join(', '), artists: meta.artistas?.length > 1 ? meta.artistas.join('; ') : '' };
    for (const [k, v] of Object.entries(campos)) if (v) a.push('-metadata', `${k}=${v}`);
    a.push('-progress', 'pipe:1', '-nostats', saida);
    await this.ffmpeg(a, {
      sinal,
      aoLinha: (l) => {
        const m = /^out_time_us=(\d+)/.exec(l);
        if (m && total) aoProgresso?.(Math.min(1, Number(m[1]) / 1e6 / total));
      }
    });
    const { size } = await fsp.stat(saida);
    if (!size) throw new Error('arquivo vazio');
    return { duracao: total };
  }
}
