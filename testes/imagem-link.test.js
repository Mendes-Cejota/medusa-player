import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { imagemDoLink, lerEndereco, deDentro, pedirNaRede, imagemDaPagina } from '../src/download/imagem-link.js';

const JPG = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]), da = (codigo) => (e) => e.codigo === codigo;
// Sites de mentira: cada endereço tem uma resposta combinada.
const site = (m) => { const idas = []; return { idas, op: { agente: 'Medusa/teste', pedir: async (u) => { idas.push(u.href); const r = m[u.href]; if (r instanceof Error) throw r; return { status: 404, tipo: '', ir: null, corpo: Buffer.alloc(0), ...r }; } } }; };
const img = { status: 200, tipo: 'image/jpeg', corpo: JPG }, pag = (h) => ({ status: 200, tipo: 'text/html; charset=utf-8', corpo: Buffer.from(h) });

test('link da imagem, de qualquer site, com ou sem https', async () => {
  const s = site({ 'https://fotos.exemplo/a.jpg': img, 'http://velho.exemplo/a.jpg': img });
  for (const l of ['https://fotos.exemplo/a.jpg', ' fotos.exemplo/a.jpg ', 'http://velho.exemplo/a.jpg', 'https://www.google.com/imgres?imgurl=https%3A%2F%2Ffotos.exemplo%2Fa.jpg&x=1']) assert.deepEqual(await imagemDoLink(l, s.op), JPG, l);
  assert.deepEqual(await imagemDoLink(`data:image/jpeg;base64,${JPG.toString('base64')}`, s.op), JPG);
});
test('link de uma página: vale a imagem que ela indica, e só uma vez', async () => {
  const s = site({ 'https://a.exemplo/pin/1': { status: 302, ir: '/pin/2' }, 'https://a.exemplo/pin/2': pag('<head><meta content="https://i.exemplo/x.jpg?a=1&amp;b=2" property="og:image"/></head>'), 'https://i.exemplo/x.jpg?a=1&b=2': img, 'https://a.exemplo/volta': pag('<meta property="og:image" content="/volta">'), 'https://a.exemplo/nada': pag('<p>Entre na sua conta</p>') });
  assert.deepEqual(await imagemDoLink('https://a.exemplo/pin/1', s.op), JPG); assert.equal(s.idas.length, 3);
  for (const l of ['volta', 'nada', 'nao-existe']) await assert.rejects(imagemDoLink(`https://a.exemplo/${l}`, s.op), da('foto-site'), l);
  assert.equal(imagemDaPagina("<meta name='twitter:image' content='https://i.exemplo/t.png'>"), 'https://i.exemplo/t.png');
});
test('nunca entra no computador nem na rede de casa, nem por desvio', async () => {
  for (const l of ['', 'oi', 'file:///etc/hostname', 'ftp://a.exemplo/a.jpg', 'http://localhost/a.jpg', 'http://127.0.0.1/a.jpg', 'http://2130706433/a.jpg', 'http://192.168.0.1/a.jpg', 'http://[::1]/a.jpg', 'http://[::ffff:127.0.0.1]/a.jpg', 'https://eu:senha@a.exemplo/a.jpg']) assert.throws(() => lerEndereco(l), da('foto-link'), l);
  for (const ip of ['10.1.1.1', '172.20.0.1', '169.254.1.1', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', 'x']) assert.ok(deDentro(ip), ip);
  for (const ip of ['1.1.1.1', '2606:4700::1111', '172.32.0.1']) assert.ok(!deDentro(ip), ip);
  const s = site({ 'https://a.exemplo/d': { status: 302, ir: 'http://127.0.0.1:80/x' }, 'https://a.exemplo/p': pag('<meta property="og:image" content="http://192.168.1.1/x.jpg">') });
  for (const l of ['d', 'p']) await assert.rejects(imagemDoLink(`https://a.exemplo/${l}`, s.op), da('foto-site')); assert.equal(s.idas.length, 2);
});
test('o que não é foto, desvio sem fim e sem internet: uma frase para cada', async () => {
  const s = site({ 'https://a.exemplo/svg': { status: 200, tipo: 'image/svg+xml', corpo: Buffer.from('<svg/>') }, 'https://a.exemplo/zip': { status: 200, tipo: 'application/zip', corpo: Buffer.from('PK') }, 'https://a.exemplo/roda': { status: 302, ir: '/roda' }, 'https://a.exemplo/cai': new Error('ECONNRESET') });
  for (const [l, c] of [['svg', 'foto-invalida'], ['zip', 'foto-site'], ['roda', 'foto-site'], ['cai', 'sem-internet']]) await assert.rejects(imagemDoLink(`https://a.exemplo/${l}`, s.op), da(c), l);
  await assert.rejects(imagemDoLink('data:text/html;base64,AAAA', s.op), da('foto-invalida'));
});
test('na rede de verdade: identifica o app, para no limite e recusa o nome que leva para dentro', async (t) => {
  let agente; const srv = http.createServer((q, r) => { agente = q.headers['user-agent']; assert.equal(q.headers.cookie, undefined); if (q.url === '/grande') { r.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': 50e6 }); return r.end(); } r.writeHead(200, { 'content-type': 'image/jpeg' }); r.end(JPG); });
  await new Promise((x) => srv.listen(0, '127.0.0.1', x)); t.after(() => srv.close());
  const u = (c) => new URL(`http://fotos.exemplo:${srv.address().port}${c}`), procurar = (n, op, f) => (op.all ? f(null, [{ address: '127.0.0.1', family: 4 }]) : f(null, '127.0.0.1', 4)), op = { agente: 'Medusa/teste', procurar };
  assert.deepEqual((await pedirNaRede(u('/a.jpg'), op)).corpo, JPG); assert.equal(agente, 'Medusa/teste');
  await assert.rejects(pedirNaRede(u('/grande'), op), da('foto-grande'));
  await assert.rejects(pedirNaRede(new URL(`http://localhost:${srv.address().port}/a.jpg`), { agente: 'x' }), da('foto-link'));
});
