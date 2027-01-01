// Sincronizar: vários artistas ou álbuns que são de um só. A escolha entra primeiro no índice, de uma vez; os arquivos vêm depois,
// um por um. Se o app fechar no meio, o que falta continua na próxima abertura. Desfazer volta tudo, também dentro dos arquivos.
import path from 'node:path';
import crypto from 'node:crypto';
import { chaveArtista, indiceArtistas, limparArtista, seguir, convidados, separarArtistas, duracaoIgual, parDe } from '../interface/js/artistas.js';
import { chave } from './nomes.js';
import { gravarSeguro, existe } from './arquivos.js';
import { guardar, gravar, QUEM, tipoDaImagem } from './etiquetas.js';

const erro = (codigo, extra) => Object.assign(new Error(codigo), { codigo, ...extra });
const VARIOS = 'Vários artistas', PAPEIS = new Set(['mesmo', 'producao', 'convidado']), LOTE = 20;
const copia = (x) => (x === undefined ? null : structuredClone(x));
// O que muda na música. O resto (letra, vezes ouvidas, caminho) nem entra na conversa.
const CAMPOS = ['artista', 'artistas', 'producao', 'meu', 'marcados', 'album', 'confira'];
const volta = (alvo, antes) => { for (const c of CAMPOS) if (antes[c] === undefined) delete alvo[c]; else alvo[c] = antes[c]; };

const lugar = (b) => b.abs(b.nomeInterno('sincronizar.json'));
async function lerVolta(b) { try { return JSON.parse(await b.fs.readFile(lugar(b), 'utf8')); } catch { return null; } }
const guardarVolta = (b, v) => gravarSeguro(lugar(b), JSON.stringify(v), { fs: b.fs });

/** Põe os nomes na música e no texto que vai dentro do arquivo. O convidado que só está no título não é repetido. */
export function escreverQuem(m, principal, conv, prod) {
  const campo = new Set(separarArtistas(m.artista).map(chaveArtista)), noTitulo = new Set(convidados(m.titulo).map(chaveArtista).filter((n) => !campo.has(n)));
  m.artistas = [principal, ...conv];
  if (prod.length) m.producao = prod; else delete m.producao;
  m.artista = [principal, ...conv.filter((n) => m.marcados || !noTitulo.has(chaveArtista(n)))].join(', ');
  m.meu = true;
  delete m.confira;
}

/**
 * @param {object} r ids: as músicas. nome: em quem fica tudo. papeis: {chave: 'mesmo' | 'producao' | 'convidado'} de cada nome que sai.
 *   juntarAlbuns: {ids, nome, capaDe} quando a pessoa quer um álbum só.
 */
