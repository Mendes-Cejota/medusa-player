// Os dois botões de um álbum: pôr na fila e tocar. Usados no álbum da frente e nos álbuns em grade.
import { E, h, t, icone, dados, musica, pode, ordemNome } from './nucleo.js';
import { artistaDaChave } from './quem.js';
import * as P from './tocador.js';
import { pedir } from './pecas.js';
import { precisaNumerar } from './fila-tocador.js';

const certos = new Map(); // álbum que acabou de ir para a fila: mostra um "certo" por alguns segundos
// Um artista usa a chave dele com "artista:" na frente, para não se confundir com um álbum.
const DE = 'artista:', doArtista = (id) => (id.startsWith(DE) ? artistaDaChave(id.slice(DE.length)) : null), nomeDe = (id) => doArtista(id)?.nome ?? dados().albuns[id]?.nome ?? '';
const idsDe = (id) => (id.startsWith(DE) ? musicasDoArtista(doArtista(id)) : dados().albuns[id]?.musicas ?? []).filter((x) => musica(x));
const motivo = (id) => t(!E.bib?.disponivel ? 'avisos.foraAgora' : id.startsWith(DE) ? 'artistas.semArquivos' : 'albuns.semArquivos');
// Álbum por álbum, cada um na sua ordem, e depois as soltas.
export function musicasDoArtista(a) {
  if (!a) return [];
  const dele = new Set(a.musicas), l = Object.values(dados().albuns).sort((x, y) => x.criada - y.criada).flatMap((y) => y.musicas.filter((id) => dele.has(id)));
  return [...new Set([...l, ...[...a.musicas].sort((x, y) => ordemNome('titulo')(musica(x) ?? {}, musica(y) ?? {}))])];
}
export const acoesArtista = (k, tam) => acoesAlbum(`${DE}${k}`, tam);

// Na ordem dos discos e das faixas. Só pergunta ao disco quando falta saber qual faixa é de qual disco.
async function emOrdem(id) {
  const a = dados().albuns[id], ids = idsDe(id);
  if (a && E.bib?.disponivel && precisaNumerar(a, ids.map(musica))) { const l = await pedir(window.medusa.biblioteca.numerar(id)); if (Array.isArray(l)) return l.filter((x) => musica(x)); }
  return ids;
}
const pulou = (n) => (n ? t('albuns.puladas', { n }) : '');

export function acoesAlbum(id, tam = 24) {
  const nome = nomeDe(id);
  let ocupado = false;
  const uma = (f) => async (e) => {
    e.stopPropagation();
    if (ocupado) return;
    if (!idsDe(id).some((x) => pode(musica(x)))) { mostrar([motivo(id)], null, id); return; }
    ocupado = true;
    try { await f(); } finally { ocupado = false; }
  };
  const naFila = uma(async () => {
    const ids = await emOrdem(id), boas = ids.filter((x) => pode(musica(x)));
    if (!boas.length) return;
    const marca = P.porVarias(boas);
    clearTimeout(certos.get(id));
    certos.set(id, setTimeout(() => { certos.delete(id); pintarAcoes(); }, 4000));
    pintarAcoes();
    const [antes, depois] = t('albuns.naFila', { nome: '\n' }).split('\n');
    mostrar([antes, h('b', { title: nome }, nome), depois, h('small', {}, pulou(ids.length - boas.length))], () => { P.desfazerVarias(marca); clearTimeout(certos.get(id)); certos.delete(id); pintarAcoes(); }, id);
  });
  const toca = uma(async () => {
    if (P.naVez(idsDe(id)) && (P.tocando() || P.posicao() > 0)) return P.alternar();
    const ids = await emOrdem(id), boas = ids.filter((x) => pode(musica(x)));
    if (!boas.length) return;
    if (ids.length > boas.length) mostrar([pulou(ids.length - boas.length)], null, id); else esconderAvisoFila();
    return P.tocarAlbum(boas);
  });
  const b1 = h('button', { type: 'button', class: 'acao fila', 'data-foco': `af:${id}`, onclick: naFila }), b2 = h('button', { type: 'button', class: 'acao toca', 'data-foco': `at:${id}`, onclick: toca });
  const por = (b, desenho, rotulo, dica, sem) => {
    if (b.dataset.icone !== desenho) { b.dataset.icone = desenho; b.replaceChildren(icone(desenho, tam, { traco: 2.1 })); }
    b.setAttribute('aria-label', sem ? `${rotulo}. ${sem}` : rotulo);
    b.title = sem || dica;
    // Continua recebendo o foco: assim o motivo também chega a quem usa o teclado.
    if (sem) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
  };
  const pintar = () => {
    const ids = idsDe(id), sem = ids.some((x) => pode(musica(x))) ? '' : motivo(id), tocando = P.tocando() && P.naVez(ids);
    por(b1, certos.has(id) ? 'certo' : 'porAlbum', t('albuns.porNaFila', { nome }), t('musica.porNaFila'), sem);
    const r = t(tocando ? 'albuns.pausar' : 'albuns.tocar', { nome });
    por(b2, tocando ? 'pausar' : 'tocar', r, r, sem);
  };
  b1.pintar = pintar;
  pintar();
  return [b1, b2];
}
export const pintarAcoes = () => document.querySelectorAll('.acao.fila').forEach((b) => b.pintar?.());

