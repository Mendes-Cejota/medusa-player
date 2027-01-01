// Baixar uma playlist: lê a lista, reconhece o que a pessoa já tem, sugere os gêneros e entrega para a fila.
import fsp from 'node:fs/promises';
import { lerEntrada, seguirCurto } from '../download/link.js';
import { lerLista } from '../download/lista.js';
import { lerNomes } from '../download/nomes.js';
import { tituloLimpo } from '../download/achar.js';
import { sugerir } from '../download/generos.js';
import { bytesDe, taxaDe } from '../download/fila.js';
import { chave } from './nomes.js';
import { LIMITOU } from '../download/controle.js';
import { nomesDaMusica, chaveArtista, limparArtista } from '../interface/js/artistas.js';

const erro = (codigo, extra) => Object.assign(new Error(codigo), { codigo, ...extra });
const CASAS = /(^|\.)(ytimg\.com|googleusercontent\.com|ggpht\.com|sndcdn\.com)$/;

// Capinhas da lista. Só saem dos endereços dos próprios sites, poucas de cada vez, e ficam só na memória.
export class Miniaturas {
  constructor({ buscar = fetch, juntas = 6, maximo = 600, parado = () => false } = {}) { Object.assign(this, { buscar, juntas, maximo, parado, urls: new Map(), prontas: new Map(), fila: [], n: 0 }); }
  lembrar(itens) { for (const x of itens) if (x.videoId && x.capa) this.urls.set(x.videoId, x.capa); }
  _url(id) { return this.urls.get(id) ?? (/^[\w-]{11}$/.test(id) ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null); }
  async de(id) {
    if (this.prontas.has(id)) return this.prontas.get(id);
    const url = this._url(id);
    // Com o YouTube limitando a internet, nem as imagens dele são pedidas.
    if (!url || (/(^|\.)(ytimg|ggpht)\.com\//.test(url.replace(/^https:\/\//, '')) && this.parado())) return null;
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
  constructor(op) { Object.assign(this, { buscar: fetch }, op); this.atual = null; this.n = 0; this.seguindo = new Set(); }

  /** Diz o que a pessoa colou, sem ler nada do site. O link curto é seguido aqui. */
  async entrada(texto) {
    let e = lerEntrada(texto);
    if (e.curto) e = await seguirCurto(e.curto, this.youtube.buscar, lerEntrada);
    if (e.erro) throw erro(e.erro);
    return { musica: e.musica?.url ?? null, lista: e.lista ?? null };
  }
  cancelar() { const a = this.atual; this.atual = null; a?.c.abort(); if (a?.nomes) this.aoLargar?.(); }
  // Ao fechar o app ou trocar de biblioteca, para também as que já estão na fila e ainda recebiam os nomes.
  parar() { this.cancelar(); for (const a of this.seguindo) a.c.abort(); this.seguindo.clear(); }

  async ler(texto) {
    const { lista } = await this.entrada(texto);
    if (!lista) throw erro('link-invalido');
    if (lista.nomes) return this._nomes({ site: lista.site, mix: false, album: lista.album, so: lista.tipo === 'musica' }, (sinal) => lerNomes({ lista, buscar: this.buscar, sinal }));
    this.cancelar();
    const a = { id: ++this.n, lista, c: new AbortController(), cabeca: null, itens: [], lido: false }, b = this.bib(), comparar = b.comparador(), indice = b.indice();
    this.atual = a;
    // Quem canta, com o que há na biblioteca.
    const decidir = (x) => { if (x.pistas && !x.motivo && x.titulo) Object.assign(x, { artistas: undefined, producao: undefined, confira: undefined }, b.quemCanta(x, indice)); return x; };
    let junta = {}, relogio = null;
    const vale = () => this.atual === a;
    const mandar = () => { clearTimeout(relogio); relogio = null; if (vale() && Object.keys(junta).length) { this.mandar({ id: a.id, ...junta }); } junta = {}; };
    const por = (p) => { for (const [k, v] of Object.entries(p)) junta[k] = Array.isArray(v) ? [...(junta[k] ?? []), ...v] : v; relogio ??= setTimeout(mandar, 120); };
    const publico = (x) => { x.tenho = x.lendo ? null : comparar(x)?.id ?? null; const { capa, numero, url, canal, pistas, ...y } = x; return { ...y, baixavel: Boolean(url) }; };
    (async () => {
      const f = await fsp.statfs(b.raiz).catch(() => null);
      por({ espaco: { livre: f ? f.bavail * f.bsize : null, ...taxaDe(this.formato()) } });
      await lerLista({ youtube: this.youtube, lista, sinal: a.c.signal, aoChegar: (p) => {
        for (const x of [...(p.itens ?? []), ...(p.mudou ?? [])]) decidir(x);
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
      por({ erro: e.codigo ?? 'erro', detalhe: e.detalhe ?? (e.codigo ? undefined : e.message), ...(LIMITOU.has(e.codigo) ? { ate: this.youtube.controle?.situacao()?.ate } : {}), lido: a.lido });
      mandar();
    });
    return { id: a.id, lista: { site: lista.site, mix: lista.mix } };
  }

  // Lista de nomes: lê, mostra e procura cada música no YouTube, aos poucos.
  _nomes(lista, ler) {
    this.cancelar();
    const a = { id: ++this.n, lista, nomes: true, c: new AbortController(), cabeca: null, itens: [], lido: false, completa: true, opcoes: new Map() }, b = this.bib(), comparar = b.comparador();
    this.atual = a;
    const vale = () => this.atual === a, mandar = (p) => { if (vale()) this.mandar({ id: a.id, ...p }); };
    // Já tenho? Vale o nome completo, ou o nome sem os convidados e com o primeiro artista.
    a.tenho = (x) => comparar(x)?.id ?? comparar({ titulo: tituloLimpo(x.titulo), artista: x.principal, duracao: x.duracao })?.id ?? null;
    a.publico = (x) => { x.tenho = a.tenho(x); const { url, capa, numero, canal, ...y } = x; return { ...y, baixavel: Boolean(url), nOpcoes: a.opcoes.get(x.i)?.length ?? 0 }; };
    (async () => {
      const r = await ler(a.c.signal);
      if (!vale()) return;
      const f = await fsp.statfs(b.raiz).catch(() => null);
      a.cabeca = { titulo: r.titulo, site: lista.site, album: lista.album, mix: false, total: r.total, artista: r.artista, so: lista.so };
      const vistos = new Set();
      a.itens = r.itens.map((x, i) => {
        const artista = x.artistas.join(', '), k = `${chave(artista)}|${chave(x.titulo)}`, rep = vistos.has(k);
        vistos.add(k);
        return { i, videoId: null, url: null, titulo: x.titulo, artista, artistas: x.artistas, principal: x.artistas[0] ?? '', album: x.album, duracao: x.duracao, ...(x.faixa ? { faixa: x.faixa } : {}), ...(x.isrc ? { isrc: x.isrc } : {}), ...(x.incerto ? { incerto: true } : {}), genero: '', capa: '', motivo: x.motivo ?? (rep ? 'repetida' : null), certeza: null, achado: null, daLista: true };
      });
      a.lido = true;
      const itens = a.itens.map(a.publico), procurar = a.itens.filter((x) => !x.motivo && !x.tenho);
      a.busca = this.achador.procurar(procurar, { sinal: a.c.signal, aoMudar: () => mandar({ busca: a.busca.estado() }), aoAchar: (x, v) => { this._achou(a, x, v); mandar({ mudou: [a.publico(x)], busca: a.busca.estado() }); } });
      mandar({ espaco: { livre: f ? f.bavail * f.bsize : null, ...taxaDe(this.formato()) }, cabeca: a.cabeca, itens, leitura: { lidas: itens.length, total: r.total }, lido: true, completa: true, busca: a.busca.estado() });
      const musicas = Object.values(b.dados.musicas);
      sugerir({ itens: a.itens.filter((x) => !x.motivo).map((x) => ({ i: x.i, artista: x.principal, genero: '' })), musicas, meus: [...new Set(musicas.map((m) => m.genero).filter(Boolean))], mb: this.mb, idioma: this.idioma(), vale,
        aoAchar: (l) => { for (const { i, genero } of l) a.itens[i].sugestao = genero; mandar({ generos: l }); } }).then(() => mandar({ generosProntos: true }), (e) => console.error('generos', e.message));
      await a.busca.fim;
      a.buscou = !a.c.signal.aborted;
      mandar({ busca: { ...a.busca.estado(), fim: true } });
    })().catch((e) => {
      if (!vale() || e.codigo === 'cancelado') return;
      if (!e.codigo) console.error('nomes', e);
      mandar({ erro: e.codigo ?? 'erro', detalhe: e.detalhe ?? (e.codigo ? undefined : e.message), lido: a.lido });
    });
    return { id: a.id, lista: { site: lista.site, mix: false, nomes: true } };
  }
  _achou(a, x, { certeza, melhor, opcoes, virado }) {
    if (x.certeza === 'sua') return;
    if (virado) { Object.assign(x, { titulo: x.principal, artista: x.titulo, principal: x.titulo }); x.artistas = [x.artista]; }
    a.opcoes.set(x.i, opcoes);
    this._por(x, certeza, melhor);
  }
  _por(x, certeza, c) {
    Object.assign(x, { certeza, achado: c ? { titulo: c.titulo, canal: c.canal, duracao: c.duracao } : null, videoId: c?.videoId ?? null, url: c ? c.url ?? `https://www.youtube.com/watch?v=${c.videoId}` : null, capa: c ? c.capa || (/^[\w-]{11}$/.test(c.videoId) ? `https://i.ytimg.com/vi/${c.videoId}/mqdefault.jpg` : '') : '' });
    if (!(x.duracao > 0) && c && certeza !== 'nao') x.duracaoAchada = c.duracao;
    if (c) this.miniaturas.lembrar([x]);
  }
  _dela(id, i) { const a = this.atual, x = a?.nomes && a.id === id && Number.isInteger(i) ? a.itens[i] : null; if (!x) throw erro('pedido-invalido'); return { a, x }; }
  opcoes(id, i) { const { a, x } = this._dela(id, i); return { opcoes: (a.opcoes.get(i) ?? []).map(({ videoId, titulo, canal, duracao }) => ({ videoId, titulo, canal, duracao })), atual: x.videoId }; }
  /** A pessoa escolheu uma das opções, ou colou outro link. */
  async trocar(id, i, { videoId, link } = {}) {
    const { a, x } = this._dela(id, i), c = videoId ? (a.opcoes.get(i) ?? []).find((o) => o.videoId === videoId) : await this.achador.doLink(link, a.c.signal);
    if (!c) throw erro('pedido-invalido');
    if (this.atual !== a) throw erro('cancelado');
    const l = a.opcoes.get(i) ?? [];
    if (!l.some((o) => o.videoId === c.videoId)) a.opcoes.set(i, [c, ...l].slice(0, 5));
    this._por(x, 'sua', c);
    this.achador.lembrar(x, c);
    return a.publico(x);
  }
  pausarBusca(id, sim) { const a = this.atual; if (!a?.busca || a.id !== id) throw erro('pedido-invalido'); if (sim) a.busca.pausar(); else a.busca.continuar(); return a.busca.estado(); }

  // O passo "Álbuns e artistas": o que é novo só passa a existir quando a primeira música chegar.
  async _separar(q, nome, b) {
    if (!q || typeof q !== 'object') return null;
    const s = { album: ['cada', 'um'].includes(q.album) ? q.album : null, destinos: {}, fotos: {} };
    const jpg = (f) => { if (!(f instanceof Uint8Array)) return null; if (f.length > 3e6 || f[0] !== 0xff || f[1] !== 0xd8) throw erro('foto-invalida'); return Buffer.from(f); };
    for (const [ref, a] of Object.entries(q.albuns ?? {}).slice(0, 5000)) {
      if (a.id) { if (!b.dados.albuns[a.id]) throw erro('nao-existe'); s.destinos[ref] = { id: a.id, nome: b.dados.albuns[a.id].nome }; continue; }
      const n = nome(a.nome ?? ''), f = jpg(a.foto);
      if (n) s.destinos[ref] = { nome: n, ...(f ? { foto: await b.guardarFoto(f) } : {}) };
    }
    for (const [n, f] of Object.entries(q.fotos ?? {}).slice(0, 5000)) { const k = chaveArtista(limparArtista(nome(n))), g = jpg(f); if (k && g) s.fotos[k] = await b.guardarFoto(g); }
    return s;
  }
  _doPasso2(x, q, s, nome) {
    const canal = x.canal ? { canal: x.canal } : {};
    const sobre = { ...canal, ...(x.producao?.length ? { producao: x.producao } : {}), ...(x.confira ? { confira: true } : {}) };
    if (!s) return { ...sobre, ...(x.artistas?.length ? { artistas: x.artistas } : {}) };
    // Uma lista: a pessoa marcou um por um, e todos ficam confirmados. Um nome só é o principal.
    const escolhidos = q.artistas && Object.hasOwn(q.artistas, x.i) && Array.isArray(q.artistas[x.i]) ? q.artistas[x.i].slice(0, 10).map((n) => limparArtista(nome(n))).filter(Boolean) : null;
    const meu = !escolhidos && q.artistas && Object.hasOwn(q.artistas, x.i) ? limparArtista(nome(q.artistas[x.i])) : '';
    const deles = nomesDaMusica({ artista: x.artista, artistas: x.artistas, titulo: '' }), l = escolhidos?.length ? escolhidos : meu ? [meu, ...deles.slice(1).filter((n) => chaveArtista(n) !== chaveArtista(meu))] : deles;
    const ref = s.album && q.doAlbum && Object.hasOwn(q.doAlbum, x.i) ? q.doAlbum[x.i] : undefined;
    if (meu || escolhidos?.length) delete sobre.confira;
    return { ...sobre, artistas: l, ...(escolhidos?.length ? { artista: l.join(', '), principal: l[0], artistaMeu: true, marcados: true } : meu ? { artista: l.join(', '), principal: meu, artistaMeu: true } : {}), ...(ref === '' ? { semAlbum: true } : typeof ref === 'string' && s.destinos[ref] ? { destino: ref } : {}) };
  }

  /** Confere tudo o que a tela mandou e põe na fila. */
  async comecar(id, r) {
    const a = this.atual, b = this.bib();
    if (!a || a.id !== id || !a.lido) throw erro('pedido-invalido');
    await b.exigirDisco();
    const nome = (s) => { if (typeof s !== 'string' || s.length > 200) throw erro('pedido-invalido'); return s.replace(/[\u0000-\u001f]/g, ' ').trim(); };
    if (!['auto', 'um', 'geral'].includes(r?.modo) || !Array.isArray(r.marcadas)) throw erro('pedido-invalido');
    const separar = await this._separar(r.separar, nome, b);
    const marcadas = new Set(r.marcadas), genero = r.modo === 'um' ? nome(r.genero ?? '') : null, itens = [];
    for (const x of a.itens) {
      const quer = marcadas.has(x.i) && x.url;
      // Numa lista de nomes, o que ficou sem par aparece no resumo do fim.
      const fora = a.nomes && !quer && !x.tenho && !x.motivo && (!x.certeza || ['nao', 'confira'].includes(x.certeza)) ? (x.certeza === 'confira' ? 'confira' : x.certeza ? 'nao-achei' : 'nao-procurei') : null;
      if (!quer && !x.tenho && !fora) continue;
      const dela = r.generos && Object.hasOwn(r.generos, x.i) ? nome(r.generos[x.i]) : undefined;
      itens.push({ i: x.i, videoId: x.videoId, url: x.url, titulo: x.titulo, artista: x.artista, album: x.album, duracao: x.duracao || x.duracaoAchada || 0, ...(x.daLista ? { daLista: true, principal: x.principal } : {}), ...(x.faixa ? { faixa: x.faixa } : {}), capa: x.capa, doSite: x.genero,
        ...(quer ? { estado: 'fila', ...(x.tenho ? { denovo: true } : {}) } : fora ? { estado: 'fora', motivo: fora } : { estado: 'tenho', musica: x.tenho }),
        ...this._doPasso2(x, r.separar, separar, nome),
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
    try { lote = await this.fila.juntar({ cabeca: { ...a.cabeca, titulo: a.cabeca.titulo || 'Playlist' }, itens, modo: r.modo, genero, playlist, letras: r.letras === true, separar }); } catch (e) { this.atual ??= a; throw e; }
    if (a.completa) { a.c.abort(); if (a.nomes) this.aoLargar?.(); }
    else {
      this.fila.completar(lote, a.itens.filter((x) => !x.lendo));
      // A leitura pode ter acabado enquanto a fila era gravada.
      if (a.acabou) this.fila.completou(lote); else { a.lote = lote; this.seguindo.add(a); }
    }
    return { lote };
  }
}
