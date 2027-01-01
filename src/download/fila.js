// Fila de downloads: playlists, e a música que o YouTube não deixou baixar na hora. Uma de cada vez, com pausa entre elas, espera quando o site pede e continua de onde parou, mesmo depois de fechar o app.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { gravarSeguro } from '../principal/arquivos.js';
import { classificar } from './youtube.js';
import { separarDono, motivoCurto } from './lista.js';
import { nomesDaMusica, chaveArtista } from '../interface/js/artistas.js';
import { converter, nomeDaFamilia, sugerir } from './generos.js';
import { Controle, LIMITOU } from './controle.js';
import * as nuvem from './nuvem.js';
import { segundosPara, PAUSA, PAUSA_LONGA, MUITAS, BAIXAR } from '../interface/js/estimativa.js';

const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
const SEG = 1000;
// Cada pedido de espera do site dura mais do que o anterior. Uma música que baixa zera a conta.
const ESPERAS = { site: [60, 120, 300, 600, 1200, 1800], internet: [10, 20, 40, 60, 120, 300] };
const PEDIU_ESPERA = new Set([...LIMITOU, 'sc-espere']);
// x.outra: a faixa do SoundCloud que entra no lugar do vídeo que o YouTube não deixou baixar.
const daNuvem = (x) => Boolean(x.outra) || /^sc-numero:|soundcloud\.com\//i.test(x.url ?? '');
// x.sc é a procura no SoundCloud: {estado: 'procurar'|'procurando'|'duvida'|'previa'|'nao', opcoes, fora}.
const querNuvem = (x) => x.sc?.estado === 'procurar';
const cabeNuvem = (x) => x.estado === 'fila' && !daNuvem(x) && !x.sc && Boolean(x.titulo && x.artista);
// O que já era da música continua. Durante o bloqueio nem as imagens do YouTube são pedidas: sem a capa guardada, vale a de lá.
const noLugar = (x, info) => ({ ...info, genero: x.doSite ?? '', album: '', ano: '', coletanea: false });
const origemDe = (x) => (x.outra ? { noLugarDe: x.videoId, publicou: x.outra.quem } : {});
// Tentar de novo não muda nada nestes casos.
const DEFINITIVOS = new Set(['video-indisponivel', 'video-idade', 'video-ao-vivo', 'sc-removida', 'sc-privada', 'sc-regiao', 'sc-assinantes', 'sc-previa', 'sc-sem-audio', 'sem-audio', 'link-invalido']);
const MOTIVO = { 'video-indisponivel': 'removida', 'video-idade': 'idade', 'video-ao-vivo': 'ao-vivo', 'sem-audio': 'sem-audio', 'modulo-desatualizado': 'modulo', 'youtube-recusou': 'recusou', 'sem-internet': 'internet' };
const motivoDe = (c) => MOTIVO[c] ?? (String(c).startsWith('sc-') ? motivoCurto(c) : 'erro');
const codigoDe = (e) => e?.codigo ?? (e?.code === 'ENOSPC' ? 'disco-cheio' : ['EACCES', 'EPERM', 'EROFS'].includes(e?.code) ? 'sem-permissao' : /No space left/i.test(`${e?.saidaErro ?? ''}${e?.message ?? ''}`) ? 'disco-cheio' : e?.saidaErro && classificar(e.saidaErro) === 'sem-internet' ? 'sem-internet' : 'erro');
const VARIOS = { 'pt-BR': 'Vários artistas', en: 'Various artists', es: 'Varios artistas' };
// O lugar é de cada música; o resto, inclusive o id que a biblioteca anota, é do álbum.
const comLugar = (d, lugar) => { d.postos ??= {}; return { lugar, get id() { return d.id; }, set id(v) { d.id = v; }, get artista() { return d.artista; }, get foto() { return d.foto; }, get postos() { return d.postos; } }; };
const valida = (d) => d && typeof d === 'object' && Array.isArray(d.lotes);
export const contar = (l) => {
  const n = { total: l.itens.length, prontas: 0, tenho: 0, falhas: 0, faltam: 0 };
  for (const x of l.itens) { if (x.estado === 'fora') n.fora = (n.fora ?? 0) + 1; else n[{ pronta: 'prontas', tenho: 'tenho', falhou: 'falhas' }[x.estado] ?? 'faltam']++; }
  return n;
};
/** Quanto a música deve ocupar, para avisar antes. MP3 fica perto de 245 kbps; M4A, de 135. */
export const taxaDe = (formato) => ({ porSegundo: formato === 'm4a' ? 17000 : 31000, fixo: 250000 });
export const bytesDe = (duracao, formato) => { const { porSegundo, fixo } = taxaDe(formato); return Math.round((duracao || 240) * porSegundo + fixo); };

