// Modificar: uma janela só, com o que a música tem hoje. A mesma escolha de artistas serve para o menu e para as playlists que vão baixar.
import { E, h, t, icone, dados, musica, avisar, textoErro } from './nucleo.js';
import { capa, pilula, pedir, recado, confirmar } from './pecas.js';
import { artistas, artistaDoNome } from './quem.js';
import { chaveArtista, limparArtista } from './artistas.js';
import { nomesDigitados, cantoresDe, MAXIMO } from './cantores.js';
import { itensDe, fichas, painelTodos, painelNovo, mesmo, juntarNomes, ordemDosArtistas, campoArtistas, conheco } from './escolhas.js';
import { imagemDoComputador } from './foto-artista.js';
import { avisoDesfazer } from './acoes-album.js';

const x = (k, v) => t(`modificar.${k}`, v), B = () => window.medusa.biblioteca;
const igualLista = (a, b) => a.length === b.length && a.every((n, i) => n === b[i]);
const tem = (l, n) => l.some((y) => chaveArtista(y) === chaveArtista(n));
// Os que ainda não existem entram na lista como novos.
const semPagina = (l) => [...new Map(l.map((n) => limparArtista(n)).filter((n) => n && !artistaDoNome(n)).map((n) => [chaveArtista(n), n])).values()];

/** A janela por dentro: refaz o corpo sem perder o foco, a rolagem nem o que está escrito. aoSair: devolve falso para continuar aberta. */
function janela({ classe, titulo, corpo, pe, aoSair, painel }) {
  const d = h('dialog', { class: `dialogo ${classe}`, 'aria-label': titulo }), meio = h('div', { class: 'mod-corpo' }), fim = h('div', { class: 'linha fim' }), erro = h('p', { class: 'erro', role: 'alert' });
  const refazer = () => {
    const a = document.activeElement, foco = d.contains(a) ? a.dataset.foco : null, sel = foco && a.selectionStart !== null && a.type === 'text' ? [a.selectionStart, a.selectionEnd] : null, y = meio.querySelector('.painel-todos') ? null : meio.scrollTop, p = corpo();
    meio.replaceChildren(...p.flat(Infinity).filter(Boolean));
    meio.querySelectorAll('.fichas.curtas').forEach((f) => f.ajustar());
    meio.classList.toggle('com-todos', painel.aberto);
    meio.scrollTop = painel.aberto ? 0 : y ?? d.rolou ?? 0;
    if (!painel.aberto) d.rolou = meio.scrollTop;
    rodape();
    if (!foco) return;
    const n = d.querySelector(`[data-foco="${CSS.escape(foco)}"]`);
    if (n && n.offsetParent && n !== document.activeElement) { n.focus({ preventScroll: true, focusVisible: false }); if (sel) try { n.setSelectionRange(...sel); } catch { /* campo sem seleção */ } }
  };
  meio.addEventListener('scroll', () => { if (!painel.aberto) d.rolou = meio.scrollTop; }, { passive: true });
  const rodape = () => { const f = d.contains(document.activeElement) ? document.activeElement.dataset.foco : null; fim.replaceChildren(...pe()); if (f?.startsWith('mod:pe')) fim.querySelector(`[data-foco="${f}"]:not([disabled])`)?.focus({ focusVisible: false }); };
  const sair = async () => { if (painel.aberto) { painel.aberto = false; return refazer(); } if (await aoSair()) d.close(); };
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); sair(); } });
  d.addEventListener('cancel', (e) => { if (e.target === d) { e.preventDefault(); sair(); } });
  d.append(h('h2', {}, titulo), meio, erro, fim);
  document.body.append(d);
  d.showModal();
  refazer();
  (meio.querySelector('input') ?? d).focus({ focusVisible: false });
  return { d, refazer, rodape, sair, erro: (s) => { erro.textContent = s; }, fechou: new Promise((ok) => d.addEventListener('close', () => { d.remove(); ok(); }, { once: true })) };
}

/* ---------- escolher os artistas ---------- */
/**
 * @param {{titulo?: string, sub: string, nomes: string[], varias?: boolean, talvez?: string[], comFoto?: boolean, acrescentar?: boolean}} op varias: vale para mais de uma música, e dá para acrescentar ou trocar.
 * @returns {Promise<{nomes: string[], acrescentar: boolean, fotos: Map<string, Uint8Array>}|null>}
 */
