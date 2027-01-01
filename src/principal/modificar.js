// Modificar: a pessoa muda o que quiser em uma ou várias músicas, e cada uma continua sendo a mesma (id, letra, favorito, vezes ouvidas, fila).
// A ordem é esta: confere tudo sem mexer em nada, anota o que vai mudar de lugar, grava o índice, muda os arquivos de lugar e, em segundo plano,
// escreve dentro deles. Se faltar luz no meio, a anotação diz o que falta, e a próxima abertura termina.
import path from 'node:path';
import crypto from 'node:crypto';
import { chaveArtista, limparArtista, indiceArtistas } from '../interface/js/artistas.js';
import { limparNome, chave, nomeLivre, nomeDoArquivo } from './nomes.js';
import { gravarSeguro, existe } from './arquivos.js';
import { guardar, exigirSolto, capaDentro, QUEM } from './etiquetas.js';

const erro = (codigo, extra) => Object.assign(new Error(codigo), { codigo, ...extra });
const MUDANCA = '.medusa/mudanca.json', VOLTAS = '.medusa/voltas';
const CAMPOS = ['caminho', 'titulo', 'artista', 'artistas', 'producao', 'meu', 'marcados', 'confira', 'album', 'genero', 'faixa', 'disco', 'ano', 'capa', 'capaFoto', 'capaAntes', 'modificada', 'era'];
const pasta = path.posix.dirname, limpo = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const por = (alvo, antes, campos) => { for (const c of campos) if (antes[c] === undefined) delete alvo[c]; else alvo[c] = antes[c]; };

/** O álbum que a tela mostra como sendo o da música. */
export const albumDaMusica = (d, m) => { const l = Object.values(d.albuns).filter((a) => a.musicas.includes(m.id)); return l.find((a) => chave(a.nome) === chave(m.album)) ?? l[0] ?? null; };

/* ---------- mudar arquivos de lugar ---------- */
/** moves: [{id, de, para}]. Nunca passa por cima de outro arquivo. Devolve os que já foram, para poder voltar. */
async function mudar(b, moves) {
  const foram = [];
  try {
    for (const x of moves) {
      const mesmo = x.de.toLowerCase() === x.para.toLowerCase();
      if (!mesmo && (await existe(b.abs(x.para), b.fs))) throw erro('nome-ocupado');
      await b.fs.rename(b.abs(x.de), b.abs(x.para));
      foram.push(x);
    }
  } catch (e) { throw Object.assign(e, { foram }); }
  return foram;
}
/** Ao abrir: se o app fechou no meio, o índice já diz o nome novo e o arquivo pode estar no antigo. Ou o contrário. */
export async function terminarMudanca(b) {
  let j;
  try { j = JSON.parse(await b.fs.readFile(b.abs(MUDANCA), 'utf8')); } catch { j = null; }
  if (j?.moves) {
    const mexidas = new Set(), ha = (p) => existe(b.abs(p), b.fs);
    const donos = new Map(j.moves.filter((x) => x.id).map((x) => [x.id, x]));
    for (const x of donos.values()) {
      const m = b.dados.musicas[x.id];
      if (!m) continue;
      if (m.caminho === x.para && !(await ha(x.para)) && (await ha(x.de))) { await b._pasta(pasta(x.para)); await b.fs.rename(b.abs(x.de), b.abs(x.para)); } else if (m.caminho === x.de && !(await ha(x.de)) && (await ha(x.para))) m.caminho = x.para;
      for (const e of [...Object.values(b.dados.albuns), ...Object.values(b.dados.playlists)]) if (e.musicas.includes(x.id)) mexidas.add(e);
    }
    // A letra .lrc ao lado acompanha a música.
    for (const x of j.moves) if (!x.id && b.dados.musicas[x.dono]?.caminho === donos.get(x.dono)?.para && (await ha(x.de)) && !(await ha(x.para))) await b.fs.rename(b.abs(x.de), b.abs(x.para)).catch(() => {});
    // O índice pode ter ficado com playlists e álbuns novos sem a lista na pasta: refaz todos os que esta mudança tocou.
    for (const k of j.entradas ?? []) { const e = b.dados.albuns[k] ?? b.dados.playlists[k]; if (e) mexidas.add(e); }
    for (const e of mexidas) await b._sincronizar(e);
  }
  if (j) { await b._salvar(); await b.fs.rm(b.abs(MUDANCA), { force: true }).catch(() => {}); }
  const usadas = new Set(Object.values(b.dados.gravar ?? {}).map((p) => p.de).filter(Boolean));
  for (const n of await b.fs.readdir(b.abs(VOLTAS)).catch(() => [])) if (!usadas.has(n)) await b.fs.rm(b.abs(`${VOLTAS}/${n}`), { force: true }).catch(() => {});
}

