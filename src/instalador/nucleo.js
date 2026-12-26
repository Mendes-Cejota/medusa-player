// Instalar, atualizar e desinstalar. Só no usuário, sem senha. Node puro: serve à tela, ao terminal e aos testes.
import { indiceDe } from '../principal/biblioteca.js';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lugares, lerRegistro, ambiente } from '../principal/onde.js';
import { rodar, ambienteLimpo } from '../principal/processos.js';
import { gravarSeguro } from '../principal/arquivos.js';
import { Discos } from '../principal/discos.js';
import { olhar, registrar } from '../principal/pasta-musicas.js';
import { valido } from '../principal/monitores.js';
import { TIPOS_DE_AUDIO } from '../principal/de-fora.js';
import { olharApp } from './lugar-app.js';
import { padroes, manterPadrao, soltarPadrao, refazerLista, listasDe, tirarListasVazias } from './abrir-com.js';

// Verificados por Mendes_Cejota no computador de verdade. Os outros funcionam, mas ainda não foram conferidos.
export const VERIFICADOS = ['Hyprland', 'GNOME', 'KDE', 'Cinnamon', 'Pantheon'], EM_TESTE = ['i3', 'MATE'];
export const AMBIENTES = [...VERIFICADOS, ...EM_TESTE];
export const ETAPAS = ['copiar', 'conversor', 'modulo', 'bolinha', 'icone', 'testar'];
const PESO = { copiar: 45, conversor: 10, modulo: 20, bolinha: 5, icone: 5, testar: 15 };
const TAMANHOS = [16, 24, 32, 48, 64, 128, 256, 512];
export const LINHA_LUA = 'require("medusa-player") -- Medusa Player (linha criada pelo instalador)';
const MARCA = 'criado pelo instalador do Medusa Player';
const erro = (codigo, detalhe) => Object.assign(new Error(codigo), { codigo, detalhe });
const le = (p) => fsp.readFile(p, 'utf8').catch((e) => { if (e.code === 'ENOENT') return null; throw e; });
const ha = (p) => fsp.lstat(p).then(() => true, () => false);

export const detectar = ambiente;

/* ---------- desfazer ---------- */
class Diario {
  constructor() { this.voltas = []; this.feitos = []; }
  ao(f) { this.voltas.unshift(f); }
  async pasta(p) {
    const novas = [];
    for (let d = p; !(await ha(d)); d = path.dirname(d)) novas.push(d);
    await fsp.mkdir(p, { recursive: true });
    // Só apaga a pasta se ela continuar vazia.
    if (novas.length) this.ao(async () => { for (const d of novas) await fsp.rmdir(d).catch(() => {}); });
  }
  async gravar(p, conteudo, modoArq = 0o644) {
    await this.pasta(path.dirname(p));
    const antes = await fsp.readFile(p).catch(() => null), modoAntes = antes ? (await fsp.stat(p)).mode : null;
    this.ao(async () => { if (antes) { await fsp.writeFile(p, antes); await fsp.chmod(p, modoAntes); } else await fsp.rm(p, { force: true }); });
    await fsp.writeFile(`${p}.novo`, conteudo, { mode: modoArq });
    await fsp.chmod(`${p}.novo`, modoArq);
    await fsp.rename(`${p}.novo`, p);
    this.feitos.push(p);
  }
  async desfazer() { const f = []; for (const v of this.voltas) await v().catch((e) => f.push(e.message)); this.voltas = []; return f; }
}

async function copiarArquivo(de, para, aoProgresso) {
  const { size } = await fsp.stat(de), a = await fsp.open(de), b = await fsp.open(para, 'w', 0o755), buf = Buffer.alloc(4 << 20);
  try {
    for (let n = 0; ;) {
      const { bytesRead } = await a.read(buf, 0, buf.length, null);
      if (!bytesRead) break;
      await b.writeFile(buf.subarray(0, bytesRead));
      aoProgresso((n += bytesRead) / size);
    }
    await b.sync();
  } finally { await a.close(); await b.close(); }
  if ((await fsp.stat(para)).size !== size) throw erro('copia-incompleta');
  await fsp.chmod(para, 0o755);
}

