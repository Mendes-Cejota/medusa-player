// A lista de gêneros que abre ao lado da setinha: sugestão, os que a pessoa já usa, Geral e um novo.
import { h, t, icone, chave, ordemNome, dados } from './nucleo.js';
import { botao } from './pecas.js';

// Gêneros criados aqui valem para todas as músicas, mesmo antes de a pasta existir.
const novos = [];
export const guardarNovo = (g) => { if (g && !novos.includes(g)) novos.push(g); };
export function todosOsGeneros() {
  const geral = chave('Geral'), vistos = new Map();
  for (const g of [...Object.values(dados().musicas).map((m) => m.genero), ...novos]) { const k = chave(g); if (k && k !== geral && !vistos.has(k)) vistos.set(k, g); }
  return [...vistos.values()].map((nome) => ({ nome })).sort(ordemNome('nome')).map((x) => x.nome);
}
export const nomeGenero = (g) => (g ? g : t('playlist.geral'));

/**
 * @param {HTMLElement} ancora o botão que abriu
 * @param {{titulo: string, atual: string|null, sugestao: string|null, outras?: {n: number, artista: string}, aoEscolher: (genero: string, todas: boolean) => void}} op
 * Genero vazio quer dizer pasta Geral.
 */
export function escolherGenero(ancora, op) {
  const aberto = document.querySelector('.menu-flutuante');
  if (aberto) { const mesma = aberto.ancora === ancora; aberto.fechar(); if (mesma) return; }
  let todas = Boolean(op.outras), busca = '';
  const sug = op.sugestao || null, lista = [...new Set([...(sug ? [sug] : []), ...todosOsGeneros()])], rol = h('div', { class: 'generos-rol', role: 'group', 'aria-label': op.titulo });
  const usar = (g) => { fechar(); op.aoEscolher(g, todas && Boolean(op.outras)); };
  const linha = (g, nome, dica) => h('button', { type: 'button', 'aria-pressed': String(op.atual === g), onclick: () => usar(g) }, h('span', {}, nome), dica ? h('small', {}, dica) : null);
  const pintar = () => {
    const k = chave(busca), certos = lista.filter((g) => !k || chave(g).includes(k)), geral = !k || chave(nomeGenero('')).includes(k);
    rol.replaceChildren(...certos.map((g) => linha(g, g, g === sug ? t('playlist.sugestao') : null)), ...(geral ? [linha('', nomeGenero(''))] : []), ...(certos.length || geral ? [] : [h('p', {}, t('playlist.nenhumGenero'))]));
  };
  pintar();
  const campo = h('input', { type: 'text', class: 'campo', 'aria-label': t('playlist.novoGenero'), placeholder: t('playlist.novoGenero'), maxlength: 80 });
  const criar = () => {
    const n = campo.value.replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '');
    if (!n) return campo.focus();
    if (chave(n) === chave('Geral') || chave(n) === chave(nomeGenero(''))) return usar('');
    // Já existe com outra escrita: usa o que existe.
    const ja = lista.find((g) => chave(g) === chave(n));
    if (!ja) guardarNovo(n);
    usar(ja ?? n);
  };
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); criar(); } });
  const caixa = h('div', { class: 'menu-flutuante escolher-genero', role: 'dialog', 'aria-label': t('playlist.escolherGenero') },
    h('div', { class: 'generos-topo' }, h('b', {}, op.titulo), botao('redondo', t('comum.fechar'), icone('xis', 18, { traco: 2.4 }), () => fechar())),
    lista.length > 8 ? h('input', { type: 'text', class: 'campo', 'aria-label': t('playlist.buscarGenero'), placeholder: t('playlist.buscarGenero'), oninput: (e) => { busca = e.target.value; pintar(); } }) : null,
    rol, h('div', { class: 'generos-novo' }, campo, h('button', { type: 'button', class: 'criar', onclick: criar }, t('baixar.criar'))),
    op.outras ? h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { todas = e.target.checked; } }), h('span', {}, t('playlist.usarNas', op.outras))) : null);
  const fora = (e) => { if (!caixa.contains(e.target) && !ancora.contains(e.target)) fechar(); };
  const rolou = (e) => { if (!caixa.contains(e.target)) fechar(); };
  function fechar() {
    caixa.remove();
    removeEventListener('pointerdown', fora, true); removeEventListener('wheel', rolou, true); removeEventListener('resize', fechar);
    // A tela pode ter sido redesenhada: volta para o botão que ocupa o mesmo lugar.
    const a = ancora.isConnected ? ancora : document.querySelector(`[data-foco="${CSS.escape(ancora.dataset.foco ?? '')}"]`);
    if (a) { a.setAttribute('aria-expanded', 'false'); a.focus({ focusVisible: false, preventScroll: true }); }
  }
  Object.assign(caixa, { fechar, ancora });
  // Tab fica dentro da caixa.
  caixa.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const l = [...caixa.querySelectorAll('button,input')].filter((x) => x.offsetParent), i = l.indexOf(document.activeElement);
    e.preventDefault();
    l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus({ focusVisible: true });
  });
  document.body.append(caixa);
  ancora.setAttribute('aria-expanded', 'true');
  // Ao lado do botão. Nunca sai da janela, nem na última linha.
  const a = ancora.getBoundingClientRect(), l = caixa.offsetWidth, alt = caixa.offsetHeight, m = 12;
  const esq = a.left - l - m >= m ? a.left - l - m : a.right + l + m * 2 <= innerWidth ? a.right + m : Math.max(m, innerWidth - l - m);
  caixa.style.left = `${esq}px`;
  caixa.style.top = `${Math.max(m, Math.min(a.top - 40, innerHeight - alt - m))}px`;
  addEventListener('pointerdown', fora, true); addEventListener('wheel', rolou, true); addEventListener('resize', fechar);
  const ligado = rol.querySelector('[aria-pressed=true]') ?? rol.querySelector('button') ?? campo;
  ligado.focus({ focusVisible: ancora.matches(':focus-visible') });
  ligado.scrollIntoView({ block: 'nearest' });
}
