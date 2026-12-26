// Baixar uma playlist: lê a lista, reconhece o que a pessoa já tem, sugere os gêneros e entrega para a fila.
import fsp from 'node:fs/promises';
import { lerEntrada, seguirCurto } from '../download/link.js';
import { lerLista } from '../download/lista.js';
import { sugerir } from '../download/generos.js';
import { bytesDe, taxaDe } from '../download/fila.js';

const erro = (codigo, extra) => Object.assign(new Error(codigo), { codigo, ...extra });
const CASAS = /(^|\.)(ytimg\.com|googleusercontent\.com|ggpht\.com|sndcdn\.com)$/;

// Capinhas da lista. Só saem dos endereços dos próprios sites, poucas de cada vez, e ficam só na memória.
export class Miniaturas {
  constructor({ buscar = fetch, juntas = 6, maximo = 600 } = {}) { Object.assign(this, { buscar, juntas, maximo, urls: new Map(), prontas: new Map(), fila: [], n: 0 }); }
  lembrar(itens) { for (const x of itens) if (x.videoId && x.capa) this.urls.set(x.videoId, x.capa); }
  _url(id) { return this.urls.get(id) ?? (/^[\w-]{11}$/.test(id) ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null); }
  async de(id) {
    if (this.prontas.has(id)) return this.prontas.get(id);
    const url = this._url(id);
    if (!url) return null;
    const p = this._vez(async () => {
      const u = new URL(url);
      if (u.protocol !== 'https:' || !CASAS.test(u.hostname)) return null;
      const r = await this.buscar(u, { signal: AbortSignal.timeout(15000) }), tipo = r.headers.get('content-type') ?? '';
      if (!r.ok || !/^image\/(jpeg|png|webp)/.test(tipo)) return null;
      const dados = Buffer.from(await r.arrayBuffer());
      return dados.length < 3e6 ? { dados, tipo: tipo.split(';')[0] } : null;
    }).catch(() => null);
    this.prontas.set(id, p);
    if (this.prontas.size > this.maximo) this.prontas.delete(this.prontas.keys().next().value);
    // Falhou: tenta de novo na próxima vez que aparecer.
    p.then((x) => { if (!x) this.prontas.delete(id); });
    return p;
  }
  async _vez(f) {
    if (this.n >= this.juntas) await new Promise((ok) => this.fila.push(ok)); else this.n++;
    try { return await f(); } finally { const s = this.fila.shift(); if (s) s(); else this.n--; }
  }
}

export class Playlists {
  /** @param {{youtube: object, fila: object, mb: object, bib: () => object, idioma: () => string, formato: () => string, mandar: (p: object) => void, miniaturas: Miniaturas}} op */
  constructor(op) { Object.assign(this, op); this.atual = null; this.n = 0; this.seguindo = new Set(); }

  /** Diz o que a pessoa colou, sem ler nada do site. O link curto é seguido aqui. */
  async entrada(texto) {
    let e = lerEntrada(texto);
    if (e.curto) e = await seguirCurto(e.curto, this.youtube.buscar, lerEntrada);
    if (e.erro) throw erro(e.erro);
    return { musica: e.musica?.url ?? null, lista: e.lista ?? null };
  }
  cancelar() { const a = this.atual; this.atual = null; a?.c.abort(); }
  // Ao fechar o app ou trocar de biblioteca, para também as que já estão na fila e ainda recebiam os nomes.
  parar() { this.cancelar(); for (const a of this.seguindo) a.c.abort(); this.seguindo.clear(); }

