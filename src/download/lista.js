// Lê só a lista de uma playlist, sem baixar nada. As músicas chegam aos poucos.
import { lerLink } from './link.js';
import { arrumarInfo, arrumarFaixa, faixaSoTemPrevia, classificar, generoDoSite } from './youtube.js';
import { chave } from '../principal/nomes.js';

export const LIMITE_MIX = 50, LIMITE_LISTA = 5000;
const erro = (codigo, detalhe) => Object.assign(new Error(codigo), { codigo, detalhe });
const DE_ALBUM = /^(album|ep|single|compilation)$/i;
const texto = (s, n = 300) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export function cabecaDaLista(j, l) {
  const album = l.album || DE_ALBUM.test(j.album_type ?? '');
  const titulo = texto(j.playlist_title || j.playlist).replace(l.site === 'youtube' && album ? /^Album - / : /^$/, '');
  return { titulo, site: l.site, album, mix: l.mix, total: l.mix ? null : Number(j.playlist_count) || null };
}

// Uma linha da lista do YouTube. Sem título, o vídeo foi removido ou não abre daqui.
export function itemDoYouTube(j, album) {
  if (!/^[\w-]{11}$/.test(j.id ?? '')) return null;
  const base = { videoId: j.id, url: `https://www.youtube.com/watch?v=${j.id}`, capa: `https://i.ytimg.com/vi/${j.id}/mqdefault.jpg` };
  const fora = !j.title || /^\[(private|deleted|unavailable) video\]$/i.test(j.title);
  if (fora) return { ...base, titulo: '', artista: '', album: '', duracao: 0, genero: '', motivo: /^\[private/i.test(j.title ?? '') ? 'privada' : 'removida' };
  const i = arrumarInfo(album ? { id: j.id, track: texto(j.title), artist: texto(j.channel ?? j.uploader).replace(/\s*-\s*Topic$/i, '') } : { id: j.id, title: texto(j.title), channel: texto(j.channel ?? j.uploader) });
  const motivo = /^(is_live|is_upcoming|post_live)$/.test(j.live_status ?? '') ? 'ao-vivo' : /^(private|premium_only|subscriber_only|needs_auth)$/.test(j.availability ?? '') ? 'privada' : null;
  return { ...base, ...(/^UC[\w-]{22}$/.test(j.channel_id ?? '') ? { canal: { id: j.channel_id, nome: texto(j.channel ?? j.uploader, 120) } } : {}), titulo: i.titulo, artista: i.artista, pistas: album ? { doSite: [i.artista], lados: null, canal: '' } : i.pistas, album: album || '', duracao: Number(j.duration) || 0, genero: generoDoSite(j), motivo };
}

// "Artista - Música" publicado pelo próprio artista: o nome dele sai do título.
export function separarDono(titulo, artista) {
  const m = /^(.{1,80}?)\s+[-–—]\s+(.+)$/.exec(titulo);
  return m && chave(m[1]) && chave(m[1]) === chave(artista) ? m[2].trim() : titulo;
}
const idDaNuvem = (url) => { const l = lerLink(url ?? ''); return l.site === 'soundcloud' && l.id ? l : null; };
export function itemDaNuvem(j, album) {
  const l = idDaNuvem(j.webpage_url) ?? idDaNuvem(j.url);
  // Na primeira leitura, o SoundCloud só entrega os endereços. O nome vem na segunda.
  if (!j.title) return { videoId: l?.id ?? null, url: l?.url ?? (/^\d{1,20}$/.test(j.id ?? '') ? `sc-numero:${j.id}` : null), numero: String(j.id ?? ''), titulo: l ? texto(l.id.split('/')[1].replace(/[-_]+/g, ' ')) : '', artista: '', album: album || '', duracao: 0, genero: '', capa: '', motivo: null, lendo: true };
  if (!l) return null;
  const f = arrumarFaixa(j, l), capa = (j.thumbnails ?? []).find((t) => t.id === 'large')?.url ?? j.thumbnail ?? '';
  return { videoId: l.id, url: l.url, numero: String(j.id ?? ''), titulo: separarDono(f.titulo, f.artista), artista: f.artista, pistas: album ? { doSite: [f.artista], lados: null, canal: '' } : { ...f.pistas, lados: separarDono(f.titulo, f.artista) === f.titulo ? f.pistas.lados : null }, album: album || '', duracao: Number(f.duracao) || 0, genero: f.genero, capa, motivo: faixaSoTemPrevia(j) ? 'previa' : null };
}
const MOTIVOS = { 'sc-removida': 'removida', 'sc-privada': 'privada', 'sc-regiao': 'regiao', 'sc-assinantes': 'assinantes', 'sc-previa': 'previa', 'sc-sem-audio': 'sem-audio' };
export const motivoCurto = (codigo) => MOTIVOS[codigo] ?? 'removida';

/**
 * @param {{youtube: object, lista: object, sinal: AbortSignal, aoChegar: (p: object) => void}} op
 * aoChegar recebe {cabeca}, {itens: [...]}, {plana: true} quando a lista inteira apareceu, e {mudou: [...]}. Cada item tem a sua posição em "i".
 */
export async function lerLista({ youtube, lista, sinal, aoChegar }) {
  const limite = lista.mix ? LIMITE_MIX : LIMITE_LISTA, itens = [], vistos = new Set();
  let cabeca = null;
  const por = (j) => {
    if (!cabeca) { cabeca = cabecaDaLista(j, lista); aoChegar({ cabeca }); }
    const album = cabeca.album ? cabeca.titulo : '';
    const x = lista.site === 'youtube' ? itemDoYouTube(j, album) : itemDaNuvem(j, album);
    if (!x) return;
    x.i = itens.length;
    if (cabeca.album) x.faixa = Number(j.playlist_index) || x.i + 1;
    if (x.videoId && vistos.has(x.videoId)) x.motivo = 'repetida'; else if (x.videoId) vistos.add(x.videoId);
    itens.push(x);
    aoChegar({ itens: [x] });
  };
  const linha = (f) => (l) => { if (l[0] !== '{') return; let j; try { j = JSON.parse(l); } catch { return; } f(j); };
  await youtube._ytdlp(['--flat-playlist', '--lazy-playlist', '--yes-playlist', '--no-warnings', '--playlist-end', String(limite), '-j', '--', lista.url], { tempo: 300000, sinal, aoLinha: linha(por) });
  if (!itens.length) throw erro('lista-vazia');
  // A partir daqui já dá para baixar. No SoundCloud, os nomes continuam chegando.
  aoChegar({ plana: true });
  if (lista.site === 'soundcloud') await detalhesDaNuvem({ youtube, lista, sinal, itens, vistos, album: cabeca.album ? cabeca.titulo : '', aoChegar, linha });
  if (itens.every((x) => x.motivo && x.motivo !== 'repetida')) throw erro('lista-sem-musica');
  return { cabeca, itens };
}
// Segunda leitura do SoundCloud: nome, duração, gênero e se a faixa inteira está liberada. Continua sem baixar áudio.
async function detalhesDaNuvem({ youtube, lista, sinal, itens, vistos, album, aoChegar, linha }) {
  const falhas = new Map(), porNumero = new Map(itens.map((x) => [x.numero, x]));
  let resto = '';
  const receber = (j) => {
    const x = porNumero.get(String(j.id)) ?? itens[Number(j.playlist_index) - 1], n = x && itemDaNuvem(j, album);
    if (!x?.lendo || !n) return;
    const antes = x.videoId;
    if (x.motivo === 'repetida') n.motivo = 'repetida';
    delete x.lendo;
    Object.assign(x, n);
    if (antes !== x.videoId) { if (vistos.has(x.videoId)) x.motivo = 'repetida'; else vistos.add(x.videoId); }
    aoChegar({ mudou: [x] });
  };
  const aoErro = (d) => { resto += d; const l = resto.split('\n'); resto = l.pop(); for (const t of l) { const m = /ERROR: \[soundcloud\] ([^:\s]+):/i.exec(t); if (m) falhas.set(m[1], motivoCurto(classificar(t))); } };
  try {
    await youtube._ytdlp(['--lazy-playlist', '--yes-playlist', '--ignore-errors', '--no-warnings', '--playlist-end', String(itens.length), '-j', '--', lista.url], { tempo: 0, sinal, aoLinha: linha(receber), aoErro });
  } catch (e) {
    // Com alguma faixa fora do ar, o yt-dlp termina com erro mesmo tendo lido as outras.
    if (e.codigo === 'cancelado' || (['sem-internet', 'sc-espere', 'site-espere'].includes(e.codigo) && itens.every((x) => x.lendo))) throw e;
  }
  for (const x of itens) {
    if (!x.lendo) continue;
    delete x.lendo;
    x.motivo ??= falhas.get(x.numero) ?? falhas.get(x.videoId?.slice(3)) ?? null;
    // Não consegui ler esta agora, mas ela tem endereço: tenta de verdade na hora de baixar.
    aoChegar({ mudou: [x] });
  }
}