export class Fila {
  /**
   * @param {{pasta: string, youtube: object, mb: object, bib: () => object, idBib: () => string, disponivel: () => boolean, formato: () => string,
   *   idioma: () => string, avisar: (p: object) => void, letras: (ids: string[], jeito: string) => void, procurarFotos?: (l: object[]) => void, controle?: Controle,
   *   intervalo?: number, pausa?: number[], pausaLonga?: number[], unidade?: number}} op  intervalo: entre músicas do SoundCloud, em ms. pausa: do YouTube, em unidades.
   */
  constructor(op) {
    Object.assign(this, { intervalo: 3000, seBloquear: () => 'perguntar', pausa: PAUSA, pausaLonga: PAUSA_LONGA, unidade: SEG, letras: () => {}, procurarFotos: () => {} }, op);
    this.controle ??= new Controle({ minuto: 60 * this.unidade });
    this.arquivo = path.join(this.pasta, 'fila-baixar.json');
    this.d = { versao: 1, pausada: null, lotes: [] };
    for (const p of [this.arquivo, `${this.arquivo}.anterior`]) {
      try { const d = JSON.parse(fs.readFileSync(p, 'utf8')); if (valida(d)) { this.d = d; break; } } catch { /* não há fila guardada */ }
    }
    // O app fechou no meio: o que estava baixando volta para a fila.
    for (const l of this.d.lotes) for (const x of l.itens) { if (x.estado === 'baixando') x.estado = 'fila'; if (x.sc?.estado === 'procurando') x.sc.estado = 'procurar'; }
    this.ativos = new Map(); this.espera = null; this.vezes = 0; this.livreEm = 0; this.medidas = []; this.encerrada = false; this.listas = Promise.resolve(); this._vez = Promise.resolve();
    this.controle.ao('mudou', () => { if (this.encerrada) return; this._avisar(); this.andar(); });
  }

  /* ---------- o que a tela vê ---------- */
  _item(x) { return { i: x.i, videoId: x.videoId, titulo: x.titulo, artista: x.artista, duracao: x.duracao, estado: x.estado, parte: x.parte ?? 0, motivo: x.motivo ?? null, genero: x.genero ?? null, de: x.de ?? null, sugestao: x.sugestao ?? null, musica: x.musica ?? null, sc: x.outra ? 'baixa' : x.sc?.estado ?? null }; }
  _lote(l, itens = l.itens) { return { id: l.id, titulo: l.titulo, site: l.site, album: l.album, modo: l.modo, genero: l.genero, ...(l.uma ? { uma: true, soLink: !l.itens[0].pedido } : {}), criar: Boolean(l.playlist), letras: l.letras, estado: l.estado, conta: contar(l), procuraveis: l.itens.filter(cabeNuvem).length, duvidas: l.itens.filter((x) => x.estado === 'fila' && !x.outra && x.sc?.estado === 'duvida').length, itens: itens.map((x) => this._item(x)) }; }
  meus() { return this.d.lotes.filter((l) => l.bib === this.idBib()); }
  situacao() {
    const m = this.meus(), anda = m.some((l) => l.estado === 'andando');
    const espera = !anda || this.d.pausada ? null : !this.disponivel() ? { motivo: 'disco' } : this.espera ? { motivo: this.espera.motivo } : null;
    // Só interessa a quem ainda tem música do YouTube pela frente. O SoundCloud continua.
    const preso = this.temYouTube() ? this.controle.situacao() : null;
    return { pausada: anda ? this.d.pausada : null, espera, youtube: preso ? { ...preso, outras: this._algumaPode() } : null, resta: this._resta(m), faltam: m.reduce((n, l) => n + (l.estado === 'andando' ? contar(l).faltam : 0), 0) };
  }
  ver() { return { ...this.situacao(), lotes: this.meus().map((l) => this._lote(l)) }; }
  _avisar(l, itens = [], extra = {}) { if (!this.encerrada) this.avisar({ ...this.situacao(), ...(l ? { lote: this._lote(l, itens) } : {}), ...extra }); }
  /** Há músicas para baixar agora? Pausada pela pessoa não conta. */
  ocupada() { return this.ativos.size > 0 || (!this.d.pausada && this.disponivel() && this._algumaPode()); }
  _esperam(f) { return this.meus().some((l) => l.estado === 'andando' && l.itens.some((x) => ['fila', 'baixando'].includes(x.estado) && f(x))); }
  // Uma música do YouTube durante um bloqueio não conta: ela está guardada e não faz nada agora.
  _algumaPode() { const preso = this.controle.bloqueado(); return this._esperam((x) => !preso || daNuvem(x) || querNuvem(x)); }
  /** Ainda há música do YouTube para baixar? Letra e foto esperam por elas. */
  temYouTube() { return !this.d.pausada && this._esperam((x) => !daNuvem(x)); }
  // Em segundos. Uma música que já está pronta ou parada pela pessoa não conta.
  _resta(m) {
    const cada = this.medidas.length ? this.medidas.reduce((a, b) => a + b, 0) / this.medidas.length : BAIXAR;
    return m.reduce((n, l) => n + (l.estado === 'andando' ? segundosPara(contar(l).faltam, { total: l.itens.length, devagar: this.controle.devagar(), cada }) : 0), 0);
  }

  /* ---------- guardar ---------- */
  _guardar(ja = false) {
    clearTimeout(this._t);
    if (!ja) { this._t = setTimeout(() => this._guardar(true), 800); return this._vez; }
    this._vez = this._vez.then(() => gravarSeguro(this.arquivo, JSON.stringify(this.d), { anterior: `${this.arquivo}.anterior` })).catch((e) => console.error('fila', e.message));
    return this._vez;
  }