/* ---------- Hyprland ---------- */
const aspas = (s) => `'${s.replaceAll("'", "'\\''")}'`;
export function regrasLua(appimage, comInicio) {
  return `-- ${MARCA}. Para remover, use Ajustes > Desinstalar no app.
hl.window_rule({ name = "medusa-player-bolinha", match = { title = "^Medusa Player - bolinha$" }, no_initial_focus = true, no_follow_mouse = true })
hl.window_rule({ name = "medusa-player-mover", match = { title = "^Medusa Player - mover$" }, no_focus = true, no_blur = true, no_anim = true })
${comInicio ? `hl.on("hyprland.start", function()\n    hl.exec_cmd(${JSON.stringify(`${aspas(appimage)} --bolinha`)})\nend)\n` : ''}`;
}
export const regrasAntigas = (appimage, comInicio) => `# ${MARCA}. Para remover, use Ajustes > Desinstalar no app.\n${comInicio ? `exec-once = ${aspas(appimage)} --bolinha\n` : ''}`;
const linhaAntiga = (p) => `source = ${p} # Medusa Player (linha criada pelo instalador)`;
const semLinha = (t) => t.split('\n').filter((l) => !(l.includes('Medusa Player (linha criada pelo instalador)') && /^\s*(require|source)\b/.test(l))).join('\n');

// Só conversa com o Hyprland aberto quando a configuração é mesmo a dele, e não uma pasta de teste.
export function falarComHyprland(l, env = process.env) {
  if (!env.HYPRLAND_INSTANCE_SIGNATURE || l.hypr !== path.join(os.userInfo().homedir, '.config/hypr')) return null;
  const falar = async (...a) => (await rodar('hyprctl', a, { tempo: 8000 })).saida;
  return { recarregar: () => falar('reload'), erros: () => falar('configerrors') };
}
async function conferirArquivo(principal) {
  // Sem sessão aberta: o próprio Hyprland lê o arquivo e diz se há erro, sem abrir nada.
  try { return (await rodar('Hyprland', ['--verify-config', '--config', principal], { tempo: 15000 })).saida; } catch (e) { return e.code === 'ENOENT' ? '' : `${e.saidaErro ?? ''}\nfalhou`; }
}
const linhasDe = (s) => new Set(String(s ?? '').split('\n').map((x) => x.trim()).filter((x) => x && !/^\[?(LOG|DEBUG|INFO|TRACE)|config ok|======/i.test(x)));

async function porNoHyprland(l, d, comInicio, hypr) {
  const lua = await ha(path.join(l.hypr, 'hyprland.lua')), conf = await ha(path.join(l.hypr, 'hyprland.conf'));
  if (!lua && !conf) return null;
  // Se for um atalho para outra pasta, muda o arquivo de verdade e mantém o atalho.
  const principal = await fsp.realpath(path.join(l.hypr, lua ? 'hyprland.lua' : 'hyprland.conf'));
  const regras = path.join(l.hypr, lua ? 'medusa-player.lua' : 'medusa-player.conf');
  const atual = await fsp.readFile(principal, 'utf8'), dono = await le(regras);
  if (dono !== null && !dono.includes(MARCA)) throw erro('arquivo-ocupado', regras);
  const olhar = async () => linhasDe(hypr ? await hypr.erros() : await conferirArquivo(principal));
  const antes = await olhar();
  const linha = lua ? LINHA_LUA : linhaAntiga(regras), novo = `${semLinha(atual).replace(/\n*$/, '\n')}${linha}\n`;
  const antigo = lerRegistroDe(l)?.hyprland, copias = antigo?.copias ?? [];
  if (hypr) d.ao(() => hypr.recarregar());
  await d.gravar(regras, lua ? regrasLua(l.appimage, comInicio) : regrasAntigas(l.appimage, comInicio));
  if (!atual.includes(linha)) {
    const q = new Date(), p2 = (n) => String(n).padStart(2, '0');
    let copia = `${principal}.antes-medusa-${q.getFullYear()}-${p2(q.getMonth() + 1)}-${p2(q.getDate())}_${p2(q.getHours())}-${p2(q.getMinutes())}-${p2(q.getSeconds())}`;
    while (await ha(copia)) copia += '-2';
    await fsp.copyFile(principal, copia, fs.constants.COPYFILE_EXCL);
    d.ao(() => fsp.rm(copia, { force: true }));
    copias.push(copia);
    await d.gravar(principal, novo, (await fsp.stat(principal)).mode & 0o777);
    d.feitos.pop(); // o arquivo é da pessoa: nunca entra na lista do que pode ser apagado
  }
  if (hypr) { await hypr.recarregar(); await new Promise((r) => setTimeout(r, 700)); }
  const novos = [...(await olhar())].filter((x) => !antes.has(x));
  if (novos.length) throw erro('hyprland-erro', novos.slice(0, 3).join(' '));
  return { principal, regras, copias };
}
const lerRegistroDe = (l) => { try { return JSON.parse(fs.readFileSync(l.registro, 'utf8')); } catch { return null; } };

/* ---------- ajustes do teste ---------- */
export const temTeste = (l) => fs.existsSync(path.join(l.teste, 'config.json')) && !fs.existsSync(path.join(l.ajustes, 'config.json'));
async function trazerTeste(l, d) {
  const c = JSON.parse(await fsp.readFile(path.join(l.teste, 'config.json'), 'utf8'));
  // A biblioteca de exemplo mora na pasta do teste: não vem junto. As músicas da pessoa ficam onde estão.
  c.bibliotecas = (c.bibliotecas ?? []).filter((b) => !b.demo && !path.resolve(b.caminho).startsWith(l.teste + path.sep));
  if (!c.bibliotecas.some((b) => b.id === c.atual)) c.atual = c.bibliotecas[0]?.id ?? null;
  const ids = new Set(c.bibliotecas.map((b) => b.id));
  c.sessoes = Object.fromEntries(Object.entries(c.sessoes ?? {}).filter(([k]) => ids.has(k)));
  for (const n of await fsp.readdir(l.teste)) if (n === 'mixer.json' || n === 'creditos.txt' || n.startsWith('papel-de-parede.') || n.startsWith('gif-meu.')) await d.gravar(path.join(l.ajustes, n), await fsp.readFile(path.join(l.teste, n)));
  for (const id of ids) { const b = await fsp.readFile(path.join(l.teste, 'indices', `${id}.json`)).catch(() => null); if (b) await d.gravar(path.join(l.ajustes, 'indices', `${id}.json`), b); }
  return c;
}

/* ---------- instalar ---------- */
const DESCRICAO = { 'pt-BR': 'Player de música local para Linux', en: 'Local music player for Linux', es: 'Reproductor de música local para Linux' };
const exec = (p) => `"${p.replace(/([\\"`$])/g, '\\$1').replaceAll('%', '%%')}"`;
const desktop = (l, idioma, args = '') => `[Desktop Entry]
Type=Application
Version=1.0
Name=Medusa Player
GenericName=Music Player
Comment=${DESCRICAO.en}
Comment[pt_BR]=${DESCRICAO['pt-BR']}
Comment[es]=${DESCRICAO.es}
Exec=${exec(l.appimage)}${args}
Icon=medusa-player
Terminal=false
Categories=AudioVideo;Audio;Player;
Keywords=music;player;musica;youtube;mp3;
StartupWMClass=medusa-player
${args.includes('%F') ? `MimeType=${TIPOS_DE_AUDIO.join(';')};\n` : ''}`;

