import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { pastaTemp } from './apoio.js';
import { mudancas, motivo, trocar, vigiarReabertura, Atualizador } from '../src/principal/atualizar.js';
import { lugares } from '../src/principal/onde.js';
const dormir = (ms) => new Promise((r) => setTimeout(r, ms)), le = (p) => fs.readFile(p, 'utf8'), ha = (p) => fs.stat(p).then(() => true, () => false);

test('o que mudou: no idioma do app, em Markdown e no HTML do GitHub', async () => {
  const md = await le(new URL('../NOVIDADES.md', import.meta.url)), html = '<h2>Português</h2>\n<ul>\n<li>Um &amp; <strong>dois</strong></li>\n<li>Três</li>\n</ul>\n<h2>English</h2><ul><li>One</li></ul>';
  for (const [i, x] of [['pt-BR', /letra aparece sozinha/], ['en', /Lyrics show up/], ['es', /letra aparece sola/]]) { const l = mudancas(md, i); assert.equal(l.length, 7); assert.match(l[0], x); }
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
test('uma vez por dia, respeita o Depois e nunca baixa sozinho', async (t) => {
  const c = await casa(t), avisos = [], conta = { ver: 0, baixar: 0 };
  const motor = { on() {}, setFeedURL(f) { this.feed = f; }, currentVersion: { version: '1.1.2' }, checkForUpdates: async () => { conta.ver++; return { isUpdateAvailable: true, updateInfo: { version: '1.1.3', releaseNotes: '- a', files: [{ size: 5 }] } }; }, downloadUpdate: async () => { conta.baixar++; } };
  const config = { d: {}, mudar(x) { Object.assign(this.d, x); } }, a = new Atualizador({ motor, l: c.l, dados: c.l.ajustes, config, idioma: () => 'en', avisar: (p) => avisos.push(p), instalado: true });
  assert.deepEqual([motor.autoDownload, motor.autoInstallOnAppQuit, motor.feed.owner], [false, false, 'Mendes-Cejota']);
  await a.rotina(); await a.rotina();
  assert.deepEqual([conta.ver, avisos.length, avisos[0].versao, avisos[0].mudou], [1, 1, '1.1.3', ['a']]);
  a.depois(); config.d.atualizacao.quando = 0; await a.rotina();
  assert.deepEqual([conta.ver, avisos.length, conta.baixar], [2, 1, 0]);
  config.d.atualizacao.quando = 0; config.d.atualizacao.depoisEm -= 8 * 864e5; await a.rotina();
  assert.equal(avisos.length, 2);
  await assert.rejects(new Atualizador({ config, instalado: false }).procurar(), { codigo: 'atualizar-solto' });
});