export async function sincronizar(b, r) {
  await b.exigirDisco();
  const inteiro = structuredClone(b.dados);
  let p;
  // Até aqui, tudo é só na memória. Se algo falhar, volta como estava.
  try { p = planejar(b, r, await lerVolta(b)); await guardarVolta(b, p.v); } catch (e) { b.dados = inteiro; throw e; }
  await b._salvar();
  for (const a of p.somem) await b._desfazerPasta(a);
  await refazerAlbuns(b);
  return p.feito;
}
function planejar(b, r, velha) {
  const d = b.dados, i = indiceArtistas(d), dito = limparArtista(r.nome).slice(0, 200), cru = chaveArtista(dito), id = crypto.randomBytes(6).toString('hex');
  if (!cru) throw erro('nome-vazio');
  const ids = [...new Set(r.ids)].filter((x) => d.musicas[x]), mudam = new Set(ids), papeis = Object.fromEntries(Object.entries(r.papeis ?? {}).filter(([, p]) => PAPEIS.has(p)));
  if (!ids.length) throw erro('nao-existe');
  let fica = seguir(d.artistas, cru);
  // O nome escolhido era de alguém que agora está saindo: ele volta a valer por si.
  if (papeis[fica] && fica !== cru) fica = cru;
  delete papeis[fica];
  const nome = i.por.get(fica)?.nome ?? i.todos.get(fica)?.nome ?? dito;

  const v = { id, desfeita: false, antes: { musicas: {}, albuns: {}, artistas: {} }, novosAlbuns: [], tags: {} };
  // Uma volta antiga ainda não chegou a estes arquivos: o que ela guardou continua valendo.
  for (const [k, p] of Object.entries(d.gravar ?? {})) if (p.q === 'volta' && velha?.tags[k]) v.tags[k] = velha.tags[k];
  const lembrarArtista = (k) => { if (!(k in v.antes.artistas)) v.antes.artistas[k] = copia(d.artistas?.[k]); }, lembrarAlbum = (a) => { v.antes.albuns[a.id] ??= copia(a); };
  const plano = [];
  for (const x of ids) {
    const m = d.musicas[x], q = i.quem.get(x), conv = [], prod = [], por = (a, padrao) => { if (!a || a.k === fica) return; const p = papeis[a.k] ?? padrao; if (p === 'mesmo') return; (p === 'producao' ? prod : conv).push(a.nome); };
    if (q.principal?.k !== fica) por(q.principal, 'convidado');
    for (const a of q.convidados) por(a, 'convidado');
    for (const a of q.producao) por(a, 'producao');
    plano.push([m, conv, prod]);
  }
  for (const [m, conv, prod] of plano) { v.antes.musicas[m.id] = Object.fromEntries(CAMPOS.map((c) => [c, copia(m[c]) ?? undefined])); trocarMarcados(m, i.confirmados(m), conv); escreverQuem(m, nome, conv, prod); }

  // Quem a pessoa marcou continua com página, menos quem ela acabou de dizer que é só convidado.
  function trocarMarcados(m, eram, conv) { if (!m.marcados) return; const c = new Set(conv.map(chaveArtista)); m.marcados = [fica, ...[...eram].filter((k) => k !== fica && !papeis[k] && c.has(chaveArtista(i.todos.get(k)?.nome ?? k)))]; }
  /* quem saiu, e o que lembrar para as próximas */
  const A = d.artistas ??= {}, R = d.regras ??= {};
  for (const [k, papel] of Object.entries(papeis)) {
    const a = i.todos.get(k);
    if (!a) continue;
    if (papel === 'mesmo') {
      // Alguma música ficou de fora: esse nome ainda existe sozinho.
      if (a.musicas.some((x) => !mudam.has(x))) continue;
      lembrarArtista(k); lembrarArtista(fica);
      for (const [o, e] of Object.entries(A)) if (e.para === k) { lembrarArtista(o); e.para = fica; }
      const f = A[k];
      if (f?.foto && !A[fica]?.foto) A[fica] = { ...A[fica], foto: f.foto, ...(f.minha ? { minha: true } : {}), ...(f.de ? { de: f.de } : {}) };
      A[k] = { para: fica, velho: a.nome };
    } else for (const [x, y] of Object.entries(R)) if (y.cantor === fica && y.k === k) delete R[x];
    R[`${id}-${k}`] = { cantor: fica, cantorNome: nome, k, nome: a.nome, papel, de: id };
  }
  if (A[fica]?.para) { lembrarArtista(fica); delete A[fica].para; delete A[fica].velho; }
  if (!i.por.has(fica)) { lembrarArtista(fica); A[fica] = { ...A[fica], nome }; }

  /* álbuns */
  const agora = indiceArtistas(d), refazer = new Set(), somem = [], L = d.albuns;
  const juntar = (l, novo) => {
    const [alvo, ...resto] = [...l].sort((x, y) => y.musicas.length - x.musicas.length || x.criada - y.criada);
    for (const a of l) lembrarAlbum(a);
    for (const a of resto) { alvo.musicas.push(...a.musicas.filter((x) => !alvo.musicas.includes(x))); alvo.foto ??= a.foto; if (!alvo.foto) delete alvo.foto; delete L[a.id]; somem.push(a); }
    if (novo) alvo.nome = novo;
    for (const x of alvo.musicas) { const m = d.musicas[x]; if (!m || m.album === alvo.nome) continue; v.antes.musicas[x] ??= Object.fromEntries(CAMPOS.map((c) => [c, copia(m[c]) ?? undefined])); m.album = alvo.nome; mudam.add(x); }
    if (alvo.musicas.every((x) => d.musicas[x]?.faixa) && new Set(alvo.musicas.map((x) => `${d.musicas[x].disco || 1}.${d.musicas[x].faixa}`)).size === alvo.musicas.length) b._ordenar(alvo);
    b._artistaDoAlbum(alvo, agora);
    refazer.add(alvo.id);
    return alvo;
  };
  const mexidos = Object.values(L).filter((a) => a.musicas.some((x) => mudam.has(x)));
  for (const a of mexidos) { const antes = a.artista; lembrarAlbum(a); b._artistaDoAlbum(a, agora); if (a.artista !== antes) refazer.add(a.id); }
  if (r.juntarAlbuns) {
    const l = [...new Set(r.juntarAlbuns.ids)].map((x) => L[x]).filter(Boolean), novo = String(r.juntarAlbuns.nome ?? '').trim().slice(0, 200);
    if (l.length > 1 && !novo) throw erro('nome-vazio');
    if (l.length > 1) {
      const c = L[r.juntarAlbuns.capaDe], foto = c && (c.foto ?? null), daMusica = c && !c.foto ? c.capaDe ?? c.musicas.find((x) => d.musicas[x]?.capa) ?? null : null, alvo = juntar(l, novo);
      if (c) { if (foto) alvo.foto = foto; else delete alvo.foto; if (daMusica) alvo.capaDe = daMusica; else delete alvo.capaDe; }
    }
  }
  // O mesmo álbum, que estava partido entre os dois, vira um só.
  const iguais = new Map();
  for (const a of Object.values(L)) if (a.artista !== '*' && b.chaveDoArtista(a.artista) === fica) { const k = chave(a.nome) || a.nome; iguais.set(k, [...(iguais.get(k) ?? []), a]); }
  for (const l of iguais.values()) if (l.length > 1 && l.some((a) => a.musicas.some((x) => mudam.has(x)))) juntar(l);

  const G = d.gravar ??= {};
  for (const x of mudam) G[x] = { q: 'novo' };
  d.sincronia = { id, nome, n: ids.length, quando: Date.now(), refazer: [...refazer] };
  return { v, somem, feito: { nome, k: fica, n: ids.length } };
}
/** Atalhos e listas dos álbuns que mudaram. Se o app fechar antes, isto termina na próxima abertura. */
export async function refazerAlbuns(b) {
  const s = b.dados.sincronia;
  if (!s?.refazer?.length) return;
  for (const x of s.refazer) if (b.dados.albuns[x]) await b._sincronizar(b.dados.albuns[x]);
  s.refazer = [];
  await b._salvar();
}