/**
 * @param {object} op
 * @param {string} op.origem AppImage a instalar  @param {string} op.icones pasta com icone-N.png  @param {object} op.audio  @param {object} [op.youtube]
 * @param {{idioma,tema,claro,botoes,ambiente,inicio:boolean,trazer:boolean,pasta?:string,importar?:boolean,monitor?:'principal'|object,lado?:string}} op.escolhas
 * @param {(p:{pct:number,etapa:string,feitas:string[]})=>void} op.aoProgresso  @param {(l:object)=>Promise<object>} [op.testar]
 */
export async function instalar({ origem, versao, icones, audio, youtube, escolhas, aoProgresso = () => {}, testar, env = process.env, hyprland, aoFalhar }) {
  const l = lugares(env), antigo = l.app, d = new Diario(), feitas = [], avisos = [];
  // Quem não escolheu outro lugar continua onde está.
  if (escolhas.app) { l.app = path.normalize(escolhas.app); l.appimage = path.join(l.app, 'MedusaPlayer.AppImage'); }
  let base = 0, etapa = ETAPAS[0];
  const anda = (f) => aoProgresso({ pct: Math.min(100, Math.floor(base + PESO[etapa] * Math.max(0, Math.min(1, f)))), etapa, feitas: [...feitas] });
  const fazer = async (nome, f) => { etapa = nome; anda(0); await aoFalhar?.(nome); await f(); base += PESO[nome]; feitas.push(nome); aoProgresso({ pct: base, etapa: nome, feitas: [...feitas] }); };
  const atualizacao = lerRegistroDe(l), discos = new Discos();
  let hypr = null, criou = false, mime = atualizacao?.mime ?? null;
  try {
    await fazer('copiar', async () => {
      // Confere antes de começar; a pasta só é criada mais adiante.
      if (escolhas.pasta && !(await olhar(escolhas.pasta, discos)).grava) throw erro('pasta-sem-permissao', escolhas.pasta);
      const { size } = await fsp.stat(origem), lugar = await olharApp(l.app, { discos, tamanho: size, env });
      if (lugar.problema || lugar.caminho !== l.app) throw erro({ cabe: 'disco-cheio', executa: 'nao-executa' }[lugar.problema] ?? 'sem-permissao', l.app);
      criou = !(await ha(l.app));
      await d.pasta(l.app);
      await d.pasta(path.dirname(l.registro));
      const novo = `${l.appimage}.novo`, velho = `${l.appimage}.anterior`;
      d.ao(() => fsp.rm(novo, { force: true }));
      await copiarArquivo(origem, novo, anda);
      if (await ha(l.appimage)) { await fsp.rm(velho, { force: true }); await fsp.rename(l.appimage, velho); d.ao(() => fsp.rename(velho, l.appimage)); }
      d.ao(() => fsp.rm(l.appimage, { force: true }));
      await fsp.rename(novo, l.appimage);
      d.feitos.push(l.appimage);
    });
    await fazer('conversor', async () => {
      // Usa de verdade: cria um som curto com capa e lê de volta.
      const t = await fsp.mkdtemp(path.join(os.tmpdir(), 'medusa-conversor-'));
      try {
        await audio.ffmpeg(['-v', 'error', '-f', 'lavfi', '-i', 'sine=f=440:d=1', path.join(t, 'a.wav')], { tempo: 30000 }); anda(0.35);
        await fsp.writeFile(path.join(t, 'i.png'), await fsp.readFile(path.join(icones, 'icone-256.png'))); // o ffmpeg não lê dentro do pacote do app
        await audio.capaQuadrada(path.join(t, 'i.png'), path.join(t, 'c.jpg')); anda(0.6);
        await audio.converter({ entrada: path.join(t, 'a.wav'), capa: path.join(t, 'c.jpg'), meta: { titulo: 'Teste' }, saida: path.join(t, 'a.mp3') }); anda(0.85);
        if ((await audio.sondar(path.join(t, 'a.mp3'))).streams.length !== 2) throw new Error('capa');
      } catch (e) { throw erro('conversor', e.message); } finally { await fsp.rm(t, { recursive: true, force: true }); }
    });
    await fazer('modulo', async () => {
      // O módulo já vai dentro do app. Aqui só tenta uma versão mais nova.
      if (!youtube) return;
      const alvo = youtube.atualizado, antes = await ha(alvo), haPasta = await ha(youtube.pastaModulo);
      if (!haPasta) await d.pasta(path.dirname(youtube.pastaModulo));
      try { await youtube.atualizar(anda); if (!antes && (await ha(alvo))) d.ao(async () => { await fsp.rm(alvo, { force: true }); await fsp.rmdir(path.dirname(alvo)).catch(() => {}); }); }
      catch (e) { avisos.push(e.codigo === 'sem-internet' ? 'sem-internet' : 'modulo'); await fsp.rm(`${alvo}.novo`, { force: true }); if (!haPasta) await fsp.rmdir(youtube.pastaModulo).catch(() => {}); }
    });
    await fazer('bolinha', async () => {
      await fecharAberto(l);
      const arq = path.join(l.ajustes, 'config.json');
      let c = {};
      try { c = JSON.parse((await le(arq)) ?? '{}'); } catch { /* arquivo estragado: recomeça */ }
      if (escolhas.trazer && temTeste(l)) c = await trazerTeste(l, d);
      if (!Object.keys(c).length) c.introducao = 'nova';
      Object.assign(c, { idioma: escolhas.idioma, botoes: escolhas.botoes });
      if (c.tema !== escolhas.tema || Boolean(c.claro) !== Boolean(escolhas.claro)) Object.assign(c, { tema: escolhas.tema, claro: Boolean(escolhas.claro), cor: -1 });
      if (escolhas.pasta) {
        await d.pasta(escolhas.pasta);
        const reg = await registrar(c, escolhas.pasta, discos);
        c.atual = reg.id;
        if (escolhas.importar) c.importarDepois = reg.id;
      }
      if (valido(escolhas.monitor)) c.monitor = escolhas.monitor;
      if (escolhas.lado) { c.bolinha = { ...c.bolinha, lado: escolhas.lado, lembrar: true }; delete c.bolinha.tela; }
      await d.gravar(arq, JSON.stringify(c, null, 1));
      anda(0.4);
      if (escolhas.ambiente === 'Hyprland') hypr = await porNoHyprland(l, d, escolhas.inicio, hyprland === undefined ? falarComHyprland(l, env) : hyprland);
      // Fora do Hyprland, ou se ele não tem configuração própria: início automático padrão do Linux.
      if (escolhas.inicio && !hypr) await d.gravar(l.inicio, `${desktop(l, escolhas.idioma, ' --bolinha')}X-Medusa=${MARCA}\n`);
      else if (await ha(l.inicio)) { const t = await fsp.readFile(l.inicio); await fsp.rm(l.inicio); d.ao(() => fsp.writeFile(l.inicio, t)); }
    });
    await fazer('icone', async () => {
      for (const [i, n] of TAMANHOS.entries()) { await d.gravar(path.join(l.icones, `${n}x${n}/apps/medusa-player.png`), await fsp.readFile(path.join(icones, `icone-${n}.png`))); anda((i + 1) / 10); }
      const apps = path.dirname(l.desktop), jaEra = Boolean(await ha(l.desktop)), havia = await listasDe(apps), antes = jaEra && mime ? null : await padroes(env);
      await d.gravar(l.desktop, desktop(l, escolhas.idioma, ' %F'));
      d.ao(async () => { for (const [n, t] of Object.entries(havia)) if (t === null) await fsp.rm(path.join(apps, n), { force: true }); else await fsp.writeFile(path.join(apps, n), t); });
      if (antes) { mime = { ...(await manterPadrao(apps, antes, env, async (p, t) => { await d.gravar(p, t); d.feitos.pop(); })), criou: Object.keys(havia).filter((n) => havia[n] === null) }; } else await refazerLista(apps);
      const cmd = await le(l.comando);
      if (cmd !== null && !cmd.includes(MARCA)) avisos.push('comando');
      else await d.gravar(l.comando, `#!/bin/sh\n# ${MARCA}\nexec ${aspas(l.appimage)} "$@"\n`, 0o755);
      if (await ha(path.join(l.icones, 'icon-theme.cache'))) await rodar('gtk-update-icon-cache', ['-f', '-t', l.icones], { tempo: 20000 }).catch(() => {});
    });
    const st = await fsp.stat(origem);
    // O que uma versão anterior criou e continua no lugar segue na lista.
    const arquivos = [...new Set([...(atualizacao?.arquivos ?? []), ...d.feitos])].filter((p) => p !== path.join(antigo, 'MedusaPlayer.AppImage') || antigo === l.app).filter((p) => p !== path.join(l.ajustes, 'config.json') && !p.startsWith(l.ajustes + path.sep) && fs.existsSync(p));
    await d.gravar(l.registro, JSON.stringify({ versao, ...(l.app === l.padrao ? {} : { app: l.app }), criouPasta: antigo === l.app && atualizacao ? atualizacao.criouPasta ?? true : criou, mime, tamanho: st.size, quandoFeito: Math.round(st.mtimeMs), ambiente: escolhas.ambiente, inicio: escolhas.inicio, arquivos, hyprland: hypr ?? atualizacao?.hyprland ?? null }, null, 1));
    await fazer('testar', async () => {
      if (!testar) return;
      const r = await testar(l, anda);
      if (!r.abriu) throw erro('nao-abriu', r.detalhe);
      if (!r.som) avisos.push('som');
      if (!r.bolinha) avisos.push('bolinha');
    });
    await fsp.rm(`${l.appimage}.anterior`, { force: true });
    await fsp.rm(`${l.registro}.anterior`, { force: true });
    // Mudou de lugar, e o novo abriu bem: só agora o antigo sai.
    if (atualizacao && antigo !== l.app) await tirarAplicativo(antigo, atualizacao.criouPasta ?? true).catch(() => avisos.push('antigo'));
    return { avisos, lugares: l, atualizou: Boolean(atualizacao) };
  } catch (e) {
    const sobras = await d.desfazer();
    const codigo = e.codigo ?? ({ EACCES: 'sem-permissao', EPERM: 'sem-permissao', EROFS: 'sem-permissao', ENOSPC: 'disco-cheio' }[e.code] ?? 'erro');
    throw Object.assign(erro(codigo, e.detalhe ?? e.message), { etapa, sobras });
  }
}
const DO_APP = ['MedusaPlayer.AppImage', 'MedusaPlayer.AppImage.anterior', 'MedusaPlayer.AppImage.novo'];
// Só os arquivos do app. A pasta sai se ficou vazia e foi o instalador que criou.
async function tirarAplicativo(pasta, criou) {
  for (const n of DO_APP) await fsp.rm(path.join(pasta, n), { force: true });
  if (criou) await fsp.rmdir(pasta).catch(() => {});
}
// Atualizando com o app aberto: ele regravaria os ajustes por cima. Pede para sair do jeito normal e espera.
async function fecharAberto(l) {
  let alvo;
  try { alvo = await fsp.readlink(path.join(l.ajustes, 'electron/SingletonLock')); } catch { return; }
  const pid = Number(alvo.split('-').at(-1));
  const vivo = async () => /medusa-player/.test(await fsp.readFile(`/proc/${pid}/cmdline`, 'utf8').catch(() => ''));
  if (!pid || !(await vivo())) return;
  process.kill(pid, 'SIGTERM');
  for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 200)); if (!(await vivo())) return; }
  throw erro('aberto');
}

