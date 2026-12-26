// Tela "Capa da música": parada, com movimento, um trecho do clipe, ou um GIF ou vídeo da pessoa.
import { E, h, t, icone, tempo, avisar } from './nucleo.js';
import * as P from './tocador.js';
import { barra, botao, capa, pilula, pedir, recado, dialogo, perguntarNome } from './pecas.js';
import { capaViva, propriaDe, deTodas, escolhaDe, calmo } from './capa-viva.js';

const M = () => window.medusa.capaviva;
let onde = 'musica', preparando = null, baixando = false;
const desenhar = () => { if (E.tela === 'capaviva') avisar('desenhar'); };
const por = (d) => { if (d && E.bib) E.bib.capas = d; desenhar(); };
export function progressoCapa(p) { preparando = p.parte; baixando = Boolean(p.baixando); const e = document.getElementById('preparando-capa'); if (e) e.textContent = andamento(); }
const andamento = () => t(baixando ? 'capaviva.baixando' : 'capaviva.preparando', { n: Math.round(preparando * 100) });

async function escolherTrecho(total, maximo) {
  let ini = 0, dur = maximo, vez = 0, relogio = 0;
  const img = h('img', { class: 'amostra-trecho', alt: '' }), txt = h('p', { role: 'status' });
  const pintar = () => { txt.textContent = t('capaviva.de', { a: tempo(ini), b: tempo(Math.min(total, ini + dur)) }); };
  const mostrar = () => { clearTimeout(relogio); relogio = setTimeout(async () => { const v = ++vez, r = await M().quadro(ini); if (v === vez && r.ok) img.src = r.ok; }, 180); };
  const b1 = barra(t('capaviva.comeca'), { max: Math.max(0.1, total - 1), valor: 0, passo: 0.1, texto: (v) => tempo(v), aoMover: (v) => { ini = v; pintar(); mostrar(); } });
  const b2 = barra(t('capaviva.dura'), { min: 1, max: maximo, valor: dur, passo: 0.5, texto: (v) => `${v} s`, aoMover: (v) => { dur = v; pintar(); } });
  pintar();
  mostrar();
  const r = await dialogo(t('capaviva.trecho'), h('div', { class: 'coluna' }, h('p', {}, t('capaviva.trechoTexto')), img, h('label', { class: 'coluna' }, t('capaviva.comeca'), b1), h('label', { class: 'coluna' }, t('capaviva.dura'), b2), txt), [{ texto: t('comum.cancelar') }, { texto: t('capaviva.usar'), principal: true, valor: () => [ini, Math.min(dur, total - ini)] }]);
  clearTimeout(relogio);
  vez++;
  return r;
}
async function escolherVideo(id) {
  if (preparando !== null) return;
  const v = await pedir(M().escolher());
  if (!v) return;
  const trecho = v.duracao > v.maximo ? await escolherTrecho(v.duracao, v.maximo) : [0, v.duracao];
  if (!trecho) return;
  preparando = 0;
  desenhar();
  const d = await pedir(M().preparar(id, ...trecho));
  preparando = null;
  if (d) recado(t('capaviva.pronta'));
  por(d);
}