// O que a pessoa modificou depois de sincronizar fica como ela deixou.
const mudouDepois = (d, x) => d.musicas[x].modificada > d.sincronia.quando;
function desfazerNoIndice(b, v) {
  const d = b.dados, refazer = [], somem = [];
  for (const [x, a] of Object.entries(v.antes.musicas)) if (d.musicas[x] && !mudouDepois(d, x)) volta(d.musicas[x], a);
  for (const [k, a] of Object.entries(v.antes.artistas)) if (a) d.artistas[k] = a; else delete d.artistas[k];
  for (const [k, r] of Object.entries(d.regras ?? {})) if (r.de === v.id) delete d.regras[k];
  // O que entrou nos álbuns depois continua neles, e o que a pessoa apagou não volta.
  const eram = new Set(Object.values(v.antes.albuns).flatMap((a) => a.musicas));
  for (const a of Object.values(v.antes.albuns)) {
    const agora = d.albuns[a.id], novas = agora ? agora.musicas.filter((x) => !eram.has(x)) : [], n = { ...a, musicas: [...a.musicas.filter((x) => d.musicas[x]), ...novas] };
    if (agora) { n.atalhos = agora.atalhos; if (agora.lista) n.lista = agora.lista; } else { n.atalhos = []; delete n.lista; }
    if (n.musicas.length) { d.albuns[a.id] = n; refazer.push(a.id); } else if (agora) { somem.push(agora); delete d.albuns[a.id]; }
  }
  return { refazer, somem };
}
export async function desfazerSincronia(b) {
  await b.exigirDisco();
  const d = b.dados, v = await lerVolta(b);
  if (!d.sincronia || d.sincronia.desfeita || !v || v.id !== d.sincronia.id) throw erro('nao-existe');
  const { refazer, somem } = desfazerNoIndice(b, v), G = d.gravar ??= {};
  for (const x of Object.keys(v.antes.musicas)) if (!d.musicas[x] || mudouDepois(d, x)) continue; else if (v.tags[x]) G[x] = { q: 'volta' }; else delete G[x];
  v.desfeita = true;
  await guardarVolta(b, v);
  d.sincronia = { ...d.sincronia, desfeita: true, refazer };
  await b._salvar();
  for (const a of somem) await b._desfazerPasta(a);
  await refazerAlbuns(b);
  return { nome: d.sincronia.nome };
}

