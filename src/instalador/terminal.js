// Instalação pelo terminal, com o mesmo núcleo da janela. Uso: MedusaPlayer.AppImage --terminal [--sim] [--idioma=pt-BR] [--tema="Medusa Noite"] [--claro] [--botoes=app|sistema] [--sem-inicio] [--sem-trazer] [--pasta=/caminho] [--importar] [--pasta-app=/caminho] [--monitor=principal|nome|HDMI-1] [--lado=esq|topo|dir] | --terminal --desinstalar (as músicas sempre ficam)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { Audio } from '../principal/audio.js';
import { YouTube } from '../download/youtube.js';
import { lugares, lerRegistro } from '../principal/onde.js';
import { Discos } from '../principal/discos.js';
import { olhar, sugerida, daConfig } from '../principal/pasta-musicas.js';
import { LADOS } from '../principal/lugar.js';
import * as Mo from '../principal/monitores.js';
import { olharApp } from './lugar-app.js';
import { instalar, desinstalar, detectar, temTeste, testarInstalado, ETAPAS, VERIFICADOS } from './nucleo.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), INTERFACE = path.join(AQUI, '../interface');
const BIN = process.env.MEDUSA_BINARIOS ?? path.join(process.resourcesPath ?? '', 'binarios');
const args = process.argv.slice(2), tem = (k) => args.includes(`--${k}`), valor = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const versao = JSON.parse(fs.readFileSync(path.join(AQUI, '../../package.json'), 'utf8')).version;
const IDIOMAS = [['pt-BR', 'Português'], ['en', 'English'], ['es', 'Español']];
const ler = (i) => JSON.parse(fs.readFileSync(path.join(INTERFACE, 'idiomas', `${i}.json`), 'utf8'));
const temas = Object.keys(JSON.parse(fs.readFileSync(path.join(INTERFACE, 'cores.json'), 'utf8')).temas);
const l = lugares(), vivo = process.stdout.isTTY, c = (n, s) => (vivo ? `\x1b[${n}m${s}\x1b[0m` : s), diz = (s = '') => process.stdout.write(`${s}\n`);
const loc = (process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || '').toLowerCase();
let idioma = IDIOMAS.some(([i]) => i === valor('idioma')) ? valor('idioma') : loc.startsWith('pt') ? 'pt-BR' : loc.startsWith('es') ? 'es' : 'en';
let T = ler(idioma);

if (tem('desinstalar')) {
  try { const r = await desinstalar({ guardar: false }); diz(`${T.desinstalar.fim} ${T.desinstalar.guardadas}`); for (const f of r.falhas) diz(`- ${f.p}: ${f.motivo}`); process.exit(r.falhas.length ? 1 : 0); } catch (e) { diz(T.erros[e.codigo] ?? e.message); process.exit(1); }
}
if (!process.env.APPIMAGE) { diz('APPIMAGE?'); process.exit(1); }

// "curl | bash" ocupa a entrada padrão: as respostas vêm do próprio terminal.
let entrada = null;
if (!tem('sim')) { try { entrada = process.stdin.isTTY ? process.stdin : fs.createReadStream(null, { fd: fs.openSync('/dev/tty', 'r') }); } catch { diz('Sem terminal para perguntar. Use --sim. / No terminal to ask. Use --sim.'); process.exit(1); } }
const rl = entrada && readline.createInterface({ input: entrada, output: process.stdout });
const largar = () => { rl?.close(); if (entrada && entrada !== process.stdin) entrada.destroy(); };
async function escolher(titulo, ops, padrao) {
  if (!rl) return padrao;
  diz(c(1, titulo));
  const colunas = ops.length > 6 ? 2 : 1, linhas = Math.ceil(ops.length / colunas);
  for (let i = 0; i < linhas; i++) diz(`  ${Array.from({ length: colunas }, (_, k) => i + k * linhas).filter((k) => k < ops.length).map((k) => `${String(k + 1).padStart(2)}) ${ops[k][1]}`.padEnd(26)).join('')}`);
  const p = ops.findIndex(([v]) => v === padrao);
  for (;;) { const r = (await rl.question(`  ${T.instalador.terminal.opcao} [${p + 1}]: `)).trim(); const n = r ? Number(r) - 1 : p; if (ops[n]) { diz(); return ops[n][0]; } }
}
const sn = async (texto, padrao) => { if (!rl) return padrao; const t = T.instalador.terminal, r = (await rl.question(`${c(1, texto)} [${padrao ? `${t.s.toUpperCase()}/${t.n}` : `${t.s}/${t.n.toUpperCase()}`}]: `)).trim().toLowerCase(); return r ? r[0] === t.s : padrao; };

