import { app, protocol, ipcMain, dialog, shell, nativeImage, session, clipboard } from 'electron';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Config } from './config.js';
import { Biblioteca } from './biblioteca.js';
import { Discos } from './discos.js';
import { Audio } from './audio.js';
import { Capas } from './capas.js';
import { Janelas } from './janelas.js';
import { atender } from './protocolo.js';
import { distro, fone, saidaDeSom } from './sistema.js';
import { arteDe, iconeValido } from '../interface/js/distros.js';
import { MixerDados } from './mixer-dados.js';
import { temHyprland, verBarra } from './hyprland.js';
import { LADOS } from './lugar.js';
import { criarDemo } from './demo.js';
import { YouTube } from '../download/youtube.js';
import { Fila } from '../download/fila.js';
import { Controle, LIMITOU } from '../download/controle.js';
import { Respostas } from '../download/respostas.js';
import { Registro } from '../download/registro.js';
import { falhasDeGravar } from './sincronizar.js';
import { chaveArtista } from '../interface/js/artistas.js';
import { cantoresDe } from '../interface/js/cantores.js';
import { MusicBrainz } from '../download/generos.js';
import { Playlists, Miniaturas } from './playlists.js';
import { DeFora, arquivosDosArgumentos } from './de-fora.js';
import { lerLink } from '../download/link.js';
import { Lrclib } from '../letras/lrclib.js';
import { Letras } from '../letras/letras.js';
import { Escuta } from '../letras/escuta.js';
import { Sincronizador } from '../letras/sincronizador.js';
import { Procura } from '../letras/procura.js';
import { Tradutor } from '../tradutor/tradutor.js';
import { CapasVivas, ACEITA, MAXIMO, examinar, quadro, prepararCopia, tira } from './capas-vivas.js';
import { LIMITE, IDIOMAS_LETRA } from '../interface/js/letra-base.js';
import { Bandeja } from './bandeja.js';
import { medirRitmo, corrigir, PADRAO as BPM_PADRAO } from './ritmo.js';
import { olhar, sugerida, daConfig, registrar } from './pasta-musicas.js';
import { ambiente, modo, pastaDados, lugares, personagensEm, lerRegistro, PASTA_GIFS } from './onde.js';
import { Atualizador, vigiarReabertura, PAGINA } from './atualizar.js';
import { vigiado } from './proteger.js';
import { desinstalar, apagarAjustes, testarInstalado } from '../instalador/nucleo.js';
import { levantar, apagarMusicas, apagarExtras } from '../instalador/musicas.js';
import { CABELOS } from '../interface/js/cabelos.js';
import { Achador } from '../download/achar.js';
import { Fotos } from '../download/fotos.js';
import { imagemDoLink } from '../download/imagem-link.js';
import { FotosArtistas } from './fotos-artistas.js';
import { eDanca, unicaValida } from '../interface/js/dancas.js';
import { ambienteLimpo, abrirSolto } from './processos.js';
import { spawn } from 'node:child_process';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PROJETO = path.resolve(AQUI, '../..');
// Instalado, os dados ficam na pasta de ajustes da pessoa. Sem instalar, em medusa-dados ao lado do AppImage.
const DADOS = pastaDados(process.env, PROJETO), INSTALADO = modo() === 'instalado', CONFERIR = process.argv.includes('--conferir');
fs.mkdirSync(DADOS, { recursive: true });
app.setName('Medusa Player');
app.setPath('userData', path.join(DADOS, 'electron'));
app.setPath('sessionData', path.join(DADOS, 'electron'));
app.setPath('crashDumps', path.join(DADOS, 'electron/falhas'));
app.setAppLogsPath(path.join(DADOS, 'electron/registros'));
app.commandLine.appendSwitch('disable-features', 'Translate,MediaRouter');