  /* ---------- pedidos da pessoa ---------- */
  async juntar({ cabeca, itens, modo, genero, playlist, letras, separar = null }) {
    const l = { id: crypto.randomBytes(5).toString('hex'), bib: this.idBib(), titulo: cabeca.titulo, site: cabeca.site, album: cabeca.album, artista: cabeca.artista ?? '', modo, genero, letras, estado: 'andando', criado: Date.now(), playlist: playlist ? { nome: playlist.nome, id: playlist.id ?? null, criada: false, minhas: [] } : null, ...(separar ? { separar } : {}), itens };
    // As fotos que a pessoa escolheu antes de baixar.
    for (const [k, f] of Object.entries(separar?.fotos ?? {})) await this.bib().porFoto(k, f, { minha: true }).catch((e) => console.error('foto', e.codigo ?? e));
    this.d.lotes.push(l);
    await this._guardar(true);
    this._avisar(l, l.itens);
    this._sugerir(l);
    if (l.playlist) this._naPlaylist(l, true);
    this.andar();
    return l.id;
  }
  /**
   * Uma música só, que o YouTube não deixou baixar agora. Guarda tudo o que a pessoa já respondeu.
   * Sem pedido, o bloqueio veio antes das perguntas: só há o link, e ela vai para a pasta Geral.
   * @param {{url: string, videoId: string, titulo?: string, artista?: string, duracao?: number, capa?: string, pedido?: {meta: object, playlists: string[], deNovo: boolean, letra: object|null, procurarLetra: boolean, foto: Uint8Array|null, procurarFoto: boolean}}} m
   */
  async juntarUma({ url, videoId, titulo = '', artista = '', duracao = 0, capa = '', pedido = null }) {
    if (pedido) pedido = { ...pedido, capa: pedido.capa ? await this.bib().guardarFoto(Buffer.from(pedido.capa)) : null, foto: pedido.foto ? await this.bib().guardarFoto(Buffer.from(pedido.foto)) : null };
    const novo = { videoId, url, titulo, artista, duracao, capa, pedido }, letras = pedido ? Boolean(pedido.procurarLetra) : true;
    // A mesma música pedida duas vezes: vale a última resposta, e ela baixa uma vez só.
    const ja = this.meus().find((l) => l.uma && l.estado === 'andando' && l.itens[0].videoId === videoId && l.itens[0].estado === 'fila');
    if (ja) {
      if (pedido) { Object.assign(ja.itens[0], novo); Object.assign(ja, { titulo, letras }); }
      await this._guardar(true); this._avisar(ja, ja.itens);
      return ja.id;
    }
    const l = { id: crypto.randomBytes(5).toString('hex'), bib: this.idBib(), uma: true, titulo: titulo || url.replace(/^https?:\/\/(www\.)?/, ''), site: 'youtube', album: false, artista: '', modo: pedido && !pedido.meta.geral ? 'um' : 'geral', genero: pedido?.meta.genero ?? '', letras, estado: 'andando', criado: Date.now(), playlist: null, itens: [{ i: 0, ...novo, estado: 'fila' }] };
    this.d.lotes.push(l);
    await this._guardar(true);
    this._avisar(l, l.itens);
    this.andar();
    return l.id;
  }
  achar(id) { const l = this.d.lotes.find((x) => x.id === id); if (!l) throw erro('nao-existe'); return l; }