/** Um nome livre na pasta, contando também os que esta mesma mudança vai ocupar. A letra .lrc ao lado precisa caber com o mesmo nome. */
async function livre(b, destino, base, ext, { ocupados, atual, lrc }) {
  const cheio = async (p) => { const k = p.toLowerCase(); return k !== atual.toLowerCase() && (ocupados.has(k) || (await existe(b.abs(p), b.fs))); };
  return nomeLivre(base, ext, async (n) => (await cheio(path.posix.join(destino, n))) || (lrc && path.posix.join(destino, n).toLowerCase() !== atual.toLowerCase() && (await existe(b.abs(`${destino}/${n.slice(0, -ext.length)}.lrc`), b.fs))));
}

/* ---------- modificar ---------- */
/**
 * @param {string[]} ids
 * @param {object} x só o que mudou. titulo, artistas: nomes na ordem (acrescentar: põe no fim dos que já estão; tirar: nomes que saem), genero,
 *   album: {id} | {nome} | null, playlists: {por: ({id}|{nome})[], tirar: id[]}, faixa, ano, capa: Buffer | 'album' | 'original'.
 */
export async function modificar(b, ids, x) {
  await b.exigirDisco();
  const d = b.dados, token = crypto.randomBytes(6).toString('hex');
  ids = [...new Set(ids)].filter((id) => d.musicas[id]);
  if (!ids.length) throw erro('nao-existe');
  if (ids.length > 1) { x = { ...x }; delete x.titulo; delete x.faixa; }
  const titulo = 'titulo' in x ? limpo(x.titulo, 300) : null;
  if ('titulo' in x && !titulo) throw erro('nome-vazio');
  if ('genero' in x && !chave(x.genero) && !limpo(x.genero, 80)) throw erro('nome-vazio');
  if (x.artistas && !x.artistas.some((n) => chaveArtista(limparArtista(n)))) throw erro('nome-vazio');

  /* 1. conferir, sem mexer em nada */
  for (const id of ids) {
    const abs = b.abs(d.musicas[id].caminho);
    if (!(await existe(abs, b.fs))) { await b.exigirDisco(); throw erro('arquivo-sumiu', { detalhe: d.musicas[id].titulo }); }
    await exigirSolto(abs).catch((e) => { throw e.codigo === 'protegido' || ['EACCES', 'EPERM', 'EROFS'].includes(e.code) ? erro('arquivo-protegido', { detalhe: d.musicas[id].titulo }) : e; });
  }
  const capaNova = Buffer.isBuffer(x.capa) ? await b.guardarFoto(x.capa) : null;

  /* 2. planejar, só na memória */
  const inteiro = structuredClone(d), i = indiceArtistas(d), moves = [], ocupados = new Set(), mexidas = new Set(), pastas = new Set(), saiu = new Set(), mais = new Set(), antes = { musicas: {}, entradas: {}, novas: [] };
  const tocar = (tipo, e) => { antes.entradas[e.id] ??= { tipo, e: inteiro[tipo][e.id] ?? null }; mexidas.add(e); };
  const mexeQuem = Boolean(x.artistas || x.tirar), destino = x.album ? { id: x.album.id } : null;
  let voltar = async () => { b.dados = inteiro; }, gravou = false;
  try {
    const playlists = [];
    for (const p of x.playlists?.por ?? []) { const ja = p.id ? d.playlists[p.id] : b.acharPlaylist(p.nome); if (p.id && !ja) throw erro('nao-existe'); const e = ja ?? (await b._nova('playlists', limpo(p.nome, 200))); if (!ja) antes.novas.push(e.id); playlists.push(e); }
    for (const id of ids) {
      const m = d.musicas[id], q = i.quem.get(id);
      antes.musicas[id] = Object.fromEntries(CAMPOS.map((c) => [c, inteiro.musicas[id][c]]));
      const mudouNome = titulo !== null && titulo !== m.titulo, principal = q.principal?.nome ?? '';
      // O nome com que ela foi baixada, para reconhecer a repetida mesmo depois.
      if ((mudouNome || mexeQuem) && !m.era) m.era = { titulo: m.titulo, artista: principal };
      if (mudouNome) { m.titulo = titulo; mais.add('title'); }
      if (mexeQuem) {
        const hoje = [q.principal, ...q.convidados].filter(Boolean), conf = i.confirmados(m), fora = new Set((x.tirar ?? []).map((n) => b.chaveDoArtista(n)));
        const nomes = x.artistas && !x.acrescentar ? x.artistas : [...hoje.filter((a) => !fora.has(a.k)).map((a) => a.nome), ...(x.artistas ?? [])];
        const certos = b.artistasCertos({ titulo: m.titulo, artistas: nomes, producao: q.producao.map((a) => a.nome), marcados: true }, i);
        if (!certos.artistas.length) throw erro('nome-vazio');
        if (x.acrescentar && new Set(nomes.map((n) => b.chaveDoArtista(n))).size > 10) throw erro('muitos-artistas');
        delete m.producao; delete m.confira;
        Object.assign(m, certos);
        if (!x.artistas || x.acrescentar) {
          // Quem o app só achou continua convidado: só ganha página quem a pessoa já tinha marcado ou marcou agora.
          const novos = (x.artistas ?? []).map((n) => b.chaveDoArtista(limparArtista(n))), todos = certos.artistas.map((n) => b.chaveDoArtista(n));
          const sim = todos.filter((k, n) => !n || conf.has(k) || novos.includes(k));
          if (sim.length < todos.length) m.marcados = sim;
        }
        for (const n of x.artistas ?? []) b._usei('artistas', b.chaveDoArtista(limparArtista(n)));
      }
      if ('genero' in x) { const g = limpo(x.genero, 80); if (g !== m.genero) mais.add('genre'); m.genero = g; b._usei('generos', chave(g) || g); }
      if ('faixa' in x) { m.faixa = Math.max(0, Math.min(999, Math.round(Number(x.faixa)) || 0)); mais.add('track'); }
      if ('ano' in x) { m.ano = /^\d{4}$/.test(String(x.ano).trim()) ? String(x.ano).trim() : ''; mais.add('date'); }
      m.modificada = Date.now();
    }
    const agora = indiceArtistas(d);
    for (const id of ids) {
      const m = d.musicas[id];
      if ('album' in x) {
        const velho = albumDaMusica(d, m), alvo = destino && (d.albuns[destino.id] ?? null);
        if (destino?.id && !alvo) throw erro('nao-existe');
        if (velho && velho !== alvo) { tocar('albuns', velho); velho.musicas = velho.musicas.filter((y) => y !== id); if (velho.musicas.length) b._artistaDoAlbum(velho, agora); }
        if (destino) {
          const nome = alvo?.nome ?? limpo(x.album.nome, 200), eram = new Set(Object.keys(d.albuns));
          if (!nome) throw erro('nome-vazio');
          m.album = nome;
          if (!destino.id && !destino.criar) { const ja = Object.values(d.albuns).find((a) => chave(a.nome) === chave(nome) && b.chaveDoArtista(a.artista) === agora.quem.get(id).principal?.k); if (ja) destino.id = ja.id; else destino.criar = true; }
          if (destino.id) tocar('albuns', d.albuns[destino.id]);
          const a = await b._porNoAlbum(m, nome, destino);
          if (!eram.has(a.id)) antes.novas.push(a.id);
          m.album = a.nome;
          tocar('albuns', a);
        } else m.album = '';
      } else if (mexeQuem) for (const a of Object.values(d.albuns)) if (a.musicas.includes(id)) { tocar('albuns', a); b._artistaDoAlbum(a, agora); }
      for (const p of x.playlists?.tirar ?? []) { const e = d.playlists[p]; if (e?.musicas.includes(id)) { tocar('playlists', e); e.musicas = e.musicas.filter((y) => y !== id); } }
      for (const e of playlists) { tocar('playlists', e); if (!e.musicas.includes(id)) e.musicas.push(id); b._usei('playlists', e.id); }
      if (x.capa) await trocarCapa(b, d, m, x.capa, capaNova);
    }
    if (x.capa) mais.add('picture');

    /* nomes e pastas */
    for (const id of ids) {
      const m = d.musicas[id], era = antes.musicas[id], ext = path.posix.extname(m.caminho), p0 = i.quem.get(id).principal?.k, p1 = agora.quem.get(id).principal;
      const destinoP = 'genero' in x && (m.genero !== era.genero || b.naGeral(m)) ? `Generos/${limparNome(m.genero, 'Sem genero')}` : pasta(m.caminho), base0 = path.posix.basename(m.caminho, ext);
      const renomear = m.titulo !== era.titulo || p0 !== p1?.k, base = renomear ? nomeDoArquivo(p1?.nome, m.titulo) : destinoP === pasta(m.caminho) ? base0 : base0.replace(/ \(\d+\)$/, '');
      if (destinoP === pasta(m.caminho) && base === base0) continue;
      const velhaLrc = path.posix.join(pasta(m.caminho), `${base0}.lrc`), lrc = await existe(b.abs(velhaLrc), b.fs);
      const para = path.posix.join(destinoP, await livre(b, destinoP, base, ext, { ocupados, atual: m.caminho, lrc }));
      ocupados.add(para.toLowerCase());
      if (para === m.caminho) continue;
      moves.push({ id, de: m.caminho, para });
      if (lrc) moves.push({ dono: id, de: velhaLrc, para: `${para.slice(0, -ext.length)}.lrc` });
      if (destinoP !== pasta(m.caminho)) { pastas.add(destinoP); saiu.add(pasta(m.caminho)); }
      m.caminho = para;
      for (const tipo of ['albuns', 'playlists']) for (const e of Object.values(d[tipo])) if (e.musicas.includes(id)) tocar(tipo, e);
    }

    /* 3. guardar o que está dentro dos arquivos, para Desfazer */
    const mexeTag = mais.size || mexeQuem || 'album' in x, quais = [...QUEM, ...mais];
    if (mexeTag) {
      await b.pastaOculta('voltas');
      antes.mais = [...mais];
      const G = d.gravar ??= {};
      for (const id of ids) {
        await gravarSeguro(b.abs(`${VOLTAS}/${token}-${id}.json`), JSON.stringify(await guardar(b.abs(antes.musicas[id].caminho), quais)), { fs: b.fs });
        const g = G[id]?.q === 'novo' ? G[id] : {};
        // so: nem artista nem álbum mudaram, e o que está escrito neles fica como está.
        G[id] = { q: 'novo', mod: token, mais: [...new Set([...(g.mais ?? []), ...mais])], ...(!mexeQuem && !('album' in x) && (!g.q || g.so) && G[id]?.q !== 'volta' ? { so: true } : {}) };
      }
    }
    /* 4. a anotação, o índice e os arquivos */
    if (moves.length || mexidas.size) await gravarSeguro(b.abs(MUDANCA), JSON.stringify({ moves, entradas: [...mexidas].map((e) => e.id) }), { fs: b.fs });
    for (const p of pastas) await b._pasta(p);
    b._mudando = new Map(moves.filter((y) => y.id).map((y) => [y.id, y.de]));
    voltar = async () => { b.dados = inteiro; await b._salvar(); };
    await b._salvar(true);
    gravou = true;
    voltar = async (e) => { for (const y of [...(e.foram ?? [])].reverse()) await b.fs.rename(b.abs(y.para), b.abs(y.de)); b.dados = inteiro; await b._salvar(); };
    await mudar(b, moves);
  } catch (e) {
    b._mudando = null;
    // Com o disco ligado, volta tudo como estava. Sem ele, a anotação termina o trabalho quando ele voltar.
    try { await b.exigirDisco(); await voltar(e); await b.fs.rm(b.abs(MUDANCA), { force: true }); } catch { if (gravou && b.dados !== inteiro) throw erro('modificar-depois'); b.dados = inteiro; throw erro('disco-fora'); }
    throw e;
  }
  b._mudando = null;
  for (const e of mexidas) await b._sincronizar(e);
  await b._salvar();
  await b.fs.rm(b.abs(MUDANCA), { force: true }).catch(() => {});
  const vazias = [];
  for (const p of saiu) if (/^Generos\/[^/]+$/.test(p) && !(await b.fs.readdir(b.abs(p)).catch(() => ['x'])).length) vazias.push(p);
  return { n: ids.length, vazias: vazias.map((p) => ({ pasta: p, nome: p.slice(8) })), mudouNome: ids.some((id) => antes.musicas[id].titulo !== d.musicas[id].titulo || antes.musicas[id].artista !== d.musicas[id].artista), volta: b._comVolta(() => desfazer(b, ids, antes, token)) };
}