/* ---------- dentro dos arquivos, em segundo plano ---------- */
function camposDe(b, m, i) {
  const q = i.quem.get(m.id), al = Object.values(b.dados.albuns).find((a) => a.musicas.includes(m.id) && chave(a.nome) === chave(m.album));
  const cantam = [q?.principal, ...(q?.convidados ?? [])].filter(Boolean).map((a) => a.nome);
  // O texto serve para qualquer tocador; "artists" diz um por um, para quem entende.
  return { artist: m.artista, artists: cantam.length > 1 ? cantam.join('; ') : '', album_artist: al?.artista === '*' ? b.varios ?? VARIOS : al?.artista || q?.principal?.nome || '', album: m.album, producer: (q?.producao ?? []).map((a) => a.nome).join(', ') };
}
/** O que Modificar troca a mais: p.mais diz quais. */
async function camposAMais(b, m, mais = []) {
  const c = { title: m.titulo, genre: m.genero, track: m.faixa ? String(m.faixa) : '', date: m.ano ?? '' }, r = Object.fromEntries(mais.filter((k) => k in c).map((k) => [k, c[k]]));
  if (mais.includes('picture')) { const data = m.capaFoto ? await b.fs.readFile(b.caminhoFoto(m.capaFoto)) : null; r.picture = data && { format: tipoDaImagem(data), data }; }
  return r;
}
export const faltamGravar = (d) => Object.values(d.gravar ?? {}).filter((p) => !p.falha).length;
export const falhasDeGravar = (d) => Object.entries(d.gravar ?? {}).filter(([x, p]) => p.falha && d.musicas[x]).map(([x, p]) => ({ id: x, titulo: d.musicas[x].titulo, motivo: p.falha }));
/**
 * Escreve nos arquivos o que falta. A música que está tocando espera a vez dela, para o som não parar.
 * @param {{audio: object, tocando?: () => string|null, denovo?: boolean, vale?: () => boolean, aoAndar?: (n: number) => void}} op
 */
export async function gravarPendentes(b, { audio, tocando = () => null, denovo = false, vale = () => true, aoAndar } = {}) {
  if (denovo) await b._emFila(async () => { for (const p of Object.values(b.dados.gravar ?? {})) delete p.falha; });
  let feitas = 0;
  for (;;) {
    if (!vale()) return feitas;
    const seguir_ = await b._emFila(async () => {
      const d = b.dados, G = d.gravar ?? {};
      for (const x of Object.keys(G)) if (!d.musicas[x]) delete G[x];
      const l = Object.entries(G).filter(([x, p]) => !p.falha && x !== tocando()).slice(0, LOTE);
      if (!l.length) return false;
      await b.exigirDisco();
      const v = (await lerVolta(b)) ?? { tags: {}, antes: { musicas: {}, albuns: {}, artistas: {} } }, i = indiceArtistas(d);
      const falhou = (x, e) => { if (e.codigo === 'disco-fora') throw e; G[x].falha = e.codigo === 'protegido' || ['EACCES', 'EPERM', 'EROFS'].includes(e.code) ? 'protegido' : e.code === 'ENOENT' ? 'ausente' : e.code === 'ENOSPC' ? 'disco-cheio' : 'erro'; if (G[x].falha === 'erro') console.error('etiqueta', e.codigo ?? e); };
      // Primeiro guarda o que estava dentro de cada um, e só depois mexe neles.
      let novas = false;
      for (const [x, p] of l) if (p.q === 'novo' && !v.tags[x] && (!p.mod || v.antes?.musicas?.[x])) try { v.tags[x] = await guardar(b.abs(d.musicas[x].caminho), QUEM); novas = true; } catch (e) { await b.exigirDisco(); falhou(x, e); }
      if (novas) await guardarVolta(b, v);
      for (const [x, p] of l) {
        const m = d.musicas[x];
        if (p.falha || x === tocando()) continue;
        try {
          const arquivo = b.abs(m.caminho), st = await gravar({ arquivo, tmp: (await b._temp(m.caminho)) ?? b.abs(`${path.posix.dirname(m.caminho)}/.medusa-${x}${path.extname(m.caminho)}`), audio, ...(p.q === 'volta' ? { volta: p.de ? JSON.parse(await b.fs.readFile(b.abs(`.medusa/voltas/${p.de}`), 'utf8')) : v.tags[x] } : { campos: { ...(p.so ? {} : camposDe(b, m, i)), ...(await camposAMais(b, m, p.mais)) } }) });
          if (p.de) await b.fs.rm(b.abs(`.medusa/voltas/${p.de}`), { force: true }).catch(() => {});
          Object.assign(m, { tamanho: st.size, mtime: Math.round(st.mtimeMs) });
          delete G[x];
          feitas++;
        } catch (e) { await b.exigirDisco(); falhou(x, e); }
      }
      if (d.sincronia?.desfeita && !Object.keys(G).length) { delete d.sincronia; await b.fs.rm(lugar(b), { force: true }).catch(() => {}); }
      await b._salvar();
      return true;
    });
    if (!seguir_) return feitas;
    aoAndar?.(faltamGravar(b.dados));
  }
}