  /* ---------- SoundCloud no lugar do YouTube ---------- */
  /** A pessoa pediu. Sem nome, ela escreve: é o caso do link que o YouTube bloqueou antes de dizer o que era. */
  procurarNuvem(id, quem = null) {
    const l = this.achar(id), x0 = l.itens[0];
    if (quem && l.uma && !x0.pedido && x0.estado === 'fila') { Object.assign(x0, { titulo: quem.titulo, artista: quem.artista, artistas: undefined, artistaMeu: true }); l.titulo = quem.titulo; if (!daNuvem(x0)) x0.sc = null; }
    // Pedir de novo procura outra vez as que não foram achadas.
    for (const x of l.itens) if (x.estado === 'fila' && !x.outra && ['nao', 'previa'].includes(x.sc?.estado)) x.sc = { fora: x.sc.fora };
    const m = l.itens.filter((x) => cabeNuvem(x) || (x.sc && !x.sc.estado));
    for (const x of m) x.sc = { estado: 'procurar', fora: x.sc?.fora ?? [] };
    this._guardar(true); this._avisar(l, m); this.andar();
    return m.length;
  }
  _item_(id, i) { const x = this.achar(id).itens.find((y) => y.i === i); if (!x) throw erro('nao-existe'); return x; }
  opcoesDaNuvem(id, i) { const x = this._item_(id, i); return { titulo: x.titulo, artista: x.artista, duracao: x.duracao, opcoes: x.estado === 'fila' && !x.outra ? x.sc?.opcoes ?? [] : [] }; }
  /** Só entra uma das que foram mostradas. */
  usarDaNuvem(id, i, videoId) {
    const l = this.achar(id), x = this._item_(id, i), o = x.sc?.opcoes?.find((y) => y.videoId === videoId);
    // O YouTube liberou enquanto a pessoa escolhia, e a música já está vindo.
    if (!o || x.estado !== 'fila' || x.outra) return false;
    Object.assign(x, { outra: { ...o, minha: true }, tentativas: 0, quedas: 0 });
    this._guardar(true); this._avisar(l, [x]); this.andar();
    return true;
  }
  mudouSeBloquear() { this.andar(); this._avisar(); }
  async _procurar(l, x, sinal) {
    x.rede = 'procura'; x.sc.estado = 'procurando';
    this._avisar(l, [x]);
    const fora = x.sc.fora ?? [], artistas = x.pedido?.meta.artistas?.length ? x.pedido.meta.artistas : nomesDaMusica(x);
    try {
      const r = await nuvem.procurar(this.youtube, { titulo: x.titulo, artistas, duracao: x.duracao }, { sinal, fora });
      // Liberou no meio da procura: o YouTube já pode seguir com ela.
      x.sc = { estado: r.certeza === 'certeza' ? 'duvida' : r.certeza, opcoes: r.opcoes, fora };
      if (r.certeza === 'certeza') x.outra = r.certos[0];
    } catch (e) {
      const k = codigoDe(e);
      x.sc.estado = 'procurar';
      if (sinal.aborted || k === 'cancelado' || this.encerrada) return;
      if (PEDIU_ESPERA.has(k)) return this._esperar('site', 'site');
      if (k === 'sem-internet' && (x.sc.quedas = (x.sc.quedas ?? 0) + 1) < 4) return this._esperar('internet', 'internet');
      console.error('nuvem', k, e.detalhe ?? '');
      x.sc = { estado: 'nao', opcoes: [], fora };
    }
  }
  // Veio cortada, ou não abre: some das opções, e a música volta a esperar.
  _largarOutra(x) {
    const fora = [...(x.sc?.fora ?? []), x.outra.videoId], opcoes = (x.sc?.opcoes ?? []).filter((o) => !fora.includes(o.videoId));
    Object.assign(x, { outra: null, sc: { estado: opcoes.length ? 'duvida' : 'nao', opcoes, fora }, tentativas: 0, quedas: 0, motivo: null, estado: 'fila', parte: 0 });
  }
  // A certa tem de ter o tamanho da que a pessoa pediu. Na que ela escolheu, vale o tamanho da própria faixa, que baixar já confere.
  _conferir(x, duracao) { if (x.outra && !x.outra.minha && x.duracao > 0 && Math.abs(duracao - x.duracao) > nuvem.folga(x.duracao) + 1) throw erro('sc-previa'); }
  // Só as que ainda esperam. O que a pessoa escolhe nunca é trocado por uma sugestão.
  trocarGenero(id, quais, genero) {
    const l = this.achar(id), certos = new Set(quais), m = l.itens.filter((x) => certos.has(x.i) && x.estado === 'fila');
    for (const x of m) Object.assign(x, { genero, de: 'pessoa' });
    this._guardar();
    this._avisar(l, m);
    return m.length;
  }
  // A playlist para onde as músicas iam foi juntada a outra: elas seguem para a que ficou.
  trocarPlaylist(sairam, id) { const s = new Set(sairam); for (const l of this.d.lotes) if (l.playlist && s.has(l.playlist.id)) { l.playlist.id = id; l.playlist.criada = false; } this._guardar(); }
  pausar(motivo = 'pessoa') {
    this.d.pausada = motivo;
    this._semEspera();
    for (const c of this.ativos.values()) c.abort();
    this._guardar(true);
    this._avisar();
  }
  continuar() { this.d.pausada = null; this._semEspera(); this.vezes = 0; this._guardar(true); this._avisar(); for (const l of this.meus()) this._sugerir(l); this.andar(); }
  denovo(id) {
    const l = this.achar(id), m = l.itens.filter((x) => x.estado === 'falhou');
    for (const x of m) Object.assign(x, { estado: 'fila', tentativas: 0, quedas: 0, motivo: null, parte: 0 });
    if (m.length) l.estado = 'andando';
    this.d.pausada = null;
    this._guardar(true);
    this._avisar(l, m);
    this.andar();
  }
  dispensar(id) { const l = this.achar(id); if (l.estado !== 'fim') throw erro('pedido-invalido'); this._tirar(l); }
  _tirar(l) { this.d.lotes = this.d.lotes.filter((x) => x !== l); if (!this.meus().some((x) => x.estado === 'andando')) this.d.pausada = null; this._guardar(true); this._avisar(null, [], { saiu: l.id }); }
  async cancelar(id, { apagar = false } = {}) {
    const l = this.achar(id), b = this.bib();
    l.estado = 'cancelado';
    const meus = [...this.ativos].filter(([x]) => l.itens.includes(x));
    for (const [, c] of meus) c.abort();
    await Promise.all(meus.map(([, c]) => c.fim));
    await this.listas;
    const novas = l.itens.filter((x) => x.estado === 'pronta' && b.dados.musicas[x.musica]).map((x) => x.musica);
    let falhas = 0;
    if (apagar) {
      for (const m of novas) await b.remover(m).catch(() => { falhas++; });
      if (l.playlist?.criada && b.dados.playlists[l.playlist.id]) await b.apagarPlaylist(l.playlist.id).catch(() => { falhas++; });
    } else { await this._naPlaylist(l, true); if (l.letras && novas.length) this.letras(novas, 'lote'); }
    this._tirar(l);
    this.andar();
    return { ficaram: apagar ? falhas : novas.length, falhas };
  }