async function trocarCapa(b, d, m, capa, nova) {
  // A capa que veio com a música fica guardada, para poder voltar a ela.
  if (m.capaAntes === undefined) { const p = await capaDentro(b.abs(m.caminho)).catch(() => null); m.capaAntes = p ? await b.guardarFoto(p) : ''; }
  let n = nova;
  if (capa === 'original') n = m.capaAntes;
  if (capa === 'album') {
    const a = albumDaMusica(d, m), outra = a && (d.musicas[a.capaDe] ?? a.musicas.map((id) => d.musicas[id]).find((y) => y?.capa && y.id !== m.id));
    n = a?.foto ?? outra?.capaFoto ?? null;
    if (!n && outra) { const p = await capaDentro(b.abs(outra.caminho)); n = p && (await b.guardarFoto(p)); }
    if (!n) throw erro('album-sem-capa');
  }
  if (n) m.capaFoto = n; else delete m.capaFoto;
  m.capa = Boolean(n);
}

async function desfazer(b, ids, antes, token) {
  const d = b.dados, moves = [], ocupados = new Set(), mexidas = new Set(), G = d.gravar ??= {}, caminhos = new Map();
  for (const id of ids) {
    const m = d.musicas[id], era = antes.musicas[id];
    if (!m) continue;
    if (m.caminho !== era.caminho) {
      const ext = path.posix.extname(era.caminho), p = pasta(era.caminho), de = m.caminho, velhaLrc = `${de.slice(0, -ext.length)}.lrc`, lrc = await existe(b.abs(velhaLrc), b.fs);
      await b._pasta(p);
      const para = path.posix.join(p, await livre(b, p, path.posix.basename(era.caminho, ext), ext, { ocupados, atual: de, lrc }));
      ocupados.add(para.toLowerCase());
      moves.push({ id, de, para });
      if (lrc) moves.push({ dono: id, de: velhaLrc, para: `${para.slice(0, -ext.length)}.lrc` });
      caminhos.set(id, para);
    }
  }
  const inteiro = structuredClone(d);
  for (const id of ids) {
    const m = d.musicas[id];
    if (!m) continue;
    por(m, antes.musicas[id], CAMPOS);
    if (caminhos.has(id)) m.caminho = caminhos.get(id);
    const f = `${token}-${id}.json`;
    if (G[id]?.mod === token) delete G[id]; else if (await existe(b.abs(`${VOLTAS}/${f}`), b.fs)) G[id] = { q: 'volta', de: f }; else if (antes.mais) G[id] = { q: 'novo', mais: antes.mais.filter((c) => c !== 'picture') };
    for (const tipo of ['albuns', 'playlists']) for (const e of Object.values(d[tipo])) if (e.musicas.includes(id)) mexidas.add(e);
  }
  const some = [], eram = new Set(ids);
  for (const [k, { tipo, e }] of Object.entries(antes.entradas)) {
    const agora = d[tipo][k];
    if (!agora) continue;
    // As músicas modificadas voltam ao lugar; o que a pessoa pôs ou tirou depois continua.
    const tinha = new Set(e?.musicas ?? []);
    if (!e) { agora.musicas = agora.musicas.filter((id) => !eram.has(id)); if (!agora.musicas.length) { delete d[tipo][k]; some.push(agora); mexidas.delete(agora); } else mexidas.add(agora); continue; }
    agora.musicas = [...e.musicas.filter((id) => d.musicas[id] && (eram.has(id) || agora.musicas.includes(id))), ...agora.musicas.filter((id) => !tinha.has(id) && !eram.has(id))];
    agora.artista = e.artista;
    if (agora.artista === undefined) delete agora.artista;
    mexidas.add(agora);
  }
  await gravarSeguro(b.abs(MUDANCA), JSON.stringify({ moves, entradas: [...mexidas].map((e) => e.id) }), { fs: b.fs });
  b._mudando = new Map(moves.filter((y) => y.id).map((y) => [y.id, y.de]));
  try { await b._salvar(true); await mudar(b, moves); } catch (e) {
    b._mudando = null;
    try { await b.exigirDisco(); for (const y of [...(e.foram ?? [])].reverse()) await b.fs.rename(b.abs(y.para), b.abs(y.de)); b.dados = inteiro; await b._salvar(); await b.fs.rm(b.abs(MUDANCA), { force: true }); } catch { throw erro('modificar-depois'); }
    throw e;
  }
  b._mudando = null;
  for (const e of some) await b._desfazerPasta(e);
  for (const e of mexidas) await b._sincronizar(e);
  await b.fs.rm(b.abs(MUDANCA), { force: true }).catch(() => {});
}

