// Biblioteca: o áudio existe uma vez só; álbuns e playlists apenas apontam para ele.
import fsp from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { precisaNumerar } from '../interface/js/fila-tocador.js';
import { parseFile } from 'music-metadata';
import { chaveArtista, limparArtista, separarArtistas, seguir, indiceArtistas, convidados, chaveTitulo, duracaoIgual } from '../interface/js/artistas.js';
import * as S from './sincronizar.js';
import * as M from './modificar.js';
import { quemCanta } from '../download/quem-canta.js';
import { limparNome, chave, nomeLivre, nomeDoArquivo } from './nomes.js';
import { gravarSeguro, existe, moverSemSobrescrever } from './arquivos.js';

export const EXTENSOES = new Set(['.mp3', '.m4a', '.flac', '.ogg', '.opus', '.wav']);
// Os arquivos do app ficam em uma pasta oculta, dentro da biblioteca, para o HD funcionar em outro computador.
export const OCULTA = '.medusa';
const NOVO = [`${OCULTA}/library.json`, `${OCULTA}/library.anterior.json`];
export const VELHO = ['_library.json', '_library.anterior.json'];
const PASTAS = ['Generos', 'Albuns', 'Playlists'];
const SEM_ATALHO = new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EINVAL', 'EACCES', 'EIO']);

const novoId = () => crypto.randomBytes(6).toString('hex');
const erro = (codigo, extra) => Object.assign(new Error(codigo), { codigo, ...extra });
export const indiceVazio = () => ({ versao: 1, id: novoId(), musicas: {}, albuns: {}, playlists: {}, favoritos: [], historico: [] });

// O link de origem fica no comentário do arquivo, para reconhecer a música numa nova importação.
export function videoDasEtiquetas(r) {
  const l = Object.values(r.native ?? {}).flat().filter((x) => /comment|COMM|cmt/i.test(x.id)).map((x) => JSON.stringify(x.value));
  const s = l.join(' '), sc = /https:\/\/soundcloud\.com\/([\w-]+\/[\w-]+)/.exec(s);
  return /youtu\.be\/([\w-]{11})/.exec(s)?.[1] ?? (sc ? `sc:${sc[1].toLowerCase()}` : null);
}

// Quem produziu, no jeito que o próprio app escreve.
const produtoresDasEtiquetas = (r) => { const v = Object.values(r.native ?? {}).flat().find((x) => /(^|:)producer$/i.test(x.id))?.value; return typeof v === 'string' ? v.split(/\s*,\s*/).filter(Boolean) : []; };
// Todos os cantores, um por um, quando o arquivo diz.
const cantoresDasEtiquetas = (r) => { const v = Object.values(r.native ?? {}).flat().find((x) => /(^|:)artists$/i.test(x.id))?.value; return typeof v === 'string' && v.includes('; ') ? v.split(/\s*;\s*/).filter(Boolean).slice(0, 30) : []; };

// Número da faixa e do disco. O music-metadata mudou o nome destes campos: aceita os dois jeitos.
const numeros = (c) => ({ faixa: Number(c.trackNumber ?? c.track?.no) || 0, disco: Number(c.discNumber ?? c.disk?.no) || 0 });

export function indiceValido(d) {
  return d && typeof d === 'object' && d.musicas && d.albuns && d.playlists && Array.isArray(d.favoritos) && Array.isArray(d.historico);
}