  /** Nome, duração e gênero que chegaram depois de a pessoa começar. A escolha dela e o que já andou não mudam. */
  completar(id, itens) {
    const l = this.d.lotes.find((x) => x.id === id);
    if (!l || l.estado !== 'andando') return;
    const novos = new Map(itens.map((x) => [x.i, x])), m = [];
    for (const x of l.itens) {
      const n = novos.get(x.i);
      if (!n || x.estado !== 'fila' || this.ativos.has(x)) continue;
      Object.assign(x, { titulo: n.titulo, ...(x.artistaMeu ? {} : { artista: n.artista, artistas: undefined }), duracao: n.duracao, doSite: n.genero, capa: n.capa, videoId: n.videoId, url: n.url ?? x.url });
      if (n.motivo) Object.assign(x, n.motivo === 'repetida' ? { estado: 'fila' } : { estado: 'falhou', motivo: n.motivo });
      m.push(x);
    }
    if (m.length) { this._guardar(); this._avisar(l, m); }
  }
  completou(id) { const l = this.d.lotes.find((x) => x.id === id); if (l) this._sugerir(l); this.andar(); }

  /* ---------- gêneros em segundo plano ---------- */
  _sugerir(l) {
    if (l.modo !== 'auto' || l.sugerindo || l.estado !== 'andando') return;
    const itens = l.itens.filter((x) => x.estado === 'fila' && !x.de && (x.artista || x.doSite)), b = this.bib();
    if (!itens.length || !b) return;
    Object.defineProperty(l, 'sugerindo', { value: true, configurable: true, enumerable: false });
    const meus = [...new Set([...Object.values(b.dados.musicas).map((m) => m.genero), ...l.itens.map((x) => x.genero)].filter(Boolean))];
    sugerir({ itens: itens.map((x) => ({ i: x.i, artista: x.principal || x.artista, genero: x.doSite })), musicas: Object.values(b.dados.musicas), meus, mb: this.mb, idioma: this.idioma(), vale: () => !this.encerrada && l.estado === 'andando' && this.bib() === b,
      aoAchar: (s) => {
        const m = [];
        for (const { i, genero } of s) { const x = l.itens.find((y) => y.i === i); if (x?.estado === 'fila' && x.de !== 'pessoa') { Object.assign(x, { genero, de: 'sugestao', sugestao: genero || null }); m.push(x); } }
        if (m.length) { this._guardar(); this._avisar(l, m); }
      } }).catch((e) => console.error('generos', e.message)).finally(() => { delete l.sugerindo; });
  }
  // Na hora de guardar. Vazio quer dizer pasta Geral.
  async _generoDe(l, x, info) {
    if (l.modo === 'geral') return '';
    if (l.modo === 'um') return l.genero ?? '';
    if (x.de === 'pessoa' || x.genero) return x.genero ?? '';
    const meus = [...new Set([...Object.values(this.bib().dados.musicas).map((m) => m.genero), ...l.itens.map((y) => y.genero)].filter(Boolean))], idioma = this.idioma();
    let g = converter(info.genero, meus, idioma);
    // Ainda não deu tempo de perguntar por este artista: ele passa na frente, com limite.
    if (!g && !x.de) {
      const f = await Promise.race([this.mb.familia(x.principal || x.artista || info.artista, { urgente: true }).catch(() => null), new Promise((r) => setTimeout(r, 20 * this.unidade, null))]);
      g = f && converter(nomeDaFamilia(f, idioma), meus, idioma);
    }
    if (g && x.de !== 'pessoa') Object.assign(x, { genero: g, de: 'sugestao', sugestao: g });
    return x.genero ?? '';
  }