/* ---------- trecho do clipe ---------- */
// A tira do vídeo inteiro, a prévia em movimento e as duas barras. Devolve [começo, duração], 'outro' ou null.
function janelaClipe(m, { duracao, quadros, parado }) {
  const total = duracao, menor = 3, maior = Math.min(15, Math.floor(total));
  let dur = Math.min(8, maior), ini = Math.max(0, Math.min(total - dur, Math.round(total * 0.35)));
  const v = h('video', { class: 'cheia', src: `medusa://clipe/v?${Date.now()}`, playsinline: true, disablepictureinpicture: true, tabindex: '-1', 'aria-label': t('capaviva.clipePrevia') });
  v.muted = true;
  // Se este computador não abrir o formato, mostra o quadro parado mais próximo.
  const quadro = () => quadros[Math.min(quadros.length - 1, Math.floor(ini / total * quadros.length))], fixo = h('img', { class: 'cheia', alt: t('capaviva.clipePrevia') });
  v.addEventListener('error', () => { fixo.src = quadro(); v.replaceWith(fixo); }, { once: true });
  v.addEventListener('timeupdate', () => { if (v.currentTime >= ini + dur || v.currentTime < ini - 0.3) v.currentTime = ini; });
  v.addEventListener('ended', () => { v.currentTime = ini; v.play().catch(() => {}); });
  v.addEventListener('loadedmetadata', () => { v.currentTime = ini; v.play().catch(() => {}); }, { once: true });
  const marca = h('i', { class: 'marca-tira' }), sombraA = h('i', { class: 'sombra-tira' }), sombraB = h('i', { class: 'sombra-tira' });
  const area = h('div', { class: 'tira' }, quadros.map((q) => h('img', { src: q, alt: '', draggable: 'false' })), sombraA, sombraB, marca);
  const tA = h('span', {}), tB = h('span', {});
  const pintar = (pular = true) => {
    ini = Math.max(0, Math.min(total - dur, ini));
    const a = ini / total * 100, l = dur / total * 100;
    marca.style.left = `${a}%`; marca.style.width = `${l}%`; sombraA.style.left = '0'; sombraA.style.width = `${a}%`; sombraB.style.left = `${a + l}%`; sombraB.style.right = '0';
    tA.textContent = tempo(ini); tB.textContent = t('capaviva.segundos', { n: dur });
    fixo.src = quadro();
    if (pular && v.readyState) { v.currentTime = ini; v.play().catch(() => {}); }
  };
  const b1 = barra(t('capaviva.comeca'), { max: Math.max(0.1, total - dur), valor: ini, passo: 0.5, texto: (x) => tempo(x), aoMover: (x) => { ini = x; pintar(); } });
  const b2 = barra(t('capaviva.dura'), { min: menor, max: maior, valor: dur, passo: 1, texto: (x) => t('capaviva.segundos', { n: x }), aoMover: (x) => { dur = x; pintar(false); b1.pintar(ini, Math.max(0.1, total - dur)); } });
  const levar = (e) => { const r = area.getBoundingClientRect(); ini = (e.clientX - r.left) / r.width * total - dur / 2; pintar(); b1.pintar(ini); };
  area.addEventListener('pointerdown', (e) => { area.setPointerCapture(e.pointerId); levar(e); });
  area.addEventListener('pointermove', (e) => { if (area.hasPointerCapture(e.pointerId)) levar(e); });
  pintar();
  return new Promise((ok) => {
    let r = null;
    const d = h('dialog', { class: 'dialogo clipe', 'aria-label': t('capaviva.clipeTitulo') }), fechar = (x) => { r = x; d.close(); };
    d.append(h('h2', {}, t('capaviva.clipeTitulo')), h('p', { class: 'sub' }, t(m.artista ? 'capaviva.clipeDe' : 'capaviva.clipeSo', { titulo: m.titulo, artista: m.artista })),
      h('div', { class: 'duas-colunas' }, h('div', { class: 'previa-clipe' }, v), h('div', { class: 'coluna-clipe' }, h('div', {}, area, h('div', { class: 'pontas' }, h('span', {}, tempo(0)), h('span', {}, tempo(total)))),
        h('label', {}, h('span', { class: 'pontas' }, h('b', {}, t('capaviva.comeca')), tA), b1), h('label', {}, h('span', { class: 'pontas' }, h('b', {}, t('capaviva.dura')), tB), b2),
        h('p', { role: parado ? 'alert' : null }, t(parado ? 'capaviva.clipeParado' : 'capaviva.clipeGuarda')))),
      h('div', { class: 'linha fim' }, h('button', { type: 'button', class: 'simples', onclick: () => fechar('outro') }, t('capaviva.clipeOutro')), h('span', { class: 'estica' }), pilula(t('comum.cancelar'), () => fechar(null)), pilula(t('capaviva.clipeUsar'), () => fechar([ini, dur]), { cheia: true, autofocus: true })));
    d.addEventListener('close', () => { v.pause(); v.removeAttribute('src'); v.load(); d.remove(); ok(r); });
    document.body.append(d);
    d.showModal();
  });
}
async function escolherClipe(m, link = null) {
  if (preparando !== null) return;
  if (!link && !m.videoId) { link = await perguntarNome(t('capaviva.clipeLink')); if (!link) return; }
  preparando = 0; baixando = true;
  desenhar();
  const r = await pedir(window.medusa.clipe.baixar(m.id, link));
  preparando = null; baixando = false;
  desenhar();
  if (!r) return;
  const v = E.tela === 'capaviva' ? await janelaClipe(m, r) : null;
  if (!Array.isArray(v)) {
    await window.medusa.clipe.soltar();
    if (v === 'outro') { const l = await perguntarNome(t('capaviva.clipeLink')); if (l) return escolherClipe(m, l); }
    return;
  }
  preparando = 0;
  desenhar();
  const d = await pedir(window.medusa.clipe.usar(m.id, ...v));
  preparando = null;
  if (d) recado(t('capaviva.pronta'));
  por(d);
}

