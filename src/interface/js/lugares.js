// "Onde fica cada coisa?": pasta das músicas, monitor e lugar da bolinha. Usado no instalador e na primeira abertura.
import { h, t, icone, tamanho } from './nucleo.js';

const x = (k, v) => t(`lugares.${k}`, v);
export const nomeDoMonitor = (m) => { const n = m.interno ? x('notebook') : m.nome; return m.detalhe ? `${n} (${m.detalhe})` : n; };
const todos = (S) => S.colunas.flat();
// O que falta para continuar. Vazio: está tudo certo.
export const falta = (S, soMonitor = false) => (!soMonitor && S.app?.problema ? 'app' : !soMonitor && S.pasta && !S.pasta.grava ? 'pasta' : todos(S).length > 1 && !todos(S).some((m) => m.id === S.monitor) ? 'monitor' : '');

/** Junta o que o app respondeu ao que a pessoa já escolheu nesta tela. */
export function comecarLugares(r, antes = null) {
  const l = r.colunas.flat(), igual = antes && l.some((m) => m.id === antes.monitor) ? antes.monitor : null;
  return { importar: true, ...antes, ...r, ...(antes?.app ? { app: antes.app } : {}), lado: antes?.lado ?? r.lado, monitor: igual ?? (l.length === 1 ? l[0].id : null) ?? (r.semPrincipal ? r.sugerido ?? null : l.find((m) => m.id === r.escolha)?.id ?? l.find((m) => m.principal)?.id ?? l[0]?.id ?? null) };
}
// Escolher o principal quer dizer acompanhar o principal.
export function respostaLugares(S) {
  const m = todos(S).find((y) => y.id === S.monitor);
  return { pasta: S.pasta?.caminho ?? null, importar: Boolean(S.pasta?.audios && S.importar), monitor: !m || m.principal ? 'principal' : m.id, lado: S.lado };
}

// Só no instalador: onde o próprio aplicativo fica.
function aplicativo(S, escolher) {
  const a = S.app, notas = [];
  if (a.problema) notas.push(h('b', { role: 'alert' }, x(`app_${a.problema}`)));
  else {
    if (a.externo) notas.push(x('appExterno', { nome: a.disco }));
    if (a.dentro) notas.push(x('appDentro'));
    if (a.muda) notas.push(x('appMuda'));
  }
  return h('section', { class: 'lug-pasta' }, h('h2', {}, x('app')),
    h('div', { class: 'lug-caixa' }, icone('monitor', 26), h('div', {}, h('b', { title: a.caminho }, a.caminho), h('small', {}, [x('appOcupa', { tam: tamanho(a.tamanho) }), a.livre === null ? '' : t('discos.livres', { tam: tamanho(a.livre) })].filter(Boolean).join(', '))), h('button', { type: 'button', 'data-foco': 'outra-app', onclick: escolher }, x('outra'))),
    notas.length ? h('p', { class: 'lug-nota' }, notas.flatMap((n, i) => (i ? [' ', n] : [n]))) : null);
}
function pasta(S, refazer, escolher) {
  const p = S.pasta, a = S.atual, curto = (s) => (s.startsWith(`${S.casa}/`) ? `~${s.slice(S.casa.length)}` : s);
  const notas = [];
  if (!p) notas.push(x('desligada', { nome: a.nome }));
  else {
    if (!p.grava) notas.push(h('b', { role: 'alert' }, x('naoGrava')));
    else if (p.biblioteca !== null) notas.push(p.biblioteca ? x('achei', { n: p.biblioteca }) : x('acheiVazia'));
    else if (p.arquivos) notas.push(x('temArquivos'));
    if (a && a.caminho !== p.caminho) notas.push(x(a.total ? 'continua' : 'continuaVazia', { p: curto(a.caminho), n: a.total }));
  }
  const marca = h('input', { type: 'checkbox', checked: S.importar, 'data-foco': 'importar', onchange: (e) => { S.importar = e.target.checked; } });
  const onde = p && [p.sistema ? t('discos.sistema') : p.disco, p.livre === null ? '' : t('discos.livres', { tam: tamanho(p.livre) })].filter(Boolean).join(', ');
  return h('section', { class: 'lug-pasta' }, h('h2', {}, x('pasta')),
    h('div', { class: 'lug-caixa' }, icone('pasta', 26), h('div', {}, h('b', { title: p?.caminho ?? a.caminho }, p?.caminho ?? a.caminho), onde ? h('small', {}, onde) : null), h('button', { type: 'button', 'data-foco': 'outra', onclick: escolher }, x('outra'))),
    notas.map((n) => h('p', { class: 'lug-nota' }, n)),
    p?.grava && p.biblioteca === null && p.audios ? h('label', { class: 'lug-marca' }, marca, x('importar', { n: p.audios })) : null);
}
function monitores(S, refazer, soMonitor) {
  const l = todos(S), varios = l.length > 1, alto = Math.max(1, ...S.colunas.map((c) => c.length));
  const cartao = (m) => {
    const eu = m.id === S.monitor;
    return h('button', { type: 'button', class: 'lug-monitor', 'aria-pressed': String(eu), 'data-foco': `mon:${m.id}`, 'data-monitor': m.id, onclick: () => { S.monitor = m.id; refazer(); } },
      eu ? h('i', { class: `lug-bola ${S.lado}`, 'aria-hidden': 'true' }) : null, h('b', {}, nomeDoMonitor(m)), S.semPrincipal ? null : h('small', {}, x(m.principal ? 'principal' : 'secundario')));
  };
  const lados = [['esq', 'bolinha.esquerdo'], ['topo', 'bolinha.topo'], ['dir', 'bolinha.direito']].map(([v, k]) => h('button', { type: 'button', class: 'lug-lado', 'aria-pressed': String(S.lado === v), 'data-foco': `lado:${v}`, onclick: () => { S.lado = v; refazer(); } }, t(k)));
  return h('section', { class: 'lug-tela' }, soMonitor ? null : h('h2', {}, x(varios ? 'monitor' : 'lugar')),
    h('p', { class: 'lug-texto' }, varios ? `${x('monTexto')}${S.semPrincipal ? ` ${x('semPrincipal', { amb: S.ambiente ?? 'Linux' })}` : ''}` : x('lugTexto')),
    h('div', { class: `lug-mesa${alto > 1 || S.colunas.length > 2 ? ' miuda' : ''}` }, S.colunas.map((c) => h('div', {}, c.map(cartao)))),
    soMonitor ? null : h('div', { class: 'lug-lados', role: 'group', 'aria-label': x('lugar') }, lados));
}
export const lugares = (S, { refazer, escolher, escolherApp, soMonitor = false }) => [S.app && escolherApp ? aplicativo(S, escolherApp) : null, soMonitor ? null : pasta(S, refazer, escolher), monitores(S, refazer, soMonitor)].filter(Boolean);
