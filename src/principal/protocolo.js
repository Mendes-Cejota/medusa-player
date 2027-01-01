// medusa://app/...    interface      medusa://som/<id>   áudio, com suporte a avançar
// medusa://miniatura/<id>  capinha de uma playlist que ainda não foi baixada
// medusa://capa/<id>  capa embutida  medusa://papel, medusa://distro    medusa://capaviva/<arquivo> capa em vídeo
import fsp from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.apng': 'image/png', '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.flac': 'audio/flac', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.webm': 'video/webm' };
export const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' medusa: data: blob:; media-src medusa:; connect-src 'self' medusa:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const nada = (n = 404) => new Response(null, { status: n });

async function comFaixa(pedido, arquivo) {
  const { size } = await fsp.stat(arquivo);
  const tipo = TIPOS[path.extname(arquivo).toLowerCase()] ?? 'application/octet-stream';
  const m = /^bytes=(\d*)-(\d*)$/.exec(pedido.headers.get('range') ?? '');
  let ini = 0, fim = size - 1, status = 200;
  if (m && (m[1] || m[2])) {
    if (m[1]) { ini = Number(m[1]); if (m[2]) fim = Math.min(fim, Number(m[2])); } else ini = Math.max(0, size - Number(m[2]));
    if (ini > fim) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    status = 206;
  }
  const h = { 'Content-Type': tipo, 'Content-Length': String(fim - ini + 1), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': 'medusa://app' };
  if (status === 206) h['Content-Range'] = `bytes ${ini}-${fim}/${size}`;
  const f = fs.createReadStream(arquivo, { start: ini, end: fim });
  f.on('error', () => {});
  pedido.signal.addEventListener('abort', () => f.destroy(), { once: true });
  return new Response(Readable.toWeb(f), { status, headers: h });
}

export function atender({ interfaceDir, som, capa, papel, distro, gif = () => null, animacao = () => null, capaviva = () => null, clipe = () => null, trecho = () => null, miniatura = () => null }) {
  return async (pedido) => {
    try {
      const u = new URL(pedido.url);
      const id = decodeURIComponent(u.pathname.slice(1));
      if (u.host === 'app') {
        const p = path.normalize(path.join(interfaceDir, id));
        if (!p.startsWith(interfaceDir + path.sep)) return nada(403);
        const ext = path.extname(p);
        return new Response(await fsp.readFile(p), { headers: { 'Content-Type': TIPOS[ext] ?? 'application/octet-stream', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff' } });
      }
      if (u.host === 'som') { const f = som(id); return f ? await comFaixa(pedido, f) : nada(); }
      if (u.host === 'clipe') { const f = clipe(); return f ? await comFaixa(pedido, f) : nada(); }
      if (u.host === 'trecho') { const f = trecho(id); return f ? await comFaixa(pedido, f) : nada(); }
      if (u.host === 'capaviva') { const f = capaviva(id); return f ? await comFaixa(pedido, f) : nada(); }
      const arq = u.host === 'capa' ? await capa(id) : u.host === 'papel' ? papel() : u.host === 'distro' ? distro(id) : u.host === 'gif' ? gif() : u.host === 'animacao' ? animacao(id) : u.host === 'miniatura' ? await miniatura(id) : null;
      if (!arq) return nada();
      if (arq.dados) return new Response(arq.dados, { headers: { 'Content-Type': arq.tipo, 'Cache-Control': u.host === 'miniatura' ? 'max-age=3600' : 'no-store', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': 'medusa://app' } });
      return new Response(await fsp.readFile(arq), { headers: { 'Content-Type': TIPOS[path.extname(arq).toLowerCase()] ?? 'image/jpeg', 'Cache-Control': u.host === 'capa' ? 'max-age=86400' : 'no-store', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': 'medusa://app' } });
    } catch { return nada(); }
  };
}