export async function escolherArtistas(op) {
  const s = { nomes: juntarNomes([], op.nomes), texto: '', soma: op.acrescentar ?? true, painel: painelNovo(), fotos: new Map(), talvez: op.talvez ?? [] }, antes = [...s.nomes];
  let r = null;
  const por = (l) => { s.nomes = l; j.refazer(); }, lista = {
    tipo: 'artistas', titulo: t('menu.artistas'), novo: t('baixar.novoArtista'), varios: true, painel: s.painel, linhas: 3, desenhar: () => j.refazer(), itens: () => itensDe('artistas', semPagina([...s.nomes, ...s.talvez])), escolhido: (y) => tem(s.nomes, y.nome),
    aoClicar: (y) => por(tem(s.nomes, y.nome) ? s.nomes.filter((n) => chaveArtista(n) !== chaveArtista(y.nome)) : juntarNomes(s.nomes, [y.nome])), aoCriar: (n) => por(juntarNomes(s.nomes, nomesDigitados(n, conheco))) };
  const vale = () => s.nomes.length && (op.varias || !igualLista(s.nomes, antes) || op.talvez?.length);
  const j = janela({
    classe: 'modificar artistas-da-musica', titulo: t('escolhas.quem'), painel: s.painel, aoSair: () => true,
    corpo: () => {
      if (s.painel.aberto) return [painelTodos(lista)];
      const f = fichas({ ...lista, primeiro: () => itensDe('artistas', semPagina([...s.nomes, ...s.talvez])).filter((y) => tem([...s.nomes, ...s.talvez], y.nome)), texto: () => s.texto }), campo = campoArtistas({ valor: s.texto, aoDigitar: (v) => { s.texto = v; f.refazer(); }, aoCriar: (n) => por(juntarNomes(s.nomes, n)) });
      // Uma foto do computador para quem acabou de ser criado.
      const sem = op.comFoto ? s.nomes.filter((n) => !artistaDoNome(n)) : [];
      return [h('p', { class: 'mod-sub', title: op.sub }, op.sub),
        op.varias ? h('div', { class: 'segmento', role: 'group' }, [[true, 'acrescentar'], [false, 'trocar']].map(([v, k]) => h('button', { type: 'button', 'aria-pressed': String(s.soma === v), 'data-foco': `mod:soma:${v}`, onclick: () => { s.soma = v; j.refazer(); } }, t(`escolhas.${k}`)))) : null,
        ordemDosArtistas(s.nomes, por), campo, f, sem.length ? h('div', { class: 'fichas' }, sem.map((n) => h('button', { type: 'button', class: 'ficha com-icone', 'data-foco': `mod:foto:${n}`, onclick: async () => { const b = await imagemDoComputador(); if (b) { s.fotos.set(n, b); j.refazer(); } } }, icone(s.fotos.has(n) ? 'certo' : 'camera', 18), t('escolhas.fotoDe', { nome: n })))) : null, h('p', { class: 'nota-letra' }, t('escolhas.diferenca'))];
    },
    pe: () => [pilula(t('comum.cancelar'), () => j.sair(), { foco: 'mod:pe:nao' }), pilula(t('escolhas.pronto'), () => { r = { nomes: s.nomes, acrescentar: Boolean(op.varias) && s.soma, fotos: s.fotos }; j.d.close(); }, { cheia: true, disabled: !vale(), foco: 'mod:pe:sim' })]
  });
  await j.fechou;
  return r;
}
const nomesDe = (m) => { const q = artistas().quem.get(m.id); return [q?.principal, ...(q?.convidados ?? [])].filter(Boolean).flatMap((a, i) => (i ? nomesDigitados(a.nome, conheco) : [a.nome])); };
const soConvidados = (m) => { const c = artistas().confirmados(m), q = artistas().quem.get(m.id); return (q?.convidados ?? []).filter((a) => !c.has(a.k)).map((a) => a.nome); };
const acham = (m) => cantoresDe({ titulo: m.titulo, artista: m.artista, artistas: m.artistas, producao: m.producao, confira: m.confira }, conheco).talvez;
/** A opção "Artistas" do menu, para uma ou várias músicas. */
export async function artistasDaMusica(ids) {
  ids = ids.filter((id) => musica(id) && !musica(id).deFora);
  if (!ids.length) return;
  const m = musica(ids[0]), um = ids.length === 1;
  const r = await escolherArtistas({ sub: um ? m.titulo : t('comum.musicas', { n: ids.length }), nomes: um ? nomesDe(m) : [], varias: !um, talvez: um ? [...soConvidados(m), ...acham(m)] : [] });
  if (!r) return;
  const v = { artistas: r.nomes, ...(r.acrescentar ? { acrescentar: true } : {}) };
  if (um && !(await podeSerIgual(m, { artistas: r.nomes }))) return;
  const f = await pedir(B().modificar(ids, v));
  if (f) await depois(ids, f);
}
/** Só tira o nome. O arquivo fica, e a música continua com os outros. */
export async function tirarArtista(id, nome) { const f = await pedir(B().modificar([id], { tirar: [nome] })); if (f) await depois([id], f, false); }