// Abre o arquivo instalado de verdade, com dados descartáveis, e espera ele contar o resultado.
export async function testarInstalado(l, anda = () => {}, { semTela = false } = {}) {
  const t = await fsp.mkdtemp(path.join(os.tmpdir(), 'medusa-conferir-'));
  // A bolinha do teste aparece no monitor e no lugar escolhidos.
  try { const { idioma, tema, claro, monitor, bolinha } = JSON.parse(await fsp.readFile(path.join(l.ajustes, 'config.json'), 'utf8')); await fsp.writeFile(path.join(t, 'config.json'), JSON.stringify({ idioma, tema, claro, monitor, bolinha })); } catch { /* sem ajustes: usa o padrão */ }
  const env = ambienteLimpo({ MEDUSA_DADOS: t });
  for (const k of ['APPIMAGE', 'APPDIR', 'ARGV0', 'OWD']) delete env[k];
  let r = null, n = 0;
  try {
    await rodar(l.appimage, ['--conferir', ...(semTela ? ['--ozone-platform=headless', '--mute-audio'] : [])], { tempo: 60000, env, aoLinha: (x) => { if (x.startsWith('MEDUSA-PASSO')) anda(++n / 5); if (x.startsWith('MEDUSA-FIM ')) r = JSON.parse(x.slice(11)); } });
  } catch (e) { if (!r) return { abriu: false, detalhe: (e.saidaErro ?? e.message).split('\n').filter((x) => x && !/MESA|Fontconfig/.test(x)).slice(-2).join(' ').slice(0, 300) }; } finally { await fsp.rm(t, { recursive: true, force: true, maxRetries: 5 }).catch(() => {}); }
  return r ? { abriu: true, ...r } : { abriu: false, detalhe: 'sem resposta' };
}

