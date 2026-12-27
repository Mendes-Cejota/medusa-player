// A lista de álbuns ou de artistas que abre ao lado da setinha: busca, os que já existem com a capa, e criar.
import { h, t, icone, chave } from './nucleo.js';
import { abrirAoLado } from './ao-lado.js';
import { imagemDoComputador } from './foto-artista.js';

/**
 * @param {HTMLElement} ancora
 * @param {{tipo: 'album'|'artista', titulo: string, atual: string|null, itens: {id: string, nome: string, sub?: string, dica?: string, capa: () => HTMLElement}[],
 *   sem?: boolean, aoEscolher: (id: string) => void, aoCriar: (nome: string, foto: Uint8Array|null) => void}} op
 * Criar só anota: nada passa a existir antes de a pessoa baixar.
 */
export function escolherDestino(ancora, op) {
  const x = (k) => t(op.tipo === 'album' ? `destino.album.${k}` : `destino.artista.${k}`);
  let busca = '', fechar = () => {}, foto = null, ate = 60;
  const rol = h('div', { class: 'generos-rol com-capas', role: 'group', 'aria-label': op.titulo });
  const usar = (id) => { fechar(); op.aoEscolher(id); };
  const linha = (e) => h('button', { type: 'button', 'aria-pressed': String(op.atual === e.id), onclick: () => usar(e.id) }, e.capa(), h('span', {}, h('b', { title: e.nome }, e.nome), e.dica || e.sub ? h('small', {}, e.dica || e.sub) : null));
  const certos = () => { const k = chave(busca); return op.itens.filter((e) => !k || chave(`${e.nome} ${e.sub ?? ''}`).includes(k)); };
  const pintar = () => {
    const l = certos(), sem = op.sem && !busca.trim() ? [h('button', { type: 'button', 'aria-pressed': String(op.atual === ''), onclick: () => usar('') }, h('span', { class: 'capa-vazia mini' }, icone('ninguem', 22)), h('span', {}, h('b', {}, x('sem'))))] : [];
    // Primeiro, o que já está escolhido.
    const i = l.findIndex((e) => e.id === op.atual), arrumada = i > 0 ? [l[i], ...l.slice(0, i), ...l.slice(i + 1)] : l;
    rol.replaceChildren(...sem, ...arrumada.slice(0, ate).map(linha), ...(l.length || sem.length ? [] : [h('p', {}, x('nenhum'))]));
  };
  // Em bibliotecas grandes, as outras aparecem ao rolar.
  rol.addEventListener('scroll', () => { if (rol.scrollTop + rol.clientHeight > rol.scrollHeight - 200 && ate < certos().length) { ate += 60; const y = rol.scrollTop; pintar(); rol.scrollTop = y; } }, { passive: true });
  pintar();
  const campoBusca = h('input', { type: 'text', class: 'campo', 'aria-label': x('buscar'), placeholder: x('buscar'), oninput: (e) => { busca = e.target.value; ate = 60; rol.scrollTop = 0; pintar(); } });
  const campo = h('input', { type: 'text', class: 'campo', 'aria-label': x('nome'), placeholder: x('nome'), maxlength: 120 });
  const criar = () => {
    const n = campo.value.replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!n) return campo.focus();
    fechar();
    return op.aoCriar(n, foto);
  };
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); criar(); } });
  const comFoto = h('button', { type: 'button', class: 'nova-capa', 'aria-label': x('foto'), title: x('foto'), onclick: async () => {
    const f = await imagemDoComputador();
    if (!f || !comFoto.isConnected) return;
    foto = f;
    comFoto.replaceChildren(h('img', { src: URL.createObjectURL(new Blob([f], { type: 'image/jpeg' })), alt: '' }));
    campo.focus();
  } }, icone('camera', 20));
  abrirAoLado(ancora, { titulo: op.titulo, rotulo: x('escolher'), classe: 'escolher-destino', foco: () => rol.querySelector('[aria-pressed=true]') ?? campoBusca, montar: (f) => { fechar = f; return [campoBusca, rol, h('div', { class: 'generos-novo' }, comFoto, campo, h('button', { type: 'button', class: 'criar', 'aria-label': x('criar'), onclick: criar }, t('baixar.criar')))]; } });
}