// Já existe outra igual: avisa antes de salvar.
async function podeSerIgual(m, v) {
  const nomes = v.artistas ?? nomesDe(m), r = await B().igual(m.id, { titulo: v.titulo ?? m.titulo, artista: nomes.join(', '), artistas: nomes.slice(0, MAXIMO) }), outra = r.ok && musica(r.ok);
  return !outra || Boolean(await confirmar(x('igual'), x('igualTexto', { titulo: outra.titulo, artista: outra.artista }), x('salvarMesmo'), t('baixar.voltar')));
}
async function depois(ids, f, perguntar = true) {
  E.dados.sel = null;
  avisar('desenhar');
  if (perguntar) {
    for (const v of f.vazias ?? []) if (await confirmar(x('vazia'), x('vaziaTexto', { nome: v.nome }), x('tirarPasta'), x('deixar'))) await pedir(B().pastaVazia(v.pasta));
    if (f.mudouNome && ids.length === 1 && E.config.letraBusca) {
      const M = window.medusa.letra, l = await M.ler(ids[0]);
      if (!l.erro && !l.ok && await confirmar(x('letra'), x('letraTexto', { titulo: musica(ids[0])?.titulo ?? '' }), x('procurarLetra'), x('agoraNao'))) M.achar(ids[0], 'nova');
    }
  }
  avisoDesfazer(x('pronta', { n: f.n }), async () => { if ((await pedir(B().desfazer(f.volta))) !== undefined) recado(t('sinc.desfeito')); avisar('desenhar'); }, `m:${ids[0]}`);
}

