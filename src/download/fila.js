// Fila de playlists: baixa aos poucos, espera quando o site pede e continua de onde parou, mesmo depois de fechar o app.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { gravarSeguro } from '../principal/arquivos.js';
import { classificar } from './youtube.js';
import { separarDono, motivoCurto } from './lista.js';
import { nomesDaMusica, chaveArtista } from '../interface/js/artistas.js';
import { converter, nomeDaFamilia, sugerir } from './generos.js';

const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
const SEG = 1000;
// Cada pedido de espera do site dura mais do que o anterior. Uma música que baixa zera a conta.
const ESPERAS = { site: [60, 120, 300, 600, 1200, 1800], internet: [10, 20, 40, 60, 120, 300] };
const PEDIU_ESPERA = new Set(['site-espere', 'sc-espere', 'youtube-bloqueou']);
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
   *   idioma: () => string, avisar: (p: object) => void, letras: (ids: string[]) => void, intervalo?: number, juntas?: number, unidade?: number}} op
   */
  constructor(op) {
    Object.assign(this, { intervalo: 3000, juntas: 2, unidade: SEG, letras: () => {} }, op);
    this.arquivo = path.join(this.pasta, 'fila-baixar.json');
    this.d = { versao: 1, pausada: null, lotes: [] };
    for (const p of [this.arquivo, `${this.arquivo}.anterior`]) {
      try { const d = JSON.parse(fs.readFileSync(p, 'utf8')); if (valida(d)) { this.d = d; break; } } catch { /* não há fila guardada */ }
    }
    // O app fechou no meio: o que estava baixando volta para a fila.
    for (const l of this.d.lotes) for (const x of l.itens) if (x.estado === 'baixando') x.estado = 'fila';
    this.ativos = new Map(); this.espera = null; this.vezes = 0; this.ultimo = 0; this.encerrada = false; this.listas = Promise.resolve(); this._vez = Promise.resolve();
  }

  /* ---------- o que a tela vê ---------- */
  _item(x) { return { i: x.i, videoId: x.videoId, titulo: x.titulo, artista: x.artista, duracao: x.duracao, estado: x.estado, parte: x.parte ?? 0, motivo: x.motivo ?? null, genero: x.genero ?? null, de: x.de ?? null, sugestao: x.sugestao ?? null, musica: x.musica ?? null }; }
  _lote(l, itens = l.itens) { return { id: l.id, titulo: l.titulo, site: l.site, album: l.album, modo: l.modo, genero: l.genero, criar: Boolean(l.playlist), letras: l.letras, estado: l.estado, conta: contar(l), itens: itens.map((x) => this._item(x)) }; }
  meus() { return this.d.lotes.filter((l) => l.bib === this.idBib()); }
  situacao() {
    const m = this.meus(), anda = m.some((l) => l.estado === 'andando');
    const espera = !anda || this.d.pausada ? null : !this.disponivel() ? { motivo: 'disco' } : this.espera ? { motivo: this.espera.motivo } : null;
    return { pausada: anda ? this.d.pausada : null, espera, faltam: m.reduce((n, l) => n + (l.estado === 'andando' ? contar(l).faltam : 0), 0) };
  }
  ver() { return { ...this.situacao(), lotes: this.meus().map((l) => this._lote(l)) }; }
  _avisar(l, itens = [], extra = {}) { if (!this.encerrada) this.avisar({ ...this.situacao(), ...(l ? { lote: this._lote(l, itens) } : {}), ...extra }); }
  /** Há músicas para baixar agora? Pausada pela pessoa não conta. */
  ocupada() { return this.ativos.size > 0 || (!this.d.pausada && this.disponivel() && this.situacao().faltam > 0); }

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
  achar(id) { const l = this.d.lotes.find((x) => x.id === id); if (!l) throw erro('nao-existe'); return l; }
  // Só as que ainda esperam. O que a pessoa escolhe nunca é trocado por uma sugestão.
  trocarGenero(id, quais, genero) {
    const l = this.achar(id), certos = new Set(quais), m = l.itens.filter((x) => certos.has(x.i) && x.estado === 'fila');
    for (const x of m) Object.assign(x, { genero, de: 'pessoa' });
    this._guardar();
    this._avisar(l, m);
    return m.length;
  }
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
    } else { await this._naPlaylist(l, true); if (l.letras && novas.length) this.letras(novas); }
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
    for (const l of this.meus()) {
      if (l.estado !== 'andando') continue;
      const livres = l.itens.filter((x) => x.estado === 'fila' && !this.ativos.has(x)), x = livres.find((y) => !y.tentativas) ?? livres[0];
      // As que falharam só voltam quando as outras terminarem.
      if (x && (!x.tentativas || !l.itens.some((y) => this.ativos.has(y) && !y.tentativas))) return [l, x];
      if (l.itens.some((y) => this.ativos.has(y)) || x) return null;
      this._terminar(l);
    }
    return null;
  }
  andar() {
    clearTimeout(this._p);
    while (!this.encerrada && !this.d.pausada && !this.espera && this.disponivel() && this.bib() && this.ativos.size < this.juntas) {
      const falta = this.ultimo + this.intervalo - Date.now();
      if (falta > 0 && this.meus().some((l) => l.estado === 'andando')) { this._p = setTimeout(() => this.andar(), falta); return; }
      const p = this._proxima();
      if (!p) return;
      this.ultimo = Date.now();
      const [l, x] = p, c = new AbortController();
      this.ativos.set(x, c);
      c.fim = this._uma(l, x, c.signal).catch((e) => this._falhou(l, x, e, c)).finally(() => { this.ativos.delete(x); this._guardar(x.estado === 'pronta'); this._avisar(l, [x]); this.andar(); });
    }
  }
  async _uma(l, x, sinal) {
    const b = this.bib(), y = this.youtube;
    Object.assign(x, { estado: 'baixando', parte: 0, motivo: null });
    this._avisar(l, [x]);
    await b.exigirDisco();
    const tem = (q) => { const m = x.denovo ? null : b.acharIgual(q); if (!m) return false; Object.assign(x, { estado: 'tenho', musica: m.id, parte: 1 }); return true; };
    if (tem(x)) return this._naPlaylist(l);
    const pasta = await y.pastaNova();
    try {
      const guardada = path.join(pasta, 'site.json'), info = await y.info(x.url, { sinal, guardar: guardada });
      // De uma lista de nomes, valem o nome, o artista e o álbum da lista.
      let titulo = x.daLista || (l.album && l.site === 'youtube') ? x.titulo : info.site === 'soundcloud' ? separarDono(info.titulo, info.artista) : info.titulo;
      // O que a pessoa escolheu, ou a lista de nomes, vale. No resto, decide pelo que o site disse agora.
      const doAlbum_ = l.album && l.site === 'youtube', p = info.pistas ?? { doSite: null, lados: null, canal: '' };
      const q = x.artistaMeu || (x.daLista && x.artista) ? { titulo, ...b.artistasCertos({ artista: x.artista, artistas: x.artistas, producao: x.producao, titulo, meu: x.artistaMeu }) }
        : b.quemCanta({ ...info, titulo, pistas: doAlbum_ ? { ...p, doSite: p.doSite ?? [info.artista || x.artista], lados: null } : info.pistas ?? { doSite: [info.artista || x.artista].filter(Boolean), lados: null, canal: '' } });
      titulo = q.titulo;
      const { artista, artistas: todos } = q, sobre = { ...(q.producao ? { producao: q.producao } : {}), ...(q.meu ? { meu: true } : q.confira ? { confira: true } : {}) };
      Object.assign(x, { titulo, artista, duracao: info.duracao || x.duracao });
      if (tem({ videoId: info.videoId, titulo, artista, duracao: info.duracao })) return this._naPlaylist(l);
      const [genero, capa] = [await this._generoDe(l, x, info), await y.capa(info, pasta)];
      const artistas = new Set(l.itens.map((i) => chaveArtista(nomesDaMusica(i)[0])).filter(Boolean));
      const { album, faixa, destino } = this._albumDoItem(l, x, info, artistas);
      const meta = { titulo, artista, artistas: todos, ...sobre, album, genero, ano: info.ano, ...(faixa ? { faixa } : {}) };
      const doAlbum = b.dados.albuns[destino.id]?.artista ?? destino.artista;
      let ultimo = 0;
      const r = await y.baixar({ info, meta: { ...meta, artistaAlbum: doAlbum === '*' ? VARIOS[this.idioma()] ?? VARIOS['pt-BR'] : doAlbum || todos[0] || artista }, formato: this.formato(), capa, pasta, sinal, respostaDoSite: guardada,
        aoProgresso: (p) => { x.parte = p.fase === 'baixando' ? p.parte * 0.85 : 0.85 + p.parte * 0.14; const n = Math.floor(x.parte * 100); if (n !== ultimo) { ultimo = n; this._avisar(l, [x]); } } });
      if (sinal.aborted) throw erro('cancelado');
      const nova = await b.adicionarArquivo(r.arquivo, { ...meta, destino, geral: !genero, duracao: r.duracao, videoId: info.videoId, capa: Boolean(capa), lote: true, deNovo: Boolean(x.denovo) });
      Object.assign(x, { estado: 'pronta', musica: nova.id, parte: 1, genero: this._generoFinal(l, genero) });
      this.vezes = 0;
      await this._naPlaylist(l);
    } catch (e) {
      if (e.codigo !== 'repetida') throw e;
      Object.assign(x, { estado: 'tenho', musica: e.id, parte: 1 });
      await this._naPlaylist(l);
    } finally { await fsp.rm(pasta, { recursive: true, force: true }).catch(() => {}); }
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
    if (PEDIU_ESPERA.has(k)) return this._esperar('site', 'site');
    if (k === 'sem-internet') {
      x.quedas = (x.quedas ?? 0) + 1;
      // Se só esta não responde, e as outras baixam, o problema é dela.
      if (x.quedas < 4) return this._esperar('internet', 'internet');
    }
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
      if (l.letras && novas.length) this.letras(novas.map((x) => x.musica));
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