// O primeiro índice que abre, entre o principal e a cópia anterior.
export async function lerIndice(raiz, nomes, fs = fsp) {
  let havia = false;
  for (const n of nomes) {
    const p = path.join(raiz, n);
    try {
      const d = JSON.parse(await fs.readFile(p, 'utf8'));
      havia = true;
      if (indiceValido(d)) return { dados: d, havia, quando: (await fs.stat(p)).mtimeMs };
    } catch (e) { if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') havia = true; }
  }
  return { dados: null, havia, quando: 0 };
}
export async function indiceDe(raiz, fs = fsp) {
  const a = await lerIndice(raiz, NOVO, fs), b = await lerIndice(raiz, VELHO, fs);
  return b.quando > a.quando ? b.dados : a.dados;
}

export class Biblioteca extends EventEmitter {
  /**
   * @param {object} op
   * @param {string} op.raiz pasta escolhida pela pessoa
   * @param {() => Promise<boolean>} [op.disponivel] confirma que o disco certo está montado
   * @param {(p: string) => Promise<void>} [op.lixeira]
   */
  constructor({ raiz, disponivel = async () => true, lixeira, fs = fsp, dados = null }) {
    super();
    this.raiz = raiz;
    this.disponivel = disponivel;
    this.lixeira = lixeira;
    this.fs = fs;
    this.dados = dados ?? indiceVazio();
    this.aceitaAtalhos = true;
    this.fechada = false;
    this._nomes = NOVO;
    this.pendente = false;
    this._vez = Promise.resolve();
    this._voltas = new Map();
  }

  // Enquanto um arquivo muda de nome, a música que está tocando continua sendo achada.
  ondeEsta(m) { const p = this._mudando?.get(m.id); return this.abs(p && !existsSync(this.abs(m.caminho)) ? p : m.caminho); }
  abs(rel) { return path.join(this.raiz, ...rel.split('/')); }

  // Uma alteração por vez.
  _emFila(f) {
    const p = this._vez.then(f);
    this._vez = p.catch(() => {});
    return p;
  }

  async exigirDisco() {
    if (this.fechada) throw erro('disco-fora');
    if (!(await this.disponivel())) throw erro('disco-fora');
    try {
      if (!(await this.fs.stat(this.raiz)).isDirectory()) throw erro('disco-fora');
    } catch { throw erro('disco-fora'); }
  }

  // Nunca usa "recursive": se a raiz sumiu, falha em vez de criar pasta em disco ausente.
  async _pasta(rel) {
    let atual = '';
    for (const parte of rel.split('/')) {
      atual = atual ? `${atual}/${parte}` : parte;
      try { await this.fs.mkdir(this.abs(atual)); } catch (e) {
        if (e.code === 'ENOENT') throw erro('disco-fora');
        if (e.code === 'EACCES' || e.code === 'EPERM' || e.code === 'EROFS') throw erro('sem-permissao');
        if (e.code !== 'EEXIST') throw e;
        if (!(await this.fs.stat(this.abs(atual))).isDirectory()) throw erro('nome-ocupado');
      }
    }
  }

  async abrir() {
    return this._emFila(async () => {
      await this.exigirDisco();
      for (const p of PASTAS) await this._pasta(p);
      const oculta = await this._prepararOculta(true);
      const novo = await lerIndice(this.raiz, NOVO, this.fs), velho = await lerIndice(this.raiz, VELHO, this.fs);
      const mexidas = [];
      let lido = novo.dados ?? velho.dados, sobra = null;
      if (novo.dados && velho.dados && JSON.stringify(novo.dados) !== JSON.stringify(velho.dados)) {
        // Os dois lugares, e diferentes: vale o mais novo, com o que só existe no outro. O outro fica guardado.
        const [base, outro] = velho.quando > novo.quando ? [velho.dados, novo.dados] : [novo.dados, velho.dados];
        sobra = structuredClone(outro);
        lido = base;
        mexidas.push(...(await this._juntar(base, outro)));
      }
      if (lido && !this.pendente) this.dados = lido;
      await M.terminarMudanca(this);
      this._nomes = oculta ? NOVO : VELHO;
      // Índice estragado nas duas cópias: guarda o original antes de recomeçar.
      for (const [x, nomes] of [[novo, NOVO], [velho, VELHO]]) {
        if (x.havia && !x.dados) await this.fs.rename(this.abs(nomes[0]), this.abs(`${oculta ? `${OCULTA}/` : '_'}library.estragado-${Date.now()}.json`)).catch(() => {});
      }
      if (oculta && velho.havia && !(await this._mudarDeLugar({ havia: Boolean(novo.dados), sobra }))) this._nomes = VELHO;
      for (const [tipo, e] of mexidas) if (this.dados[tipo][e.id] === e) await this._sincronizar(e);
      this._acertarArtistas();
      await this._salvar();
      await S.refazerAlbuns(this);
      await this._limparFotos();
      return this;
    });
  }

  nomeInterno(n) { return this._nomes === NOVO ? `${OCULTA}/${n}` : `_${n}`; }
  // Da 1.1.5 para cá, produtor e convidado não são mais artistas separados. Só o índice muda, uma vez; os arquivos, não.
  _acertarArtistas() {
    const d = this.dados;
    if (d.quem >= 2) return;
    // Um cartão como "10.Marte [Prod.JotaPlug" some, mas a foto e o nome que a pessoa pôs nele ficam com o nome certo.
    for (const [k, e] of Object.entries(d.artistas ?? {})) { const certo = /^(.+?) prod(?: by| por)? .+$/.exec(k)?.[1]; if (certo && !d.artistas[certo] && e.para !== certo) d.artistas[certo] = { ...e }; }
    const i = indiceArtistas(d);
    for (const a of Object.values(d.albuns)) if (a.musicas.length) this._artistaDoAlbum(a, i);
    d.quem = 2;
  }

  // Cria a pasta oculta. Se o nome estiver ocupado por outra coisa, o app continua com os arquivos à vista.
  async _prepararOculta(limpar = false) {
    try {
      const st = await this.fs.lstat(this.abs(OCULTA)).catch((e) => { if (e.code === 'ENOENT') return null; throw e; });
      if (st && !st.isDirectory()) return false;
      if (!st) await this.fs.mkdir(this.abs(OCULTA));
      if (limpar) await this.fs.rm(this.abs(`${OCULTA}/tmp`), { recursive: true, force: true });
      await this.fs.mkdir(this.abs(`${OCULTA}/tmp`)).catch((e) => { if (e.code !== 'EEXIST') throw e; });
      return true;
    } catch { return false; }
  }

  // Pasta de letras e de capas, dentro da oculta.
  async pastaOculta(nome) {
    if (!(await this._prepararOculta())) throw erro('sem-permissao');
    await this.fs.mkdir(this.abs(`${OCULTA}/${nome}`)).catch((e) => { if (e.code !== 'EEXIST') throw e; });
  }

  // Copia, confere o que foi gravado e só então remove os antigos. Se falhar antes disso, os antigos continuam valendo.
  async _mudarDeLugar({ havia, sobra }) {
    const texto = JSON.stringify(this.dados, null, 1), conta = (d) => Object.keys(d.musicas).length;
    try {
      await gravarSeguro(this.abs(NOVO[0]), texto, { anterior: havia ? this.abs(NOVO[1]) : null, fs: this.fs });
      const volta = JSON.parse(await this.fs.readFile(this.abs(NOVO[0]), 'utf8'));
      if (!indiceValido(volta) || conta(volta) !== conta(this.dados) || JSON.stringify(volta, null, 1) !== texto) throw erro('copia-diferente');
      if (sobra) await gravarSeguro(this.abs(`${OCULTA}/library.outra-${Date.now()}.json`), JSON.stringify(sobra, null, 1), { fs: this.fs });
      if (!(await existe(this.abs(NOVO[1]), this.fs)) && (await existe(this.abs(VELHO[1]), this.fs))) await this.fs.copyFile(this.abs(VELHO[1]), this.abs(NOVO[1]));
    } catch (e) {
      if (!havia) await this.fs.rm(this.abs(NOVO[0]), { force: true }).catch(() => {});
      console.error('biblioteca: continuo com os arquivos antigos', e.codigo ?? e.code ?? e.message);
      return false;
    }
    for (const n of await this.fs.readdir(this.raiz).catch(() => [])) {
      if (/^_library\.estragado-\d+\.json$/.test(n)) await this.fs.rename(this.abs(n), this.abs(`${OCULTA}/${n.slice(1)}`)).catch(() => {});
      else if (VELHO.some((v) => n === v || n === `${v}.tmp`)) await this.fs.rm(this.abs(n), { force: true }).catch(() => {});
    }
    return true;
  }

  // Traz para a base o que só existe no outro índice: músicas que ainda estão no disco, álbuns e playlists.
  async _juntar(base, outro) {
    const porCaminho = new Map(Object.values(base.musicas).map((m) => [m.caminho, m.id])), de = new Map(), novas = new Set(), mexidas = [];
    for (const m of Object.values(outro.musicas)) {
      const ja = base.musicas[m.id] ? m.id : porCaminho.get(m.caminho);
      if (ja) { de.set(m.id, ja); continue; }
      if (!(await existe(this.abs(m.caminho), this.fs))) continue;
      base.musicas[m.id] = m;
      de.set(m.id, m.id);
      novas.add(m.id);
    }
    for (const tipo of ['albuns', 'playlists']) {
      for (const e of Object.values(outro[tipo])) {
        const ids = e.musicas.map((x) => de.get(x)).filter(Boolean), l = Object.values(base[tipo]);
        const ja = base[tipo][e.id] ?? l.find((x) => x.pasta.toLowerCase() === e.pasta.toLowerCase());
        if (!ja) { if (tipo === 'playlists' || ids.length) { base[tipo][e.id] = { ...e, musicas: ids }; mexidas.push([tipo, base[tipo][e.id]]); } continue; }
        const faltam = ids.filter((x) => novas.has(x) && !ja.musicas.includes(x));
        if (faltam.length) { ja.musicas.push(...faltam); mexidas.push([tipo, ja]); }
      }
    }
    base.geral ??= outro.geral;
    if (outro.artistas) base.artistas = { ...outro.artistas, ...base.artistas };
    base.favoritos.push(...outro.favoritos.filter((x) => novas.has(x)));
    base.historico = [...base.historico, ...outro.historico.filter((x) => novas.has(x.id))].sort((a, b) => b.quando - a.quando).slice(0, 200);
    return mexidas;
  }

  // Temporários ficam na pasta oculta, no mesmo disco.
  async _temp(nome) { return this._nomes === NOVO && (await this._prepararOculta()) ? this.abs(`${OCULTA}/tmp/${novoId()}${path.extname(nome)}`) : undefined; }

  async _salvar(leve = false) {
    this.pendente = true;
    await this.exigirDisco();
    if (this._nomes === NOVO) await this._prepararOculta();
    await gravarSeguro(this.abs(this._nomes[0]), JSON.stringify(this.dados, null, 1), { anterior: this.abs(this._nomes[1]), fs: this.fs });
    this.pendente = false;
    this.emit('mudou', leve);
  }

  /* ---------- atalhos e listas ---------- */

  async _soltar(entrada) {
    for (const nome of entrada.atalhos ?? []) {
      const p = this.abs(`${entrada.pasta}/${nome}`);
      try { if ((await this.fs.lstat(p)).isSymbolicLink()) await this.fs.unlink(p); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    }
    entrada.atalhos = [];
  }

  async _sincronizar(entrada) {
    await this._pasta(entrada.pasta);
    await this._soltar(entrada);
    const linhas = ['#EXTM3U'];
    const usados = new Set();
    for (const id of entrada.musicas) {
      const m = this.dados.musicas[id];
      if (!m) continue;
      const alvo = path.posix.relative(entrada.pasta, m.caminho);
      linhas.push(`#EXTINF:${Math.round(m.duracao || 0)},${`${m.artista} - ${m.titulo}`.replace(/[\r\n]+/g, ' ')}`, alvo);
      if (!this.aceitaAtalhos) continue;
      const ext = path.posix.extname(m.caminho);
      const nome = await nomeLivre(path.posix.basename(m.caminho, ext), ext, async (n) => usados.has(n.toLowerCase()) || existe(this.abs(`${entrada.pasta}/${n}`), this.fs));
      try {
        await this.fs.symlink(alvo, this.abs(`${entrada.pasta}/${nome}`));
        usados.add(nome.toLowerCase());
        entrada.atalhos.push(nome);
      } catch (e) {
        if (!SEM_ATALHO.has(e.code)) throw e;
        this.aceitaAtalhos = false;
      }
    }
    if (!entrada.lista) {
      entrada.lista = await nomeLivre(limparNome(entrada.nome), '.m3u8', (n) => existe(this.abs(`${entrada.pasta}/${n}`), this.fs));
    }
    await gravarSeguro(this.abs(`${entrada.pasta}/${entrada.lista}`), `${linhas.join('\n')}\n`, { fs: this.fs, tmp: await this._temp(entrada.lista) });
  }

  async _desfazerPasta(entrada) {
    await this._soltar(entrada);
    if (entrada.lista) await this.fs.rm(this.abs(`${entrada.pasta}/${entrada.lista}`), { force: true });
    // rmdir só apaga pasta vazia: se houver algo da pessoa, fica.
    await this.fs.rmdir(this.abs(entrada.pasta)).catch(() => {});
  }

  async _nova(tipo, nome, extra = {}) {
    const base = tipo === 'albuns' ? 'Albuns' : 'Playlists';
    const usadas = new Set(Object.values(this.dados[tipo]).map((a) => a.pasta.toLowerCase()));
    const pasta = await nomeLivre(limparNome(nome), '', async (n) => usadas.has(`${base}/${n}`.toLowerCase()));
    const e = { id: novoId(), nome: String(nome).trim(), pasta: `${base}/${pasta}`, musicas: [], atalhos: [], criada: Date.now(), ...extra };
    this.dados[tipo][e.id] = e;
    return e;
  }

  // "Geral": onde ficam as músicas salvas com pressa, ao lado de Generos. Se a pessoa já tiver uma pasta com esse
  // nome, ela não é tocada: a do app ganha outro nome.
  async _pastaGeral() {
    if (!this.dados.geral) {
      const cheias = new Set();
      for (const n of await this.fs.readdir(this.raiz)) {
        if ((await this.fs.readdir(this.abs(n)).catch(() => ['arquivo'])).length) cheias.add(n.toLowerCase());
      }
      this.dados.geral = cheias.has('geral') ? await nomeLivre('Geral do Medusa', '', async (n) => cheias.has(n.toLowerCase())) : 'Geral';
    }
    await this._pasta(this.dados.geral);
    return this.dados.geral;
  }
  naGeral(m) { return Boolean(this.dados.geral && m?.caminho.startsWith(`${this.dados.geral}/`)); }

  // O álbum com esse nome que é do mesmo artista. Nome igual de artista diferente é outro álbum.
  _albumDe(nome, m, artista) {
    const k = chave(nome) || nome, i = indiceArtistas(this.dados), deM = i.creditar(m), ks = new Set([deM.principal, ...deM.convidados].map((x) => this.chaveDoArtista(x))), pedido = artista ?? deM.principal;
    const l = Object.values(this.dados.albuns).filter((a) => (chave(a.nome) || a.nome) === k), quem = (x) => (x === '*' ? '*' : this.chaveDoArtista(x));
    return l.find((a) => quem(a.artista) === quem(pedido)) ?? (pedido === '*' ? undefined : l.find((a) => a.musicas.some((id) => this.dados.musicas[id] && i.daMusica.get(id).some((x) => ks.has(x))))) ?? l.find((a) => !a.musicas.length);
  }
  /** d: o álbum que a pessoa escolheu ({id}) ou um novo ({artista, foto}). Quem chama guarda o mesmo objeto, e o id fica nele. */
  async _porNoAlbum(m, nome, d = {}) {
    const a = (d.id && this.dados.albuns[d.id]) || this._albumDe(nome, m, d.artista) || await this._nova('albuns', nome, { artista: d.artista ?? indiceArtistas(this.dados).creditar(m).principal });
    d.id = a.id;
    this._usei('albuns', a.id);
    if (d.foto && !a.foto) a.foto = d.foto;
    if (!a.musicas.includes(m.id)) {
      // As de uma mesma lista ficam na ordem dela, mesmo que cheguem fora de ordem.
      const p = d.postos ??= {}, n = d.lugar === undefined ? -1 : a.musicas.findIndex((id) => p[id] > d.lugar);
      if (d.lugar !== undefined) p[m.id] = d.lugar;
      if (n < 0) a.musicas.push(m.id); else a.musicas.splice(n, 0, m.id);
    }
    // Com o número de cada faixa, o álbum fica na ordem certa mesmo que elas cheguem fora dela.
    if (m.faixa && a.musicas.every((id) => this.dados.musicas[id]?.faixa)) this._ordenar(a);
    this._artistaDoAlbum(a);
    return a;
  }

  // Pela ordem dos discos e, dentro de cada um, das faixas. Sem número de disco, vale o primeiro.
  _ordenar(a) {
    const k = (id) => { const m = this.dados.musicas[id]; return [m?.disco || 1, m?.faixa || 999]; };
    a.musicas.sort((x, y) => { const [d, f] = k(x), [e, g] = k(y); return d - e || f - g; });
  }

  // Álbum guardado antes de o app anotar a faixa e o disco: lê os números nas etiquetas, uma vez só. Um álbum que a pessoa montou com músicas de outros não é mexido.
  numerarDiscos(idAlbum) {
    return this._emFila(async () => {
      const a = this.dados.albuns[idAlbum];
      if (!a) throw erro('nao-existe');
      const ms = a.musicas.map((id) => this.dados.musicas[id]).filter(Boolean);
      if (!precisaNumerar(a, ms)) return a.musicas;
      await this.exigirDisco();
      for (const m of ms) {
        if (m.disco !== undefined || m.ausente) continue;
        try { const n = numeros((await parseFile(this.abs(m.caminho), { skipCovers: true })).common); m.disco = n.disco; m.faixa ||= n.faixa; } catch { /* arquivo ilegível: fica para a próxima */ }
      }
      const antes = a.musicas.join();
      if (ms.every((m) => m.faixa || m.ausente)) this._ordenar(a);
      if (a.musicas.join() !== antes) await this._sincronizar(a);
      await this._salvar();
      return a.musicas;
    });
  }

  // Tira da pasta Geral (ou de outro gênero) e põe no lugar certo. O arquivo é movido, nunca copiado; id, letra e playlists seguem com ele.
  organizar(ids, { genero, album = '', albumId, playlists = [] }) {
    return this._emFila(async () => {
      await this.exigirDisco();
      const pastaG = `Generos/${limparNome(genero, 'Sem genero')}`;
      await this._pasta(pastaG);
      let n = 0;
      const destino = { id: albumId ?? (album ? this.acharAlbum(album)?.id : undefined) };
      for (const id of ids) {
        const m = this.dados.musicas[id];
        if (!m || !(await existe(this.abs(m.caminho), this.fs))) continue;
        const mexidas = new Set([...Object.values(this.dados.albuns), ...Object.values(this.dados.playlists)].filter((e) => e.musicas.includes(id)));
        if (path.posix.dirname(m.caminho) !== pastaG) {
          const ext = path.posix.extname(m.caminho);
          const nome = await nomeLivre(path.posix.basename(m.caminho, ext).replace(/ \(\d+\)$/, ''), ext, (x) => existe(this.abs(`${pastaG}/${x}`), this.fs));
          await this.fs.rename(this.abs(m.caminho), this.abs(`${pastaG}/${nome}`));
          m.caminho = `${pastaG}/${nome}`;
        }
        m.genero = genero;
        this._usei('generos', chave(genero) || genero);
        if (album) { m.album = album; mexidas.add(await this._porNoAlbum(m, album, destino)); }
        for (const p of playlists) {
          const e = this.acharPlaylist(p) ?? await this._nova('playlists', p);
          if (!e.musicas.includes(id)) e.musicas.push(id);
          this._usei('playlists', e.id);
          mexidas.add(e);
        }
        n++;
        // Guarda a cada música: se o computador desligar no meio, o índice sabe onde cada uma está.
        await this._salvar(true);
        for (const e of mexidas) await this._sincronizar(e);
      }
      await this._salvar();
      return n;
    });
  }

  acharAlbum(nome, artista) {
    const k = chave(nome) || nome;
    const iguais = Object.values(this.dados.albuns).filter((a) => (chave(a.nome) || a.nome) === k);
    if (artista === undefined) return iguais[0];
    return iguais.find((a) => chave(a.artista) === chave(artista));
  }

  acharPlaylist(nome) {
    return Object.values(this.dados.playlists).find((p) => (chave(p.nome) || p.nome) === (chave(nome) || nome));
  }

  /* ---------- músicas ---------- */

  // A mesma música: o mesmo cantor e o mesmo nome, sem contar produção, "feat.", aspas, maiúsculas e acentos, com a duração quase igual.
  procurarRepetida(x) { return this.comparador({ naDuvida: true })(x); }

  // naDuvida: sem saber a duração, vale só se o nome inteiro for igual. Em uma playlist ninguém confere uma por uma, e aí ela precisa ser conhecida.
  // Devolve uma função, para comparar uma lista grande sem percorrer a biblioteca a cada música.
  comparador({ naDuvida = false } = {}) {
    const porId = new Map(), porNome = new Map(), i = indiceArtistas(this.dados), k = (t, q) => (chave(t) && q ? `${q}|${chaveTitulo(t)}` : null);
    for (const m of Object.values(this.dados.musicas)) {
      // noLugarDe: veio do SoundCloud porque o YouTube não deixou. O link do YouTube continua sendo o desta música.
      for (const v of [m.videoId, m.noLugarDe]) if (v && !porId.has(v)) porId.set(v, m);
      // era: o nome com que ela foi baixada, antes de a pessoa modificar.
      const agora = k(m.titulo, i.quem.get(m.id)?.principal?.k), antes = m.era ? k(m.era.titulo, this.chaveDoArtista(m.era.artista)) : null;
      for (const [n, x] of [[agora, m], [antes === agora ? null : antes, m.era]]) if (n) porNome.set(n, [...(porNome.get(n) ?? []), { m, titulo: x.titulo, artista: x.artista }]);
    }
    // menos: a própria música, quando ela é que está mudando de nome.
    return (x) => (x.videoId && porId.get(x.videoId)) || porNome.get(k(x.titulo, this.chaveDoArtista(i.creditar({ titulo: x.titulo, artista: x.artista, artistas: x.artistas }).principal)))?.find(({ m, titulo, artista }) => m.id !== x.menos && (duracaoIgual(m.duracao, x.duracao, false) || (naDuvida && !(m.duracao > 0 && x.duracao > 0) && chave(titulo) === chave(x.titulo) && chave(artista) === chave(x.artista))))?.m || null;
  }
  acharIgual(x) { return this.comparador()(x); }

  // Recebe um arquivo pronto (com capa e informações dentro) e guarda em Generos, ou em Geral quando a pessoa está com pressa.
  adicionarArquivo(origem, meta, { copiar = false } = {}) {
    return this._emFila(async () => {
      await this.exigirDisco();
      const ext = path.extname(origem).toLowerCase();
      if (!EXTENSOES.has(ext)) throw erro('formato');
      // De uma playlist (lote), a comparação é mais cuidadosa, e a pessoa pode ter pedido para baixar de novo.
      const repetida = meta.deNovo ? null : meta.lote ? this.acharIgual(meta) : this.procurarRepetida(meta);
      if (repetida) throw erro('repetida', { id: repetida.id });
      if (meta.geral) meta = meta.lote ? { ...meta, genero: '' } : { ...meta, genero: '', album: '', playlists: [] };
      const pastaG = meta.geral ? await this._pastaGeral() : `Generos/${limparNome(meta.genero, 'Sem genero')}`;
      await this._pasta(pastaG);
      // No nome do arquivo vai só o principal: com dez cantores ele ficaria comprido demais.
      const base = nomeDoArquivo(meta.artistas?.[0] ?? meta.artista, meta.titulo);
      const nome = await nomeLivre(base, ext, (n) => existe(this.abs(`${pastaG}/${n}`), this.fs));
      const caminho = `${pastaG}/${nome}`;
      await moverSemSobrescrever(origem, this.abs(caminho), this.fs, await this._temp(nome), copiar);
      const st = await this.fs.stat(this.abs(caminho));
      const m = {
        id: novoId(), caminho, titulo: meta.titulo || nome, artista: meta.artista || '', ...(meta.artistas?.length ? { artistas: [...meta.artistas] } : {}), ...(meta.producao?.length ? { producao: [...meta.producao] } : {}), ...(meta.meu ? { meu: true } : meta.confira ? { confira: true } : {}), ...(meta.marcados ? { marcados: true } : {}), album: meta.album || '', genero: meta.genero || '',
        duracao: meta.duracao || 0, faixa: meta.faixa || 0, ano: meta.ano || '', capa: meta.capa !== false, videoId: meta.videoId || null, ...(meta.noLugarDe ? { noLugarDe: meta.noLugarDe } : {}), ...(meta.publicou ? { publicou: meta.publicou } : {}),
        adicionada: Date.now(), tamanho: st.size, mtime: Math.round(st.mtimeMs), ...(meta.exemplo ? { exemplo: true } : {})
      };
      this.dados.musicas[m.id] = m;
      if (m.genero) this._usei('generos', chave(m.genero) || m.genero);
      if (m.marcados) for (const n of m.artistas ?? []) this._usei('artistas', this.chaveDoArtista(n)); else this._usei('artistas', this.chaveDoArtista(m.artistas?.[0] ?? separarArtistas(m.artista)[0] ?? ''));
      if (meta.album) await this._sincronizar(await this._porNoAlbum(m, meta.album, meta.destino ?? { id: meta.albumId }));
      for (const n of meta.playlists ?? []) {
        const p = this.acharPlaylist(n) ?? await this._nova('playlists', n);
        p.musicas.push(m.id);
        this._usei('playlists', p.id);
        await this._sincronizar(p);
      }
      await this._salvar();
      return m;
    });
  }

  // Vale o artista principal: uma participação não transforma o álbum em coletânea.
  _artistaDoAlbum(a, i = indiceArtistas(this.dados)) {
    const nomes = new Map();
    for (const id of a.musicas) { const p = i.quem.get(id)?.principal; if (p) nomes.set(p.k, p.nome); }
    a.artista = nomes.size === 1 ? this.dados.artistas?.[[...nomes.keys()][0]]?.nome || [...nomes.values()][0] : nomes.size ? '*' : a.artista || '';
  }

  /* ---------- artistas ---------- */
  chaveDoArtista(nome) { return seguir(this.dados.artistas, chaveArtista(nome)); }
  /** Os nomes de uma música nova, sem sobras e do jeito que a biblioteca já escreve. meu: a pessoa escolheu quem é o principal. */
  artistasCertos({ artista, artistas, titulo, producao, meu, marcados }, i = indiceArtistas(this.dados)) {
    if (meu && !artistas?.length) artistas = separarArtistas(artista);
    const certo = (n) => { const k = this.chaveDoArtista(n); return i.todos.get(k)?.nome ?? this.dados.artistas?.[k]?.nome ?? n; }, unicos = (l) => [...new Map(l.map(certo).map((n) => [chaveArtista(n), n])).values()];
    // Marcados um por um: todos vão no texto, na ordem da pessoa, e quem ela marcou não é produção.
    if (marcados) { const l = unicos((artistas ?? []).map((n) => limparArtista(n)).filter(Boolean)).slice(0, 10), fora = new Set(l.map(chaveArtista)), p = unicos(producao ?? []).filter((n) => !fora.has(chaveArtista(n))); return { artista: l.join(', '), artistas: l, ...(p.length ? { producao: p } : {}), meu: true, marcados: true }; }
    const r = i.creditar({ artista, artistas, titulo, producao, ...(meu && artistas?.length ? { meu: true } : {}) }), campo = new Set((artistas?.length ? artistas : separarArtistas(artista)).map((n) => chaveArtista(certo(n)))), noTitulo = new Set(convidados(titulo).map((n) => chaveArtista(certo(n))).filter((n) => !campo.has(n))), l = unicos([r.principal, ...r.convidados].filter(Boolean)), p = unicos(r.producao);
    // O texto da música leva só quem canta. O convidado que só está no título já aparece no título.
    return { artista: l.filter((n, x) => !x || !noTitulo.has(chaveArtista(n))).join(', '), artistas: l, ...(p.length ? { producao: p } : {}), ...(meu ? { meu: true } : {}) };
  }
  /** Quem canta, pelo que o site disse, pelo título e pelo que já há na biblioteca. */
  quemCanta(info, i = indiceArtistas(this.dados)) { const q = quemCanta(info, this.dados, i); return { ...q, ...this.artistasCertos(q, i) }; }
  indice() { return indiceArtistas(this.dados); }
  _comVolta(volta) {
    const id = novoId();
    this._voltas.set(id, volta);
    if (this._voltas.size > 12) this._voltas.delete(this._voltas.keys().next().value);
    return id;
  }
  desfazer(id) {
    return this._emFila(async () => {
      const f = this._voltas.get(id);
      if (!f) throw erro('nao-existe');
      await this.exigirDisco();
      await f();
      this._voltas.delete(id);
      await this._salvar();
    });
  }
  /** Renomeia. Se já existe outro com o nome novo, os dois viram um, e o que já existia manda. Os arquivos das músicas não mudam. */
  renomearArtista(k, nome) {
    const n = limparArtista(nome).slice(0, 200);
    if (!chaveArtista(n)) return Promise.reject(erro('nome-vazio'));
    return this._emFila(() => this._trocarArtista(k, chaveArtista(n), n));
  }
  async _trocarArtista(de, para, nome) {
    await this.exigirDisco();
    const { por, todos, quem, daMusica } = indiceArtistas(this.dados), a = todos.get(de);
    if (!a) throw erro('nao-existe');
    para = de === para ? para : seguir(this.dados.artistas, para);
    if (para !== de && por.has(para)) nome = por.get(para).nome;
    const antes = { artistas: structuredClone(this.dados.artistas), musicas: {}, albuns: {} }, listas = this.dados.artistas ??= {};
    const velho = listas[de] ?? {}, novo = listas[para] ?? {};
    // A foto de quem fica é a que vale. Ao só mudar o nome, a foto vai junto.
    listas[para] = para === de || por.has(para) ? { ...novo, nome } : { ...velho, nome };
    delete listas[para].para;
    if (para !== de) { listas[de] = { para }; for (const e of Object.values(listas)) if (e.para === de) e.para = para; }
    for (const id of [...a.musicas, ...a.participa, ...a.produz]) {
      const m = this.dados.musicas[id], q = quem.get(id), noTitulo = new Set(convidados(m.titulo).map(chaveArtista)), nomes = (l) => [...new Map(l.map((p) => (this.chaveDoArtista(p.k) === para ? [para, nome] : [p.k, p.nome]))).values()];
      antes.musicas[id] = { artista: m.artista, artistas: m.artistas, producao: m.producao };
      m.artistas = nomes([q.principal, ...q.convidados].filter(Boolean));
      m.artista = m.artistas.filter((n, x) => !x || m.marcados || !noTitulo.has(chaveArtista(n))).join(', ');
      if (q.producao.length) m.producao = nomes(q.producao);
    }
    for (const al of Object.values(this.dados.albuns)) if (al.musicas.some((id) => daMusica.get(id)?.includes(de))) { antes.albuns[al.id] = al.artista; this._artistaDoAlbum(al); }
    await this._salvar();
    return { k: para, nome, volta: this._comVolta(() => {
      this.dados.artistas = antes.artistas ?? {};
      for (const [id, x] of Object.entries(antes.musicas)) { const m = this.dados.musicas[id]; if (m) { m.artista = x.artista; for (const c of ['artistas', 'producao']) if (x[c]) m[c] = x[c]; else delete m[c]; } }
      for (const [id, x] of Object.entries(antes.albuns)) if (this.dados.albuns[id]) this.dados.albuns[id].artista = x;
    }) };
  }

  // O que a pessoa criou ou usou por último vem primeiro nas perguntas.
  _usei(tipo, k) { if (k) ((this.dados.usados ??= {})[tipo] ??= {})[k] = Date.now(); }

  /* ---------- modificar ---------- */
  modificar(ids, x, op) { return this._emFila(() => M.modificar(this, ids, x, op)); }
  tirarPastaVazia(rel) { return this._emFila(() => M.tirarPastaVazia(this, rel)); }
  juntarPlaylists(r) { return this._emFila(() => M.juntarPlaylists(this, r)); }

  /* ---------- sincronizar ---------- */
  sincronizar(r) { return this._emFila(() => S.sincronizar(this, r)); }
  desfazerSincronia() { return this._emFila(() => S.desfazerSincronia(this)); }
  gravarPendentes(op) { return S.gravarPendentes(this, op); }
  resolverRepetida(fica, sai) { return this._emFila(() => S.resolverRepetida(this, fica, sai)); }
  naoSaoOMesmo(a, b) { return this._emFila(() => S.naoSaoOMesmo(this, a, b)); }
  apagarRegra(id) { return this._emFila(() => S.apagarRegra(this, id)); }
  /** A pessoa conferiu quem canta uma música. */
  escolherArtista(id, nome) {
    return this._emFila(async () => {
      const m = this.dados.musicas[id];
      if (!m) throw erro('nao-existe');
      const n = this.artistasCertos({ artista: nome, titulo: '' }), i = indiceArtistas(this.dados), q = i.quem.get(id), k = this.chaveDoArtista(n.artistas[0] ?? '');
      if (!k) throw erro('nome-vazio');
      S.escreverQuem(m, n.artistas[0], [...n.artistas.slice(1), ...q.convidados.filter((a) => a.k !== k).map((a) => a.nome)], q.producao.filter((a) => a.k !== k).map((a) => a.nome));
      for (const a of Object.values(this.dados.albuns)) if (a.musicas.includes(id)) this._artistaDoAlbum(a);
      (this.dados.gravar ??= {})[id] = { q: 'novo' };
      await this._salvar();
    });
  }

  /* ---------- fotos dos artistas e capas escolhidas ---------- */
  async guardarFoto(jpg) {
    await this.exigirDisco();
    await this.pastaOculta('fotos');
    const n = `${novoId()}.jpg`, p = this.abs(`${OCULTA}/fotos/${n}`);
    await this.fs.writeFile(`${p}.tmp`, jpg);
    await this.fs.rename(`${p}.tmp`, p);
    return n;
  }
  caminhoFoto(n) { return /^[\da-f]{12}\.jpg$/.test(n) ? this.abs(`${OCULTA}/fotos/${n}`) : null; }
  /** jpg nulo volta para a capa genérica. "minha": a pessoa escolheu, e nenhuma busca troca. */
  porFoto(k, jpg, { minha = false, de = '', seFaltar = false } = {}) {
    return this._emFila(async () => {
      await this.exigirDisco();
      k = seguir(this.dados.artistas, k);
      const l = this.dados.artistas ??= {}, antes = l[k] ? { ...l[k] } : null;
      if (seFaltar && antes?.foto) return null;
      const e = { ...antes };
      for (const x of ['foto', 'minha', 'de']) delete e[x];
      if (jpg) Object.assign(e, { foto: typeof jpg === 'string' ? jpg : await this.guardarFoto(jpg) }, minha ? { minha: true } : {}, de ? { de } : {});
      l[k] = e;
      await this._salvar();
      return { foto: e.foto ?? null, volta: this._comVolta(() => { const { nome, para } = this.dados.artistas[k] ?? {}; const { foto, minha: m, de: d } = antes ?? {}; const v = { nome, para, foto, minha: m, de: d }; for (const x of Object.keys(v)) if (v[x] === undefined) delete v[x]; if (Object.keys(v).length) this.dados.artistas[k] = v; else delete this.dados.artistas[k]; }) };
    });
  }
  // Fotos que ninguém usa há mais de um mês. As recentes ficam: Desfazer e a fila ainda podem precisar.
  async _limparFotos() {
    const usadas = new Set([...[...Object.values(this.dados.artistas ?? {}), ...Object.values(this.dados.albuns), ...Object.values(this.dados.playlists)].map((x) => x.foto), ...Object.values(this.dados.musicas).flatMap((m) => [m.capaFoto, m.capaAntes])].filter(Boolean));
    for (const n of await this.fs.readdir(this.abs(`${OCULTA}/fotos`)).catch(() => [])) {
      if (usadas.has(n) || !/^[\da-f]{12}\.jpg(\.tmp)?$/.test(n)) continue;
      const p = this.abs(`${OCULTA}/fotos/${n}`), st = await this.fs.stat(p).catch(() => null);
      if (st && Date.now() - st.mtimeMs > 30 * 864e5) await this.fs.rm(p, { force: true }).catch(() => {});
    }
  }

  async *_arquivos(rel = '', nivel = 0) {
    if (nivel > 24) return;
    let itens;
    try { itens = await this.fs.readdir(rel ? this.abs(rel) : this.raiz, { withFileTypes: true }); } catch (e) {
      if (!rel) throw erro('disco-fora');
      return;
    }
    for (const i of itens) {
      if (i.name.startsWith('.') || i.isSymbolicLink()) continue;
      const r = rel ? `${rel}/${i.name}` : i.name;
      if (i.isDirectory()) yield* this._arquivos(r, nivel + 1);
      else if (i.isFile() && EXTENSOES.has(path.extname(i.name).toLowerCase())) yield r;
    }
  }

  async _ler(rel) {
    const abs = this.abs(rel);
    const st = await this.fs.stat(abs);
    const ext = path.posix.extname(rel);
    const base = path.posix.basename(rel, ext).normalize('NFC');
    let c = {}, f = {}, videoId = null, producao = [], artistas = [];
    let legivel = true;
    try {
      const r = await parseFile(abs, { duration: true });
      c = r.common; f = r.format; videoId = videoDasEtiquetas(r); producao = produtoresDasEtiquetas(r); artistas = cantoresDasEtiquetas(r);
    } catch { legivel = false; }
    const partes = base.replace(/^\d{1,3}[\s._-]+(?=\S)/, '').split(' - ');
    const naPasta = /^Generos\/([^/]+)\//.exec(rel)?.[1];
    return {
      caminho: rel, titulo: c.title?.trim() || (partes.length > 1 ? partes.slice(1).join(' - ') : partes[0]).trim() || base,
      artista: (c.artist || (partes.length > 1 ? partes[0] : '')).trim(), album: (c.album || '').trim(), artistaAlbum: (c.albumArtist || c.albumartist || '').trim(),
      genero: (naPasta || (c.genres ?? c.genre)?.[0] || '').trim(), duracao: f.duration || 0, ...numeros(c), ano: c.year ? String(c.year) : '',
      capa: Boolean(c.picture?.length), videoId, legivel, ...(producao.length ? { producao } : {}), ...(artistas.length > 1 ? { artistas } : {}),
      tamanho: st.size, mtime: Math.round(st.mtimeMs)
    };
  }

  // Lê o que já existe na pasta. Não move, não copia e não segue atalhos.
  importar(aoProgresso) {
    return this._emFila(async () => {
      await this.exigirDisco();
      const porCaminho = new Map(Object.values(this.dados.musicas).map((m) => [m.caminho, m]));
      const vistos = new Set();
      const ler = [];
      for await (const rel of this._arquivos()) {
        vistos.add(rel);
        const m = porCaminho.get(rel);
        if (m) {
          const st = await this.fs.stat(this.abs(rel)).catch(() => null);
          if (st && st.size === m.tamanho && Math.abs(st.mtimeMs - m.mtime) < 2500) { delete m.ausente; continue; }
        }
        ler.push(rel);
      }
      const ausentes = Object.values(this.dados.musicas).filter((m) => !vistos.has(m.caminho));
      for (const m of ausentes) m.ausente = true;
      const mexidos = new Set();
      let feitos = 0, novas = 0, falhas = 0;
      const lidos = [];
      const trabalhar = async () => {
        for (;;) {
          const rel = ler.shift();
          if (!rel) return;
          try { lidos.push(await this._ler(rel)); } catch { falhas++; }
          feitos++;
          aoProgresso?.({ feitos, total: feitos + ler.length });
        }
      };
      await Promise.all(Array.from({ length: 4 }, trabalhar));
      if (!(await this.disponivel())) throw erro('disco-fora');
      lidos.sort((a, b) => a.caminho.localeCompare(b.caminho, undefined, { numeric: true }));
      for (const { artistaAlbum, legivel, ...n } of lidos) {
        if (!legivel) falhas++;
        const velho = porCaminho.get(n.caminho)
          ?? ausentes.find((m) => m.ausente && m.tamanho === n.tamanho && chave(m.titulo) === chave(n.titulo) && chave(m.artista) === chave(n.artista));
        if (velho) {
          // O que a pessoa modificou vale mais do que está escrito no arquivo.
          if (velho.modificada) { for (const c of ['caminho', 'duracao', 'tamanho', 'mtime']) velho[c] = n[c]; delete velho.ausente; continue; }
          if (velho.artista !== n.artista) for (const c of ['artistas', 'producao', 'meu', 'marcados', 'confira']) delete velho[c];
          Object.assign(velho, n, { videoId: n.videoId ?? velho.videoId });
          delete velho.ausente;
          for (const e of [...Object.values(this.dados.albuns), ...Object.values(this.dados.playlists)]) if (e.musicas.includes(velho.id)) mexidos.add(e);
          continue;
        }
        const m = { id: novoId(), ...n, adicionada: Date.now() };
        this.dados.musicas[m.id] = m;
        novas++;
        if (!n.album) continue;
        // Mesmo nome de álbum, outro artista: são álbuns diferentes. Sem artista do álbum, vale a pasta.
        const origem = artistaAlbum ? `a:${chave(artistaAlbum)}` : `p:${path.posix.dirname(n.caminho)}`;
        let a = Object.values(this.dados.albuns).find((x) => chave(x.nome) === chave(n.album)
          && (x.origem === origem || (artistaAlbum && chave(x.artista) === chave(artistaAlbum)) || (!artistaAlbum && chave(x.artista) === chave(n.artista))));
        a ??= await this._nova('albuns', n.album, { artista: artistaAlbum || n.artista, origem });
        a.musicas.push(m.id);
        mexidos.add(a);
      }
      const quem = indiceArtistas(this.dados);
      for (const e of mexidos) {
        if (e.pasta.startsWith('Albuns/')) {
          this._ordenar(e);
          this._artistaDoAlbum(e, quem);
        }
        await this._sincronizar(e);
      }
      await this._salvar();
      return { novas, falhas, total: Object.keys(this.dados.musicas).length, ausentes: ausentes.filter((m) => m.ausente).length };
    });
  }

  remover(id) { return this._emFila(() => this._remover(id)); }
  async _remover(id) {
    await this.exigirDisco();
    const m = this.dados.musicas[id];
    if (!m) throw erro('nao-existe');
    const abs = this.abs(m.caminho);
    if (await existe(abs, this.fs)) await this.lixeira(abs);
    // A letra e a capa em vídeo vão junto para a lixeira. Sem lixeira, ficam onde estão.
    const capas = (await this.fs.readdir(this.abs(`${OCULTA}/capas`)).catch(() => [])).filter((n) => n.startsWith(`${id}-`)).map((n) => `capas/${n}`);
    for (const n of [`letras/${id}.json`, `originais/${id}.json`, ...capas]) { const p = this.abs(`${OCULTA}/${n}`); if (await existe(p, this.fs)) await this.lixeira(p).catch(() => {}); }
    const i = indiceArtistas(this.dados), ensinava = i.quem.get(id)?.producao.length > 0;
    delete this.dados.musicas[id];
    // Só esta música dizia que alguém é produtor: as outras guardam isso antes de ela sair.
    if (ensinava) {
      const agora = indiceArtistas(this.dados);
      for (const x of Object.values(this.dados.musicas)) { const p = i.quem.get(x.id).producao, tem = new Set(agora.quem.get(x.id).producao.map((a) => a.k)); if (p.some((a) => !tem.has(a.k))) x.producao = p.map((a) => a.nome); }
    }
    this.dados.favoritos = this.dados.favoritos.filter((x) => x !== id);
    this.dados.historico = this.dados.historico.filter((h) => h.id !== id);
    for (const tipo of ['albuns', 'playlists']) {
      for (const e of Object.values(this.dados[tipo])) {
        if (!e.musicas.includes(id)) continue;
        e.musicas = e.musicas.filter((x) => x !== id);
        if (tipo === 'albuns' && !e.musicas.length) { await this._desfazerPasta(e); delete this.dados.albuns[e.id]; } else await this._sincronizar(e);
      }
    }
    await this._salvar();
  }

  /* ---------- álbuns, playlists, favoritos ---------- */

  criar(tipo, nome) {
    return this._emFila(async () => {
      await this.exigirDisco();
      if (!String(nome).trim()) throw erro('nome-vazio');
      const ja = tipo === 'albuns' ? this.acharAlbum(nome) : this.acharPlaylist(nome);
      if (ja) return ja;
      const e = await this._nova(tipo, nome);
      this._usei(tipo, e.id);
      await this._sincronizar(e);
      await this._salvar();
      return e;
    });
  }

  juntar(tipo, idEntrada, ids) {
    return this._emFila(async () => {
      await this.exigirDisco();
      const e = this.dados[tipo]?.[idEntrada];
      if (!e) throw erro('nao-existe');
      for (const id of ids) if (this.dados.musicas[id] && !e.musicas.includes(id)) e.musicas.push(id);
      this._usei(tipo, e.id);
      if (tipo === 'albuns') this._artistaDoAlbum(e);
      await this._sincronizar(e);
      await this._salvar();
      return e;
    });
  }

  /**
   * Põe músicas em uma playlist na ordem da lista de origem, mesmo que cheguem fora de ordem.
   * "minhas" são as que esta lista já colocou: as da pessoa, e a ordem que ela mudou, não são mexidas.
   */
  porEmOrdem(idEntrada, ids, ordem, minhas = [], { sincronizar = true } = {}) {
    return this._emFila(async () => {
      await this.exigirDisco();
      const e = this.dados.playlists[idEntrada];
      if (!e) throw erro('nao-existe');
      const lugar = new Map(ordem.map((id, i) => [id, i])), nossas = new Set(minhas), novas = [];
      for (const id of ids) {
        if (!this.dados.musicas[id] || e.musicas.includes(id)) continue;
        const n = lugar.get(id) ?? Infinity, vizinhas = e.musicas.filter((x) => nossas.has(x) && lugar.has(x));
        const antes = vizinhas.filter((x) => lugar.get(x) < n).sort((a, b) => lugar.get(b) - lugar.get(a))[0], depois = vizinhas.filter((x) => lugar.get(x) > n).sort((a, b) => lugar.get(a) - lugar.get(b))[0];
        const onde = antes ? e.musicas.indexOf(antes) + 1 : depois ? e.musicas.indexOf(depois) : e.musicas.length;
        e.musicas.splice(onde, 0, id);
        nossas.add(id);
        novas.push(id);
      }
      // Refazer os atalhos a cada música seria lento em playlists grandes: quem chama escolhe a hora.
      if (sincronizar) await this._sincronizar(e);
      if (novas.length || sincronizar) await this._salvar();
      return novas;
    });
  }

  tirar(tipo, idEntrada, id) {
    return this._emFila(async () => {
      await this.exigirDisco();
      const e = this.dados[tipo]?.[idEntrada];
      if (!e) throw erro('nao-existe');
      e.musicas = e.musicas.filter((x) => x !== id);
      if (tipo === 'albuns' && !e.musicas.length) { await this._desfazerPasta(e); delete this.dados.albuns[e.id]; } else await this._sincronizar(e);
      await this._salvar();
    });
  }

  renomearPlaylist(id, nome) {
    return this._emFila(async () => {
      await this.exigirDisco();
      const e = this.dados.playlists[id];
      if (!e) throw erro('nao-existe');
      if (!String(nome).trim()) throw erro('nome-vazio');
      const outra = this.acharPlaylist(nome);
      if (outra && outra !== e) throw erro('nome-ocupado');
      await this._desfazerPasta(e);
      delete this.dados.playlists[id];
      const n = await this._nova('playlists', nome, { musicas: e.musicas, criada: e.criada, ...(e.foto ? { foto: e.foto } : {}), ...(e.capaDe ? { capaDe: e.capaDe } : {}) });
      delete this.dados.playlists[n.id];
      n.id = id;
      this.dados.playlists[id] = n;
      await this._sincronizar(n);
      await this._salvar();
    });
  }

  apagarPlaylist(id) {
    return this._emFila(async () => {
      await this.exigirDisco();
      const e = this.dados.playlists[id];
      if (!e) return;
      await this._desfazerPasta(e);
      delete this.dados.playlists[id];
      await this._salvar();
    });
  }

  favoritar(id, sim) {
    return this._emFila(async () => {
      if (!this.dados.musicas[id]) throw erro('nao-existe');
      this.dados.favoritos = this.dados.favoritos.filter((x) => x !== id);
      if (sim) this.dados.favoritos.unshift(id);
      await this._salvar(true);
    });
  }

  // O ritmo fica no índice, junto da música.
  porRitmo(id, ritmo) {
    return this._emFila(async () => {
      if (!this.dados.musicas[id]) return;
      this.dados.musicas[id].ritmo = ritmo;
      await this._salvar(true);
    });
  }

  // O vídeo de uma música antiga, informado pela pessoa.
  porVideo(id, videoId) {
    return this._emFila(async () => {
      if (!this.dados.musicas[id]) return;
      this.dados.musicas[id].videoId = videoId;
      await this._salvar(true);
    });
  }

  tocou(id) {
    return this._emFila(async () => {
      if (!this.dados.musicas[id]) return;
      this.dados.historico = [{ id, quando: Date.now() }, ...this.dados.historico.filter((h) => h.id !== id)].slice(0, 200);
      this.dados.musicas[id].ouvidas = (this.dados.musicas[id].ouvidas ?? 0) + 1;
      await this._salvar(true);
    });
  }
}