diz(`\n${c(1, `Medusa Player ${versao.replace(/\.0$/, '')}`)}\n`);
idioma = await escolher(T.instalador.passos[0], IDIOMAS, idioma);
T = ler(idioma);
const I = T.instalador, t = I.terminal, nomeTema = (x) => (x.startsWith('Medusa ') ? `Medusa ${T.temas.nomes[x.slice(7)] ?? x.slice(7)}` : T.temas.nomes[x] ?? x);
const doTeste = temTeste(l), salvo = (() => { try { return JSON.parse(fs.readFileSync(path.join(doTeste && !tem('sem-trazer') ? l.teste : l.ajustes, 'config.json'), 'utf8')); } catch { return {}; } })();
let tema = temas.includes(valor('tema')) ? valor('tema') : temas.includes(salvo.tema) ? salvo.tema : 'Medusa Noite';
tema = await escolher(t.cores, temas.map((x) => [x, nomeTema(x)]), tema);
const claro = await escolher(`${T.temas.escuro} / ${T.temas.claro}`, [[false, T.temas.escuro], ...(tema === 'Preto' ? [] : [[true, T.temas.claro]])], tem('claro') && tema !== 'Preto');
const botoes = await escolher(t.botoes, [['app', I.janApp], ['sistema', I.janSis]], valor('botoes') === 'sistema' ? 'sistema' : 'app');
const inicio = await sn(I.ligar, !tem('sem-inicio')), trazer = doTeste && (await sn(I.trazer, !tem('sem-trazer')));
const ambiente = detectar(), L = T.lugares, por = (s, v = {}) => (typeof s === 'string' ? s : '').replace(/\{(\w+)\}/g, (_, k) => v[k] ?? ''), plural = (k, n, v) => por(L[`${k}_${n === 1 ? 'um' : 'outros'}`], { n, ...v });