export function telaCapa() {
  const m = P.atual(), todas = onde === 'todas' || !m, id = todas ? null : m.id, propria = m && propriaDe(m.id), vale = todas ? deTodas() : escolhaDe(m.id);
  // O vídeo mostrado no terceiro cartão é o que vale para o lugar escolhido.
  const video = todas ? deTodas().arquivo : propria?.arquivo ?? (propria ? null : deTodas().arquivo), meu = todas ? deTodas().arquivo : propria?.arquivo;
  const nuvem = !todas && String(m.videoId ?? '').startsWith('sc:'), comClipe = !todas && !nuvem, emClipe = comClipe && vale.modo === 'clipe';
  const usar = async (modo) => { if (modo === 'clipe' && !propria?.clipe) return escolherClipe(m); if (modo === 'video' && !meu) { if (!todas && !propria && vale.modo === 'video') return; return escolherVideo(id); } por(await pedir(M().por(id, modo))); };
  const cartao = (modo) => h('button', { type: 'button', class: 'cartao-capa', 'aria-pressed': String(vale.modo === modo), disabled: preparando !== null, 'data-foco': `cv:${modo}`, onclick: () => usar(modo) },
    (modo === 'video' && !video) || (modo === 'clipe' && !propria?.clipe) ? h('div', { class: 'capa-viva' }, h('span', { class: 'cheia sem-video' }, capa(m, 'cheia'), icone('video', 54, { traco: 1.6 }))) : capaViva(m, { modo, arquivo: video, clipe: propria?.clipe }), h('b', {}, t(`capaviva.${modo}`)), h('span', {}, t(`capaviva.${modo}T`)));
  const seg = h('div', { class: 'segmento redondinho', role: 'group', 'aria-label': t('capaviva.usarEm') }, [['musica', 'nesta'], ['todas', 'todas']].map(([v, k]) => h('button', { type: 'button', 'aria-pressed': String(todas === (v === 'todas')), disabled: v === 'musica' && !m, 'data-foco': `cv:onde${v}`, onclick: () => { onde = v; desenhar(); } }, t(`capaviva.${k}`))));
  const nota = calmo.matches ? t('capaviva.calmo') : !m ? t('capaviva.semMusica') : nuvem ? t('capaviva.clipeNuvem') : todas ? t(propria ? 'capaviva.propria' : 'capaviva.clipeTodas') : '';
  return h('div', { class: 'pagina folga tela-capa' }, h('header', { class: 'cabeca' }, botao('redondo', t('capaviva.voltar'), icone('esquerda', 24, { traco: 2.2 }), () => avisar('ir', 'tocando'), { 'data-voltar': '', 'data-foco': 'voltar' }), h('h1', {}, t('capaviva.titulo'))),
    h('div', { class: `tres-capas${comClipe ? ' quatro' : ''}` }, ['parada', 'movimento', ...(comClipe ? ['clipe'] : []), 'video'].map(cartao)),
    h('section', { class: 'caixa usar-em' }, h('b', {}, t('capaviva.usarEm')), seg, h('span', { class: 'estica', id: 'preparando-capa', role: 'status' }, preparando === null ? nota : andamento()),
      propria && preparando === null ? pilula(t('capaviva.seguir'), async () => por(await pedir(M().por(m.id, null))), { foco: 'cv:seguir' }) : null,
      preparando === null ? pilula(t(emClipe ? 'capaviva.clipeEscolher' : 'capaviva.escolher'), () => (emClipe ? escolherClipe(m) : escolherVideo(id)), { cheia: true, foco: 'cv:escolher' }) : pilula(t('comum.cancelar'), () => { M().cancelar(); window.medusa.clipe.soltar(); }, { foco: 'cv:cancelar' })));
}