/* ---------- desinstalar ---------- */
const AUDIO = /\.(mp3|m4a|flac|ogg|opus|wav)$/i;
// Se a pessoa guardou músicas dela dentro da pasta de ajustes, elas ficam.
async function musicasDentro(l) {
  const c = JSON.parse((await le(path.join(l.ajustes, 'config.json'))) ?? '{}'), presas = [];
  const minhas = (c.bibliotecas ?? []).map((b) => path.resolve(b.caminho)).filter((p) => p.startsWith(l.ajustes + path.sep));
  for (const p of new Set([...minhas, path.join(l.ajustes, 'demo')])) {
    const idx = await indiceDe(p).catch(() => null);
    const deExemplo = new Set(Object.values(idx?.musicas ?? {}).filter((m) => m.exemplo).map((m) => path.join(p, m.caminho)));
    const l2 = await fsp.readdir(p, { recursive: true, withFileTypes: true }).catch(() => []);
    if (l2.some((x) => x.isFile() && AUDIO.test(x.name) && !deExemplo.has(path.join(x.parentPath, x.name)))) presas.push(p);
  }
  return presas;
}
export async function oQueSai(env = process.env) {
  const l = lugares(env), r = lerRegistro(env);
  if (!r) return null;
  return { arquivos: [...r.arquivos.filter((p) => fs.existsSync(p)), l.registro], hyprland: r.hyprland, ajustes: l.ajustes, musicas: await musicasDentro(l) };
}
export async function desinstalar({ guardar, env = process.env, hyprland }) {
  const l = lugares(env), r = lerRegistro(env);
  if (!r) throw erro('nao-instalado');
  const permitido = (p) => [l.app, l.desktop, l.comando, l.inicio, l.icones, l.hypr].some((b) => p === b || p.startsWith(b + path.sep)) && path.normalize(p) === p;
  // Uma falha não para o resto: no fim, a tela diz o que ficou e onde.
  const removidos = [], falhas = [];
  let linha = null;
  const tirar = async (p) => { const havia = await ha(p); try { await fsp.rm(p, { force: true }); if (havia) removidos.push(p); } catch (e) { falhas.push({ p, motivo: e.code ?? e.message }); } };
  if (r.hyprland) {
    try {
      const t = await le(r.hyprland.principal);
      if (t !== null && semLinha(t) !== t) { await gravarMantendo(r.hyprland.principal, semLinha(t)); linha = r.hyprland.principal; }
    } catch (e) { falhas.push({ p: r.hyprland.principal, motivo: e.code ?? e.message }); }
    for (const c of r.hyprland.copias ?? []) if (/\.antes-medusa-[\d_-]+$/.test(c)) await tirar(c);
  }
  for (const p of r.arquivos) {
    if (!permitido(p) || p === r.hyprland?.principal) continue;
    if (p === l.comando && !((await le(p)) ?? '').includes(MARCA)) continue;
    // Sem tirar a linha, o arquivo de regras fica: o Hyprland reclamaria da falta dele.
    if (r.hyprland && p.startsWith(l.hypr + path.sep) && falhas.some((f) => f.p === r.hyprland.principal)) { falhas.push({ p, motivo: 'linha' }); continue; }
    await tirar(p);
  }
  await tirar(l.registro);
  await fsp.rm(`${l.registro}.anterior`, { force: true });
  for (const n of DO_APP.slice(1)) await tirar(path.join(l.app, n));
  if (r.criouPasta !== false) await fsp.rmdir(l.app).catch(() => {});
  if (l.app !== l.padrao) await fsp.rmdir(l.padrao).catch(() => {});
  if (r.mime) {
    const apps = path.dirname(l.desktop);
    await soltarPadrao(apps, r.mime).catch((e) => falhas.push({ p: path.join(apps, 'mimeapps.list'), motivo: e.code ?? e.message }));
    await refazerLista(apps);
    await tirarListasVazias(apps, r.mime.criou);
  }
  if (r.hyprland) await (hyprland === undefined ? falarComHyprland(l, env) : hyprland)?.recarregar().catch(() => {});
  if (await ha(path.join(l.icones, 'icon-theme.cache'))) await rodar('gtk-update-icon-cache', ['-f', '-t', l.icones], { tempo: 20000 }).catch(() => {});
  if (!guardar) await apagarAjustes(env);
  return { ajustes: l.ajustes, removidos, falhas, linha, icones: removidos.filter((p) => p.startsWith(l.icones + path.sep)).length };
}
async function gravarMantendo(p, t) { const { mode } = await fsp.stat(p); await gravarSeguro(p, t); await fsp.chmod(p, mode & 0o777); }
export async function apagarAjustes(env = process.env) {
  const l = lugares(env);
  if (path.basename(l.ajustes) !== 'medusa-player') return;
  const ficam = await musicasDentro(l);
  if (!ficam.length) return fsp.rm(l.ajustes, { recursive: true, force: true, maxRetries: 5 });
  for (const n of await fsp.readdir(l.ajustes)) { const p = path.join(l.ajustes, n); if (!ficam.some((f) => f === p || f.startsWith(p + path.sep))) await fsp.rm(p, { recursive: true, force: true }); }
}