  /* ---------- andar ---------- */
  _semEspera() { clearTimeout(this._e); this.espera = null; }
  _esperar(tipo, motivo) {
    if (this.espera) return;
    const l = ESPERAS[tipo], s = l[Math.min(this.vezes++, l.length - 1)];
    this.espera = { motivo, ate: Date.now() + s * this.unidade };
    this._e = setTimeout(() => { this.espera = null; this._avisar(); this.andar(); }, s * this.unidade);
    // Os que estão no meio também param: insistir faz o site demorar mais para liberar.
    if (tipo === 'site') for (const c of this.ativos.values()) c.abort();
    this._avisar();
  }
  _proxima() {
    const preso = this.controle.bloqueado(), sozinho = preso && this.seBloquear() === 'sozinho';
    for (const l of this.meus()) {
      if (l.estado !== 'andando') continue;
      if (sozinho) for (const x of l.itens) if (cabeNuvem(x)) x.sc = { estado: 'procurar', fora: [] };
      const esperam = l.itens.filter((x) => x.estado === 'fila' && !this.ativos.has(x)), livres = preso ? esperam.filter(daNuvem) : esperam, x = livres.find((y) => !y.tentativas) ?? livres[0];
      // As que falharam só voltam quando as outras terminarem.
      if (x && (!x.tentativas || !l.itens.some((y) => this.ativos.has(y) && !y.tentativas))) return [l, x];
      if (l.itens.some((y) => this.ativos.has(y)) || x) return null;
      // Só com o YouTube bloqueado: liberado, a música vem de lá.
      const falta = preso && esperam.find(querNuvem);
      if (falta) return [l, falta, true];
      // O YouTube está bloqueado: outra lista ainda pode ter música do SoundCloud.
      if (esperam.length) continue;
      this._terminar(l);
    }
    return null;
  }
  andar() {
    clearTimeout(this._p);
    while (!this.encerrada && !this.d.pausada && !this.espera && this.disponivel() && this.bib() && !this.ativos.size) {
      const falta = this.livreEm - Date.now();
      if (falta > 0 && this.meus().some((l) => l.estado === 'andando')) { this._p = setTimeout(() => this.andar(), falta); return; }
      const p = this._proxima();
      if (!p) return;
      const [l, x, procura] = p, c = new AbortController(), comeco = Date.now();
      this.ativos.set(x, c);
      c.fim = (procura ? this._procurar(l, x, c.signal) : this._uma(l, x, c.signal)).catch((e) => this._falhou(l, x, e, c)).finally(() => { this.ativos.delete(x); if (x.rede) { const r = x.rede; delete x.rede; this._descansar(l, x, comeco, r === 'procura'); } this._guardar(x.estado === 'pronta'); this._avisar(l, [x]); this.andar(); });
    }
  }
  // A pausa conta do fim de uma música até o começo da outra, e nunca é igual. Depois de um bloqueio, e em playlist grande, é maior.
  _descansar(l, x, comeco, procura) {
    if (x.estado === 'pronta') this.medidas = [...this.medidas, (Date.now() - comeco) / SEG].slice(-10);
    const [de, ate] = this.controle.devagar() || l.itens.length > MUITAS ? this.pausaLonga : this.pausa;
    this.livreEm = Date.now() + (procura || daNuvem(x) ? this.intervalo * (1 + Math.random()) : (de + Math.random() * (ate - de)) * this.unidade);
  }
  async _uma(l, x, sinal) {
    const b = this.bib(), y = this.youtube;
    Object.assign(x, { estado: 'baixando', parte: 0, motivo: null });
    this._avisar(l, [x]);
    await b.exigirDisco();
    if (x.pedido) return this._pedida(l, x, sinal);
    const tem = (q) => { const m = x.denovo ? null : b.acharIgual(q); if (!m) return false; Object.assign(x, { estado: 'tenho', musica: m.id, parte: 1 }); return true; };
    if (tem(x) || (x.outra && tem({ ...x, videoId: x.outra.videoId }))) return this._naPlaylist(l);
    const pasta = await y.pastaNova();
    try {
      x.rede = true;
      const guardada = path.join(pasta, 'site.json'), lida = await y.info(x.outra?.url ?? x.url, { sinal, guardar: guardada, prioridade: 'fila' }), info = x.outra ? noLugar(x, lida) : lida;
      // De uma lista de nomes, valem o nome, o artista e o álbum da lista.
      let titulo = x.outra || x.artistaMeu && l.uma || x.daLista || (l.album && l.site === 'youtube') ? x.titulo : info.site === 'soundcloud' ? separarDono(info.titulo, info.artista) : info.titulo;
      // O que a pessoa escolheu, ou a lista de nomes, vale. No resto, decide pelo que o site disse agora.
      const doAlbum_ = l.album && l.site === 'youtube', p = (x.outra ? null : info.pistas) ?? { doSite: null, lados: null, canal: '' };
      const q = x.artistaMeu || (x.daLista && x.artista) ? { titulo, ...b.artistasCertos({ artista: x.artista, artistas: x.artistas, producao: x.producao, titulo, meu: x.artistaMeu, marcados: x.marcados }) }
        : x.outra ? b.quemCanta({ titulo, artista: x.artista, duracao: x.duracao, pistas: { doSite: [x.artista].filter(Boolean), lados: null, canal: '' } })
        : b.quemCanta({ ...info, titulo, pistas: doAlbum_ ? { ...p, doSite: p.doSite ?? [info.artista || x.artista], lados: null } : info.pistas ?? { doSite: [info.artista || x.artista].filter(Boolean), lados: null, canal: '' } });
      titulo = q.titulo;
      const { artista, artistas: todos } = q, sobre = { ...(q.producao ? { producao: q.producao } : {}), ...(q.meu ? { meu: true } : q.confira ? { confira: true } : {}), ...(q.marcados ? { marcados: true } : {}) };
      Object.assign(x, { titulo, artista, duracao: (x.outra && x.duracao) || info.duracao || x.duracao });
      if (tem({ videoId: info.videoId, titulo, artista, duracao: info.duracao })) return this._naPlaylist(l);
      const [genero, capa] = [await this._generoDe(l, x, info), await y.capa(info, pasta)];
      const artistas = new Set(l.itens.map((i) => chaveArtista(nomesDaMusica(i)[0])).filter(Boolean));
      const { album, faixa, destino } = this._albumDoItem(l, x, info, artistas);
      const meta = { titulo, artista, artistas: todos, ...sobre, album, genero, ano: info.ano, ...(faixa ? { faixa } : {}) };
      const doAlbum = b.dados.albuns[destino.id]?.artista ?? destino.artista;
      if (l.uma) { l.titulo = titulo; Object.assign(x, { ...(x.outra ? {} : { videoId: info.videoId }), capa: x.capa || info.capas?.at(-1) || '' }); }
      const r = await y.baixar({ info, prioridade: 'fila', meta: { ...meta, artistaAlbum: doAlbum === '*' ? VARIOS[this.idioma()] ?? VARIOS['pt-BR'] : doAlbum || todos[0] || artista }, formato: this.formato(), capa, pasta, sinal, respostaDoSite: guardada,
        aoProgresso: this._anda(l, x) });
      if (sinal.aborted) throw erro('cancelado');
      this._conferir(x, r.duracao);
      const nova = await b.adicionarArquivo(r.arquivo, { ...meta, ...origemDe(x), destino, geral: !genero, duracao: r.duracao, videoId: info.videoId, capa: Boolean(capa), lote: true, deNovo: Boolean(x.denovo) });
      Object.assign(x, { estado: 'pronta', musica: nova.id, parte: 1, genero: this._generoFinal(l, genero) });
      this._baixou(x);
      await this._naPlaylist(l);
    } catch (e) {
      if (e.codigo !== 'repetida') throw e;
      Object.assign(x, { estado: 'tenho', musica: e.id, parte: 1 });
      await this._naPlaylist(l);
    } finally { await fsp.rm(pasta, { recursive: true, force: true }).catch(() => {}); }
  }
  _anda(l, x) { let ultimo = 0; return (p) => { x.parte = p.fase === 'baixando' ? p.parte * 0.85 : 0.85 + p.parte * 0.14; const n = Math.floor(x.parte * 100); if (n !== ultimo) { ultimo = n; this._avisar(l, [x]); } }; }
  _baixou(x) { this.vezes = 0; if (!daNuvem(x)) this.controle.baixou(); }
  // A música que a pessoa já tinha respondido: nada é decidido de novo.
  async _pedida(l, x, sinal) {
    const b = this.bib(), y = this.youtube, p = x.pedido, { meta: m } = p;
    const ja = p.deNovo ? null : b.procurarRepetida({ ...m, videoId: x.videoId, duracao: x.duracao }) ?? (x.outra ? b.procurarRepetida({ ...m, videoId: x.outra.videoId, duracao: x.outra.duracao }) : null);
    if (ja) return this._jaTinha(x, ja.id);
    const pasta = await y.pastaNova();
    try {
      x.rede = true;
      const guardada = path.join(pasta, 'site.json'), lida = await y.info(x.outra?.url ?? x.url, { sinal, guardar: guardada, prioridade: 'fila' }), info = x.outra ? noLugar(x, lida) : lida, capa = (x.outra && await this._capaGuardada(p)) || await y.capa(info, pasta);
      const r = await y.baixar({ info, meta: { ...m, artistaAlbum: m.artistas?.[0] ?? m.artista, ano: info.ano }, formato: this.formato(), capa, pasta, sinal, respostaDoSite: guardada, prioridade: 'fila', aoProgresso: this._anda(l, x) });
      if (sinal.aborted) throw erro('cancelado');
      this._conferir(x, r.duracao);
      // O álbum pode ter sido apagado enquanto a música esperava: volta a valer o nome dele.
      const { albumId, ...resto } = m, nova = await b.adicionarArquivo(r.arquivo, { ...resto, ...(albumId && b.dados.albuns[albumId] ? { albumId } : {}), ...origemDe(x), ano: info.ano, duracao: r.duracao, videoId: info.videoId, playlists: p.playlists, deNovo: p.deNovo, capa: Boolean(capa) });
      Object.assign(x, { estado: 'pronta', musica: nova.id, parte: 1 });
      this._baixou(x);
      // A música já está salva: letra ou foto que não der certo não desfaz nada.
      const dono = m.artistas?.[0] ?? m.artista;
      if (p.letra) await b.letras?.salvar(nova.id, p.letra).catch((e) => console.error('letra', e.codigo ?? e));
      if (p.foto && dono) await b.porFoto(chaveArtista(dono), p.foto, { minha: true }).catch((e) => console.error('foto', e.codigo ?? e));
      else if (p.procurarFoto && dono) this.procurarFotos((m.marcados ? m.artistas : [dono]).map((nome) => ({ nome, musicas: [{ titulo: m.titulo, album: m.album ?? '', videoId: info.videoId, canal: info.canal }] })));
    } catch (e) {
      if (e.codigo !== 'repetida') throw e;
      await this._jaTinha(x, e.id);
    } finally { await fsp.rm(pasta, { recursive: true, force: true }).catch(() => {}); }
  }
  async _capaGuardada(p) { const f = p.capa && this.bib().caminhoFoto(p.capa); return f && await fsp.access(f).then(() => f, () => null); }
  // Ela entrou na biblioteca por outro caminho enquanto esperava. Não baixa de novo, mas vai para onde a pessoa pediu.
  async _jaTinha(x, id) {
    const b = this.bib(), { meta: m, playlists } = x.pedido;
    Object.assign(x, { estado: 'tenho', musica: id, parte: 1 });
    for (const [tipo, nomes] of [['albuns', m.album ? [m.album] : []], ['playlists', playlists]]) for (const n of nomes) {
      const e = (tipo === 'albuns' ? b.dados.albuns[m.albumId] ?? b.acharAlbum(n) : b.acharPlaylist(n)) ?? await b.criar(tipo, n);
      await b.juntar(tipo, e.id, [id]);
    }
  }
  // Em que álbum a música entra. O mesmo objeto serve a todas as que vão para ele, e o álbum só passa a existir com a primeira.
  _albumDoItem(l, x, info, artistas) {
    const s = l.separar, nada = { album: '', destino: {} };
    if (s && (!s.album || x.semAlbum)) return nada;
    if (x.destino) {
      const d = s.destinos[x.destino];
      if (d.artista === undefined && !d.id) {
        // O artista do álbum novo é o de todas as músicas que vão para ele. Com vários, é uma coletânea.
        const quem = new Map(l.itens.filter((y) => y.destino === x.destino && y.estado !== 'fora').map((y) => nomesDaMusica(y)[0]).filter(Boolean).map((n) => [chaveArtista(n), n]));
        d.artista = quem.size > 1 ? '*' : [...quem.values()][0] ?? '';
      }
      return { album: d.nome, destino: comLugar(d, x.i) };
    }
    if (l.album) {
      // O álbum inteiro é um só, mesmo com vários artistas.
      const d = l.inteiro ??= { artista: l.artista || (artistas.size > 1 ? '*' : undefined) };
      if (d.artista === undefined) delete d.artista;
      return { album: l.titulo, faixa: x.faixa, destino: comLugar(d, x.i) };
    }
    const album = (x.daLista ? x.album : info.album) || x.album || '';
    if (!album) return nada;
    // Cada álbum pela dupla nome e artista. Quem confere se já existe é a biblioteca.
    const k = `${chaveArtista(album)}|${info.coletanea ? '*' : chaveArtista(x.principal || nomesDaMusica({ artista: x.artista })[0] || '')}`, d = (l.achados ??= {})[k] ??= info.coletanea ? { artista: '*' } : {};
    return { album, faixa: x.faixa, destino: comLugar(d, x.i) };
  }
  _generoFinal(l, g) { return l.modo === 'auto' ? g : null; }
  _falhou(l, x, e, c) {
    // Já está guardada: um erro depois disso não desfaz a música.
    if (['pronta', 'tenho'].includes(x.estado)) { console.error('fila', codigoDe(e)); return; }
    const k = codigoDe(e);
    Object.assign(x, { estado: 'fila', parte: 0 });
    if (c.signal.aborted || k === 'cancelado' || this.encerrada || l.estado !== 'andando') return;
    if (k === 'disco-fora' || !this.disponivel()) return this._esperar('internet', 'disco');
    if (k === 'disco-cheio' || k === 'sem-permissao') return this.pausar(k);
    // No YouTube, quem marca a hora de voltar é o controle, para o app inteiro. Esta música continua guardada.
    if (LIMITOU.has(k) && !daNuvem(x)) { if (!e.contado) this.controle.bloqueou(); return; }
    if (PEDIU_ESPERA.has(k)) return this._esperar('site', 'site');
    if (k === 'sem-internet') {
      x.quedas = (x.quedas ?? 0) + 1;
      // Se só esta não responde, e as outras baixam, o problema é dela.
      if (x.quedas < 4) return this._esperar('internet', 'internet');
    }
    if (x.outra && (DEFINITIVOS.has(k) || x.quedas >= 4 || (x.tentativas ?? 0) > 0)) return this._largarOutra(x);
    if (!DEFINITIVOS.has(k) && k !== 'sem-internet' && k !== 'erro') console.error('fila', k, e.detalhe ?? '');
    if (k === 'erro') console.error('fila', e);
    x.tentativas = (x.tentativas ?? 0) + 1;
    x.motivo = motivoDe(k);
    if (DEFINITIVOS.has(k) || x.tentativas > 1) x.estado = 'falhou';
  }
  _terminar(l) {
    l.estado = 'fim';
    const novas = l.itens.filter((x) => x.estado === 'pronta' && !x.comLetra);
    for (const x of novas) x.comLetra = true;
    this._naPlaylist(l, true).then(() => {
      this._guardar(true);
      if (l.letras && novas.length) this.letras(novas.map((x) => x.musica), l.uma ? 'nova' : 'lote');
      this._avisar(l, l.itens, { fim: l.id });
    });
  }

