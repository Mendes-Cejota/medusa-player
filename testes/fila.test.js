import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Fila, contar } from '../src/download/fila.js';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { pastaTemp, tom, audiosReais } from './apoio.js';
import { erro, esperar } from './apoio-playlist.js';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
// Um site de mentira: demora um pouco, escreve o arquivo aos pedaços e falha quando o teste pede.
async function mesa(t, { demora = 25, falhas = {}, op = {}, raiz } = {}) {
  let m = null; t.after(() => m?.fila?.encerrar());
  const base = await pastaTemp(t), casa = raiz ?? path.join(base, 'biblioteca'), dados = path.join(base, 'dados'), tmp = path.join(base, 'tmp');
  await Promise.all([casa, dados, tmp].map((p) => fsp.mkdir(p, { recursive: true })));
  const som = await tom(path.join(base, 'som.mp3'), { titulo: 'x' }), conta = { agora: 0, maximo: 0, comecos: [], infos: [] };
  m = { base, casa, dados, tmp, conta, falhas, disco: true, avisos: [], letras: [], pedidos: 0 };
  const youtube = {
    pastaNova: () => fsp.mkdtemp(path.join(tmp, 'b-')), capa: async () => null,
    info: async (url, { sinal }) => {
      const id = url.split('/').at(-1); conta.infos.push(id); conta.comecos.push(Date.now()); m.pedidos++;
      const f = m.falhas[id]?.shift?.() ?? m.falhas['*']?.(id); if (f) throw f.code ? f : erro(f);
      await dormir(2); if (sinal.aborted) throw erro('cancelado');
      return { site: 'youtube', videoId: id, titulo: `Faixa ${id}`, artista: m.quem?.[id] ?? `Artista ${id[0]}`, album: '', ano: '', genero: '', duracao: 200 };
    },
    baixar: async ({ info, pasta, sinal, aoProgresso, meta }) => {
      conta.agora++; conta.maximo = Math.max(conta.maximo, conta.agora);
      try {
        const parcial = path.join(pasta, 'audio.part'); await fsp.writeFile(parcial, 'metade');
        for (let i = 1; i <= 5; i++) { await dormir(demora / 5); if (sinal.aborted) throw erro('cancelado'); aoProgresso({ fase: 'baixando', parte: i / 5 }); }
        const arquivo = path.join(pasta, 'pronto.mp3'); await fsp.copyFile(som, arquivo); (m.metas ??= []).push({ id: info.videoId, ...meta });
        return { arquivo, duracao: 200 };
      } finally { conta.agora--; }
    }
  };
  m.novaBib = async () => { const b = new Biblioteca({ raiz: casa, disponivel: async () => m.disco, lixeira: (p) => fsp.rm(p) }); await b.abrir(); return b; };
  m.bib = await m.novaBib();
  m.nova = () => new Fila({ pasta: dados, youtube, mb: { familia: async () => m.familia?.() ?? null }, bib: () => m.bib, idBib: () => 'b1', disponivel: () => m.disco, formato: () => 'mp3', idioma: () => 'pt-BR', avisar: (p) => m.avisos.push(structuredClone(p)), letras: (ids) => m.letras.push(ids), intervalo: 8, unidade: 1, pausa: [5, 10], pausaLonga: [10, 20], ...op });
  m.fila = m.nova();
  return m;
}
const itens = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ i, videoId: `a${i}`, url: `https://x/a${i}`, titulo: `Faixa a${i}`, artista: 'Artista a', duracao: 200, estado: 'fila', ...extra[i] }));
const junta = (m, n, { itens: extra, ...op } = {}) => m.fila.juntar({ cabeca: { titulo: 'Churrasco', site: 'youtube', album: false }, itens: itens(n, extra), modo: 'auto', genero: null, playlist: { nome: 'Churrasco' }, letras: true, ...op });
const lote = (m, id) => m.fila.d.lotes.find((l) => l.id === id), acabou = (m, id, ms) => esperar(() => lote(m, id)?.estado === 'fim' && m.avisos.some((a) => a.fim === id), ms, JSON.stringify(m.fila.ver()).slice(0, 600));
const limpo = async (m) => { assert.deepEqual(await fsp.readdir(m.tmp), [], 'sobrou pasta temporária'); assert.ok(!(await fsp.readdir(m.casa, { recursive: true })).some((f) => /\.part$|parcial|\.tmp$/.test(f)), 'arquivo pela metade na biblioteca'); };