/* ---------- aviso com Desfazer ---------- */
const caixa = () => document.getElementById('aviso-fila');
let some = 0;
export function esconderAvisoFila() {
  clearTimeout(some);
  const c = caixa();
  // Quem estava no Desfazer volta para o botão do álbum.
  if (c.contains(document.activeElement)) document.querySelector(`[data-foco="${CSS.escape(c.dataset.volta ?? '')}"]`)?.focus({ focusVisible: true });
  c.classList.remove('ver');
  c.replaceChildren();
}
/** Aviso com Desfazer para outras mudanças. foco: para onde volta quem estava no botão. */
export const avisoDesfazer = (texto, desfazer, foco) => mostrar([texto], desfazer, null, foco);
function mostrar(texto, desfazer, album, foco = `af:${album}`) {
  const c = caixa();
  clearTimeout(some);
  c.dataset.volta = foco;
  c.replaceChildren(h('span', {}, texto), desfazer ? h('button', { type: 'button', onclick: () => { desfazer(); esconderAvisoFila(); } }, t('albuns.desfazer')) : '');
  c.classList.toggle('so-texto', !desfazer);
  c.classList.add('ver');
  lugar();
  const contar = (ms) => { clearTimeout(some); some = setTimeout(esconderAvisoFila, ms); };
  contar(8000);
  c.onmouseenter = c.onfocusin = () => clearTimeout(some);
  c.onmouseleave = c.onfocusout = () => contar(4000);
}
// Embaixo do álbum, acima da Miku e entre as setas. Em janela baixa, onde cobriria os botões, vai para cima.
function lugar() {
  const c = caixa(), tela = document.getElementById('tela').getBoundingClientRect(), barra = document.querySelector('.barra-player')?.getBoundingClientRect(), palco = document.querySelector('.area-carrossel')?.getBoundingClientRect();
  if (!c.classList.contains('ver')) return;
  c.style.left = `${tela.left + tela.width / 2}px`;
  c.style.maxWidth = `${tela.width - 150}px`;
  const alt = c.offsetHeight, y = (barra?.top ?? innerHeight) - 60 - alt, r = c.getBoundingClientRect();
  const cobre = [...document.querySelectorAll('.acao:not([hidden])')].map((b) => b.getBoundingClientRect()).some((b) => b.bottom > y - 4 && b.top < y + alt + 4 && b.right > r.left && b.left < r.right);
  c.style.top = `${cobre ? (palco?.top ?? tela.top) + 6 : y}px`;
}
addEventListener('resize', () => { if (caixa()?.classList.contains('ver')) requestAnimationFrame(lugar); });
