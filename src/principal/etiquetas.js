// Troca as informações dentro de um arquivo de música, sem mexer no áudio. Só os campos pedidos mudam.
// O arquivo novo é feito ao lado, conferido e só então toma o lugar do antigo. Dá para voltar ao que era.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseFile } from 'music-metadata';

const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
/** O que Sincronizar troca. Modificar pede também title, genre, track, date e picture ({format, data} ou null). */
export const QUEM = ['artist', 'album_artist', 'album', 'producer', 'artists'];
const ANTIGOS = ['artist', 'album_artist', 'album', 'producer'];
const QUADRO = { artist: 'TPE1', album_artist: 'TPE2', album: 'TALB', title: 'TIT2', genre: 'TCON', track: 'TRCK', picture: 'APIC' }, LIVRE = { producer: 'producer', artists: 'ARTISTS' };
const VORBIS = { artist: 'ARTIST', album_artist: 'ALBUMARTIST', album: 'ALBUM', producer: 'PRODUCER', artists: 'ARTISTS', title: 'TITLE', genre: 'GENRE', track: 'TRACKNUMBER', date: 'DATE' };

/* ---------- MP3: mexe só nos quadros que mudam ---------- */
const synch = (b, i) => ((b[i] & 127) << 21) | ((b[i + 1] & 127) << 14) | ((b[i + 2] & 127) << 7) | (b[i + 3] & 127);
const deSynch = (n) => Buffer.from([(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]);
/** Devolve null quando a etiqueta é de um tipo que não dá para mexer com segurança. */
async function lerId3(h, tamanho) {
  const c = Buffer.alloc(10), { bytesRead } = await h.read(c, 0, 10, 0);
  let v1 = null;
  if (tamanho > 128) { const f = Buffer.alloc(128); await h.read(f, 0, 128, tamanho - 128); if (f.toString('latin1', 0, 3) === 'TAG') v1 = f; }
  if (bytesRead < 10 || c.toString('latin1', 0, 3) !== 'ID3') return { versao: 3, quadros: [], sobra: 0, fim: 0, v1, nova: true };
  const versao = c[3], n = synch(c, 6);
  if (![3, 4].includes(versao) || c[5] || n > 64e6 || 10 + n > tamanho) return null;
  const b = Buffer.alloc(n), quadros = [];
  await h.read(b, 0, n, 10);
  let i = 0;
  while (i + 10 <= n && b[i]) {
    const id = b.toString('latin1', i, i + 4), t = versao === 4 ? synch(b, i + 4) : b.readUInt32BE(i + 4);
    if (!/^[A-Z\d]{4}$/.test(id) || i + 10 + t > n) return null;
    // A versão 2.4 escrita errada por alguns programas: o próximo quadro não estaria no lugar.
    const prox = i + 10 + t;
    if (prox + 4 <= n && b[prox] && !/^[A-Z\d]{4}$/.test(b.toString('latin1', prox, prox + 4))) return null;
    quadros.push({ id, cru: b.subarray(i, prox) });
    i = prox;
  }
  return { versao, quadros, sobra: n - i, fim: 10 + n, v1, nova: false };
}
function lerTexto(q, versao) {
  const cod = q.cru[10], d = q.cru.subarray(11);
  if (cod === 1) return d[0] === 0xfe ? Buffer.from(d.subarray(2, 2 + ((d.length - 2) & ~1))).swap16().toString('utf16le') : d.subarray(d[0] === 0xff ? 2 : 0).toString('utf16le');
  return d.toString(versao === 4 && cod === 3 ? 'utf8' : 'latin1');
}
const eLivre = (q, nome, versao) => q.id === 'TXXX' && lerTexto(q, versao).split('\0')[0].toLowerCase() === nome.toLowerCase();
const eDele = (q, campo, versao) => (LIVRE[campo] ? eLivre(q, LIVRE[campo], versao) : campo === 'date' ? ['TYER', 'TDRC'].includes(q.id) : q.id === QUADRO[campo]);
function quadroNovo(campo, texto, versao) {
  if (campo === 'picture') return quadro('APIC', Buffer.concat([Buffer.from([0]), Buffer.from(texto.format, 'latin1'), Buffer.from([0, 3, 0]), texto.data]), versao);
  const utf = (s) => (versao === 4 ? Buffer.from(s, 'utf8') : Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')])), id = campo === 'date' ? (versao === 4 ? 'TDRC' : 'TYER') : QUADRO[campo] ?? 'TXXX';
  const corpo = Buffer.concat([Buffer.from([versao === 4 ? 3 : 1]), ...(id === 'TXXX' ? [utf(LIVRE[campo]), Buffer.alloc(versao === 4 ? 1 : 2)] : []), utf(String(texto))]);
  return quadro(id, corpo, versao);
}
function quadro(id, corpo, versao) {
  const tam = Buffer.alloc(4);
  if (versao === 4) deSynch(corpo.length).copy(tam); else tam.writeUInt32BE(corpo.length);
  return { id, cru: Buffer.concat([Buffer.from(id, 'latin1'), tam, Buffer.alloc(2), corpo]) };
}
const curto = (s, n = 30) => { const b = Buffer.alloc(n); Buffer.from(String(s ?? '').normalize('NFC').replace(/[^\u0000-\u00ff]/g, '?'), 'latin1').copy(b, 0, 0, n); return b; };
// O pedacinho antigo, no fim do arquivo, com os mesmos dados encurtados.
function mudarV1(v1, c) {
  const b = Buffer.from(v1);
  if ('title' in c) curto(c.title).copy(b, 3);
  if ('artist' in c) curto(c.artist).copy(b, 33);
  if ('album' in c) curto(c.album).copy(b, 63);
  if ('date' in c) curto(c.date, 4).copy(b, 93);
  if ('track' in c) { b[125] = 0; b[126] = Math.min(255, Number.parseInt(c.track, 10) || 0); }
  if ('genre' in c) b[127] = 255;
  return b;
}
async function escreverId3(origem, tmp, x, quadros, sobra, v1, sem) {
  const corpo = Buffer.concat([...quadros.map((q) => q.cru), Buffer.alloc(sobra)]), cab = Buffer.concat([Buffer.from('ID3'), Buffer.from([x.versao, 0, 0]), deSynch(corpo.length)]);
  const { size } = await fsp.stat(origem), fim = size - (x.v1 ? 128 : 0);
  await fsp.writeFile(tmp, sem ? Buffer.alloc(0) : Buffer.concat([cab, corpo]));
  await pipeline(fs.createReadStream(origem, { start: x.fim, end: fim - 1 }), fs.createWriteStream(tmp, { flags: 'a' }));
  if (v1) await fsp.appendFile(tmp, v1);
  // O áudio é copiado byte por byte: basta conferir o tamanho.
  if ((await fsp.stat(tmp)).size !== (sem ? 0 : 10 + corpo.length) + (fim - x.fim) + (v1 ? 128 : 0)) throw erro('copia-diferente');
}

/* ---------- os outros formatos: ffmpeg, sem converter ---------- */
const escapar = (s) => String(s).replace(/[=;#\\\n]/g, '\\$&');
async function lerOutro(arquivo) {
  const r = await parseFile(arquivo, { duration: false }), c = r.common, nativas = Object.values(r.native ?? {}).flat(), p = nativas.find((x) => /(^|:)producer$/i.test(x.id));
  const livre = (n) => { const v = nativas.find((x) => new RegExp(`(^|:)${n}$`, 'i').test(x.id))?.value; return typeof v === 'string' ? v : ''; }, faixa = c.track?.no ?? c.trackNumber;
  return { campos: { title: c.title ?? '', genre: (c.genres ?? c.genre)?.[0] ?? '', track: faixa ? `${faixa}${c.track?.of ? `/${c.track.of}` : ''}` : '', date: String(c.date ?? c.year ?? ''), artists: livre('artists'), artist: c.artist ?? '', album_artist: c.albumArtist ?? c.albumartist ?? '', album: c.album ?? '', producer: typeof p?.value === 'string' ? p.value : c.producer?.join?.(', ') ?? '' }, capa: c.picture?.[0] ?? null, nativas };
}
const blocoCapa = (p) => { const n = (x) => { const b = Buffer.alloc(4); b.writeUInt32BE(x); return b; }, t = Buffer.from(p.format), d = Buffer.from(p.data); return Buffer.concat([n(3), n(t.length), t, n(0), n(0), n(0), n(0), n(0), n(d.length), d]).toString('base64'); };
async function escreverOutro({ origem, tmp, campos, audio }) {
  const ext = path.extname(origem).toLowerCase(), a = ['-v', 'error', '-i', origem], lista = `${tmp}.txt`, ogg = ext === '.ogg' || ext === '.opus', trocaCapa = 'picture' in campos && ext !== '.wav';
  try {
    if (ogg) {
      // No OGG a capa é uma etiqueta: vai junto, por um arquivo, porque é grande.
      const { capa, nativas } = await lerOutro(origem), todas = new Map();
      const saem = new Set(['METADATA_BLOCK_PICTURE', 'ENCODER', ...Object.keys(campos).map((c) => VORBIS[c]), ...('album_artist' in campos ? ['ALBUM_ARTIST'] : []), ...('date' in campos ? ['YEAR'] : [])]);
      for (const { id, value } of nativas) if (typeof value === 'string' || typeof value === 'number') { const k = id.toUpperCase(); if (!saem.has(k)) todas.set(k, todas.has(k) ? `${todas.get(k)};${value}` : value); }
      for (const [c, v] of Object.entries(campos)) if (v && VORBIS[c]) todas.set(VORBIS[c], v);
      const foto = trocaCapa ? campos.picture : capa;
      if (foto) todas.set('METADATA_BLOCK_PICTURE', blocoCapa(foto));
      await fsp.writeFile(lista, `;FFMETADATA1\n${[...todas].map(([k, v]) => `${escapar(k)}=${escapar(v)}`).join('\n')}\n`);
      a.push('-f', 'ffmetadata', '-i', lista, '-map', '0:a:0', '-c', 'copy', '-map_metadata', '-1', '-map_metadata:s:a:0', '1:g');
    } else {
      if (trocaCapa && campos.picture) { await fsp.writeFile(lista, campos.picture.data); a.push('-i', lista); }
      a.push('-map', '0:a:0', ...(trocaCapa ? (campos.picture ? ['-map', '1:v:0', '-disposition:v:0', 'attached_pic'] : []) : ['-map', '0:v?']), '-c', 'copy', '-map_metadata', '0');
      for (const [k, v] of Object.entries(campos)) if (k !== 'picture') a.push('-metadata', `${k}=${v ?? ''}`);
      if (ext === '.m4a') a.push('-movflags', '+faststart', '-f', 'ipod');
      if (ext === '.mp3') a.push('-id3v2_version', '3', '-write_id3v1', '1');
    }
    await audio.ffmpeg([...a, tmp], { tempo: 300000 });
  } finally { await fsp.rm(lista, { force: true }); }
  // O áudio precisa ser o mesmo, pacote por pacote, e a capa também.
  const soma = async (p) => (await audio.ffmpeg(['-v', 'error', '-i', p, '-map', '0:a:0', '-c', 'copy', '-f', 'streamhash', '-hash', 'md5', '-'], { tempo: 300000 })).saida.trim();
  if ((await soma(origem)) !== (await soma(tmp))) throw erro('copia-diferente');
  const [x, y] = [await lerOutro(origem), await lerOutro(tmp)];
  if (Boolean(trocaCapa ? campos.picture : x.capa) !== Boolean(y.capa) || (ext !== '.wav' && ['artist', 'title'].some((c) => c in campos && y.campos[c] !== String(campos[c] ?? '').trim()))) throw erro('copia-diferente');
}

/* ---------- as duas portas ---------- */
/**
 * @param {{arquivo: string, tmp: string, audio: object, campos?: object, volta?: object}} op campos: só os que mudam; vazio tira. volta: o que "guardar" devolveu.
 * Prepara o arquivo novo em tmp. "trocar" põe no lugar.
 */
async function preparar({ arquivo, tmp, audio, campos, volta }) {
  if (path.extname(arquivo).toLowerCase() === '.mp3') {
    const h = await fsp.open(arquivo, 'r');
    let x;
    try { x = await lerId3(h, (await h.stat()).size); } finally { await h.close(); }
    if (x && (!volta || volta.id3)) {
      const mudam = volta ? volta.id3.quais ?? ANTIGOS : Object.keys(campos), quadros = x.quadros.filter((q) => !mudam.some((c) => eDele(q, c, x.versao)));
      if (volta) {
        for (const [i, b] of volta.id3.quadros) quadros.splice(i, 0, { cru: Buffer.from(b, 'base64') });
        return escreverId3(arquivo, tmp, x, quadros, volta.id3.sobra, volta.id3.v1 ? Buffer.from(volta.id3.v1, 'base64') : null, volta.id3.nova);
      }
      const novos = mudam.filter((c) => campos[c]).map((c) => quadroNovo(c, campos[c], x.versao));
      return escreverId3(arquivo, tmp, x, [...novos, ...quadros], Math.max(x.sobra, 256), x.v1 && mudarV1(x.v1, campos), false);
    }
  }
  return escreverOutro({ origem: arquivo, tmp, campos: volta ? { ...volta.campos, ...(volta.capa !== undefined ? { picture: volta.capa && { format: volta.capa.format, data: Buffer.from(volta.capa.data, 'base64') } } : {}) } : campos, audio });
}
/** O que o arquivo tem agora, para poder voltar. */
export async function guardar(arquivo, quais = QUEM) {
  if (path.extname(arquivo).toLowerCase() === '.mp3') {
    const h = await fsp.open(arquivo, 'r');
    try {
      const x = await lerId3(h, (await h.stat()).size);
      if (x) return { id3: { quais, quadros: x.quadros.map((q, i) => [i, q]).filter(([, q]) => quais.some((c) => eDele(q, c, x.versao))).map(([i, q]) => [i, q.cru.toString('base64')]), sobra: x.sobra, v1: x.v1?.toString('base64') ?? null, nova: x.nova } };
    } finally { await h.close(); }
  }
  const { campos, capa } = await lerOutro(arquivo);
  return { campos: Object.fromEntries(Object.entries(campos).filter(([c]) => quais.includes(c))), ...(quais.includes('picture') ? { capa: capa && { format: capa.format, data: Buffer.from(capa.data).toString('base64') } } : {}) };
}
/** A capa como está dentro do arquivo, ou null. */
export async function capaDentro(arquivo) { const p = (await parseFile(arquivo, { duration: false })).common.picture?.[0]; return p ? Buffer.from(p.data) : null; }
export const tipoDaImagem = (b) => (b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : 'image/jpeg');
/** O arquivo pode ser mexido? Só leitura quer dizer que a pessoa não quer. */
export async function exigirSolto(arquivo) {
  const st = await fsp.stat(arquivo);
  if (!(st.mode & 0o222)) throw erro('protegido');
  await fsp.access(arquivo, fs.constants.W_OK).catch(() => { throw erro('protegido'); });
  return st;
}
export async function gravar(op) {
  const { arquivo, tmp } = op;
  try {
    const st = await exigirSolto(arquivo);
    await preparar(op);
    await fsp.chmod(tmp, st.mode & 0o777).catch(() => {});
    const h = await fsp.open(tmp, 'r+');
    try { await h.sync(); } finally { await h.close(); }
    await fsp.rename(tmp, arquivo);
    return await fsp.stat(arquivo);
  } catch (e) { await fsp.rm(tmp, { force: true }).catch(() => {}); throw e; }
}