/* Onde fica cada coisa: as mesmas perguntas da janela. Só olha; a pasta é criada depois da confirmação. */
const discos = new Discos(), curto = (p) => (p.startsWith(`${l.casa}/`) ? `~${p.slice(l.casa.length)}` : p);
const gb = (b) => `${Math.round(b / 1e9)} GB`, inteiro = (p) => path.resolve(l.casa, p.replace(/^~(?=\/|$)/, l.casa));
const confTrazida = (() => { try { return JSON.parse(fs.readFileSync(path.join(trazer ? l.teste : l.ajustes, 'config.json'), 'utf8')); } catch { return {}; } })();
const atual = await daConfig(confTrazida, discos);
let pasta = null, importar = false;
diz(`\n${c(1, L.pasta)}`);
if (atual && !atual.ligada && !valor('pasta')) diz(`  ${por(L.desligada, { nome: atual.nome })}`);
else for (let tentativa = inteiro(valor('pasta') ?? atual?.caminho ?? (await sugerida(l.casa))), pronta = !rl || Boolean(valor('pasta')); ;) {
  const p = await olhar(tentativa, discos);
  diz(`  ${curto(p.caminho)}\n  ${[p.sistema ? T.discos.sistema : p.disco, p.livre === null ? '' : por(T.discos.livres, { tam: gb(p.livre) })].filter(Boolean).join(', ')}`);
  if (!p.grava) diz(`  ${c(31, L.naoGrava)}`);
  else if (p.biblioteca !== null) diz(`  ${p.biblioteca ? plural('achei', p.biblioteca) : L.acheiVazia}`);
  else if (p.arquivos) diz(`  ${L.temArquivos}`);
  if (pronta) { if (!p.grava) { largar(); process.exit(1); } } else {
    const r = (await rl.question(`  ${t.pasta}: `)).trim();
    if (r) { tentativa = inteiro(r); continue; }
    if (!p.grava) continue;
  }
  if (atual?.ligada && atual.caminho !== p.caminho) diz(`  ${atual.total ? plural('continua', atual.total, { p: curto(atual.caminho) }) : por(L.continuaVazia, { p: curto(atual.caminho) })}`);
  pasta = p.caminho;
  if (p.biblioteca === null && p.audios) importar = await sn(`  ${plural('importar', p.audios)}`, !(!rl && !tem('importar')));
  break;
}
// Onde o aplicativo fica. Enter mantém o lugar de sempre.
diz(`\n${c(1, L.app)}`);
let app = null;
const bytesDoApp = fs.statSync(process.env.APPIMAGE).size;
for (let onde = valor('pasta-app') ? inteiro(valor('pasta-app')) : l.app, pronta = !rl || Boolean(valor('pasta-app')); ;) {
  const a = await olharApp(onde, { discos, tamanho: bytesDoApp });
  diz(`  ${curto(a.caminho)}\n  ${por(L.appOcupa, { tam: `${Math.round(a.tamanho / 1e6)} MB` })}, ${por(T.discos.livres, { tam: gb(a.livre ?? 0) })}`);
  if (a.problema) diz(`  ${c(31, L[`app_${a.problema}`])}`); else for (const n of [a.externo && por(L.appExterno, { nome: a.disco }), a.dentro && L.appDentro, a.muda && L.appMuda]) if (n) diz(`  ${n}`);
  if (pronta) { if (a.problema) { largar(); process.exit(1); } } else {
    const r = (await rl.question(`  ${t.pasta}: `)).trim();
    if (r) { onde = inteiro(r); continue; }
    if (a.problema) continue;
  }
  app = a.caminho;
  break;
}
diz();
const { monitores: lidos, semPrincipal } = await Mo.ler(), mons = Mo.nomear(lidos ?? []);
const nomeMon = (m) => `${m.interno ? L.notebook : m.nome}${m.detalhe ? ` (${m.detalhe})` : ''}${m.principal ? `, ${L.principal.toLowerCase()}` : ''}`, pedido = valor('monitor')?.toLowerCase();
const salvoMon = Mo.acharEscolhido(mons, confTrazida.monitor), pedidoMon = pedido && mons.find((m) => [m.nome, m.modelo, m.conexao].some((y) => y && y.toLowerCase() === pedido));
let monitor = pedidoMon ?? salvoMon ?? mons.find((m) => m.principal) ?? null;
if (mons.length > 1) {
  if (semPrincipal) diz(por(L.semPrincipal, { amb: ambiente ?? 'Linux' }));
  monitor = await escolher(L.monitor, mons.map((m) => [m, nomeMon(m)]), monitor ?? mons[0]);
}
const lado = await escolher(t.lado, [['esq', T.bolinha.esquerdo], ['topo', T.bolinha.topo], ['dir', T.bolinha.direito]], LADOS.includes(valor('lado')) ? valor('lado') : LADOS.includes(confTrazida.bolinha?.lado) ? confTrazida.bolinha.lado : 'dir');
diz(`\n${ambiente === 'Hyprland' ? I.hypr : (ambiente === 'GNOME' ? I.gnome : VERIFICADOS.includes(ambiente) ? I.direto : I.outro).replaceAll('{amb}', ambiente ?? 'Linux')}`);
if (lerRegistro()) diz(I.jaTem);
if (!(await sn(t.confirma, true))) { largar(); diz(t.cancelado); process.exit(0); }
largar();
diz();

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'medusa-terminal-'));
let ultimo = '', linhas = 0;
const etiqueta = (e, p) => (p.feitas.includes(e) ? c(32, `[${t.feito}]`) : p.etapa === e ? c(33, `[${t.agora}]`) : c(2, `[${t.falta}]`));
const larg = Math.max(t.feito.length, t.agora.length, t.falta.length) + 3;
function pintar(p) {
  const n = Math.round(p.pct / 4), barra = `${'█'.repeat(n)}${'░'.repeat(25 - n)} ${String(p.pct).padStart(3)}%`;
  if (vivo) {
    if (linhas) process.stdout.write(`\x1b[${linhas}A`);
    ETAPAS.forEach((e, i) => { const cru = p.feitas.includes(e) ? t.feito : p.etapa === e ? t.agora : t.falta; diz(`\x1b[2K${etiqueta(e, p)}${' '.repeat(larg - cru.length - 2)}${I.etapas[i]}`); });
    diz(`\x1b[2K${barra}`);
    linhas = ETAPAS.length + 1;
  } else { const m = p.feitas.join(); if (m !== ultimo) { ultimo = m; diz(`[${t.feito}] ${I.etapas[ETAPAS.indexOf(p.feitas.at(-1))]}  ${p.pct}%`); } }
}
let saida = 0;
try {
  const audio = new Audio(path.join(BIN, 'ffmpeg')), youtube = new YouTube({ embutido: path.join(BIN, 'yt-dlp/yt-dlp'), pastaModulo: path.join(l.ajustes, 'modulo'), temporaria: path.join(TMP, 'tmp'), audio, node: process.execPath });
  const semTela = !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
  const r = await instalar({ origem: process.env.APPIMAGE, versao, icones: path.join(INTERFACE, 'arte/icone'), audio, youtube, escolhas: { idioma, tema, claro, botoes, ambiente, inicio, trazer, app, pasta, importar, lado, monitor: !monitor || monitor.principal ? 'principal' : Mo.guardavel({ ...monitor, bounds: { x: monitor.x, y: monitor.y } }) }, testar: (x, a) => testarInstalado(x, a, { semTela }), aoProgresso: pintar });
  diz(`\n${c(1, I.fim)} ${I[inicio ? 'fimBolinha' : 'fimTexto']}`);
  for (const a of r.avisos) diz(`- ${I.avisos[a]}`);
  diz(`${t.abra}\n${I.remover}`);
} catch (e) {
  diz(`\n${c(31, I.falhou)}: ${(I.falhas[e.codigo] ?? I.falhas.erro).replace('{detalhe}', e.detalhe ?? e.message)}\n${e.sobras?.length ? I.sobrou.replace('{detalhe}', e.sobras.join(' ')) : I.desfiz}`);
  saida = 1;
} finally { fs.rmSync(TMP, { recursive: true, force: true }); }
process.exit(saida);