/* ---------- músicas repetidas ---------- */
/** Fica uma. A outra vai para a lixeira, e a que fica herda playlists, favorito, letra e vezes ouvidas. */
export async function resolverRepetida(b, fica, sai) {
  await b.exigirDisco();
  const d = b.dados, m = d.musicas[fica], x = d.musicas[sai];
  if (!m || !x || fica === sai || !duracaoIgual(m.duracao, x.duracao)) throw erro('nao-existe');
  // Nunca apaga a única cópia que toca.
  if (!(await existe(b.abs(m.caminho), b.fs))) throw erro('nao-existe');
  const letra = (n) => b.abs(`.medusa/letras/${n}.json`), levou = !(await existe(letra(fica), b.fs)) && (await existe(letra(sai), b.fs));
  if (levou) await b.fs.copyFile(letra(sai), letra(fica));
  const antes = { playlists: Object.values(d.playlists).filter((p) => p.musicas.includes(sai)), albuns: Object.values(d.albuns).filter((a) => a.musicas.includes(sai)), favorito: d.favoritos.indexOf(sai), quando: d.historico.find((h) => h.id === sai)?.quando };
  try { if (await existe(b.abs(x.caminho), b.fs)) await b.lixeira(b.abs(x.caminho)); } catch (e) { if (levou) await b.fs.rm(letra(fica), { force: true }).catch(() => {}); throw e; }
  const troca = (l) => { const n = l.indexOf(sai); return l.includes(fica) ? l : l.map((y, k) => (k === n ? fica : y)); };
  for (const p of antes.playlists) p.musicas = troca(p.musicas);
  // Se a que fica não está em álbum nenhum, ela ocupa o lugar da outra.
  if (!Object.values(d.albuns).some((a) => a.musicas.includes(fica))) for (const a of antes.albuns) { a.musicas = troca(a.musicas); m.album ||= x.album; }
  if (antes.favorito >= 0 && !d.favoritos.includes(fica)) d.favoritos[antes.favorito] = fica;
  const vezes = (m.ouvidas ?? 0) + (x.ouvidas ?? 0);
  if (vezes) m.ouvidas = vezes;
  if (antes.quando) { const h = d.historico.find((y) => y.id === fica); if (h) h.quando = Math.max(h.quando, antes.quando); else d.historico.push({ id: fica, quando: antes.quando }); d.historico.sort((p, q) => q.quando - p.quando); }
  // Quem participa e quem produziu também passam para a que fica, e entram no arquivo dela.
  const i = indiceArtistas(d), q = i.quem.get(fica), y = i.quem.get(sai), nomes = (l) => l.map((a) => a.nome), ja = new Set([q.principal, ...q.convidados, ...q.producao].filter(Boolean).map((a) => a.k)), novos = (l) => l.filter((a) => !ja.has(a.k));
  const conv = novos(y.convidados), prod = novos(y.producao);
  if (q.principal && conv.length + prod.length) {
    const { meu, confira } = m;
    escreverQuem(m, q.principal.nome, nomes([...q.convidados, ...conv]), nomes([...q.producao, ...prod]));
    if (!meu) delete m.meu;
    if (confira) m.confira = confira;
    (d.gravar ??= {})[fica] = { q: 'novo' };
  }
  if (!m.genero) m.genero = x.genero;
  m.videoId ??= x.videoId;
  await b._remover(sai);
  return m.id;
}
export async function naoSaoOMesmo(b, a, c) {
  const l = b.dados.diferentes ??= [], p = parDe(a, c);
  if (!l.includes(p)) l.push(p);
  await b._salvar();
}
/** Apaga uma regra lembrada. As músicas já sincronizadas continuam como estão. */
export async function apagarRegra(b, id) {
  const r = b.dados.regras?.[id];
  if (!r) throw erro('nao-existe');
  if (r.papel === 'mesmo' && b.dados.artistas?.[r.k]?.para === r.cantor) delete b.dados.artistas[r.k];
  delete b.dados.regras[id];
  await b._salvar();
}