protocol.registerSchemesAsPrivileged([{ scheme: 'medusa', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
// "Abrir com": os arquivos vêm nos argumentos. Se o app já está aberto, eles vão para a janela dele.
const deFora = new DeFora(), daqui = arquivosDosArgumentos(process.argv.slice(app.isPackaged ? 1 : 2), process.env.OWD || process.cwd());
if (!app.requestSingleInstanceLock({ arquivos: daqui })) app.exit(0);
deFora.chegaram(daqui);

const BIN = app.isPackaged ? path.join(process.resourcesPath, 'binarios') : path.join(PROJETO, 'binarios');
const INTERFACE = path.join(AQUI, '../interface');
const config = new Config(DADOS);
const mixer = new MixerDados(DADOS);
const audio = new Audio(path.join(BIN, 'ffmpeg'));
const discos = new Discos();
// Tudo o que fala com o YouTube passa por aqui. Letra e foto esperam os downloads.
const controle = new Controle({ pasta: DADOS, minuto: (!app.isPackaged && Number(process.env.MEDUSA_MINUTO)) || 60000, ocupado: () => Boolean(baixando?.sinal) || fila.temYouTube() }), respostas = new Respostas(path.join(DADOS, 'respostas'));
const youtube = new YouTube({ controle, respostas, embutido: path.join(BIN, 'yt-dlp/yt-dlp'), pastaModulo: path.join(DADOS, 'modulo'), temporaria: path.join(DADOS, 'tmp'), audio, node: process.execPath, registro: new Registro(path.join(DADOS, 'registros')) });
const lrclib = new Lrclib({ versao: app.getVersion() });
const tradutor = new Tradutor({ pasta: path.join(DADOS, 'tradutor') });
const escuta = new Escuta({ programas: path.join(BIN, 'whisper'), pasta: path.join(DADOS, 'escuta'), temporaria: path.join(DADOS, 'tmp'), audio, escolha: () => config.d.modeloEscuta });
const capas = new Capas(path.join(DADOS, 'capas'), (b) => {
  const i = nativeImage.createFromBuffer(b);
  if (i.isEmpty()) return null;
  const { width, height } = i.getSize();
  return (Math.max(width, height) > 640 ? i.resize(width >= height ? { width: 640, quality: 'best' } : { height: 640, quality: 'best' }) : i).toJPEG(90);
});
capas.escolhida = (n) => (disponivel ? bib?.caminhoFoto(n) : null);

let bib = null, registro = null, disponivel = false, infoDistro = { nome: 'Linux', icone: null }, infoFone = null, janelas = null, bandeja = null, tocandoAgora = null, baixando = null;
const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
const sincronizador = new Sincronizador({ bib: () => bib, disponivel: () => disponivel, escuta, avisar: (p) => mandar('progresso', { tipo: 'sincLetra', ...p }) });
const procura = new Procura({ bib: () => bib, disponivel: () => disponivel, lrclib, youtube, escuta, config: () => config.d, avisar: (p) => mandar('progresso', p) });
const miniaturas = new Miniaturas({ parado: () => controle.bloqueado() }), musicbrainz = new MusicBrainz({ versao: app.getVersion(), pasta: DADOS });
const fila = new Fila({
  pasta: DADOS, youtube, mb: musicbrainz, bib: () => bib, idBib: () => registro?.id ?? '', disponivel: () => disponivel, formato: () => config.d.formato, seBloquear: () => config.d.seBloquear, idioma: () => idioma(), avisar: (p) => { mandar('progresso', { tipo: 'fila', ...p }); controle.talvezLivre(); },
  letras: (ids, jeito) => { if (config.d.letraBusca) for (const id of ids) procura.comecar(id, { jeito }).catch(() => {}); }, controle, procurarFotos: (l) => fotosArtistas.procurar(l)
});
// Um trecho para ouvir antes de escolher: arquivos pequenos em uma pasta temporária, que sai junto com a lista.
const trechos = { pasta: null, prontos: new Map(), sinal: null };
async function soltarTrechos() { trechos.sinal?.abort(); const p = trechos.pasta; Object.assign(trechos, { pasta: null, prontos: new Map(), sinal: null }); if (p) await fsp.rm(p, { recursive: true, force: true }).catch(() => {}); }
const achador = new Achador({ youtube, pasta: DADOS });
const playlists = new Playlists({ achador, aoLargar: soltarTrechos, youtube, fila, mb: musicbrainz, miniaturas, bib: () => bib, idioma: () => idioma(), formato: () => config.d.formato, mandar: (p) => mandar('progresso', { tipo: 'lista', ...p }) });
const reduzirFoto = (b) => {
  const i = nativeImage.createFromBuffer(b);
  if (i.isEmpty()) return null;
  const { width: l, height: a } = i.getSize(), m = Math.min(l, a);
  // Quadrada, do meio. Em uma foto em pé, um pouco mais para cima, onde costuma estar o rosto.
  const q = l === a ? i : i.crop({ x: Math.round((l - m) / 2), y: Math.round((a - m) / 4), width: m, height: m });
  return (m > 640 ? q.resize({ width: 640, quality: 'best' }) : q).toJPEG(88);
};
const fotosArtistas = new FotosArtistas({ fotos: new Fotos({ youtube, mb: musicbrainz }), bib: () => bib, reduzir: reduzirFoto, avisar: (p) => mandar('progresso', { tipo: 'fotos', ...p }), lembrar: (l) => { config.mudar({ fotosDepois: [...(config.d.fotosDepois ?? []), ...l].slice(-500) }); } });
procura.segurar = () => fila.ocupada();
controle.ao('livre', () => { procura.voltar(); fotosArtistas.voltar(); });

const avisarBandeja = () => bandeja?.estado({ aberta: janelas.aberta, lado: janelas.lado, semBolinha: config.d.semBolinha });
// Uma vez só: quem começa responde tudo; quem vem de uma versão antiga, com mais de um monitor, só o monitor.
function oQuePerguntar() {
  if (config.d.monitor) return null;
  if (config.nova && !config.d.bibliotecas.length) return 'tudo';
  if (janelas.telas.length > 1) return 'monitor';
  config.mudar({ monitor: 'principal' });
  return null;
}

/* ---------- idioma ---------- */
const IDIOMAS = ['pt-BR', 'en', 'es'];
const idioma = () => {
  if (IDIOMAS.includes(config.d.idioma)) return config.d.idioma;
  const l = (process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || app.getLocale()).toLowerCase();
  return l.startsWith('pt') ? 'pt-BR' : l.startsWith('es') ? 'es' : 'en';
};
const textos = () => JSON.parse(fs.readFileSync(path.join(INTERFACE, 'idiomas', `${idioma()}.json`), 'utf8'));

/* ---------- biblioteca ---------- */
const copiaIndice = (id) => path.join(DADOS, 'indices', `${id}.json`);
const estadoBib = () => bib && { disponivel, raiz: bib.raiz, demo: Boolean(registro.demo), nome: registro.nome, id: registro.id, atalhos: bib.aceitaAtalhos, dados: bib.dados };
const mandar = (canal, ...a) => { if (janelas?.web && !janelas.web.isDestroyed()) janelas.web.send(canal, ...a); };
const mandarBib = () => mandar('biblioteca', estadoBib());

function criarBib(reg, dados) {
  const b = new Biblioteca({
    raiz: reg.caminho, dados, lixeira: (p) => shell.trashItem(p),
    disponivel: async () => { const p = await discos.localizar(reg); if (!p) return false; b.raiz = p; return true; }
  });
  b.letras = new Letras(b);
  b.vivas = new CapasVivas(b);
  b.on('mudou', (leve) => {
    reg.total = Object.keys(b.dados.musicas).length;
    config.guardar();
    // Cópia no app: com o disco fora, as músicas aparecem como indisponíveis.
    fsp.mkdir(path.join(DADOS, 'indices'), { recursive: true }).then(() => fsp.writeFile(copiaIndice(reg.id), JSON.stringify(b.dados))).catch(() => {});
    if (b !== bib) return;
    if (leve) mandar('biblioteca', { leve: { historico: b.dados.historico, favoritos: b.dados.favoritos } }); else mandarBib();
  });
  return b;
}

async function ativar(reg) {
  registro = reg;
  let dados = null;
  try { dados = JSON.parse(await fsp.readFile(copiaIndice(reg.id), 'utf8')); } catch { /* ainda não há cópia */ }
  bib = criarBib(reg, dados);
  procura.outraBiblioteca();
  fotosArtistas.outraBiblioteca();
  playlists.parar();
  fila.outraBiblioteca();
  config.mudar({ atual: reg.id });
  try { await bib.abrir(); disponivel = true; await bib.vivas.ler(); } catch (e) { disponivel = false; if (e.codigo !== 'disco-fora') { mandarBib(); throw e; } }
  mandarBib();
  // Uma procura da biblioteca inteira que ficou no meio continua sozinha.
  // Nomes que ficaram por gravar nos arquivos quando o app fechou.
  if (!CONFERIR) setTimeout(() => { if (registro === reg) gravarArquivos(); }, 1500);
  if (disponivel && !process.env.MEDUSA_ENSAIO) setTimeout(() => procura.retomar().catch((e) => console.error('procura', e.message)), 4000);
  // As playlists que ficaram no meio também.
  if (!CONFERIR) setTimeout(() => { if (registro === reg) { for (const l of fila.meus()) miniaturas.lembrar(l.itens); fila.retomar(); } }, 2500);
  // As fotos que ficaram para depois.
  if (disponivel && !CONFERIR && !process.env.MEDUSA_ENSAIO) setTimeout(() => { if (registro === reg) retomarFotos(); }, 8000);
}

function retomarFotos() {
  const l = config.d.fotosDepois ?? [];
  if (!l.length || !bib || !disponivel) return 0;
  config.mudar({ fotosDepois: [] });
  fotosArtistas.procurar(l);
  return l.length;
}
async function usarPasta(pasta, extra = {}) {
  await fsp.access(pasta, fs.constants.W_OK).catch(() => { throw erro('sem-permissao'); });
  const reg = await registrar(config.d, pasta, discos, extra);
  await ativar(reg);
  return reg;
}

// O que "Onde fica cada coisa?" mostra na primeira abertura.
async function estadoLugares() {
  const atual = await daConfig(config.d, discos), casa = app.getPath('home');
  return { casa, atual, pasta: atual && !atual.ligada ? null : await olhar(atual?.caminho ?? (await sugerida(casa)), discos), ambiente: ambiente(), sugerido: janelas.sugerido(), lado: config.d.bolinha.lado, ...janelas.listarMonitores() };
}
async function pastaDeMusica() {
  try {
    const t = await fsp.readFile(path.join(process.env.XDG_CONFIG_HOME || path.join(app.getPath('home'), '.config'), 'user-dirs.dirs'), 'utf8');
    const m = /^XDG_MUSIC_DIR="(.+)"/m.exec(t)?.[1]?.replace('$HOME', app.getPath('home'));
    if (m && (await fsp.stat(m)).isDirectory() && path.resolve(m) !== app.getPath('home')) return m;
  } catch { /* sem pasta definida */ }
  return path.join(app.getPath('home'), 'Medusa Player');
}

discos.on('mudou', async ({ chegaram }) => {
  if (registro?.uuid && chegaram.includes(registro.uuid) && !(await discos.localizar(registro))) {
    // O disco da biblioteca voltou, mas ninguém montou: monta do jeito normal da sessão.
    await new Promise((r) => setTimeout(r, 1500));
    if (!(await discos.localizar(registro))) await discos.montar(registro.uuid).catch(() => {});
  }
  if (bib) {
    const agora = Boolean(await discos.localizar(registro));
    if (!agora && disponivel) {
      disponivel = false;
      mandarBib();
      mandar('disco-saiu', { nome: registro.nome, total: registro.total });
      fila.mudouDisco();
    } else if (agora && !disponivel) {
      try { await bib.abrir(); disponivel = true; await bib.vivas.ler(); mandarBib(); mandar('disco-voltou', { nome: registro.nome, total: registro.total }); fila.mudouDisco(); gravarArquivos(); } catch { /* tenta na próxima mudança */ }
    }
  }
  mandar('discos');
});

async function listarDiscos() {
  const l = await discos.listar();
  const casa = await pastaDeMusica();
  const saida = l.map((d) => {
    const reg = config.d.bibliotecas.find((b) => b.uuid && b.uuid === d.uuid && !b.demo);
    return { ...d, atual: Boolean(registro && !registro.demo && registro.uuid === d.uuid), pasta: reg && d.ponto ? path.join(d.ponto, reg.rel) : d.sistema ? casa : d.ponto ? path.join(d.ponto, 'Biblioteca') : null };
  });
  const presentes = new Set(l.map((d) => d.uuid));
  const fora = config.d.bibliotecas.filter((b) => b.uuid && !presentes.has(b.uuid)).map((b) => ({ uuid: b.uuid, rotulo: b.nome, fora: true, total: b.total, atual: b === registro }));
  return [...saida, ...fora];
}

/* ---------- pedidos da interface ---------- */
// A janelinha do sistema para escolher um arquivo ou uma pasta. Ela não fica presa à do app: presa, o sistema desliga
// todos os cliques do app, e ele parece travado quando a janelinha abre atrás ou em outra área de trabalho.
let escolhendo = false;
async function escolherNoDisco(op) {
  if (escolhendo) throw erro('ja-escolhendo');
  escolhendo = true;
  try { return await dialog.showOpenDialog(op); } finally { escolhendo = false; }
}
const textoCurto = (s, max = 300) => { if (typeof s !== 'string' || s.length > max) throw erro('pedido-invalido'); return s; };
const TIPO = (t) => { if (t !== 'albuns' && t !== 'playlists') throw erro('pedido-invalido'); return t; };
const daCasa = (e) => e.senderFrame?.url.startsWith('medusa://app/');
// Enquanto um destes anda, a atualização espera.
const DEMORADOS = new Set(['baixar:comecar', 'baixar:atualizar', 'bib:importar', 'bib:organizar', 'bib:modificar', 'bib:desfazer', 'bib:juntar-playlists', 'bib:exemplo', 'fora:importar', 'clipe:baixar', 'clipe:usar', 'capaviva:preparar', 'escuta:baixar', 'tradutor:baixar', 'letra:traduzir', 'lista:trecho', 'lista:trocar']);
let demorados = 0;
const ocupado = () => demorados > 0 || Boolean(gravando) || fila.ocupada() || procura.trabalhando() || sincronizador.trabalhando();
function atenderPedido(canal, f) {
  const demora = DEMORADOS.has(canal) ? 1 : 0;
  ipcMain.handle(canal, async (e, ...a) => {
    if (!daCasa(e)) return { erro: 'pedido-invalido' };
    demorados += demora;
    try { return { ok: await f(...a) }; } catch (x) {
      if (!x.codigo) console.error(canal, x);
      const codigo = x.codigo ?? (['EACCES', 'EPERM', 'EROFS'].includes(x.code) ? 'sem-permissao' : x.code === 'ENOSPC' ? 'disco-cheio' : 'erro');
      return { erro: codigo, ...(LIMITOU.has(codigo) ? { ate: controle.situacao()?.ate } : {}), detalhe: x.detalhe ?? (codigo === 'erro' ? x.message : undefined), id: x.id };
    } finally { demorados -= demora; }
  });
}
const exigirBib = () => { if (!bib) throw erro('sem-biblioteca'); return bib; };
const MUDAVEIS = { modeloEscuta: (v) => v === null || v === 'maior' || v === 'menor', idioma: (v) => IDIOMAS.includes(v), tema: (v) => typeof v === 'string' && v.length < 40, claro: (v) => typeof v === 'boolean', cor: (v) => Number.isInteger(v) && v >= -1 && v < 8, fundo: (v) => ['Flores', 'Serra', 'Floresta', 'Cidade', 'Dunas', 'Minha'].includes(v), embacado: (v) => v >= 0 && v <= 40, escurecer: (v) => v >= 0 && v <= 100, formato: (v) => v === 'mp3' || v === 'm4a', atualizarSozinho: (v) => typeof v === 'boolean', moduloSozinho: (v) => typeof v === 'boolean', seBloquear: (v) => ['perguntar', 'sozinho', 'esperar'].includes(v), iconeSistema: (v) => iconeValido(v) && (v !== 'minha' || Boolean(config.d.iconeMeu)), volume: (v) => v >= 0 && v <= 1, menu: (v) => v && typeof v === 'object', ouvinte: (v) => ['miku', 'garoto', 'ninguem'].includes(v), cabelo: (v) => v === 'tema' || v === 'original' || CABELOS.includes(v), animacao: (v) => /^(parado|flores|gif[1-6])$/.test(v) || eDanca(v) || (v === 'meu' && Boolean(config.d.gif)), quantos: (v) => ['unica', 'poucas', 'medio', 'muitas'].includes(v), unica: (v) => unicaValida(v), dicaUnica: (v) => v === true, aoPausar: (v) => v === 'tudo' || v === 'fundo', medusaTocando: (v) => typeof v === 'boolean', aoAbrir: (v) => [null, 'tocar', 'importar'].includes(v), introducao: (v) => v === 'vista', bandeja: (v) => typeof v === 'boolean', semBolinha: (v) => typeof v === 'boolean', fundoBolinha: (v) => ['tema', 'transparente', 'opaca'].includes(v), letraBusca: (v) => typeof v === 'boolean', separar: (v) => Boolean(v) && Object.keys(v).length === 2 && ['album', 'artista'].every((k) => typeof v[k] === 'boolean'), fotoArtista: (v) => ['perguntar', 'sim', 'eu', 'pular'].includes(v), letraAberta: (v) => typeof v === 'boolean', ouvirLetra: (v) => typeof v === 'boolean', letraModo: (v) => ['dupla', 'original'].includes(v), letraPara: (v) => v === null || IDIOMAS_LETRA.includes(v), botoes: (v) => v === 'app' || v === 'sistema', bolinha: (v) => v && LADOS.includes(v.lado) && typeof v.lembrar === 'boolean' };
const publico = () => { const c = config.d; return { modeloEscuta: c.modeloEscuta, idioma: idioma(), tema: c.tema, claro: c.claro, cor: c.cor, fundo: c.fundo, embacado: c.embacado, escurecer: c.escurecer, formato: c.formato, atualizarSozinho: c.atualizarSozinho !== false, moduloSozinho: c.moduloSozinho !== false, seBloquear: c.seBloquear, iconeSistema: iconeValido(c.iconeSistema) && (c.iconeSistema !== 'minha' || c.iconeMeu) ? c.iconeSistema : 'auto', iconeV: c.iconeV, temIconeMeu: Boolean(c.iconeMeu), volume: c.volume, menu: c.menu, temImagem: Boolean(c.imagem), papelV: c.papelV ?? 0, botoes: c.botoes, ouvinte: c.ouvinte, cabelo: c.cabelo, animacao: c.animacao, quantos: c.quantos, unica: c.unica, dicaUnica: c.dicaUnica, aoPausar: c.aoPausar, medusaTocando: c.medusaTocando !== false, ultimaDanca: c.ultimaDanca, aoAbrir: c.aoAbrir, introducao: c.introducao, bandeja: c.bandeja, semBolinha: c.semBolinha, fundoBolinha: c.fundoBolinha, letraBusca: c.letraBusca, separar: { album: c.separar?.album !== false, artista: c.separar?.artista !== false }, fotoArtista: c.fotoArtista ?? 'perguntar', fotosDepois: c.fotosDepois?.length ?? 0, letraAberta: c.letraAberta, ouvirLetra: c.ouvirLetra, letraModo: c.letraModo, letraPara: c.letraPara, gif: c.gif && { v: c.gif.v, tirar: c.gif.tirar }, bolinha: { lado: c.bolinha.lado, lembrar: c.bolinha.lembrar } }; };
const mandarAparencia = () => { for (const w of [janelas.web, janelas.seta?.webContents]) if (w && !w.isDestroyed()) w.send('aparencia', publico()); };

const abrirNoNavegador = (u) => { if (!process.env.MEDUSA_ENSAIO) spawn('xdg-open', [u], { stdio: 'ignore', detached: true, env: ambienteLimpo() }).on('error', () => {}).unref(); };
const personagens = () => personagensEm(path.join(INTERFACE, 'arte/personagens'), path.join(DADOS, PASTA_GIFS));
// Uma medida por vez, em segundo plano.
let vezDoRitmo = Promise.resolve();
function medir(id) {
  const f = async () => {
    const b = bib, m = b?.dados.musicas[id];
    if (!m || !disponivel) throw erro('disco-fora');
    const r = await medirRitmo({ audio, arquivo: b.abs(m.caminho), duracao: m.duracao, temporaria: path.join(DADOS, 'tmp') }).catch((e) => { console.error('ritmo', e.message); return { bpm: BPM_PADRAO, inicio: 0, claro: false }; });
    await b.porRitmo(id, r).catch(() => {});
    return r;
  };
  const p = vezDoRitmo.then(f);
  vezDoRitmo = p.catch(() => {});
  return p;
}
// "Tocando agora" usa a última dança escolhida quando o fundo volta para Parado ou Flores.
const lembrarDanca = (nova) => { for (const a of [config.d.animacao, nova]) if (eDanca(a) || a === 'meu') config.d.ultimaDanca = a; };
const GIFS = ['.gif', '.webp', '.png', '.apng'];
let gifNovo = null;

// Os nomes dentro dos arquivos, em segundo plano. A música que está carregada no tocador espera a vez dela.
let gravando = null;
function gravarArquivos(denovo = false) {
  const b = bib;
  if (!b || !disponivel) return Promise.resolve();
  b.varios = textos().albuns.varios;
  const p = (gravando ?? Promise.resolve()).then(() => b.gravarPendentes({ audio, denovo, tocando: () => (tocandoAgora?.carregada ? tocandoAgora.id : null), vale: () => !saindo && bib === b && disponivel && !b.fechada })).catch((e) => { if (e.codigo !== 'disco-fora') console.error('etiquetas', e.codigo ?? e); }).finally(() => { if (gravando === p) gravando = null; });
  return gravando = p;
}

function registrarPedidos() {
  atenderPedido('ritmo', async (id, jeito) => {
    const m = exigirBib().dados.musicas[textoCurto(id)];
    if (!m) throw erro('nao-existe');
    if (jeito === 'medir' || !m.ritmo) return medir(id);
    if (jeito !== 'devagar' && jeito !== 'rapido') throw erro('pedido-invalido');
    const r = corrigir(m.ritmo, jeito);
    await bib.porRitmo(id, r);
    return r;
  });
  atenderPedido('gif:escolher', async () => {
    const r = await escolherNoDisco({ title: textos().fundo.meu, properties: ['openFile'], filters: [{ name: 'GIF, WebP, PNG', extensions: GIFS.map((x) => x.slice(1)) }] });
    if (r.canceled) return null;
    const ext = path.extname(r.filePaths[0]).toLowerCase();
    if (!GIFS.includes(ext)) throw erro('gif');
    if ((await fsp.stat(r.filePaths[0])).size > 60e6) throw erro('grande');
    gifNovo = { arquivo: `gif-meu.${Date.now()}${ext}`, v: Date.now(), tirar: false };
    await fsp.copyFile(r.filePaths[0], path.join(DADOS, gifNovo.arquivo));
    return { v: gifNovo.v };
  });
  const largarGif = async () => { const g = gifNovo; gifNovo = null; if (g) await fsp.rm(path.join(DADOS, g.arquivo), { force: true }); };
  atenderPedido('gif:desistir', largarGif);
  atenderPedido('gif:usar', async (tirar) => {
    if (!gifNovo) throw erro('pedido-invalido');
    const velho = config.d.gif?.arquivo;
    lembrarDanca('meu');
    config.mudar({ gif: { ...gifNovo, tirar: tirar === true }, animacao: 'meu' });
    if (velho && velho !== gifNovo.arquivo) await fsp.rm(path.join(DADOS, path.basename(velho)), { force: true });
    gifNovo = null;
    mandarAparencia();
    return publico();
  });
  atenderPedido('creditos', async () => {
    return JSON.parse(await fsp.readFile(path.join(INTERFACE, 'textos/creditos.json'), 'utf8'));
  });
  atenderPedido('atualizar:procurar', () => atualizador.procurar());
  atenderPedido('atualizar:tudo', () => atualizador.tudo());
  // A tela pergunta quando está pronta. Conta uma vez só.
  atenderPedido('atualizar:novidade', async () => { const x = novidade; novidade = null; return x; });
  atenderPedido('atualizar:estado', async () => atualizador.agora());
  atenderPedido('atualizar:depois', async () => atualizador.depois());
  atenderPedido('atualizar:pagina', async () => abrirNoNavegador(PAGINA));
  atenderPedido('atualizar:reabrir', async () => {
    if (atualizador.estado !== 'pronta') throw erro('pedido-invalido');
    if (ocupado()) throw erro('atualizar-ocupado');
    vigiarReabertura({ l: lugares(), dados: DADOS, versao: atualizador.achada.versao });
    setTimeout(sair, 200);
  });
  // Endereço fixo: a tela não escolhe o que abrir.
  atenderPedido('abrir-criador', async () => abrirNoNavegador('https://github.com/Mendes-Cejota'));
  atenderPedido('desinstalar:lista', async () => {
    if (!INSTALADO || !lerRegistro()) throw erro('nao-instalado');
    await bib?._vez;
    return { casa: lugares().casa, musicas: await levantar(config.d.bibliotecas, (r) => discos.localizar(r)) };
  });
  atenderPedido('desinstalar:fazer', async (x) => {
    if (!INSTALADO) throw erro('nao-instalado');
    await descartar();
    playlists.parar();
    fotosArtistas.parar();
    await fila.encerrar();
    await bib?._vez;
    // Daqui em diante, nada mais escreve na biblioteca.
    if (bib) bib.fechada = true;
    let r;
    try { r = await desinstalar({ guardar: true }); } catch (e) { if (bib) bib.fechada = false; throw e; }
    tradutor.cancelar();
    tradutor.parar();
    procura.encerrar();
    escuta.cancelarModelo();
    escuta.parar();
    const musicas = x?.musicas === true ? await apagarMusicas(config.d.bibliotecas, (g) => discos.localizar(g), { definitivo: x.definitivo === true }) : null;
    const extras = x?.musicas !== true && x?.extras === true ? await apagarExtras(config.d.bibliotecas, (g) => discos.localizar(g)) : null;
    bib = registro = null;
    apagarNoFim = true;
    bandeja?.encerrar();
    janelas.minimizar = sair;
    const l = lugares(), saiu = (p) => (r.removidos.includes(p) ? p : null);
    return { app: saiu(l.appimage), comando: saiu(l.comando), icones: r.icones, linha: r.linha, falhas: r.falhas, ajustes: l.ajustes, musicas, extras };
  });
  atenderPedido('abrir-instalador', async () => {
    if (modo() !== 'solto') throw erro('nao-instalado');
    if (baixando?.sinal || fila.ocupada()) throw erro('baixando');
    // Os dois não ficam abertos juntos: seriam duas bolinhas e dois donos da mesma biblioteca.
    await abrirSolto(process.env.APPIMAGE, ['--instalador']);
    setTimeout(sair, 400);
  });
  atenderPedido('inicio', async () => ({ config: publico(), biblioteca: estadoBib(), sessao: registro ? config.d.sessoes[registro.id] ?? null : null, distro: { nome: infoDistro.nome }, fone: infoFone, tocando: tocandoAgora, estagio: janelas.estagio, mixer: mixer.d, hyprland: temHyprland, barraDoSistema: await verBarra(), versao: app.getVersion(), personagens: personagens(), instalado: INSTALADO, perguntar: oQuePerguntar(), importar: Boolean(config.d.importarDepois && registro?.id === config.d.importarDepois), ensaio: Boolean(process.env.MEDUSA_ENSAIO) && !app.isPackaged }));
  atenderPedido('config', async (m) => {
    for (const [k, v] of Object.entries(m)) { if (!MUDAVEIS[k]?.(v)) throw erro('pedido-invalido'); if (k === 'animacao') lembrarDanca(v); config.d[k] = k === 'bolinha' ? { ...config.d.bolinha, lado: v.lado, lembrar: v.lembrar } : v; }
    config.guardar();
    mandarAparencia();
    if (m.botoes) await janelas.trocarBotoes();
    if ('ouvinte' in m) janelas.refazer();
    if (m.bolinha || 'semBolinha' in m) avisarBandeja();
    if ('semBolinha' in m) janelas.mudouBolinha();
    if ('bandeja' in m) bandeja?.mostrar(m.bandeja);
    if (m.idioma) bandeja?.menu();
    if ('seBloquear' in m) fila.mudouSeBloquear();
    if ('atualizarSozinho' in m) await atualizador.mudouSozinho();
    return publico();
  });
  ipcMain.on('sessao', (e, s) => {
    if (!daCasa(e) || !registro || typeof s !== 'object') return;
    config.d.sessoes[registro.id] = s;
    config.guardar();
  });
  atenderPedido('janela', async (o, v) => {
    if (apagarNoFim) return sair();
    if (o === 'minimizar') janelas.minimizar();
    else if (o === 'bolinha' && LADOS.includes(v?.lado)) janelas.paraBolinha(v.lado, Boolean(v.lembrar));
    else if (o === 'desistir') janelas.perguntando = false;
    else if (o === 'aba') janelas.abrirAba();
    else if (o === 'esconder') janelas.esconderAba();
    else if (o === 'app' || o === 'mixer') janelas.abrirApp(o === 'mixer' ? 'mixer' : null);
    else if (o === 'tocando') janelas.abrirApp('tocando');
    else if (o === 'maximizar') janelas.maximizar();
  });
  ipcMain.on('mixer', (e, d) => { if (daCasa(e)) mixer.por(d); });
  atenderPedido('saida-de-som', async () => saidaDeSom());
  ipcMain.on('arrastar', (e, d) => { if (daCasa(e) && ['pega', 'inicio', 'meio', 'fim', 'cancela', 'solta'].includes(d?.fase) && Number.isFinite(d.x) && Number.isFinite(d.y)) janelas.arrastar(d); });
  ipcMain.on('mover-app', (e, d) => { if (daCasa(e) && ['inicio', 'meio', 'fim', 'cancela'].includes(d?.fase) && Number.isFinite(d.x) && Number.isFinite(d.y)) janelas.moverApp(d); });
  ipcMain.on('devolver-foco', (e, dentro) => { if (daCasa(e)) janelas.devolverFoco(dentro === true); });
  ipcMain.on('segurar-clique', (e) => { if (daCasa(e)) janelas.segurarClique(); });
  atenderPedido('sair', async (certeza) => (certeza === true ? sair() : pedirSair()));
  ipcMain.on('tocando', (e, t) => { if (daCasa(e)) { const mudou = tocandoAgora?.id !== t?.id; tocandoAgora = t; if (mudou && Object.keys(bib?.dados.gravar ?? {}).length) gravarArquivos(); bandeja?.estado({ tocando: Boolean(t?.tocando) }); if (!janelas.seta.isDestroyed()) janelas.seta.webContents.send('tocando', t); } });
  ipcMain.on('comando', (e, c, v) => { if (daCasa(e) && (['alternar', 'proxima', 'anterior', 'mudo'].includes(c) || (['volume', 'posicao'].includes(c) && Number.isFinite(v)))) mandar('comando', c, v); });
  ipcMain.on('menu-bolinha', (e) => { if (daCasa(e)) janelas.menuBolinha(); });

  atenderPedido('monitores', async () => janelas.listarMonitores());
  atenderPedido('monitores:usar', async (id) => { if (!janelas.usarMonitor(textoCurto(id, 60))) throw erro('pedido-invalido'); return janelas.listarMonitores(); });
  atenderPedido('lugares:estado', estadoLugares);
  atenderPedido('lugares:pasta', async () => {
    const r = await escolherNoDisco({ title: textos().lugares.pasta, defaultPath: app.getPath('home'), properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : olhar(r.filePaths[0], discos);
  });
  atenderPedido('lugares:salvar', async (v) => {
    if (typeof v?.pasta === 'string') {
      if (!path.isAbsolute(v.pasta)) throw erro('pedido-invalido');
      await fsp.mkdir(v.pasta, { recursive: true });
      await usarPasta(path.normalize(v.pasta));
    }
    if (LADOS.includes(v?.lado)) config.mudar({ bolinha: { ...config.d.bolinha, lado: v.lado, lembrar: true } });
    if (!janelas.usarMonitor(textoCurto(v?.monitor ?? 'principal', 60))) janelas.usarMonitor('principal');
    avisarBandeja();
    return publico();
  });

  atenderPedido('bib:escolher', async () => {
    const r = await escolherNoDisco({ title: textos().discos.escolherOutra, defaultPath: bib && !registro.demo ? bib.raiz : app.getPath('home'), properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled) return null;
    await usarPasta(r.filePaths[0]);
    return bib.raiz;
  });
  atenderPedido('bib:usar-disco', async (uuid) => {
    const d = (await listarDiscos()).find((x) => x.uuid === uuid && x.ponto);
    if (!d) throw erro('disco-fora');
    // Só a última pasta pode ser criada, e só com o disco montado.
    await fsp.mkdir(d.pasta).catch((e) => { if (e.code === 'EACCES' || e.code === 'EROFS') throw erro('sem-permissao'); if (e.code !== 'EEXIST') throw e; });
    await usarPasta(d.pasta);
    return bib.raiz;
  });
  atenderPedido('bib:exemplo', async () => {
    const pasta = path.join(DADOS, 'demo');
    await fsp.mkdir(pasta, { recursive: true });
    await usarPasta(pasta, { demo: true });
    if (!Object.keys(bib.dados.musicas).length) {
      const fila = await criarDemo({ biblioteca: bib, audio, capas: path.join(INTERFACE, 'arte/capas-exemplo').replace('app.asar', 'app.asar.unpacked'), temporaria: path.join(DADOS, 'tmp'), aoProgresso: (p) => mandar('progresso', { tipo: 'exemplo', ...p }) });
      config.d.sessoes[registro.id] = { fila, indice: 0, pos: 0 };
      config.guardar();
    }
    return config.d.sessoes[registro.id] ?? null;
  });
  atenderPedido('bib:usar', async (id) => {
    const reg = config.d.bibliotecas.find((b) => b.id === id);
    if (!reg) throw erro('nao-existe');
    await ativar(reg);
    return config.d.sessoes[reg.id] ?? null;
  });
  atenderPedido('bib:importar', async () => { const r = await exigirBib().importar((p) => mandar('progresso', { tipo: 'importar', ...p })); if (config.d.importarDepois) config.mudar({ importarDepois: null }); return r; });
  atenderPedido('bib:criar', async (t, n) => (await exigirBib().criar(TIPO(t), textoCurto(n, 200))).id);
  atenderPedido('bib:juntar', async (t, e, ids) => { await exigirBib().juntar(TIPO(t), textoCurto(e), ids.map((i) => textoCurto(i))); });
  atenderPedido('bib:numerar', async (e) => exigirBib().numerarDiscos(textoCurto(e)));
  atenderPedido('bib:tirar', async (t, e, id) => exigirBib().tirar(TIPO(t), textoCurto(e), textoCurto(id)));
  atenderPedido('bib:renomear', async (id, n) => exigirBib().renomearPlaylist(textoCurto(id), textoCurto(n, 200)));
  atenderPedido('bib:apagar', async (id) => exigirBib().apagarPlaylist(textoCurto(id)));
  atenderPedido('bib:favoritar', async (id, sim) => exigirBib().favoritar(textoCurto(id), Boolean(sim)));
  atenderPedido('bib:tocou', async (id) => exigirBib().tocou(textoCurto(id)));
  atenderPedido('bib:remover', async (id) => exigirBib().remover(textoCurto(id)));
  atenderPedido('bib:organizar', async (ids, r) => {
    const genero = textoCurto(r.genero).trim();
    if (!genero || !Array.isArray(ids)) throw erro('nome-vazio');
    return exigirBib().organizar(ids.map((i) => textoCurto(i)), { genero, album: textoCurto(r.album ?? '').trim(), albumId: typeof r.albumId === 'string' ? textoCurto(r.albumId, 40) : undefined, playlists: (r.playlists ?? []).map((p) => textoCurto(p)) });
  });
  atenderPedido('bib:desfazer', async (v) => { await exigirBib().desfazer(textoCurto(v, 40)); gravarArquivos(); });
  const listaDe = (l, n, f) => { if (!Array.isArray(l) || l.length > n) throw erro('pedido-invalido'); return l.map(f); };
  atenderPedido('bib:modificar', async (ids, r) => {
    const x = {}, tem = (k) => r?.[k] !== undefined, alvo = (a) => (typeof a?.id === 'string' ? { id: textoCurto(a.id, 40) } : { nome: textoCurto(a?.nome, 200) });
    if (tem('titulo')) x.titulo = textoCurto(r.titulo, 300);
    if (tem('artistas')) x.artistas = listaDe(r.artistas, 10, (n) => textoCurto(n, 200));
    if (r.acrescentar === true) x.acrescentar = true;
    if (tem('tirar')) x.tirar = listaDe(r.tirar, 10, (n) => textoCurto(n, 200));
    if (tem('genero')) x.genero = textoCurto(r.genero, 80);
    if (tem('album')) x.album = r.album === null ? null : alvo(r.album);
    if (tem('playlists')) x.playlists = { por: listaDe(r.playlists?.por ?? [], 500, alvo), tirar: listaDe(r.playlists?.tirar ?? [], 500, (i) => textoCurto(i, 40)) };
    for (const k of ['faixa', 'ano']) if (tem(k)) x[k] = textoCurto(String(r[k]), 8);
    if (tem('capa')) {
      const c = r.capa;
      if (c !== 'album' && c !== 'original' && (!(c instanceof Uint8Array) || c.length > 3e6 || c[0] !== 0xff || c[1] !== 0xd8)) throw erro('foto-invalida');
      x.capa = typeof c === 'string' ? c : Buffer.from(c);
    }
    const f = await exigirBib().modificar(listaDe(ids, 50000, (i) => textoCurto(i, 40)), x);
    gravarArquivos();
    return f;
  });
  atenderPedido('bib:igual', async (id, r) => { const b = exigirBib(), m = b.dados.musicas[textoCurto(id, 40)]; if (!m) throw erro('nao-existe'); return b.acharIgual({ menos: m.id, titulo: textoCurto(r?.titulo, 300), artista: textoCurto(r?.artista, 2000), artistas: listaDe(r?.artistas ?? [], 10, (n) => textoCurto(n, 200)), duracao: m.duracao })?.id ?? null; });
  atenderPedido('bib:pasta-vazia', async (p) => exigirBib().tirarPastaVazia(textoCurto(p, 200)));
  atenderPedido('bib:juntar-playlists', async (r) => { const f = await exigirBib().juntarPlaylists({ ids: listaDe(r?.ids, 2000, (i) => textoCurto(i, 40)), nome: textoCurto(r.nome, 200), capaDe: typeof r.capaDe === 'string' ? textoCurto(r.capaDe, 40) : null }); fila.trocarPlaylist(f.sairam, f.id); return f; });
  atenderPedido('artistas:renomear', async (k, n) => exigirBib().renomearArtista(textoCurto(k), textoCurto(n, 200)));
  const papeisDe = (o) => Object.fromEntries(Object.entries(o ?? {}).slice(0, 2000).map(([k, v]) => { if (!['mesmo', 'producao', 'convidado'].includes(v)) throw erro('pedido-invalido'); return [textoCurto(k), v]; }));
  const varios = (l) => { if (!Array.isArray(l) || !l.length || l.length > 50000) throw erro('pedido-invalido'); return l.map((x) => textoCurto(x, 40)); };
  atenderPedido('artistas:sincronizar', async (r) => {
    const j = r?.juntarAlbuns, x = await exigirBib().sincronizar({ ids: varios(r?.ids), nome: textoCurto(r.nome, 200), papeis: papeisDe(r.papeis), ...(j ? { juntarAlbuns: { ids: varios(j.ids), nome: textoCurto(j.nome, 200), capaDe: typeof j.capaDe === 'string' ? textoCurto(j.capaDe, 40) : null } } : {}) });
    gravarArquivos();
    return x;
  });
  atenderPedido('artistas:desfazer', async () => { const x = await exigirBib().desfazerSincronia(); gravarArquivos(); return x; });
  atenderPedido('artistas:nao-sao', async (a, b) => exigirBib().naoSaoOMesmo(textoCurto(a), textoCurto(b)));
  atenderPedido('artistas:regra', async (id) => exigirBib().apagarRegra(textoCurto(id)));
  atenderPedido('artistas:escolher', async (id, n) => { await exigirBib().escolherArtista(textoCurto(id, 40), textoCurto(n, 200)); gravarArquivos(); });
  atenderPedido('artistas:gravar', async () => { await exigirBib().exigirDisco(); await gravarArquivos(true); return falhasDeGravar(exigirBib().dados); });
  atenderPedido('artistas:repetida', async (fica, sai) => { const x = await exigirBib().resolverRepetida(textoCurto(fica, 40), textoCurto(sai, 40)); gravarArquivos(); return x; });
  // A tela já entrega a foto cortada e leve. Nulo volta para a capa genérica.
  atenderPedido('artistas:foto', async (k, jpg) => {
    if (jpg === null) return exigirBib().porFoto(textoCurto(k), null);
    if (!(jpg instanceof Uint8Array) || jpg.length > 3e6 || jpg[0] !== 0xff || jpg[1] !== 0xd8) throw erro('foto-invalida');
    return exigirBib().porFoto(textoCurto(k), Buffer.from(jpg), { minha: true });
  });
  // Só lê a imagem escolhida. O original nunca é mexido.
  atenderPedido('artistas:imagem', async () => {
    const r = await escolherNoDisco({ title: textos().artistas.trocarFoto, properties: ['openFile'], filters: [{ name: 'JPG, PNG, WebP', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] });
    if (r.canceled) return null;
    if ((await fsp.stat(r.filePaths[0])).size > 40e6) throw erro('foto-grande');
    return new Uint8Array(await fsp.readFile(r.filePaths[0]));
  });
  // Baixa só a imagem do link colado, e só quando a pessoa pede. Uma de cada vez.
  let pegando = null;
  atenderPedido('artistas:imagem-link', async (link) => {
    if (typeof link !== 'string' || link.length > 56e6) throw erro('foto-link');
    pegando?.abort();
    const c = pegando = new AbortController();
    try { return new Uint8Array(await imagemDoLink(link, { agente: musicbrainz.agente, sinal: c.signal })); } finally { if (pegando === c) pegando = null; }
  });
  atenderPedido('artistas:imagem-parar', async () => { pegando?.abort(); });
  atenderPedido('fotos:ver', async () => fotosArtistas.ver());
  atenderPedido('fotos:procurar', async (l, trocar) => {
    if (!Array.isArray(l) || l.length > 20000) throw erro('pedido-invalido');
    // O canal que veio junto com o link poupa uma pergunta ao site.
    const canais = new Map([...fila.meus().flatMap((x) => x.itens), ...(baixando ? [baixando.info] : [])].filter((x) => x.canal).map((x) => [x.videoId, x.canal]));
    fotosArtistas.procurar(l.map((a) => ({ nome: textoCurto(a?.nome), musicas: (Array.isArray(a.musicas) ? a.musicas : []).slice(0, 6).map((m) => ({ titulo: textoCurto(m?.titulo ?? ''), album: textoCurto(m?.album ?? ''), ...(typeof m?.videoId === 'string' ? { videoId: textoCurto(m.videoId, 200), canal: canais.get(m.videoId) } : {}) })) })), { trocar: trocar === true });
  });
  atenderPedido('fotos:usar', async (k, n) => fotosArtistas.usar(textoCurto(k), n));
  atenderPedido('fotos:pular', async (k) => fotosArtistas.pular(textoCurto(k)));
  atenderPedido('fotos:cancelar', async () => fotosArtistas.cancelar());
  atenderPedido('fotos:fechar', async () => fotosArtistas.fechar());
  atenderPedido('fotos:depois', async () => fotosArtistas.depois());
  atenderPedido('fotos:retomar', async () => retomarFotos());
  atenderPedido('bib:mostrar', async (id) => {
    const m = exigirBib().dados.musicas[id];
    janelas.mostrarNaPasta(m ? bib.abs(m.caminho) : bib.raiz);
  });

  atenderPedido('discos:listar', listarDiscos);
  atenderPedido('discos:montar', async (uuid) => { await discos.montar(textoCurto(uuid)).catch(() => { throw erro('montar-falhou'); }); await discos.verificar(); });

  let olhando = null;
  atenderPedido('baixar:info', async (link) => {
    olhando?.abort();
    exigirBib();
    await descartar();
    const c = olhando = new AbortController(), pasta = await youtube.pastaNova(), site = path.join(pasta, 'site.json');
    let info, capa;
    try {
      info = await youtube.info(textoCurto(link, 2000), { sinal: c.signal, guardar: site });
      if (c.signal.aborted) throw erro('cancelado');
      capa = await youtube.capa(info, pasta);
      if (c.signal.aborted) throw erro('cancelado');
    } catch (e) {
      // Cancelou ou falhou: nada fica para trás.
      await fsp.rm(pasta, { recursive: true, force: true }).catch(() => {});
      // O YouTube está limitando: o link fica guardado e baixa sozinho quando liberar.
      const l = lerLink(link);
      if (LIMITOU.has(e.codigo) && l.site === 'youtube' && !c.signal.aborted) return { naFila: await fila.juntarUma({ url: l.url, videoId: l.id }) };
      throw e;
    }
    // Quem canta, com o que já há na biblioteca. Na dúvida, a tela pede para conferir.
    const quem = bib.quemCanta(info), indiceBib = bib.indice();
    info.tituloDoSite = info.titulo;
    Object.assign(info, { titulo: quem.titulo, artista: quem.artista, ...(info.sugestao && (!quem.confira || chaveArtista(quem.artista) === chaveArtista(info.sugestao.artista)) && quem.titulo === info.sugestao.titulo ? { sugestao: null } : {}) });
    // No SoundCloud os endereços vencem rápido: ele continua perguntando de novo na hora de baixar.
    baixando = { info, pasta, capa, quem, site: info.site === 'youtube' ? site : null };
    const dados = capa ? `data:image/jpeg;base64,${(nativeImage.createFromPath(capa).resize({ width: 600 })).toJPEG(88).toString('base64')}` : null;
    return { ...info, capas: undefined, pistas: undefined, previa: dados, confira: quem.confira === true, producao: quem.producao ?? [], cantores: cantoresDe({ titulo: info.tituloDoSite ?? quem.titulo, artista: quem.artista, artistas: quem.artistas, producao: quem.producao, confira: quem.confira === true, lados: Boolean(info.pistas?.lados) }, (n) => indiceBib.por.has(bib.chaveDoArtista(n))), repetida: bib.procurarRepetida({ ...info, artistas: quem.artistas })?.id ?? null };
  });
  atenderPedido('baixar:comecar', async (meta) => {
    const b = exigirBib();
    if (!baixando || baixando.sinal) throw erro('pedido-invalido');
    const m = { titulo: textoCurto(meta.titulo).trim(), artista: textoCurto(meta.artista).trim(), album: textoCurto(meta.album ?? '').trim(), genero: textoCurto(meta.genero ?? '').trim(), geral: meta.geral === true };
    if (m.geral) m.album = m.genero = '';
    if (!m.titulo) throw erro('nome-vazio');
    // Trocou o nome ou escolheu na pergunta: vale o que a pessoa disse. Senão, vale o que o app achou, com a dúvida anotada.
    const q = baixando.quem, marcados = !m.geral && Array.isArray(meta.artistas) && meta.artistas.length ? listaDe(meta.artistas, 10, (n) => textoCurto(n, 200)) : null, dela = meta.artistaMeu === true || m.artista !== q.artista;
    Object.assign(m, b.artistasCertos(marcados ? { artistas: marcados, titulo: m.titulo, producao: q.producao, marcados: true } : dela ? { artista: m.artista, titulo: m.titulo, producao: q.producao, meu: Boolean(m.artista) } : { artista: q.artista, artistas: q.artistas, producao: q.producao, titulo: m.titulo }), !dela && !marcados && q.confira ? { confira: true } : {});
    if (typeof meta.albumId === 'string' && b.dados.albuns[meta.albumId]) m.albumId = meta.albumId;
    const playlists = m.geral ? [] : (meta.playlists ?? []).map((p) => textoCurto(p));
    await b.exigirDisco();
    const deNovo = meta.deNovo === true, rep = deNovo ? null : b.procurarRepetida({ ...m, videoId: baixando.info.videoId, duracao: baixando.info.duracao });
    if (rep) throw Object.assign(erro('repetida'), { id: rep.id });
    const c = new AbortController();
    baixando.sinal = c;
    try {
      const formato = config.d.formato;
      const r = await youtube.baixar({ info: baixando.info, meta: { ...m, artistaAlbum: m.artistas[0] ?? m.artista, ano: baixando.info.ano }, formato, capa: baixando.capa, pasta: baixando.pasta, respostaDoSite: baixando.site, sinal: c.signal, aoProgresso: (p) => mandar('progresso', { tipo: 'baixar', ...p }) });
      const nova = await b.adicionarArquivo(r.arquivo, { ...m, ano: baixando.info.ano, duracao: r.duracao, videoId: baixando.info.videoId, playlists, deNovo, capa: Boolean(baixando.capa) });
      if (baixando.info.site === 'youtube') controle.baixou();
      await descartar();
      return nova;
    } catch (e) {
      const d = baixando;
      if (d && LIMITOU.has(e.codigo) && d.info.site === 'youtube' && !c.signal.aborted) {
        const { videoId, duracao, capas, url } = d.info, r = reservaDe(meta.reserva);
        const naFila = await fila.juntarUma({ url: url ?? `https://www.youtube.com/watch?v=${videoId}`, videoId, titulo: m.titulo, artista: m.artista, duracao, capa: capas?.at(-1) ?? '', pedido: { meta: m, playlists, deNovo, ...r, capa: d.capa ? await fsp.readFile(d.capa).catch(() => null) : null } });
        await descartar();
        return { naFila };
      }
      if (baixando) baixando.sinal = null;
      throw e;
    } finally { controle.talvezLivre(); }
  });
  // O que a tela faria depois de a música chegar. Se ela for para a fila, vai junto.
  const reservaDe = (r) => {
    const n = r?.letra, linhas = n ? (n.instrumental === true ? [] : linhasDe(n.linhas)) : null, jpg = r?.foto;
    if (jpg && (!(jpg instanceof Uint8Array) || jpg.length > 3e6 || jpg[0] !== 0xff || jpg[1] !== 0xd8)) throw erro('foto-invalida');
    return { letra: n ? { linhas, tempos: temposDe(n.tempos, linhas.length), instrumental: n.instrumental === true, duracao: Number(n.duracao) || 0, origem: n.origem, fonte: n.fonte, idioma: n.idioma ? lingua(n.idioma) : null } : null, procurarLetra: !n && r?.procurarLetra === true, foto: jpg ?? null, procurarFoto: r?.procurarFoto === true };
  };
  /* playlists */
  const daFila = (id) => { const l = fila.achar(textoCurto(id, 40)); if (l.bib !== registro?.id) throw erro('pedido-invalido'); return l.id; };
  atenderPedido('lista:entrada', async (link) => { exigirBib(); return playlists.entrada(textoCurto(link, 2000)); });
  atenderPedido('lista:ler', async (link) => { exigirBib(); return playlists.ler(textoCurto(link, 2000)); });
  atenderPedido('lista:opcoes', async (id, i) => playlists.opcoes(id, i));
  atenderPedido('lista:trocar', async (id, i, v) => playlists.trocar(id, i, typeof v?.link === 'string' ? { link: textoCurto(v.link, 2000) } : { videoId: textoCurto(v?.videoId, 200) }));
  atenderPedido('lista:pausar', async (id, sim) => playlists.pausarBusca(id, sim === true));
  atenderPedido('lista:trecho', async (videoId) => {
    if (!/^[\w-]{11}$/.test(videoId ?? '') || !playlists.atual?.nomes) throw erro('pedido-invalido');
    if (trechos.prontos.has(videoId)) return videoId;
    trechos.sinal?.abort();
    const c = trechos.sinal = new AbortController(), pasta = trechos.pasta ??= await youtube.pastaNova(), f = await youtube.trecho(videoId, { pasta, sinal: c.signal });
    if (trechos.pasta !== pasta) throw erro('cancelado');
    trechos.prontos.set(videoId, f);
    return videoId;
  });
  atenderPedido('lista:cancelar', async () => playlists.cancelar());
  atenderPedido('lista:comecar', async (id, r) => { exigirBib(); return playlists.comecar(id, r); });
  atenderPedido('fila:ver', async () => fila.ver());
  atenderPedido('fila:genero', async (id, quais, genero) => { if (!Array.isArray(quais)) throw erro('pedido-invalido'); return fila.trocarGenero(daFila(id), quais, textoCurto(genero, 200).trim()); });
  atenderPedido('fila:tentar', async () => { controle.tentarAgora(); });
  atenderPedido('fila:pausar', async () => fila.pausar());
  atenderPedido('fila:continuar', async () => fila.continuar());
  atenderPedido('fila:cancelar', async (id, apagar) => fila.cancelar(daFila(id), { apagar: apagar === true }));
  atenderPedido('fila:denovo', async (id) => fila.denovo(daFila(id)));
  atenderPedido('fila:nuvem', async (id, quem) => { const q = quem ? { titulo: textoCurto(quem.titulo, 200).trim(), artista: textoCurto(quem.artista, 200).trim() } : null; if (q && !(q.titulo && q.artista)) throw erro('nome-vazio'); return fila.procurarNuvem(daFila(id), q); });
  atenderPedido('fila:opcoes', async (id, i) => { const r = fila.opcoesDaNuvem(daFila(id), i); miniaturas.lembrar(r.opcoes); return r; });
  atenderPedido('fila:usar', async (id, i, videoId) => fila.usarDaNuvem(daFila(id), i, textoCurto(videoId, 600)));
  atenderPedido('fila:trecho', async (id, i, videoId) => {
    const o = fila.opcoesDaNuvem(daFila(id), i).opcoes.find((x) => x.videoId === videoId);
    if (!o) throw erro('pedido-invalido');
    const k = `nuvem-${o.id}`;
    if (trechos.prontos.has(k)) return k;
    trechos.sinal?.abort();
    const c = trechos.sinal = new AbortController(), pasta = trechos.pasta ??= await youtube.pastaNova(), f = await youtube.trechoDaNuvem(o.url, k, { pasta, sinal: c.signal });
    if (trechos.pasta !== pasta) throw erro('cancelado');
    trechos.prontos.set(k, f);
    return k;
  });
  // Fechou as opções: os trechos saem. Com uma lista de nomes aberta, eles saem junto com ela.
  atenderPedido('fila:calar', async () => { if (!playlists.atual) await soltarTrechos(); });
  atenderPedido('fila:dispensar', async (id) => fila.dispensar(daFila(id)));
  atenderPedido('baixar:cancelar', async () => { olhando?.abort(); baixando?.sinal?.abort(); });
  atenderPedido('baixar:descartar', descartar);
  atenderPedido('baixar:registro', async (abrir) => { const f = youtube.registro.arquivo, tem = fs.existsSync(f); if (tem && abrir === true) janelas.mostrarNaPasta(f); return tem; });
  atenderPedido('baixar:modulo', async () => { const { versao, origem } = await youtube.modulo(); return { versao, origem }; });
  atenderPedido('baixar:atualizar', async () => { const r = await youtube.atualizar((p) => mandar('progresso', { tipo: 'modulo', parte: p })); return { versao: r.versao, origem: r.origem, jaEra: Boolean(r.jaEra) }; });

  /* letras: textos puros, conferidos aqui antes de gravar */
  const linhasDe = (l, n) => { if (!Array.isArray(l) || !l.length || l.length > LIMITE.linhas || (n && l.length !== n) || l.some((x) => typeof x !== 'string' || x.length > LIMITE.linha)) throw erro('pedido-invalido'); return l; };
  const temposDe = (t, n) => { if (t === null || t === undefined) return null; if (!Array.isArray(t) || t.length !== n || t.some((x) => x !== null && !Number.isFinite(x))) throw erro('pedido-invalido'); return t; };
  const lingua = (x) => { if (!IDIOMAS_LETRA.includes(x)) throw erro('pedido-invalido'); return x; };
  const letras = () => { const b = exigirBib(); if (!disponivel) throw erro('disco-fora'); return b.letras; };
  atenderPedido('letra:ler', async (id) => letras().ler(textoCurto(id)));
  atenderPedido('letra:procurar', async (q, op) => {
    if (!config.d.letraBusca) throw erro('letra-desligada');
    return lrclib.procurar({ titulo: textoCurto(q.titulo), artista: textoCurto(q.artista ?? ''), album: textoCurto(q.album ?? ''), duracao: Number(q.duracao) || 0 }, { sempreEscolher: op?.sempreEscolher === true });
  });
  atenderPedido('letra:abrir', async (id) => procura.abrir(textoCurto(id)));
  atenderPedido('letra:achar', async (id, jeito, nome) => {
    if (!['aberta', 'nova', 'nome', 'ouvir'].includes(jeito)) throw erro('pedido-invalido');
    letras();
    await procura.dados();
    if (jeito === 'nome' && !config.d.letraBusca) throw erro('letra-desligada');
    procura.comecar(textoCurto(id), { jeito, nome: jeito === 'nome' ? { titulo: textoCurto(nome?.titulo ?? ''), artista: textoCurto(nome?.artista ?? '') } : null }).catch(() => {});
    return procura.abrir(id);
  });
  atenderPedido('letra:parar', async (id) => procura.parar(textoCurto(id)));
  atenderPedido('letra:todas', async (o, v) => {
    letras();
    return o === 'comecar' ? procura.todas({ ouvir: v?.ouvir === true, denovo: v?.denovo === true }) : o === 'pausar' ? procura.pausar() : o === 'continuar' ? procura.continuar() : o === 'faltam' ? procura.quantasFaltam() : procura.resumo();
  });
  // Abre o navegador da pessoa. O app não lê a página.
  atenderPedido('letra:google', async (id) => {
    const m = exigirBib().dados.musicas[textoCurto(id)];
    if (!m) throw erro('nao-existe');
    const u = new URL('https://www.google.com/search');
    u.searchParams.set('q', [m.artista, m.titulo, textos().letra.palavraGoogle].filter(Boolean).join(' '));
    abrirNoNavegador(u.href);
  });
  // A área de transferência só é lida aqui, depois do clique em "Colar letra copiada".
  atenderPedido('letra:copiada', async () => clipboard.readText().slice(0, LIMITE.texto));
  atenderPedido('escuta:estado', async () => escuta.estado());
  atenderPedido('escuta:baixar', async () => { let n = -1; await escuta.baixar((parte) => { const x = Math.floor(parte * 1000); if (x !== n) { n = x; mandar('progresso', { tipo: 'escuta', parte }); } }); config.mudar({ ouvirLetra: true }); mandarAparencia(); return escuta.estado(); });
  atenderPedido('escuta:cancelar', async () => escuta.cancelarModelo());
  atenderPedido('escuta:apagar', async () => { await escuta.apagar(); config.mudar({ ouvirLetra: null, modeloEscuta: null }); mandarAparencia(); return escuta.estado(); });
  atenderPedido('letra:salvar', async (id, n, trocar) => {
    const linhas = n.instrumental === true ? [] : linhasDe(n.linhas);
    return letras().salvar(textoCurto(id), { linhas, tempos: temposDe(n.tempos, linhas.length), instrumental: n.instrumental === true, duracao: Number(n.duracao) || 0, origem: n.origem, fonte: n.fonte, idioma: n.idioma ? lingua(n.idioma) : null }, { trocar: trocar === true });
  });
  atenderPedido('letra:corrigir', async (id, n) => {
    const linhas = linhasDe(n.linhas), para = n.para ? lingua(n.para) : null;
    return letras().corrigir(textoCurto(id), { linhas, tempos: temposDe(n.tempos, linhas.length), para, traducao: para && n.traducao ? linhasDe(n.traducao, linhas.length) : null, certa: Number.isInteger(n.certa) ? n.certa : null });
  });
  atenderPedido('letra:idioma', async (id, i) => letras().porIdioma(textoCurto(id), lingua(i)));
  atenderPedido('letra:ajustar', async (id, a) => letras().ajustar(textoCurto(id), a));
  atenderPedido('letra:sincronizar', async (id) => { letras(); return sincronizador.comecar(textoCurto(id)); });
  atenderPedido('letra:sincEstado', async (id) => sincronizador.estado(textoCurto(id)));
  atenderPedido('letra:sincParar', async (id) => sincronizador.parar(textoCurto(id)));
  atenderPedido('letra:sincDesfazer', async (id) => { letras(); return sincronizador.desfazer(textoCurto(id)); });
  atenderPedido('letra:marcar', async (id, n) => {
    letras();
    const linhas = linhasDe(n?.linhas), tempos = temposDe(n.tempos, linhas.length);
    if (!Array.isArray(n.conferir) || !tempos) throw erro('pedido-invalido');
    return sincronizador.marcar(textoCurto(id), linhas, { tempos, conferir: n.conferir });
  });
  atenderPedido('letra:apagar', async (id) => { await letras().apagar(textoCurto(id)); await procura.anotar(id, 'apagada'); });
  atenderPedido('letra:arquivo', async () => {
    const r = await escolherNoDisco({ title: textos().letra.escolherArquivo, properties: ['openFile'], filters: [{ name: 'TXT, LRC', extensions: ['txt', 'lrc'] }] });
    if (r.canceled) return null;
    const arq = r.filePaths[0];
    if (!/\.(txt|lrc)$/i.test(arq)) throw erro('letra-arquivo');
    if ((await fsp.stat(arq)).size > 1e6) throw erro('letra-grande');
    return { nome: path.basename(arq), texto: lerTexto(await fsp.readFile(arq)) };
  });
  atenderPedido('letra:traduzir', async (id, para, trocar) => {
    const ls = letras(), l = await ls.ler(textoCurto(id));
    if (!l?.linhas.length) throw erro('nao-existe');
    if (!l.idioma) throw erro('sem-idioma');
    lingua(para);
    // Antes de gastar processador: se a tradução é da pessoa, ela decide primeiro.
    if (l.traducoes[para] && !l.traducoes[para].automatica && trocar !== true) throw erro('letra-sua');
    const saida = await tradutor.traduzir(l.linhas, l.idioma, para, (parte) => mandar('progresso', { tipo: 'traducao', id, para, parte }));
    return ls.porTraducao(id, para, saida, l.linhas, { trocar: trocar === true });
  });
  atenderPedido('tradutor:estado', async () => tradutor.estado());
  atenderPedido('tradutor:falta', async (de, para) => tradutor.falta(lingua(de), lingua(para)));
  atenderPedido('tradutor:baixar', async (de, para) => { const { pares } = await tradutor.falta(lingua(de), lingua(para)); await tradutor.baixar(pares, (parte) => mandar('progresso', { tipo: 'tradutor', parte })); return tradutor.estado(); });
  atenderPedido('tradutor:cancelar', async () => tradutor.cancelar());
  atenderPedido('tradutor:apagar', async () => { await tradutor.apagar(); return tradutor.estado(); });

  /* "Abrir com" */
  let copiando = null;
  atenderPedido('fora:pegar', async () => deFora.pegar((m) => bib?.procurarRepetida(m)?.id ?? null));
  atenderPedido('fora:importar', async (ids, r) => {
    const b = exigirBib();
    if (!Array.isArray(ids) || !ids.length || copiando) throw erro('pedido-invalido');
    const geral = r.geral === true, resp = { geral, titulo: textoCurto(r.titulo ?? '').trim(), artista: textoCurto(r.artista ?? '').trim(), genero: textoCurto(r.genero ?? '').trim(), album: textoCurto(r.album ?? '').trim(), playlists: (r.playlists ?? []).map((p) => textoCurto(p)), ...(!geral && Array.isArray(r.artistas) && r.artistas.length ? { artistas: listaDe(r.artistas, 10, (n) => textoCurto(n, 200)) } : {}) };
    if (ids.length === 1 && !resp.titulo) throw erro('nome-vazio');
    copiando = new AbortController();
    try { return await deFora.importar(b, ids.map((i) => textoCurto(i)), resp, { sinal: copiando.signal, aoProgresso: (p) => mandar('progresso', { tipo: 'baixar', ...p }) }); } finally { copiando = null; }
  });
  atenderPedido('fora:cancelar', async () => { copiando?.abort(); });

  /* trecho do clipe: o vídeo fica em uma pasta temporária só enquanto a pessoa escolhe */
  const soltarClipe = async () => { const c = clipe; clipe = null; c?.sinal.abort(); await c?.fim?.catch(() => {}); if (c) await fsp.rm(c.pasta, { recursive: true, force: true }); };
  atenderPedido('clipe:baixar', async (id, link) => {
    const b = exigirBib(), m = b.dados.musicas[textoCurto(id)];
    if (!m) throw erro('nao-existe');
    let videoId = m.videoId;
    if (link) { const l = lerLink(textoCurto(link, 2000)); if (l.erro) throw erro(l.erro); if (l.site !== 'youtube') throw erro('clipe-soundcloud'); videoId = l.id; }
    if (!videoId) throw erro('clipe-link');
    if (videoId.startsWith('sc:')) throw erro('clipe-soundcloud');
    await soltarClipe();
    const c = clipe = { id, pasta: await youtube.pastaNova(), sinal: new AbortController(), arquivo: null, duracao: 0 };
    c.fim = (async () => {
      const arquivo = await youtube.clipe(videoId, { pasta: c.pasta, sinal: c.sinal.signal, aoProgresso: (parte) => mandar('progresso', { tipo: 'capaviva', baixando: true, parte }) });
      const s = await audio.sondar(arquivo).catch(() => { throw erro('video-ruim'); });
      c.duracao = Number(s.format?.duration) || 0;
      if (c.duracao < 3) throw erro('video-ruim');
      const t = await tira(audio, arquivo, c.duracao, c.pasta, { sinal: c.sinal.signal });
      c.arquivo = arquivo;
      return { duracao: c.duracao, quadros: t.quadros.map((x) => `data:image/jpeg;base64,${x}`), parado: t.parado };
    })();
    try {
      const r = await c.fim;
      // Música antiga, sem link: guarda o que a pessoa informou, para a próxima vez.
      if (link && !m.videoId) await b.porVideo(id, videoId);
      return r;
    } catch (e) { if (clipe === c) await soltarClipe(); throw e; }
  });
  atenderPedido('clipe:usar', async (id, inicio, duracao) => {
    const c = clipe, b = exigirBib();
    if (!c?.arquivo || c.id !== id || !Number.isFinite(inicio) || !Number.isFinite(duracao)) throw erro('pedido-invalido');
    const dur = Math.max(3, Math.min(MAXIMO, c.duracao, duracao)), ini = Math.max(0, Math.min(c.duracao - dur, inicio));
    try {
      const destino = path.join(c.pasta, 'capa.webm');
      c.fim = prepararCopia(audio, c.arquivo, { inicio: ini, duracao: dur, destino, sinal: c.sinal.signal, aoProgresso: (parte) => mandar('progresso', { tipo: 'capaviva', parte }) });
      await c.fim;
      return mudou(await b.vivas.porVideo(id, destino, 'clipe'));
    } finally { await soltarClipe(); }
  });
  atenderPedido('clipe:soltar', soltarClipe);

  /* capas animadas */
  let video = null;
  const idOuTodas = (id) => (id === null ? null : textoCurto(id));
  const comPasta = async (f) => { const base = path.join(DADOS, 'tmp'); await fsp.mkdir(base, { recursive: true }); const p = await fsp.mkdtemp(path.join(base, 'capa-')); try { return await f(p); } finally { await fsp.rm(p, { recursive: true, force: true }); } };
  const mudou = (d) => { mandarBib(); return d; };
  atenderPedido('capaviva:por', async (id, modo) => mudou(await exigirBib().vivas.por(idOuTodas(id), modo)));
  atenderPedido('capaviva:escolher', async () => {
    const r = await escolherNoDisco({ title: textos().capaviva.escolher, properties: ['openFile'], filters: [{ name: 'GIF, WebP, MP4, WebM', extensions: ACEITA.map((x) => x.slice(1)) }] });
    if (r.canceled) return null;
    const { duracao } = await examinar(audio, r.filePaths[0]);
    video = { arquivo: r.filePaths[0], duracao };
    return { duracao, maximo: MAXIMO };
  });
  atenderPedido('capaviva:quadro', async (t) => {
    if (!video || !Number.isFinite(t)) throw erro('pedido-invalido');
    const v = video;
    return comPasta(async (p) => `data:image/jpeg;base64,${(await quadro(audio, v.arquivo, Math.max(0, Math.min(v.duracao - 0.05, t)), path.join(p, 'q.jpg'))).toString('base64')}`);
  });
  atenderPedido('capaviva:preparar', async (id, inicio, duracao) => {
    if (!video || video.sinal || !Number.isFinite(inicio) || !Number.isFinite(duracao)) throw erro('pedido-invalido');
    const v = video, b = exigirBib(), ini = Math.max(0, Math.min(v.duracao - 0.1, inicio)), dur = Math.max(0.1, Math.min(MAXIMO, v.duracao - ini, duracao));
    v.sinal = new AbortController();
    try {
      return await comPasta(async (p) => {
        const destino = path.join(p, 'capa.webm');
        await prepararCopia(audio, v.arquivo, { inicio: ini, duracao: dur, destino, sinal: v.sinal.signal, aoProgresso: (parte) => mandar('progresso', { tipo: 'capaviva', parte }) });
        return mudou(await b.vivas.porVideo(idOuTodas(id), destino));
      });
    } finally { v.sinal = null; }
  });
  atenderPedido('capaviva:cancelar', async () => { video?.sinal?.abort(); });

  atenderPedido('papel:escolher', async () => {
    const r = await escolherNoDisco({ title: textos().papel.minha, properties: ['openFile'], filters: [{ name: 'Imagens', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'] }] });
    if (r.canceled) return null;
    const ext = path.extname(r.filePaths[0]).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'].includes(ext)) throw erro('formato');
    const destino = `papel-de-parede${ext}`;
    await fsp.copyFile(r.filePaths[0], path.join(DADOS, destino));
    config.mudar({ imagem: destino, fundo: 'Minha', papelV: Date.now() });
    mandarAparencia();
    return publico();
  });
  atenderPedido('sistema:icone', async () => {
    const r = await escolherNoDisco({ title: textos().iconeSistema.minha, properties: ['openFile'], filters: [{ name: 'Imagens', extensions: ['svg', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'] }] });
    if (r.canceled) return null;
    const ext = path.extname(r.filePaths[0]).toLowerCase();
    if (!['.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'].includes(ext) || (await fsp.stat(r.filePaths[0])).size > 20e6) throw erro('formato');
    const destino = `icone-do-sistema${ext}`;
    await fsp.copyFile(r.filePaths[0], path.join(DADOS, destino));
    config.mudar({ iconeMeu: destino, iconeSistema: 'minha', iconeV: Date.now() });
    return publico();
  });
}

// TXT pode vir em UTF-8, UTF-16 ou na codificação antiga do Windows.
function lerTexto(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}

async function descartar() {
  const b = baixando;
  baixando = null;
  b?.sinal?.abort();
  if (b) await fsp.rm(b.pasta, { recursive: true, force: true });
}

/* ---------- vida do app ---------- */
let atualizador = null, novidade = null;
let clipe = null;
let saindo = false, apagarNoFim = false;
// Com download em andamento, pergunta antes, na janela do app.
async function pedirSair() {
  if (!baixando?.sinal && !fila.ocupada()) return sair();
  await janelas.abrirApp();
  mandar('perguntar-sair', baixando?.sinal ? 'uma' : 'fila');
}
async function sair() {
  if (saindo) return;
  saindo = true;
  // Guarda onde parou, mesmo saindo pela bandeja ou pela bolinha.
  const s = registro && config.d.sessoes[registro.id], a = tocandoAgora;
  if (s && a && s.fila?.[s.indice] === a.id) s.pos = Math.min(a.duracao || Infinity, a.pos + (a.tocando ? (Date.now() - a.quando) / 1000 : 0));
  bandeja?.encerrar();
  tradutor.cancelar();
  tradutor.parar();
  playlists.parar();
  controle.parar();
  await soltarTrechos();
  await achador.parar();
  procura.encerrar();
  escuta.cancelarModelo();
  escuta.parar();
  // Antes de fechar a janela: o que estava no meio volta para a fila, sem arquivo pela metade.
  fotosArtistas.parar();
  if (!apagarNoFim) await fila.encerrar().catch((e) => console.error('fila', e.message));
  await janelas?.encerrar();
  await mixer.terminar();
  discos.parar();
  await descartar().catch(() => {});
  if (clipe) { clipe.sinal.abort(); await clipe.fim?.catch(() => {}); await fsp.rm(clipe.pasta, { recursive: true, force: true }).catch(() => {}); }
  await bib?._vez.catch(() => {});
  if (!apagarNoFim && !CONFERIR) await atualizador?.aoFechar();
  config.agoraMesmo();
  if (apagarNoFim) {
    // O Electron ainda grava na pasta dele até fechar: essa parte sai logo depois.
    await config._vez;
    await apagarAjustes().catch(() => {});
    spawn('/bin/sh', ['-c', 'while kill -0 "$2" 2>/dev/null; do sleep .2; done; sleep 1; rm -rf -- "$1/electron"; rmdir -- "$1" 2>/dev/null', 'sh', DADOS, String(process.pid)], { detached: true, stdio: 'ignore', env: ambienteLimpo() }).unref();
  }
  app.quit();
}
let avisoDeFora = 0;
app.on('second-instance', (_e, args, _onde, extra) => {
  if (args.includes('--bolinha')) return;
  janelas?.abrirApp();
  // Alguns gerenciadores abrem um processo por arquivo: junta os que chegam quase juntos.
  if (deFora.chegaram(arquivosDosArgumentos(Array.isArray(extra?.arquivos) ? extra.arquivos : []))) { clearTimeout(avisoDeFora); avisoDeFora = setTimeout(() => mandar('de-fora'), 350); }
});
app.on('before-quit', (e) => { if (!saindo) { e.preventDefault(); sair(); } });
// Se o pedido veio do sistema (SIGTERM), o Electron não termina sozinho depois do preventDefault.
app.on('window-all-closed', () => { if (saindo) app.exit(0); });

app.whenReady().then(async () => {
  // Início automático sem bolinha e sem ícone: não haveria nada para mostrar.
  if (process.argv.includes('--bolinha') && config.d.semBolinha && !config.d.bandeja) return app.exit(0);
  // O programa de atualização só entra em um app instalado; em testes e no modo solto ele nem é carregado.
  let motor = null;
  if (INSTALADO && !CONFERIR) try { const m = (await import('electron-updater')).default; motor = m.autoUpdater; motor.novoCancelamento = () => new m.CancellationToken(); } catch (e) { console.error('atualizar', e.message); }
  atualizador = new Atualizador({ motor, l: lugares(), dados: DADOS, config, idioma, versao: app.getVersion(), instalado: INSTALADO, vigiado, ocupado, avisar: (p) => mandar('atualizacao', p), testar: (arq, quieto) => testarInstalado({ ...lugares(), appimage: arq }, undefined, { semTela: quieto === true }) });
  await fsp.rm(path.join(DADOS, 'tmp'), { recursive: true, force: true }).catch(() => {});
  respostas.limpar().catch(() => {});
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  // A interface nunca acessa a internet: só o módulo de download, fora dela.
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(medusa|devtools|data|blob):/.test(d.url) }));
  protocol.handle('medusa', atender({
    interfaceDir: INTERFACE,
    som: (id) => { const f = deFora.caminho(id); if (f) return f; const m = disponivel && bib?.dados.musicas[id]; return m ? bib.ondeEsta(m) : null; },
    capa: (id) => { if (id.startsWith('foto:')) return bib?.caminhoFoto(id.slice(5)) ?? null; if (deFora.caminho(id)) return deFora.capa(id); const m = bib?.dados.musicas[id]; return m ? capas.de(m, disponivel ? bib.abs(m.caminho) : null) : null; },
    miniatura: (id) => miniaturas.de(id),
    papel: () => (config.d.imagem ? path.join(DADOS, path.basename(config.d.imagem)) : null),
    clipe: () => clipe?.arquivo ?? null,
    trecho: (id) => trechos.prontos.get(id) ?? null,
    capaviva: (n) => (disponivel && bib ? bib.vivas.arquivo(n) : null),
    gif: () => { const g = gifNovo ?? config.d.gif; return g ? path.join(DADOS, path.basename(g.arquivo)) : null; },
    animacao: (n) => (/^gif[1-6](_parado)?\.webp$/.test(n) ? path.join(DADOS, PASTA_GIFS, n) : null),
    // medusa://distro/auto, /minha ou o nome de uma das logos do app.
    distro: (q) => { const v = q.split('/')[0]; return v === 'minha' && config.d.iconeMeu ? path.join(DADOS, path.basename(config.d.iconeMeu)) : iconeValido(v) && v !== 'auto' && v !== 'minha' ? path.join(INTERFACE, arteDe(v)) : infoDistro.icone; }
  }));
  if (process.argv.includes('--no-sandbox')) {
    const t = textos().sandbox;
    dialog.showMessageBoxSync({ type: 'warning', title: 'Medusa Player', message: t.titulo, detail: t.texto });
  }
  infoDistro = await distro({ logos: path.join(INTERFACE, 'arte/distros') });
  janelas = new Janelas({ preload: path.join(AQUI, 'preload.cjs'), icone: path.join(INTERFACE, 'arte/icone/icone-512.png'), config, textos, aoFechar: pedirSair, aoMudar: avisarBandeja, aoMonitores: () => mandar('monitores', janelas.listarMonitores()), temQuem: () => personagens().ouvintes.includes(config.d.ouvinte) });
  registrarPedidos();
  await discos.verificar().catch(() => {});
  const reg = config.d.bibliotecas.find((b) => b.id === config.d.atual);
  if (reg) await ativar(reg).catch((e) => console.error('biblioteca', e.message));
  discos.vigiar();
  await janelas.preparar();
  await janelas.criarBolinha();
  const soBolinha = process.argv.includes('--bolinha');
  janelas.temBandeja = () => Boolean(bandeja?.tray);
  await janelas.criarApp({ mostrar: !process.env.MEDUSA_ENSAIO && !CONFERIR && !soBolinha });
  if (!CONFERIR) atualizador.aoAbrir().then((x) => { novidade = x; });
  if (CONFERIR) return (await import('./conferir.js')).conferir({ janelas, mandar, ipcMain, sair });
  if (soBolinha) janelas.comecarNaBolinha();
  bandeja = new Bandeja({
    icone: path.join(INTERFACE, 'arte/icone/bandeja-44.png'), textos,
    acoes: { alternar: () => mandar('comando', 'alternar'), proxima: () => mandar('comando', 'proxima'), anterior: () => mandar('comando', 'anterior'), clique: () => janelas.alternar(), gaveta: (abrir) => (abrir ? janelas.abrirPelaBandeja() : janelas.esconderAba()), menuAberto: (v) => { janelas.menuAberto = v; }, abrir: () => janelas.abrirApp(), sair: pedirSair }
  });
  avisarBandeja();
  if (!process.env.MEDUSA_ENSAIO) bandeja.mostrar(config.d.bandeja);
  const verFone = async () => {
    const f = await fone();
    if (JSON.stringify(f) !== JSON.stringify(infoFone)) { infoFone = f; janelas.fone(Boolean(f)); for (const w of [janelas.web, janelas.seta.webContents]) if (!w.isDestroyed()) w.send('fone', f); }
    if (!saindo) setTimeout(verFone, 20000);
  };
  verFone();
  // Espera o app assentar. Depois olha de hora em hora se já passou um dia.
  if (INSTALADO || (app.isPackaged && modo() === 'solto')) { setTimeout(() => atualizador.rotina({ abrindo: true }), 20000); setInterval(() => atualizador.rotina(), 36e5); }
  // O módulo de download, uma vez por dia. De hora em hora só olha se já passou um dia.
  if (!process.env.MEDUSA_ENSAIO) { const ver = () => youtube.rotina({ config, ocupado: () => Boolean(baixando) || fila.ocupada() }).then((r) => { if (r === 'atualizado') mandar('progresso', { tipo: 'modulo', sozinho: true }); }, (e) => console.error('modulo', e.message)); setTimeout(ver, 45000); setInterval(ver, 36e5); }
  if (process.env.MEDUSA_ENSAIO && !app.isPackaged) (await import(path.resolve(process.env.MEDUSA_ENSAIO))).default({ app, janelas, config, sair, mandar, discos });
});