  async ler(texto) {
    const { lista } = await this.entrada(texto);
    if (!lista) throw erro('link-invalido');
    this.cancelar();
    const a = { id: ++this.n, lista, c: new AbortController(), cabeca: null, itens: [], lido: false }, b = this.bib(), comparar = b.comparador();
    this.atual = a;
    let junta = {}, relogio = null;
    const vale = () => this.atual === a;
    const mandar = () => { clearTimeout(relogio); relogio = null; if (vale() && Object.keys(junta).length) { this.mandar({ id: a.id, ...junta }); } junta = {}; };
    const por = (p) => { for (const [k, v] of Object.entries(p)) junta[k] = Array.isArray(v) ? [...(junta[k] ?? []), ...v] : v; relogio ??= setTimeout(mandar, 120); };
    const publico = (x) => { x.tenho = x.lendo ? null : comparar(x)?.id ?? null; const { capa, numero, url, ...y } = x; return { ...y, baixavel: Boolean(url) }; };
    (async () => {
      const f = await fsp.statfs(b.raiz).catch(() => null);
      por({ espaco: { livre: f ? f.bavail * f.bsize : null, ...taxaDe(this.formato()) } });
      await lerLista({ youtube: this.youtube, lista, sinal: a.c.signal, aoChegar: (p) => {
        if (a.lote) { if (p.mudou) { this.miniaturas.lembrar(p.mudou); this.fila.completar(a.lote, p.mudou); } return; }
        if (!vale()) return;
        if (p.plana) { a.lido = true; por({ lido: true }); }
        if (p.cabeca) { a.cabeca = p.cabeca; por({ cabeca: p.cabeca }); }
        for (const k of ['itens', 'mudou']) if (p[k]) { if (k === 'itens') a.itens.push(...p[k]); this.miniaturas.lembrar(p[k]); por({ [k]: p[k].map(publico) }); }
      } });
      a.acabou = true;
      if (a.lote) { this.seguindo.delete(a); this.fila.completou(a.lote); return; }
      if (!vale()) return;
      a.completa = true;
      por({ completa: true });
      mandar();
      // Os gêneros vêm depois, em segundo plano. Dá para começar a baixar sem esperar.
      const musicas = Object.values(b.dados.musicas);
      await sugerir({ itens: a.itens.filter((x) => !x.motivo), musicas, meus: [...new Set(musicas.map((m) => m.genero).filter(Boolean))], mb: this.mb, idioma: this.idioma(), vale,
        aoAchar: (l) => { for (const { i, genero } of l) a.itens[i].sugestao = genero; por({ generos: l }); } });
      por({ generosProntos: true });
      mandar();
    })().catch((e) => {
      a.acabou = true;
      if (a.lote) { this.seguindo.delete(a); this.fila.completou(a.lote); return; }
      if (!vale() || e.codigo === 'cancelado') return;
      // Já deu para ler uma parte: ela continua valendo, com o aviso.
      if (!e.codigo) console.error('lista', e);
      a.lido = a.itens.some((x) => !x.motivo);
      por({ erro: e.codigo ?? 'erro', detalhe: e.detalhe ?? (e.codigo ? undefined : e.message), lido: a.lido });
      mandar();
    });
    return { id: a.id, lista: { site: lista.site, mix: lista.mix } };
  }

  /** Confere tudo o que a tela mandou e põe na fila. */
  async comecar(id, r) {
    const a = this.atual, b = this.bib();
    if (!a || a.id !== id || !a.lido) throw erro('pedido-invalido');
    await b.exigirDisco();
    const nome = (s) => { if (typeof s !== 'string' || s.length > 200) throw erro('pedido-invalido'); return s.replace(/[\u0000-\u001f]/g, ' ').trim(); };
    if (!['auto', 'um', 'geral'].includes(r?.modo) || !Array.isArray(r.marcadas)) throw erro('pedido-invalido');
    const marcadas = new Set(r.marcadas), genero = r.modo === 'um' ? nome(r.genero ?? '') : null, itens = [];
    for (const x of a.itens) {
      const quer = marcadas.has(x.i) && x.url;
      if (!quer && !x.tenho) continue;
      const dela = r.generos && Object.hasOwn(r.generos, x.i) ? nome(r.generos[x.i]) : undefined;
      itens.push({ i: x.i, videoId: x.videoId, url: x.url, titulo: x.titulo, artista: x.artista, album: x.album, duracao: x.duracao, ...(x.faixa ? { faixa: x.faixa } : {}), capa: x.capa, doSite: x.genero,
        ...(quer ? { estado: 'fila', ...(x.tenho ? { denovo: true } : {}) } : { estado: 'tenho', musica: x.tenho }),
        ...(dela !== undefined ? { genero: dela, de: 'pessoa', sugestao: x.sugestao || null } : x.sugestao !== undefined ? { genero: x.sugestao, de: 'sugestao', sugestao: x.sugestao || null } : {}) });
    }
    if (!itens.some((x) => x.estado === 'fila')) throw erro('lista-nada-marcado');
    const precisa = itens.reduce((n, x) => n + (x.estado === 'fila' ? bytesDe(x.duracao, this.formato()) : 0), 0), f = await fsp.statfs(b.raiz).catch(() => null), livre = f ? f.bavail * f.bsize : Infinity;
    if (precisa * 1.05 > livre && r.mesmoAssim !== true) return { falta: true, precisa, livre };
    let playlist = null;
    if (r.playlist) {
      const n = nome(r.playlist.nome) || a.cabeca.titulo || 'Playlist', ja = b.acharPlaylist(n);
      if (ja && !['juntar', 'outra'].includes(r.playlist.se)) return { existe: { nome: ja.nome, total: ja.musicas.length } };
      if (ja && r.playlist.se === 'outra') { let i = 2; while (b.acharPlaylist(`${n} ${i}`)) i++; playlist = { nome: `${n} ${i}` }; } else playlist = ja ? { nome: ja.nome, id: ja.id } : { nome: n };
    }
    // Os nomes que ainda não chegaram vão direto para a fila.
    this.atual = null;
    let lote;
    try { lote = await this.fila.juntar({ cabeca: { ...a.cabeca, titulo: a.cabeca.titulo || 'Playlist' }, itens, modo: r.modo, genero, playlist, letras: r.letras === true }); } catch (e) { this.atual ??= a; throw e; }
    if (a.completa) a.c.abort();
    else {
      this.fila.completar(lote, a.itens.filter((x) => !x.lendo));
      // A leitura pode ter acabado enquanto a fila era gravada.
      if (a.acabou) this.fila.completou(lote); else { a.lote = lote; this.seguindo.add(a); }
    }
    return { lote };
  }
}
