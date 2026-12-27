// Baixa uma imagem só, do endereço que a pessoa colou. Serve para qualquer site aberto: sem conta, senha nem cookie.
// O link pode ser da imagem ou de uma página; na página, vale a imagem que ela mesma indica para compartilhar.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';

const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
const MAXIMO = 40e6, PAGINA = 3e6, SALTOS = 6;

// Endereços do próprio computador e da rede de casa ficam de fora: o link veio de outra pessoa ou de um site.
const DE_DENTRO = new net.BlockList();
for (const [r, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) DE_DENTRO.addSubnet(r, n, 'ipv4');
for (const [r, n] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) DE_DENTRO.addSubnet(r, n, 'ipv6');
export const deDentro = (ip) => { const f = net.isIP(ip); return !f || DE_DENTRO.check(ip, f === 6 ? 'ipv6' : 'ipv4'); };
// A conferência vale para o endereço que vai ser usado mesmo, não só para o nome.
const procurarNome = (nome, op, pronto) => dns.lookup(nome, { ...op, all: true }, (e, l) => {
  if (e) return pronto(e);
  const bons = l.filter((x) => !deDentro(x.address));
  if (!bons.length) return pronto(erro('foto-link'));
  if (op.all) pronto(null, bons); else pronto(null, bons[0].address, bons[0].family);
});

/** O que a pessoa colou vira um endereço. Aceita sem "https://" e o link de resultado do Google Imagens. */
export function lerEndereco(texto) {
  let s = String(texto ?? '').trim().replace(/^<|>$/g, '');
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
  let u; try { u = new URL(s); } catch { throw erro('foto-link'); }
  if (/(^|\.)google\.[a-z.]+$/.test(u.hostname) && u.pathname === '/imgres' && u.searchParams.get('imgurl')) { try { u = new URL(u.searchParams.get('imgurl')); } catch { throw erro('foto-link'); } }
  const casa = u.hostname.replace(/^\[|\]$/g, '');
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || !(casa.includes('.') || casa.includes(':')) || (net.isIP(casa) && deDentro(casa))) throw erro('foto-link');
  return u;
}
// "Copiar endereço da imagem" às vezes traz a própria imagem escrita no link.
function daPropriaEscrita(s) {
  const m = /^\s*data:image\/(?:jpe?g|png|webp);base64,([a-z0-9+/=\s]+)$/i.exec(s);
  return m ? Buffer.from(m[1], 'base64') : null;
}
export const ehImagem = (b) => (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') || (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP');

/** Um pedido só. Devolve {status, tipo, ir, corpo}. */
export function pedirNaRede(u, { agente, sinal, procurar = procurarNome }) {
  return new Promise((ok, nao) => {
    const q = (u.protocol === 'https:' ? https : http).get(u, { lookup: procurar, signal: sinal, headers: { 'User-Agent': agente, Accept: 'image/jpeg,image/png,image/webp,text/html;q=0.8', 'Accept-Encoding': 'identity' } }, (r) => {
      const tipo = r.headers['content-type'] ?? '', base = { status: r.statusCode, tipo, ir: r.headers.location ?? null };
      if (r.statusCode !== 200) { r.destroy(); return ok({ ...base, corpo: Buffer.alloc(0) }); }
      const html = /^text\/html/i.test(tipo), l = []; let n = 0;
      if (!html && Number(r.headers['content-length']) > MAXIMO) { r.destroy(); return nao(erro('foto-grande')); }
      r.on('data', (d) => {
        n += d.length; l.push(d);
        // De uma página basta o começo.
        if (html && n > PAGINA) { ok({ ...base, corpo: Buffer.concat(l) }); r.destroy(); } else if (!html && n > MAXIMO) { nao(erro('foto-grande')); r.destroy(); }
      });
      r.on('end', () => (r.complete ? ok({ ...base, corpo: Buffer.concat(l) }) : nao(erro('sem-internet'))));
      r.on('error', nao);
    });
    q.on('error', nao);
  });
}
const limpo = (s) => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/gi, "'").replace(/&quot;/g, '"').replace(/&#x2F;/gi, '/').trim();
/** A imagem que a página indica para quem compartilha o link. */
export function imagemDaPagina(html) {
  for (const nome of ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']) {
    for (const [m] of html.matchAll(/<meta\b[^>]{0,4000}>/gi)) {
      const at = (k) => { const x = new RegExp(`\\s${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(m); return x ? limpo(x[1] ?? x[2]) : ''; };
      if ((at('property') || at('name')).toLowerCase() === nome && at('content')) return at('content');
    }
  }
  return null;
}

/**
 * @param {string} texto o que a pessoa colou
 * @param {{agente: string, sinal?: AbortSignal, pedir?: Function}} op
 */
export async function imagemDoLink(texto, { agente, sinal, pedir = pedirNaRede }) {
  if (/^\s*data:/i.test(texto)) {
    const b = daPropriaEscrita(texto);
    if (!b || !ehImagem(b)) throw erro('foto-invalida');
    if (b.length > MAXIMO) throw erro('foto-grande');
    return b;
  }
  let u = lerEndereco(texto), pagina = false;
  const tempo = AbortSignal.timeout(30000), s = sinal ? AbortSignal.any([sinal, tempo]) : tempo;
  const outro = (x) => { try { return lerEndereco(new URL(x, u).href); } catch { throw erro('foto-site'); } };
  for (let i = 0; i < SALTOS; i++) {
    let r;
    try { r = await pedir(u, { agente, sinal: s }); } catch (e) { throw sinal?.aborted ? erro('cancelado') : e.codigo ? e : erro('sem-internet'); }
    if ([301, 302, 303, 307, 308].includes(r.status) && r.ir) { u = outro(r.ir); continue; }
    if (r.status !== 200) throw erro('foto-site');
    if (ehImagem(r.corpo)) return r.corpo;
    if (!/^text\/html/i.test(r.tipo)) throw erro(/^image\//i.test(r.tipo) ? 'foto-invalida' : 'foto-site');
    const x = pagina ? null : imagemDaPagina(r.corpo.toString('utf8'));
    if (!x) throw erro('foto-site');
    pagina = true; u = outro(x);
  }
  throw erro('foto-site');
}