/* ---------- a janela Modificar ---------- */
let aberta = false;
export async function modificar(ids) {
  ids = [...new Set(ids)].filter((id) => musica(id) && !musica(id).deFora);
  if (!ids.length || aberta) return;
  aberta = true;
  try { await abrirModificar(ids); } finally { aberta = false; }
}
async function abrirModificar(ids) {
  const ms = ids.map(musica), m = ms[0], um = ids.length === 1, d = dados(), todos = (f) => { const v = f(ms[0]); return ms.every((y) => f(y) === v) ? v : null; };
  const albumDe = new Map();
  for (const a of Object.values(d.albuns)) for (const id of a.musicas) if (!albumDe.has(id) || mesmo(a.nome, musica(id)?.album)) albumDe.set(id, a.id);
  const listas = Object.values(d.playlists), quantas = new Map(listas.map((p) => [p.id, ids.filter((id) => p.musicas.includes(id)).length]));
  const hoje = { titulo: m.titulo, artistas: um ? nomesDe(m) : [], genero: todos((y) => y.genero ?? '') ?? '', album: todos((y) => albumDe.get(y.id) ?? ''), listas: listas.filter((p) => quantas.get(p.id) === ids.length).map((p) => p.id), faixa: m.faixa ? String(m.faixa) : '', ano: m.ano ?? '' };
  // album: um id, "n:nome" (novo), '' (sem álbum) ou nulo (cada uma no seu).
  const s = { ...structuredClone(hoje), soma: true, capa: null, url: null, confirma: false, novosA: [], novosP: [], texto: { artista: '', album: '', lista: '' }, mais: false, painel: painelNovo(), indo: false }, convidados = um ? soConvidados(m) : [], talvez = um ? acham(m) : [];
  const mudou = () => {
    const v = {}, g = s.genero.trim();
    if (um && s.titulo.trim() && s.titulo.trim() !== hoje.titulo) v.titulo = s.titulo.trim();
    if (s.artistas.length && (!igualLista(s.artistas, hoje.artistas) || s.confirma)) Object.assign(v, { artistas: s.artistas }, um || !s.soma ? {} : { acrescentar: true });
    if (g && g !== hoje.genero) v.genero = itensDe('generos').find((y) => mesmo(y.nome, g))?.nome ?? g;
    if (v.genero === hoje.genero) delete v.genero;
    if (s.album !== hoje.album) v.album = s.album === '' ? null : s.album.startsWith('n:') ? { nome: s.album.slice(2) } : { id: s.album };
    const mais = s.listas.filter((k) => !hoje.listas.includes(k)), menos = hoje.listas.filter((k) => !s.listas.includes(k));
    if (mais.length || menos.length) v.playlists = { por: mais.map((k) => (k.startsWith('n:') ? { nome: k.slice(2) } : { id: k })), tirar: menos };
    if (um && s.faixa.trim() !== hoje.faixa) v.faixa = s.faixa.trim();
    if (um && s.ano.trim() !== hoje.ano) v.ano = s.ano.trim();
    if (s.capa) v.capa = s.capa;
    return v;
  };
  const vale = (v = mudou()) => Object.keys(v).length > 0 && (!um || s.titulo.trim()) && (um ? s.artistas.length || !hoje.artistas.length : true) && (s.genero.trim() || !hoje.genero) && (v.ano === undefined || /^(\d{4})?$/.test(v.ano)) && (v.faixa === undefined || /^\d{0,3}$/.test(v.faixa));
  const mexer = (o) => { Object.assign(s, o); j.refazer(); }, comum = { painel: s.painel, linhas: 2, desenhar: () => j.refazer() };
  const L = {
    artistas: { ...comum, tipo: 'artistas', titulo: t('menu.artistas'), novo: t('baixar.novoArtista'), varios: true, itens: () => itensDe('artistas', semPagina([...s.artistas, ...talvez])), escolhido: (y) => tem(s.artistas, y.nome), aoClicar: (y) => mexer({ artistas: tem(s.artistas, y.nome) ? s.artistas.filter((n) => chaveArtista(n) !== chaveArtista(y.nome)) : juntarNomes(s.artistas, [y.nome]) }), aoCriar: (n) => mexer({ artistas: juntarNomes(s.artistas, nomesDigitados(n, conheco)) }) },
    generos: { ...comum, tipo: 'generos', titulo: t('menu.generos'), novo: t('playlist.novoGenero'), itens: () => itensDe('generos'), escolhido: (y) => mesmo(y.nome, s.genero), aoClicar: (y) => mexer({ genero: y.nome }), aoCriar: (n) => mexer({ genero: n }) },
    albuns: { ...comum, tipo: 'albuns', titulo: t('menu.albuns'), novo: t('baixar.novoAlbum'), sem: { rotulo: t('albuns.sem'), ligado: s.album === '', usar: () => mexer({ album: '' }) }, itens: () => itensDe('albuns', s.novosA), escolhido: (y) => y.id === s.album, aoClicar: (y) => mexer({ album: y.id }), aoCriar: (n) => { n = n.trim(); const ja = itensDe('albuns', s.novosA).find((y) => mesmo(y.nome, n)); if (!ja) s.novosA.unshift({ id: `n:${n}`, nome: n }); mexer({ album: ja?.id ?? `n:${n}`, texto: { ...s.texto, album: '' } }); } },
    playlists: { ...comum, tipo: 'playlists', titulo: t('menu.playlists'), novo: t('baixar.novaPlaylist'), varios: true, itens: () => [...s.novosP.map((n) => ({ id: `n:${n}`, nome: n, n: 0, novo: true, usado: Date.now(), capa: () => capa(null, 'mini') })), ...itensDe('playlists').map((y) => ({ ...y, id: y.idReal }))], escolhido: (y) => s.listas.includes(y.id), aoClicar: (y) => mexer({ listas: s.listas.includes(y.id) ? s.listas.filter((k) => k !== y.id) : [...s.listas, y.id] }), aoCriar: (n) => { n = n.trim(); const ja = L.playlists.itens().find((y) => mesmo(y.nome, n)); if (!ja) s.novosP.unshift(n); const k = ja?.id ?? `n:${n}`; mexer({ listas: s.listas.includes(k) ? s.listas : [...s.listas, k], texto: { ...s.texto, lista: '' } }); } }
  };
  const parte = (rot, ...filhos) => h('section', { class: 'mod-parte', 'aria-label': rot }, h('h3', {}, rot), filhos);
  const criar = (rot, k, lista, f) => {
    const i = h('input', { type: 'text', class: 'campo', 'aria-label': rot, placeholder: rot, maxlength: 200, value: s.texto[k], 'data-foco': `mod:n:${k}`, oninput: (e) => { s.texto[k] = e.target.value; f.refazer(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); if (i.value.trim()) lista.aoCriar(i.value); } } });
    return h('div', { class: 'com-botao' }, i, h('button', { type: 'button', class: 'ficha', 'data-foco': `mod:c:${k}`, onclick: () => (i.value.trim() ? lista.aoCriar(i.value) : i.focus()) }, t('baixar.criar')));
  };
  const texto = (rot, k, op = {}) => h('input', { type: 'text', class: 'campo', 'aria-label': rot, value: s[k], maxlength: 300, 'data-foco': `mod:${k}`, oninput: (e) => { s[k] = e.target.value; j.rodape(); op.aoMudar?.(); }, ...op.a });
  const verCapa = () => {
    if (s.url) return h('img', { class: 'mod-capa', src: s.url, alt: '' });
    const a = s.capa === 'album' ? d.albuns[albumDe.get(m.id)] : null, outra = a && (a.foto ? { id: `foto:${a.foto}`, mtime: 1, capa: true } : musica(a.capaDe) ?? a.musicas.map(musica).find((y) => y?.capa && y.id !== m.id));
    return s.capa === 'original' ? h('span', { class: 'mod-capa capa-vazia' }, icone('sincronizar', 34)) : capa(outra || m, 'mod-capa');
  };
  const opcaoCapa = (k, ic, rot, ligado, f) => h('button', { type: 'button', class: 'ficha com-icone', 'aria-pressed': String(ligado), 'data-foco': `mod:capa:${k}`, onclick: f }, icone(ic, 18), rot);
  const limparUrl = () => { if (s.url) URL.revokeObjectURL(s.url); s.url = null; };
  const daAlbum = ids.some((id) => d.albuns[albumDe.get(id)]?.musicas.length > 1 || d.albuns[albumDe.get(id)]?.foto), trocada = ms.some((y) => y.capaAntes !== undefined);
  const corpo = () => {
    if (s.painel.aberto) { const l = L[s.painel.tipo]; if (l.sem) l.sem.ligado = s.album === ''; return [painelTodos(l)]; }
    const fa = fichas({ ...L.artistas, primeiro: () => L.artistas.itens().filter((y) => tem([...s.artistas, ...talvez], y.nome)), texto: () => s.texto.artista }), fg = fichas({ ...L.generos, texto: () => (s.genero === hoje.genero ? '' : s.genero) }), fp = fichas({ ...L.playlists, texto: () => s.texto.lista });
    const fb = fichas({ ...L.albuns, antes: [h('button', { type: 'button', class: 'ficha', 'aria-pressed': String(s.album === ''), 'data-foco': 'mod:semalbum', onclick: () => mexer({ album: '' }) }, t('albuns.sem'))], texto: () => s.texto.album });
    return [h('div', { class: 'mod-topo' }, verCapa(), h('div', {},
      um ? h('label', { class: 'mod-nome' }, h('span', {}, x('nome')), texto(x('nome'), 'titulo')) : h('p', { class: 'mod-sub' }, x('varias', { n: ids.length })),
      h('div', { class: 'fichas' }, opcaoCapa('pc', 'camera', x('capa'), s.capa instanceof Uint8Array, async () => { const b = await imagemDoComputador(); if (b) { limparUrl(); mexer({ capa: b, url: URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })) }); } }),
        daAlbum ? opcaoCapa('album', 'albuns', x('capaAlbum'), s.capa === 'album', () => { limparUrl(); mexer({ capa: s.capa === 'album' ? null : 'album' }); }) : null, trocada ? opcaoCapa('orig', 'sincronizar', x('capaOriginal'), s.capa === 'original', () => { limparUrl(); mexer({ capa: s.capa === 'original' ? null : 'original' }); }) : null))),
    parte(t('menu.artistas'), um ? null : h('div', { class: 'segmento', role: 'group' }, [[true, 'acrescentar'], [false, 'trocar']].map(([v, k]) => h('button', { type: 'button', 'aria-pressed': String(s.soma === v), 'data-foco': `mod:soma:${v}`, onclick: () => mexer({ soma: v }) }, t(`escolhas.${k}`)))),
      ordemDosArtistas(s.artistas, (l) => mexer({ artistas: l }), um ? {} : { vazio: x('comoEsta') }), campoArtistas({ valor: s.texto.artista, aoDigitar: (v) => { s.texto.artista = v; fa.refazer(); }, aoCriar: (n) => mexer({ artistas: juntarNomes(s.artistas, n) }) }), fa,
      convidados.length ? h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: s.confirma, 'data-foco': 'mod:confirma', onchange: (e) => mexer({ confirma: e.target.checked }) }), h('span', {}, x('darPagina', { nomes: convidados.join(', ') }))) : null),
    parte(t('baixar.genero'), texto(t('baixar.genero'), 'genero', { aoMudar: () => fg.refazer(), a: { placeholder: um ? t('baixar.digiteGenero') : x('comoEsta'), maxlength: 80 } }), fg),
    parte(t('sinc.album'), !um && s.album === null ? h('p', { class: 'mod-sub' }, x('comoEsta')) : null, fb, criar(t('baixar.novoAlbum'), 'album', L.albuns, fb)),
    parte(t('menu.playlists'), fp, criar(t('baixar.novaPlaylist'), 'lista', L.playlists, fp)),
    um ? h('details', { class: 'mod-mais', open: s.mais, ontoggle: (e) => { s.mais = e.currentTarget.open; } }, h('summary', { 'data-foco': 'mod:mais' }, x('mais')), h('div', { class: 'mod-dois' }, h('label', {}, h('span', {}, x('faixa')), texto(x('faixa'), 'faixa', { a: { inputmode: 'numeric', maxlength: 3 } })), h('label', {}, h('span', {}, x('ano')), texto(x('ano'), 'ano', { a: { inputmode: 'numeric', maxlength: 4, placeholder: '2026' } })))) : null];
  };
  const salvar = async () => {
    // O que foi escrito e ainda não virou ficha também vale.
    if (s.texto.artista.trim()) { s.artistas = juntarNomes(s.artistas, nomesDigitados(s.texto.artista, conheco)); s.texto.artista = ''; }
    const v = mudou();
    if (s.indo || !vale(v)) return j.refazer();
    s.indo = true; j.erro(''); j.rodape();
    try {
      if (um && (v.titulo || v.artistas) && !(await podeSerIgual(m, v))) return;
      const r = await B().modificar(ids, v);
      if (r.erro) return j.erro(textoErro(r));
      feito = r.ok; j.d.close();
    } finally { s.indo = false; if (!feito) j.rodape(); }
  };
  let feito = null;
  const j = janela({ classe: 'modificar', titulo: x('titulo'), painel: s.painel, corpo, aoSair: async () => !s.indo && (!Object.keys(mudou()).length || Boolean(await confirmar(x('sair'), x('sairTexto'), x('descartar'), x('continuar')))),
    pe: () => [pilula(t('comum.cancelar'), () => j.sair(), { foco: 'mod:pe:nao', disabled: s.indo }), pilula(t('foto.salvar'), salvar, { cheia: true, foco: 'mod:pe:sim', disabled: s.indo || !vale() })] });
  await j.fechou;
  limparUrl();
  if (feito) await depois(ids, feito);
}
