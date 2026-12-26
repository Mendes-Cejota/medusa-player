// A janela do instalador. Quem faz o trabalho é o nucleo.js.
import { app, protocol, ipcMain, BrowserWindow, session, screen, Menu, dialog } from 'electron';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { atender } from '../principal/protocolo.js';
import { Audio } from '../principal/audio.js';
import { YouTube } from '../download/youtube.js';
import { lugares, lerRegistro } from '../principal/onde.js';
import { Discos } from '../principal/discos.js';
import { olhar, sugerida, daConfig } from '../principal/pasta-musicas.js';
import * as Mo from '../principal/monitores.js';
import { LADOS } from '../principal/lugar.js';
import { abrirSolto } from '../principal/processos.js';
import { soltarNoCentro, hypr, temHyprland, verBarra } from '../principal/hyprland.js';
import { instalar, detectar, temTeste, testarInstalado, VERIFICADOS, EM_TESTE } from './nucleo.js';
import { olharApp } from './lugar-app.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), PROJETO = path.resolve(AQUI, '../..'), INTERFACE = path.join(AQUI, '../interface');
const BIN = app.isPackaged ? path.join(process.resourcesPath, 'binarios') : path.join(PROJETO, 'binarios');
// Enquanto ninguém clica em Instalar, só existe uma pasta temporária, apagada ao sair.
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'medusa-instalador-'));
app.setName('Medusa Player');
for (const k of ['userData', 'sessionData', 'crashDumps']) app.setPath(k, path.join(TMP, 'electron'));
app.commandLine.appendSwitch('disable-features', 'Translate,MediaRouter');
protocol.registerSchemesAsPrivileged([{ scheme: 'medusa', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

const l = lugares(), IDIOMAS = ['pt-BR', 'en', 'es'], TITULO = 'Medusa Player - instalador';
let janela = null, ocupado = false;
const lerJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const temas = Object.keys(lerJson(path.join(INTERFACE, 'cores.json')).temas);
const doSistema = () => { const x = (process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || app.getLocale()).toLowerCase(); return x.startsWith('pt') ? 'pt-BR' : x.startsWith('es') ? 'es' : 'en'; };

function estado() {
  const registro = lerRegistro(), teste = temTeste(l), c = lerJson(path.join(l.ajustes, 'config.json')) ?? {};
  // Um ambiente que não está nas listas entra em "Em teste", com o nome dele.
  const aqui = detectar(), emTeste = [...EM_TESTE, ...(aqui && ![...VERIFICADOS, ...EM_TESTE].includes(aqui) ? [aqui] : [])];
  return {
    versao: app.getVersion(), idioma: IDIOMAS.includes(c.idioma) ? c.idioma : doSistema(), tema: temas.includes(c.tema) ? c.tema : 'Medusa Noite', claro: Boolean(c.claro), botoes: c.botoes === 'sistema' ? 'sistema' : 'app',
    ambiente: aqui, verificados: VERIFICADOS, emTeste, inicio: registro ? Boolean(registro.inicio) : true, teste, jaTem: Boolean(registro)
  };
}
// Pasta das músicas e monitores. Só leitura: nada é criado antes de clicar em Instalar.
const discos = new Discos();
let telas = [], semPrincipal = false;
async function medir() {
  const r = await Mo.ler();
  semPrincipal = r.semPrincipal;
  telas = Mo.ligar(screen.getAllDisplays(), r.monitores, screen.getPrimaryDisplay().id);
}
const configDe = (trazer) => lerJson(path.join(trazer && temTeste(l) ? l.teste : l.ajustes, 'config.json')) ?? {};
async function monitores(c) {
  await medir();
  const achei = Mo.acharEscolhido(telas, c.monitor), antigo = Mo.conexaoDe(c.bolinha?.tela?.nome);
  return { colunas: Mo.paraTela(telas, semPrincipal), semPrincipal, escolha: achei ? String(achei.id) : null, sugerido: telas.find((t) => antigo && t.conexao === antigo)?.id?.toString() ?? null };
}
const tamanhoDoApp = () => fs.statSync(process.env.APPIMAGE).size;
const verApp = (p) => olharApp(p, { discos, tamanho: tamanhoDoApp() });
async function osLugares(trazer) {
  const c = configDe(trazer === true), atual = await daConfig(c, discos);
  return { casa: l.casa, app: await verApp(l.app), atual, pasta: atual && !atual.ligada ? null : await olhar(atual?.caminho ?? (await sugerida(l.casa)), discos), ambiente: detectar(), lado: LADOS.includes(c.bolinha?.lado) ? c.bolinha.lado : 'dir', ...(await monitores(c)) };
}
const daCasa = (e) => e.senderFrame?.url.startsWith('medusa://app/instalador.html');
const atenderPedido = (canal, f) => ipcMain.handle(canal, (e, ...a) => { if (!daCasa(e)) throw new Error('pedido-invalido'); return f(...a); });
const sair = () => { if (!ocupado) app.quit(); };

atenderPedido('inst:estado', estado);
atenderPedido('inst:lugares', osLugares);
atenderPedido('inst:pasta', async () => {
  const c = lerJson(path.join(INTERFACE, 'idiomas', `${doSistema()}.json`));
  const r = await dialog.showOpenDialog(janela, { title: c.lugares.pasta, defaultPath: l.casa, properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : olhar(r.filePaths[0], discos);
});
atenderPedido('inst:pasta-app', async () => {
  const c = lerJson(path.join(INTERFACE, 'idiomas', `${doSistema()}.json`));
  const r = await dialog.showOpenDialog(janela, { title: c.lugares.app, defaultPath: l.casa, properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : verApp(r.filePaths[0]);
});
atenderPedido('inst:fechar', sair);
atenderPedido('inst:so-usar', async () => { if (ocupado) return; await abrirSolto(process.env.APPIMAGE, ['--so-usar']); app.quit(); });
atenderPedido('inst:abrir', async () => { await abrirSolto(lugares().appimage); app.quit(); });
atenderPedido('inst:instalar', async (x) => {
  if (ocupado) return { erro: 'erro' };
  const escolhas = { idioma: IDIOMAS.includes(x?.idioma) ? x.idioma : 'pt-BR', tema: temas.includes(x?.tema) ? x.tema : 'Medusa Noite', claro: x?.claro === true, botoes: x?.botoes === 'sistema' ? 'sistema' : 'app', ambiente: [...VERIFICADOS, ...EM_TESTE, detectar()].includes(x?.ambiente) ? x.ambiente : null, inicio: x?.inicio === true, trazer: x?.trazer === true, pasta: typeof x?.pasta === 'string' && path.isAbsolute(x.pasta) ? path.normalize(x.pasta) : null, app: typeof x?.app === 'string' && path.isAbsolute(x.app) ? path.normalize(x.app) : null, importar: x?.importar === true, lado: LADOS.includes(x?.lado) ? x.lado : null, monitor: Mo.guardavelDe(telas, x?.monitor) };
  ocupado = true;
  try {
    const audio = new Audio(path.join(BIN, 'ffmpeg'));
    const youtube = new YouTube({ embutido: path.join(BIN, 'yt-dlp/yt-dlp'), pastaModulo: path.join(l.ajustes, 'modulo'), temporaria: path.join(TMP, 'tmp'), audio, node: process.execPath });
    const r = await instalar({ origem: process.env.APPIMAGE, versao: app.getVersion(), icones: path.join(INTERFACE, 'arte/icone'), audio, youtube, escolhas, testar: testarInstalado, aoProgresso: (p) => { if (janela && !janela.isDestroyed()) janela.webContents.send('progresso', p); } });
    return { ok: { avisos: r.avisos } };
  } catch (e) {
    console.error('instalar', e.codigo, e.detalhe ?? e.message);
    return { erro: e.codigo ?? 'erro', detalhe: String(e.detalhe ?? e.message ?? '').slice(0, 300), etapa: e.etapa, sobras: e.sobras ?? [] };
  } finally { ocupado = false; }
});

app.on('window-all-closed', () => app.quit());
app.on('quit', () => { try { fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 3 }); const c = process.env.MESA_SHADER_CACHE_DIR; if (process.env.APPIMAGE && c?.startsWith(path.join(os.tmpdir(), 'tmp.'))) fs.rmSync(c, { recursive: true, force: true }); } catch { /* a pasta temporária do sistema some sozinha */ } });

// Sem await aqui: o Electron só fica pronto depois que este arquivo termina de carregar.
app.whenReady().then(comecar).catch((e) => { console.error(e); app.exit(1); });
async function comecar() {
  Menu.setApplicationMenu(null);
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(medusa|devtools|data|blob):/.test(d.url) }));
  protocol.handle('medusa', atender({ interfaceDir: INTERFACE, som: () => null, capa: () => null, papel: () => null, distro: () => null }));
  await medir();
  const quadro = Mo.telaCerta(telas, null).area, area = { width: quadro.width, height: quadro.height }, k = Math.min(1, (area.width - 24) / 1360, (area.height - 24) / 850), w = Math.round(1360 * k), h = Math.round(850 * k);
  janela = new BrowserWindow({ width: w, height: h, resizable: false, frame: false, show: false, x: Math.round(quadro.x + (quadro.width - w) / 2), y: Math.round(quadro.y + (quadro.height - h) / 2), backgroundColor: '#1b2029', title: TITULO, icon: path.join(INTERFACE, 'arte/icone/icone-512.png'), webPreferences: { preload: path.join(AQUI, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, devTools: !process.env.APPIMAGE } });
  janela.on('page-title-updated', (e) => e.preventDefault());
  janela.on('close', (e) => { if (ocupado) e.preventDefault(); });
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', (e) => e.preventDefault());
  // Regra só na memória do Hyprland: esta janela já tem o próprio botão de fechar.
  if (temHyprland && (await verBarra())) await hypr(`eval hl.window_rule({name="medusa-player-instalador",match={title="^${TITULO}$"},enabled=true,["hyprbars:no_bar"]=true})`);
  await janela.loadURL('medusa://app/instalador.html');
  if (process.env.MEDUSA_INSTALADOR_ENSAIO) (await import(path.resolve(process.env.MEDUSA_INSTALADOR_ENSAIO))).default({ app, janela });
  else { const b = janela.getBounds(); janela.show(); if (!temHyprland) setTimeout(() => { if (!janela.isDestroyed()) janela.setBounds(b); }, 80); soltarNoCentro(TITULO, w, h); }
  const avisar = () => { clearTimeout(comecar.t); comecar.t = setTimeout(async () => { if (ocupado || janela.isDestroyed()) return; janela.webContents.send('monitores', await monitores(configDe(false))); }, 400); };
  for (const e of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(e, avisar);
  app.once('quit', Mo.vigiarMonitores(avisar));
}
