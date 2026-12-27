import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pastaTemp } from './apoio.js';
import { YouTube } from '../src/download/youtube.js';
import { Registro } from '../src/download/registro.js';
import { FotosArtistas } from '../src/principal/fotos-artistas.js';

// Um yt-dlp de mentira que falha as primeiras vezes, com a mensagem pedida, e depois responde.
async function casa(t, falhas, mensagem, nova = '2026.12.12') {
  const p = await pastaTemp(t), prog = path.join(p, 'yt'), conta = path.join(p, 'conta');
  await fsp.writeFile(prog, `#!/bin/sh\ncase "$*" in *--version*) echo 2026.12.12; exit 0;; esac\necho x >> "${conta}"\nif [ $(wc -l < "${conta}") -le ${falhas} ]; then echo "WARNING: detalhe que faltava" >&2; echo "ERROR: [youtube] abc: ${mensagem}" >&2; exit 1; fi\necho '{"id":"y5W72xxqzAA","title":"Caju Norte - Domingo (Clipe)","channel":"Caju Norte","duration":100}'\n`, { mode: 0o755 });
  const y = new YouTube({ embutido: prog, pastaModulo: path.join(p, 'm'), temporaria: p, audio: {}, node: process.execPath, registro: new Registro(path.join(p, 'r')), espera: 5, buscar: async () => { if (!nova) throw new Error('sem rede'); return { url: `https://github.com/yt-dlp/yt-dlp/releases/tag/${nova}` }; } });
  return { y, pedidos: async () => (await fsp.readFile(conta, 'utf8')).trim().split('\n').length, registro: async () => { await y.registro._vez; return fsp.readFile(y.registro.arquivo, 'utf8'); } };
}
const LINK = 'https://youtu.be/y5W72xxqzAA', RECUSA = 'unable to download video data: HTTP Error 403: Forbidden';
test('recusa passageira: tenta mais uma vez sozinho, e o erro completo fica guardado', async (t) => {
  const c = await casa(t, 1, RECUSA);
  assert.equal((await c.y.info(LINK)).artista, 'Caju Norte'); assert.equal(await c.pedidos(), 2);
  const r = await c.registro(); for (const s of ['etapa: buscar', 'tentativa: 1', 'youtube-recusou', 'HTTP Error 403', 'detalhe que faltava', '2026.12.12', 'y5W72xxqzAA']) assert.ok(r.includes(s), s);
});
test('recusa que continua: só diz "desatualizado" se houver mesmo um módulo mais novo', async (t) => {
  for (const [nova, codigo] of [['2026.12.12', 'youtube-recusou'], ['2027.01.05', 'modulo-desatualizado'], [null, 'youtube-recusou']]) { const c = await casa(t, 9, RECUSA, nova); await assert.rejects(c.y.info(LINK), { codigo }); assert.equal(await c.pedidos(), 2); }
});
test('se o site pede para esperar ou bloqueia, não insiste', async (t) => {
  for (const [m, codigo] of [['HTTP Error 429: Too Many Requests', 'site-espere'], ['Sign in to confirm you are not a bot', 'youtube-bloqueou'], ['Video unavailable', 'video-indisponivel']]) { const c = await casa(t, 9, m); await assert.rejects(c.y.info(LINK), { codigo }); assert.equal(await c.pedidos(), 1); }
});
test('cancelar durante a espera não faz outro pedido', async (t) => {
  const c = await casa(t, 9, RECUSA), s = new AbortController(); c.y.espera = 60000;
  const p = c.y.info(LINK, { sinal: s.signal }); setTimeout(() => s.abort(), 400);
  await assert.rejects(p, { codigo: 'cancelado' }); assert.equal(await c.pedidos(), 1);
});
test('fotos: com o serviço cheio, tenta de novo sozinho e para depois de três vezes', async () => {
  let n = 0, cheio = true;
  const b = { dados: { musicas: {}, artistas: {} }, porFoto: async () => ({ volta: 1 }) }, novo = () => new FotosArtistas({ minuto: 1, bib: () => b, avisar: () => {}, lembrar: () => {}, reduzir: (x) => x, fotos: { procurar: async ({ nome }) => { n++; if (cheio) throw Object.assign(new Error('x'), { codigo: 'mb-ocupado' }); return { certa: { nome, de: 'y', imagem: Buffer.from('x') } }; } } });
  const f = novo(); f._maisTarde = f._maisTarde.bind(f); f.procurar([{ nome: 'Lia' }]); await new Promise((r) => setTimeout(r, 2)); assert.equal(f.ver()[0].sozinho, true); cheio = false; await new Promise((r) => setTimeout(r, 40)); assert.equal(f.ver()[0].estado, 'achei'); assert.equal(n, 2);
  cheio = true; n = 0; const g = novo(); g.procurar([{ nome: 'Nilo' }]); await new Promise((r) => setTimeout(r, 200)); assert.equal(n, 4); assert.deepEqual([g.ver()[0].estado, g.ver()[0].sozinho], ['depois', false]);
});