/** Só tira pasta de gênero que está mesmo vazia: rmdir recusa as outras. */
export async function tirarPastaVazia(b, rel) {
  if (!/^Generos\/[^/]+$/.test(rel) || rel.endsWith('/..') || rel.endsWith('/.')) throw erro('pedido-invalido');
  await b.exigirDisco();
  await b.fs.rmdir(b.abs(rel)).catch(() => {});
  if (b.dados.usados?.generos) delete b.dados.usados.generos[chave(rel.slice(8))];
  await b._salvar();
}

/* ---------- sincronizar playlists ---------- */
/** Várias viram uma, na ordem de cada uma, sem repetir. ids: na ordem em que entram. capaDe: a playlist que dá a capa. Nenhum arquivo de música muda. */
export async function juntarPlaylists(b, { ids, nome, capaDe }) {
  await b.exigirDisco();
  const d = b.dados, l = [...new Set(ids)].map((k) => d.playlists[k]).filter(Boolean);
  nome = limpo(nome, 200);
  if (l.length < 2) throw erro('nao-existe');
  if (!nome) throw erro('nome-vazio');
  const outra = b.acharPlaylist(nome);
  if (outra && !l.includes(outra)) throw erro('nome-ocupado');
  // Fica a que já tem o nome escolhido; senão, a que tem mais músicas.
  const fica = l.find((p) => p === outra) ?? [...l].sort((x, y) => y.musicas.length - x.musicas.length)[0], antes = l.map((p) => structuredClone(p)), velhas = l.map((p) => ({ pasta: p.pasta, atalhos: p.atalhos, lista: p.lista })), c = l.find((p) => p.id === capaDe) ?? fica;
  const musicas = [...new Set(l.flatMap((p) => p.musicas))].filter((id) => d.musicas[id]), foto = c.foto, daMusica = c.foto ? null : c.capaDe ?? c.musicas.find((id) => d.musicas[id]?.capa);
  for (const p of l) delete d.playlists[p.id];
  const n = await b._nova('playlists', nome, { musicas, criada: fica.criada, ...(foto ? { foto } : daMusica ? { capaDe: daMusica } : {}) });
  delete d.playlists[n.id];
  n.id = fica.id;
  d.playlists[fica.id] = n;
  // A playlist continua com a mesma pasta quando o nome não muda.
  if (n.nome === fica.nome) n.pasta = fica.pasta;
  b._usei('playlists', n.id);
  try { await b._salvar(true); } catch (e) { for (const p of antes) d.playlists[p.id] = p; throw e; }
  for (const v of velhas) await b._desfazerPasta(v);
  await b._sincronizar(n);
  await b._salvar();
  return { id: n.id, nome, n: musicas.length, sairam: l.filter((p) => p !== fica).map((p) => p.id), volta: b._comVolta(async () => {
    const agora = d.playlists[fica.id], todas = new Set(musicas), novas = (agora?.musicas ?? []).filter((id) => !todas.has(id));
    if (agora) { await b._desfazerPasta(agora); delete d.playlists[fica.id]; }
    for (const p of antes) {
      const ocupado = Object.values(d.playlists).some((y) => y.pasta.toLowerCase() === p.pasta.toLowerCase()), v = ocupado ? await b._nova('playlists', p.nome) : p;
      if (ocupado) delete d.playlists[v.id];
      const e = { ...p, pasta: v.pasta, atalhos: [], musicas: [...p.musicas.filter((id) => d.musicas[id]), ...(p.id === fica.id ? novas : [])] };
      delete e.lista;
      d.playlists[p.id] = e;
      await b._sincronizar(e);
    }
  }) };
}
