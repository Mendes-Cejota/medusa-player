import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { pastaTemp } from './apoio.js';
import { mudancas, motivo, trocar, vigiarReabertura, protegerAbertura, Atualizador } from '../src/principal/atualizar.js';
import { lugares } from '../src/principal/onde.js';
const dormir = (ms) => new Promise((r) => setTimeout(r, ms)), le = (p) => fs.readFile(p, 'utf8'), ha = (p) => fs.stat(p).then(() => true, () => false);

test('o que mudou: no idioma do app, em Markdown e no HTML do GitHub', async () => {
  const md = await le(new URL('../NOVIDADES.md', import.meta.url)), html = '<h2>Português</h2>\n<ul>\n<li>Um &amp; <strong>dois</strong></li>\n<li>Três</li>\n</ul>\n<h2>English</h2><ul><li>One</li></ul>';
  for (const [i, x] of [['pt-BR', /Nova tela Artistas/], ['en', /New Artists screen/], ['es', /Nueva pantalla Artistas/]]) { const l = mudancas(md, i); assert.equal(l.length, 7); assert.match(l[0], x); }
  assert.deepEqual([mudancas(html), mudancas(html, 'en'), mudancas(html, 'es'), mudancas(null), mudancas('- a\n- b')], [['Um & dois', 'Três'], ['One'], ['Um & dois', 'Três'], [], ['a', 'b']]);
});
test('cada erro vira uma frase', () => {
  const e = (code, message = '') => motivo(Object.assign(new Error(message), { code }));
  assert.deepEqual([e('ERR_CHECKSUM_MISMATCH'), e('', 'net::ERR_INTERNET_DISCONNECTED'), e('', 'net::ERR_CONNECTION_RESET'), e('EACCES'), e('ENOSPC'), e('ERR_UPDATER_LATEST_VERSION_NOT_FOUND', '404')], ['atualizar-conferencia', 'atualizar-internet', 'atualizar-internet', 'atualizar-permissao', 'atualizar-espaco', 'atualizar-github']);
});
async function casa(t, app) {
  const p = await pastaTemp(t), env = { HOME: p, XDG_CONFIG_HOME: '', XDG_DATA_HOME: '' };
  let l = lugares(env);
  await fs.mkdir(l.padrao, { recursive: true }); await fs.mkdir(l.ajustes, { recursive: true });
  await fs.writeFile(l.registro, JSON.stringify({ versao: '1.1.2', ...(app ? { app: path.join(p, app) } : {}), tamanho: 1, arquivos: ['x'] }));
  l = lugares(env); await fs.mkdir(l.app, { recursive: true });
  const prog = (v, abre = true) => `#!/bin/sh\necho ${v} >> "${p}/aberturas"\n${abre ? '[ -n "$MEDUSA_CONFIRMAR" ] && : > "$MEDUSA_CONFIRMAR"\nexit 0' : 'sleep 30'}\n`;
  await fs.writeFile(l.appimage, prog('velha'), { mode: 0o755 });
  return { p, l, prog, novo: async (abre) => { const n = path.join(p, 'baixado/MedusaPlayer-1.1.3.AppImage'); await fs.mkdir(path.dirname(n), { recursive: true }); await fs.writeFile(n, prog('nova', abre)); return n; } };
}
for (const app of [null, 'Outro lugar']) test(`a troca mantém o nome e guarda a anterior (${app ?? 'lugar padrão'})`, async (t) => {
  const c = await casa(t, app);
  await trocar({ l: c.l, novo: await c.novo(), versao: '1.1.3', testar: async (a) => { assert.equal(path.dirname(a), c.l.app); assert.match(await le(c.l.appimage), /velha/); return { abriu: true }; } });
  assert.deepEqual((await fs.readdir(c.l.app)).filter((n) => n.includes('AppImage')).sort(), ['MedusaPlayer.AppImage', 'MedusaPlayer.AppImage.anterior']);
  assert.match(await le(c.l.appimage), /nova/); assert.match(await le(`${c.l.appimage}.anterior`), /velha/);
  const r = JSON.parse(await le(c.l.registro));
  assert.equal(r.versao, '1.1.3'); assert.deepEqual(r.arquivos, ['x']); assert.equal(r.tamanho, (await fs.stat(c.l.appimage)).size);
});
test('nova que não abre no teste: nada muda', async (t) => {
  const c = await casa(t), antes = await le(c.l.registro);
  await assert.rejects(trocar({ l: c.l, novo: await c.novo(), versao: '1.1.3', testar: async () => ({ abriu: false }) }), { codigo: 'atualizar-nao-abriu' });
  assert.match(await le(c.l.appimage), /velha/); assert.equal(await le(c.l.registro), antes);
  assert.deepEqual((await fs.readdir(c.l.app)).sort(), ['MedusaPlayer.AppImage', 'instalacao.json']);
});
for (const abre of [true, false]) test(abre ? 'reabrir: a nova dá sinal e fica' : 'reabrir: a nova trava, e a anterior volta sozinha', async (t) => {
  const c = await casa(t);
  await trocar({ l: c.l, novo: await c.novo(abre), versao: '1.1.3', testar: async () => ({ abriu: true }) });
  const velho = spawn('sleep', ['0.5']);
  vigiarReabertura({ l: c.l, dados: c.l.ajustes, versao: '1.1.3', pid: velho.pid, espera: 3 });
  for (let i = 0; i < 80 && !((await le(path.join(c.p, 'aberturas')).catch(() => '')).split('\n').length > (abre ? 1 : 2)); i++) await dormir(100);
  await dormir(700);
  assert.equal(await le(path.join(c.p, 'aberturas')), abre ? 'nova\n' : 'nova\nvelha\n');
  assert.match(await le(c.l.appimage), abre ? /nova/ : /velha/);
  assert.equal(JSON.parse(await le(c.l.registro)).versao, abre ? '1.1.3' : '1.1.2');
  assert.equal(await ha(path.join(c.l.ajustes, 'versao-que-nao-abriu')), !abre);
});
const motorFalso = (op = {}) => { const m = { conta: { ver: 0, baixar: 0 }, on(e, f) { (this.ouve ??= {})[e] = f; }, setFeedURL(f) { this.feed = f; }, currentVersion: { version: '1.1.2' }, checkForUpdates: async () => { m.conta.ver++; if (op.ver) await op.ver(); return { isUpdateAvailable: true, updateInfo: { version: '1.1.3', releaseNotes: '- a', files: [{ size: 5 }] } }; }, downloadUpdate: async (c) => { m.conta.baixar++; return op.baixar ? op.baixar(c) : [await op.novo()]; }, novoCancelamento: () => ({ cancel() { m.cancelou = true; } }) }; return m; };
function montar(c, motor, op = {}) {
  const avisos = [], testes = [], config = op.config ?? { d: {}, mudar(x) { Object.assign(this.d, x); } };
  const a = new Atualizador({ motor, l: c.l, dados: c.l.ajustes, config, idioma: () => 'en', avisar: (p) => avisos.push(structuredClone(p)), instalado: true, espera: 15, testar: async (arq, quieto) => { testes.push(quieto); return { abriu: op.abre !== false }; }, ...op.mais });
  return { a, avisos, config, testes };
}
test('desligado: uma vez por dia, respeita o Depois e só avisa', async (t) => {
  const c = await casa(t), motor = motorFalso(), { a, avisos, config } = montar(c, motor, { config: { d: { atualizarSozinho: false }, mudar(x) { Object.assign(this.d, x); } } });
  assert.deepEqual([motor.autoDownload, motor.autoInstallOnAppQuit, motor.feed.owner], [false, false, 'Mendes-Cejota']);
  await a.rotina(); await a.rotina();
  assert.deepEqual([motor.conta.ver, avisos.length, avisos[0].versao, avisos[0].mudou, avisos[0].sozinho], [1, 1, '1.1.3', ['a'], true]);
  a.depois(); config.d.atualizacao.quando = 0; await a.rotina();
  assert.deepEqual([motor.conta.ver, avisos.length, motor.conta.baixar], [2, 1, 0]);
  config.d.atualizacao.quando = 0; config.d.atualizacao.depoisEm -= 8 * 864e5; await a.rotina();
  assert.equal(avisos.length, 2);
  await a.rotina({ abrindo: true }); assert.equal(motor.conta.ver, 4, 'ao abrir, pergunta sempre');
  assert.equal(await a.aoFechar(), false); assert.match(await le(c.l.appimage), /velha/);
});
test('ligado: baixa em silêncio, espera o que está em andamento e só troca ao fechar', async (t) => {
  const c = await casa(t), motor = motorFalso({ novo: () => c.novo() });
  let ocupado = true;
  const { a, avisos, testes } = montar(c, motor, { mais: { ocupado: () => ocupado } }), r = a.rotina({ abrindo: true });
  await dormir(120); assert.deepEqual([motor.conta.baixar, a.estado], [0, 'esperando']);
  ocupado = false; await r;
  assert.deepEqual([a.estado, testes], ['guardada', [true]]);
  assert.ok(avisos.every((p) => p.quieto), 'nenhum aviso na tela');
  assert.match(await le(c.l.appimage), /velha/, 'com o app aberto, nada muda');
  // Desligou o computador antes de fechar: a próxima abertura confere e continua com ela pronta.
  const outra = montar(c, motorFalso()); await outra.a.aoAbrir(); assert.equal(outra.a.estado, 'guardada');
  assert.equal(await outra.a.aoFechar(), true);
  assert.match(await le(c.l.appimage), /nova/); assert.equal(JSON.parse(await le(c.l.registro)).versao, '1.1.3');
  // Na abertura seguinte, conta uma vez o que mudou.
  const nova = montar(c, null, { mais: { versao: '1.1.3' } });
  assert.deepEqual(await nova.a.aoAbrir(), { trocou: { versao: '1.1.3', antes: '1.1.2', mudou: ['a'] } });
  assert.equal(await nova.a.aoAbrir(), null);
});
test('ligado: arquivo guardado que estragou é jogado fora, e desligar desiste da troca', async (t) => {
  const c = await casa(t), { a, config } = montar(c, motorFalso({ novo: () => c.novo() }));
  await a.rotina({ abrindo: true }); await fs.appendFile(`${c.l.appimage}.novo`, 'x');
  const b = montar(c, motorFalso()); await b.a.aoAbrir();
  assert.equal(b.a.estado, 'parado'); assert.equal(await ha(`${c.l.appimage}.novo`), false);
  config.d.atualizarSozinho = false; await a.mudouSozinho(); assert.equal(await a.aoFechar(), false);
  assert.match(await le(c.l.appimage), /velha/);
});
test('versão que não abre no teste não é baixada de novo sozinha', async (t) => {
  const c = await casa(t), motor = motorFalso({ novo: () => c.novo() }), { a, avisos, config } = montar(c, motor, { abre: false });
  await a.rotina({ abrindo: true });
  assert.deepEqual([avisos.at(-1), config.d.atualizacao.ruim, motor.conta.baixar], [{ falhou: 'atualizar-nao-abriu' }, '1.1.3', 1]);
  await a.rotina({ abrindo: true }); assert.equal(motor.conta.baixar, 1);
  assert.match(await le(c.l.appimage), /velha/);
});
test('um clique: procura, baixa, confere e troca; só falta reabrir', async (t) => {
  const c = await casa(t), motor = motorFalso({ novo: () => c.novo() }), { a, testes } = montar(c, motor), r = await a.tudo();
  assert.deepEqual([r.estado, r.versao, testes], ['pronta', '1.1.3', [false]]);
  assert.match(await le(c.l.appimage), /nova/); assert.match(await le(`${c.l.appimage}.anterior`), /velha/);
  assert.equal(await a.aoFechar(), false);
  assert.equal(await montar(c, null, { mais: { versao: '1.1.3' } }).a.aoAbrir(), null, 'quem clicou já viu o que mudou');
});
test('conexão muda, arquivo corrompido e sem internet: explica e nada muda', async (t) => {
  const c = await casa(t), mudo = motorFalso({ baixar: () => new Promise(() => {}) }), x = montar(c, mudo, { mais: { parado: 60 } });
  await assert.rejects(x.a.tudo(), { codigo: 'atualizar-internet' }); assert.equal(mudo.cancelou, true);
  const ruim = montar(c, motorFalso({ baixar: async () => { throw Object.assign(new Error('sha512 checksum mismatch'), { code: 'ERR_CHECKSUM_MISMATCH' }); } }));
  await assert.rejects(ruim.a.tudo(), { codigo: 'atualizar-conferencia' }); assert.equal(ruim.a.estado, 'nova');
  const sem = motorFalso({ ver: async () => { throw new Error('net::ERR_INTERNET_DISCONNECTED'); } }), s = montar(c, sem);
  await s.a.rotina({ abrindo: true }); assert.equal(s.avisos.length, 0);
  s.a.denovoEm = Date.now() - 1; await s.a.rotina(); assert.equal(sem.conta.ver, 2, 'tenta de novo na próxima hora');
  assert.match(await le(c.l.appimage), /velha/); assert.equal(await ha(`${c.l.appimage}.novo`), false);
});
test('sem instalar: só avisa, com o link', async () => {
  const avisos = [], a = new Atualizador({ config: { d: {}, mudar(x) { Object.assign(this.d, x); } }, versao: '1.1.3', instalado: false, avisar: (p) => avisos.push(p), buscar: async () => new Response('version: 1.1.10\nfiles: []\n') });
  await a.rotina({ abrindo: true });
  assert.deepEqual([avisos[0].versao, avisos[0].solto, avisos[0].sozinho], ['1.1.10', true, true]);
  a.buscar = async () => new Response('version: 1.1.3\n'); assert.equal((await a.procurar()).estado, 'igual');
  a.buscar = async () => { throw new Error('x'); }; await assert.rejects(a.procurar(), { codigo: 'atualizar-internet' });
});
for (const abre of [true, false]) test(abre ? 'troca ao fechar: a nova abre e fica' : 'troca ao fechar: a nova morre na primeira abertura, e a anterior volta', async (t) => {
  const c = await casa(t);
  await trocar({ l: c.l, novo: await c.novo(), versao: '1.1.3', testar: async () => ({ abriu: true }) });
  const nova = spawn('sleep', [abre ? '30' : '0.4']); t.after(() => nova.kill());
  vigiarReabertura({ l: c.l, dados: c.l.ajustes, versao: '1.1.3', pid: nova.pid, espera: 20, aberta: true });
  if (abre) { await dormir(300); await fs.writeFile(path.join(c.l.ajustes, 'nova-abriu'), ''); await dormir(900); assert.match(await le(c.l.appimage), /nova/); return; }
  for (let i = 0; i < 100 && !(await ha(path.join(c.p, 'aberturas'))); i++) await dormir(100);
  await dormir(200);
  assert.equal(await le(path.join(c.p, 'aberturas')), 'velha\n'); assert.equal(await le(path.join(c.l.ajustes, 'versao-que-nao-abriu')), '1.1.3');
});
test('primeira abertura depois da troca: vigia uma vez só, mesmo com dois cliques no ícone', async (t) => {
  const c = await casa(t), dados = c.l.ajustes, feita = path.join(dados, 'atualizacao-feita.json'), dono = path.join(dados, 'vigiado'), vezes = [], vai = (versao = '1.1.3') => protegerAbertura({ l: c.l, dados, versao, vigiar: (x) => vezes.push(x) });
  assert.equal(vai(), false);
  await fs.writeFile(feita, JSON.stringify({ versao: '1.1.3' })); assert.equal(vai(), false, 'sem a anterior guardada não há para onde voltar');
  await fs.writeFile(`${c.l.appimage}.anterior`, 'x'); assert.equal(vai('1.1.2'), false);
  assert.equal(vai(), true); assert.equal(vai(), false); assert.equal(vezes.length, 1); assert.equal(vezes[0].aberta, true);
  await fs.writeFile(dono, '999999999'); assert.equal(vai(), true, 'quem vigiava já não existe');
  await new Atualizador({ l: c.l, dados, config: { d: {}, mudar() {} }, instalado: true, versao: '1.1.3', vigiado: true, idioma: () => 'pt-BR', avisar() {}, testar: async () => ({ abriu: true }) }).aoAbrir();
  assert.deepEqual([await ha(feita), await ha(dono), await ha(path.join(dados, 'nova-abriu'))], [false, false, true]); assert.equal(vai(), false);
});