  /* ---------- a playlist no Medusa ---------- */
  _naPlaylist(l, fim = false) {
    const p = l.playlist, b = this.bib();
    if (!p || l.bib !== this.idBib()) return Promise.resolve();
    this.listas = this.listas.then(async () => {
      const ordem = [...new Set(l.itens.map((x) => x.musica).filter((id) => b.dados.musicas[id]))], faltam = ordem.filter((id) => !p.minhas.includes(id) && !p.vistas?.includes(id));
      if (!faltam.length && !(fim && p.id)) return;
      if (!p.id) { p.id = (await b.criar('playlists', p.nome)).id; p.criada = true; }
      if (!b.dados.playlists[p.id]) { l.playlist = null; return; }
      const novas = await b.porEmOrdem(p.id, faltam, ordem, p.minhas, { sincronizar: fim || p.minhas.length % 10 === 0 });
      p.minhas.push(...novas);
      // As que já estavam na playlist: ficam onde a pessoa deixou.
      (p.vistas ??= []).push(...faltam.filter((id) => !novas.includes(id)));
      this._guardar();
    }).catch((e) => { if (e.codigo === 'nao-existe') l.playlist = null; else if (e.codigo !== 'disco-fora') console.error('fila', e.codigo ?? e); });
    return this.listas;
  }

  /* ---------- começo e fim ---------- */
  retomar() { this._avisar(null, [], { tudo: true }); for (const l of this.meus()) this._sugerir(l); this.andar(); }
  outraBiblioteca() { this._semEspera(); for (const c of this.ativos.values()) c.abort(); }
  mudouDisco() { if (this.disponivel()) { this._semEspera(); this.andar(); } this._avisar(); }
  async encerrar() {
    this.encerrada = true;
    clearTimeout(this._p); clearTimeout(this._e); clearTimeout(this._t);
    const l = [...this.ativos.values()];
    for (const c of l) c.abort();
    await Promise.all(l.map((c) => c.fim));
    await this.listas;
    clearTimeout(this._t);
    if (this.d.lotes.length || fs.existsSync(this.arquivo)) await this._guardar(true);
  }
}