test('uma de cada vez, com pausa que varia, na ordem da playlist e um aviso só no fim', async (t) => {
  const m = await mesa(t, { demora: 130, op: { pausa: [60, 90] } }), id = await junta(m, 9);
  await acabou(m, id);
  assert.equal(m.conta.maximo, 1);
  // Conta do fim de uma música até o começo da outra.
  for (let i = 1; i < m.conta.comecos.length; i++) assert.ok(m.conta.comecos[i] - m.conta.comecos[i - 1] >= 130 + 55);
  assert.deepEqual(contar(lote(m, id)), { total: 9, prontas: 9, tenho: 0, falhas: 0, faltam: 0 });
  const pl = m.bib.acharPlaylist('Churrasco');
  assert.deepEqual(pl.musicas.map((x) => m.bib.dados.musicas[x].videoId), Array.from({ length: 9 }, (_, i) => `a${i}`));
  assert.equal(m.avisos.filter((a) => a.fim).length, 1); assert.deepEqual(m.letras.map((l) => l.length), [9]);
  assert.equal((await audiosReais(m.casa)).length, 9); assert.ok((await audiosReais(m.casa)).every((p) => p.startsWith('Geral/')), 'na dúvida, Geral');
  assert.equal(m.avisos.at(-1).faltam, 0); await limpo(m);
});
test('as que já tenho entram na playlist na ordem certa, sem copiar o áudio', async (t) => {
  const m = await mesa(t), a = await junta(m, 2, { playlist: null }); await acabou(m, a);
  const [um] = Object.values(m.bib.dados.musicas).filter((x) => x.videoId === 'a1').map((x) => x.id);
  const b = await junta(m, 4, { itens: { 1: { estado: 'tenho', musica: um } } }); await acabou(m, b);
  assert.deepEqual(m.bib.acharPlaylist('Churrasco').musicas.map((x) => m.bib.dados.musicas[x].videoId), ['a0', 'a1', 'a2', 'a3']);
  assert.deepEqual(contar(lote(m, b)), { total: 4, prontas: 2, tenho: 2, falhas: 0, faltam: 0 });
  assert.equal((await audiosReais(m.casa)).length, 4);
});
test('juntar em uma playlist que existe: não repete nem muda a ordem da pessoa', async (t) => {
  const m = await mesa(t), a = await junta(m, 3); await acabou(m, a);
  const pl = m.bib.acharPlaylist('Churrasco'), minha = [...pl.musicas].reverse(); pl.musicas = [...minha];
  const b = await junta(m, 5, { playlist: { nome: pl.nome, id: pl.id } }); await acabou(m, b);
  assert.deepEqual(pl.musicas.slice(0, 3), minha); assert.deepEqual(pl.musicas.slice(3).map((x) => m.bib.dados.musicas[x].videoId), ['a3', 'a4']);
});
test('pausar e continuar', async (t) => {
  const m = await mesa(t, { demora: 60 }), id = await junta(m, 6);
  await esperar(() => contar(lote(m, id)).prontas >= 1); m.fila.pausar(); await dormir(80);
  const p = contar(lote(m, id)).prontas, n = m.pedidos; assert.ok(!m.fila.ocupada());
  await dormir(150); assert.deepEqual([contar(lote(m, id)).prontas, m.pedidos, m.conta.agora], [p, n, 0]); await limpo(m);
  assert.equal(m.fila.ver().pausada, 'pessoa');
  m.fila.continuar(); await acabou(m, id); assert.equal(contar(lote(m, id)).prontas, 6);
});
for (const apagar of [false, true]) test(`cancelar: ${apagar ? 'as que baixaram vão para a lixeira' : 'as que baixaram ficam'}`, async (t) => {
  const m = await mesa(t, { demora: 60 }), id = await junta(m, 8);
  await esperar(() => contar(lote(m, id)).prontas >= 2); const r = await m.fila.cancelar(id, { apagar });
  const n = (await audiosReais(m.casa)).length;
  assert.equal(n, apagar ? 0 : r.ficaram); assert.equal(Boolean(m.bib.acharPlaylist('Churrasco')), !apagar);
  if (!apagar) assert.equal(m.bib.acharPlaylist('Churrasco').musicas.length, n);
  await dormir(100); assert.equal(m.conta.agora, 0); assert.equal(m.fila.d.lotes.length, 0); await limpo(m);
});
test('fechar no meio e abrir de novo: continua de onde parou', async (t) => {
  const m = await mesa(t, { demora: 60 }), id = await junta(m, 7);
  await esperar(() => contar(lote(m, id)).prontas >= 2); await m.fila.encerrar(); await limpo(m);
  const antes = contar(lote(m, id)).prontas; m.bib = await m.novaBib(); m.fila = m.nova(); m.avisos.length = 0;
  assert.equal(contar(lote(m, id)).prontas, antes); m.fila.retomar(); await acabou(m, id);
  assert.equal(contar(lote(m, id)).prontas, 7); assert.equal((await audiosReais(m.casa)).length, 7);
  assert.deepEqual(m.bib.acharPlaylist('Churrasco').musicas.map((x) => m.bib.dados.musicas[x].videoId), ['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
});
test('app morto sem aviso: a fila gravada serve, e nada fica pela metade na biblioteca', async (t) => {
  const m = await mesa(t, { demora: 60 }), id = await junta(m, 5);
  await esperar(() => contar(lote(m, id)).prontas >= 1);
  const gravada = await fsp.readFile(path.join(m.dados, 'fila-baixar.json'), 'utf8'); await m.fila.encerrar();
  await fsp.writeFile(path.join(m.dados, 'fila-baixar.json'), gravada); m.bib = await m.novaBib(); m.fila = m.nova(); m.avisos.length = 0;
  assert.ok(lote(m, id).itens.every((x) => x.estado !== 'baixando')); m.fila.retomar(); await acabou(m, id);
  assert.equal((await audiosReais(m.casa)).length, 5);
  await fsp.writeFile(path.join(m.dados, 'fila-baixar.json'), '{"versao":1,"lot'); assert.ok(Array.isArray(m.nova().d.lotes));
});
test('site pede para esperar: cada espera é maior, avisa e continua sozinho', async (t) => {
  const m = await mesa(t, { falhas: { a0: ['sc-espere', 'site-espere', 'sc-espere'] } }), vistas = [];
  const de = m.fila._esperar.bind(m.fila); m.fila._esperar = (...a) => { de(...a); vistas.push(m.fila.espera.ate - Date.now()); };
  const id = await junta(m, 3, { itens: Object.fromEntries([0, 1, 2].map((i) => [i, { url: `https://soundcloud.com/x/a${i}` }])) }); await acabou(m, id);
  assert.equal(vistas.length, 3); assert.ok(vistas[0] < vistas[1] && vistas[1] < vistas[2], String(vistas));
  assert.ok(m.avisos.some((a) => a.espera?.motivo === 'site')); assert.equal(contar(lote(m, id)).prontas, 3);
});
test('internet cai: ninguém falha, e continua quando ela volta', async (t) => {
  let fora = true; const m = await mesa(t, { falhas: { '*': () => (fora ? 'sem-internet' : null) } }), id = await junta(m, 4);
  await esperar(() => m.avisos.some((a) => a.espera?.motivo === 'internet')); await dormir(15); fora = false;
  await acabou(m, id); assert.deepEqual(contar(lote(m, id)), { total: 4, prontas: 4, tenho: 0, falhas: 0, faltam: 0 });
});
test('disco cheio: pausa, explica e continua com um clique', async (t) => {
  const cheio = Object.assign(new Error('ENOSPC: no space left'), { code: 'ENOSPC' }), m = await mesa(t, { falhas: { a1: [cheio] } }), id = await junta(m, 4);
  await esperar(() => m.fila.ver().pausada === 'disco-cheio'); await dormir(60); assert.equal(contar(lote(m, id)).falhas, 0); await limpo(m);
  m.fila.continuar(); await acabou(m, id); assert.equal(contar(lote(m, id)).prontas, 4);
});
test('HD sai no meio: espera e continua quando ele volta', async (t) => {
  const m = await mesa(t, { demora: 50 }), id = await junta(m, 5);
  await esperar(() => contar(lote(m, id)).prontas >= 1); m.disco = false; m.fila.mudouDisco(); await dormir(200);
  const n = (await audiosReais(m.casa)).length; assert.equal(m.fila.ver().espera.motivo, 'disco'); assert.equal(contar(lote(m, id)).falhas, 0);
  await dormir(100); assert.equal((await audiosReais(m.casa)).length, n);
  m.disco = true; m.fila.mudouDisco(); await acabou(m, id); assert.equal((await audiosReais(m.casa)).length, 5); await limpo(m);
});
test('uma falha não para as outras: tenta de novo no fim e depois quando a pessoa pede', async (t) => {
  const m = await mesa(t, { falhas: { a0: ['falha-download', 'falha-download'], a1: ['video-indisponivel'], a2: ['falha-download'] }, op: { juntas: 1 } }), id = await junta(m, 5);
  await acabou(m, id);
  assert.deepEqual(contar(lote(m, id)), { total: 5, prontas: 3, tenho: 0, falhas: 2, faltam: 0 });
  assert.deepEqual(m.conta.infos, ['a0', 'a1', 'a2', 'a3', 'a4', 'a0', 'a2']);
  assert.deepEqual(lote(m, id).itens.slice(0, 2).map((x) => x.motivo), ['erro', 'removida']);
  m.avisos.length = 0; m.fila.denovo(id); await acabou(m, id); assert.equal(contar(lote(m, id)).falhas, 0);
  assert.equal(m.bib.acharPlaylist('Churrasco').musicas.length, 5); assert.deepEqual(m.letras.map((l) => l.length), [3, 2]);
});
test('gênero: a escolha da pessoa vence a sugestão atrasada, e a pasta só nasce no download', async (t) => {
  let solta; const m = await mesa(t, { demora: 40 }); m.familia = () => new Promise((r) => { solta = () => r('rock'); });
  const id = await junta(m, 4, { itens: { 0: { genero: 'Forró', de: 'pessoa' }, 1: { doSite: 'Hip-hop' } } });
  assert.equal(m.fila.trocarGenero(id, [3], 'Vaporwave'), 1); assert.ok(!(await fsp.readdir(path.join(m.casa, 'Generos')).catch(() => [])).includes('Vaporwave'));
  await esperar(() => solta); solta(); await acabou(m, id);
  const g = Object.fromEntries(Object.values(m.bib.dados.musicas).map((x) => [x.videoId, x.genero]));
  assert.deepEqual([g.a0, g.a1, g.a2, g.a3], ['Forró', 'Rap', 'Rock', 'Vaporwave']);
  assert.equal(m.fila.trocarGenero(id, [3], 'Outro'), 0, 'depois de pronta, é Organizar');
});
test('nomes que chegam depois completam a fila, sem mexer na escolha da pessoa', async (t) => {
  const m = await mesa(t, { demora: 60 }), id = await junta(m, 5, { itens: { 3: { titulo: '', artista: '', genero: 'Forró', de: 'pessoa' }, 4: { titulo: '' } } });
  m.fila.completar(id, [{ i: 3, titulo: 'Nova', artista: 'Z', duracao: 9, genero: 'Rock', capa: '', videoId: 'a3', url: 'https://x/a3', motivo: null }, { i: 4, titulo: 'Só prévia', artista: 'Z', videoId: 'a4', motivo: 'previa' }]); m.fila.completou(id);
  const l = lote(m, id).itens; assert.deepEqual([l[3].titulo, l[3].genero, l[4].estado, l[4].motivo], ['Nova', 'Forró', 'falhou', 'previa']);
  await acabou(m, id); assert.deepEqual(contar(lote(m, id)), { total: 5, prontas: 4, tenho: 0, falhas: 1, faltam: 0 });
});
test('modos: um gênero para todas e pasta Geral; álbum leva número da faixa', async (t) => {
  const m = await mesa(t), a = await junta(m, 2, { modo: 'um', genero: 'Samba', playlist: null }); await acabou(m, a);
  assert.ok((await audiosReais(m.casa)).every((p) => p.startsWith('Generos/Samba/')));
  const b = await m.fila.juntar({ cabeca: { titulo: 'Maré Alta', site: 'youtube', album: true }, itens: itens(3).map((x) => ({ ...x, videoId: `b${x.i}`, url: `https://x/b${x.i}`, titulo: `Lado ${x.i}`, faixa: x.i + 1 })), modo: 'geral', genero: null, playlist: null, letras: false }); await acabou(m, b);
  const l = Object.values(m.bib.dados.musicas).filter((x) => x.videoId.startsWith('b')).sort((x, y) => x.videoId.localeCompare(y.videoId));
  assert.deepEqual(l.map((x) => [x.titulo, x.album, x.faixa]), [['Lado 0', 'Maré Alta', 1], ['Lado 1', 'Maré Alta', 2], ['Lado 2', 'Maré Alta', 3]]);
  assert.deepEqual(m.bib.acharAlbum('Maré Alta').musicas, l.map((x) => x.id)); assert.equal(m.letras.length, 1);
  assert.ok(l.every((x) => x.caminho.startsWith('Geral/')));
});
test('outra playlist colada durante o download entra na fila', async (t) => {
  const m = await mesa(t), a = await junta(m, 3), b = await junta(m, 3, { cabeca: { titulo: 'Segunda', site: 'youtube' }, itens: Object.fromEntries([0, 1, 2].map((i) => [i, { videoId: `c${i}`, url: `https://x/c${i}`, titulo: `C${i}` }])), playlist: { nome: 'Segunda' } });
  await acabou(m, b); assert.equal(lote(m, a).estado, 'fim'); assert.deepEqual(m.conta.infos.slice(0, 3).sort(), ['a0', 'a1', 'a2']);
  m.fila.dispensar(a); m.fila.dispensar(b); assert.equal(m.fila.ver().lotes.length, 0);
});

/* ---------- 1.1.5: álbuns e artistas ---------- */
const separar = (o = {}) => ({ album: 'cada', destinos: {}, fotos: {}, ...o });
const daId = (m, id) => Object.values(m.bib.dados.musicas).find((x) => x.videoId === id);
const albuns = (m) => Object.values(m.bib.dados.albuns);
test('álbum de cada música: homônimos de artistas diferentes não se misturam, e a ordem é a do link', async (t) => {
  const m = await mesa(t); m.quem = { a0: 'Lia Prado', a1: 'Tarumã 9', a2: 'LIA PRADO', a3: 'Lia Prado' };
  const id = await junta(m, 4, { separar: separar(), itens: { 0: { album: 'Mar', artista: 'Lia Prado', artistas: ['Lia Prado'] }, 1: { album: 'Mar', artista: 'Tarumã 9', artistas: ['Tarumã 9'] }, 2: { album: 'MAR', artista: 'LIA PRADO', artistas: ['LIA PRADO'] }, 3: { album: '', artista: 'Lia Prado', artistas: ['Lia Prado'], semAlbum: true } } });
  await acabou(m, id);
  const l = albuns(m); assert.equal(l.length, 2, JSON.stringify(l));
  assert.deepEqual(l.map((a) => a.musicas.map((x) => m.bib.dados.musicas[x].videoId)).sort((a, b) => b.length - a.length), [['a0', 'a2'], ['a1']]);
  assert.equal(daId(m, 'a3').album || '', ''); await limpo(m);
});
test('um álbum novo para todas: coletânea fica um álbum só, na ordem, e vai para dentro do arquivo', async (t) => {
  const m = await mesa(t), it = Object.fromEntries([0, 1, 2, 3, 4].map((i) => [i, { artista: `Pessoa ${i}`, artistas: [`Pessoa ${i}`], destino: 'n:festa' }]));
  const id = await junta(m, 5, { separar: separar({ album: 'um', destinos: { 'n:festa': { nome: 'Festa' } } }), itens: it }); await acabou(m, id);
  const l = albuns(m); assert.equal(l.length, 1); assert.equal(l[0].nome, 'Festa');
  assert.deepEqual(l[0].musicas.map((x) => m.bib.dados.musicas[x].videoId), ['a0', 'a1', 'a2', 'a3', 'a4']);
  assert.ok(m.metas.every((x) => x.album === 'Festa'), JSON.stringify(m.metas[0]));
});
test('sem separar por álbum, a música entra sem álbum e com o artista', async (t) => {
  const m = await mesa(t), id = await junta(m, 2, { separar: separar({ album: null }), itens: { 0: { album: 'Mar' }, 1: { album: 'Mar' } } }); await acabou(m, id);
  assert.equal(albuns(m).length, 0); assert.ok(Object.values(m.bib.dados.musicas).every((x) => x.artista && !x.album));
});
test('cancelar antes da primeira música não deixa álbum nem artista novo', async (t) => {
  const m = await mesa(t, { demora: 900 }), id = await junta(m, 2, { separar: separar({ album: 'um', destinos: { 'n:festa': { nome: 'Festa' } } }), itens: { 0: { destino: 'n:festa' }, 1: { destino: 'n:festa' } } });
  await dormir(40); await m.fila.cancelar(id, true); await dormir(80);
  assert.equal(albuns(m).length, 0); assert.deepEqual(m.bib.dados.artistas ?? {}, {}); await limpo(m);
});
