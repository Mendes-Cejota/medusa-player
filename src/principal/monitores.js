// Quais monitores estão ligados, com o nome de verdade, e qual é o principal. Só lê: nada aqui muda um monitor.
// O ambiente sabe o nome e o principal; o Electron sabe onde as janelas ficam. Os dois são ligados pela posição e pelo tamanho.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { rodar, ambienteLimpo } from './processos.js';
import { ambiente } from './onde.js';

const MARCAS = { AOC: 'AOC', SAM: 'Samsung', SEC: 'Samsung', GSM: 'LG', LGD: 'LG', DEL: 'Dell', ACR: 'Acer', ACI: 'Asus', AUS: 'Asus', BNQ: 'BenQ', HWP: 'HP', HPN: 'HP', LEN: 'Lenovo', PHL: 'Philips', VSC: 'ViewSonic', MSI: 'MSI', GBT: 'Gigabyte', SNY: 'Sony', IVM: 'iiyama', ENC: 'EIZO', NEC: 'NEC', PAN: 'Panasonic', TSB: 'Toshiba', APP: 'Apple', XMI: 'Xiaomi', MTC: 'Mitsubishi', HEC: 'Hisense', TCL: 'TCL', AUO: 'AU Optronics', BOE: 'BOE', CMN: 'Innolux', SHP: 'Sharp', WAC: 'Wacom', HAT: 'Huion' };
const POR_EXTENSO = [[/^samsung/i, 'Samsung'], [/^(lg|goldstar)\b/i, 'LG'], [/^aoc/i, 'AOC'], [/^dell/i, 'Dell'], [/^acer/i, 'Acer'], [/^asus/i, 'Asus'], [/^benq/i, 'BenQ'], [/^(hp|hewlett)/i, 'HP'], [/^lenovo/i, 'Lenovo'], [/^philips/i, 'Philips'], [/^(msi|micro-star)/i, 'MSI'], [/^giga-?byte/i, 'Gigabyte'], [/^apple/i, 'Apple'], [/^boe/i, 'BOE'], [/^au optronics/i, 'AU Optronics'], [/^sharp/i, 'Sharp'], [/^sony/i, 'Sony'], [/^viewsonic/i, 'ViewSonic'], [/^xiaomi/i, 'Xiaomi']];
// Cada ambiente escreve a marca de um jeito: SAM, Samsung Electric Company...
export const marcaDe = (s) => { const t = String(s ?? '').trim(); if (!t || /^(unknown|metavendor)$/i.test(t)) return ''; return MARCAS[t.toUpperCase()] ?? POR_EXTENSO.find(([r]) => r.test(t))?.[1] ?? t; };
// HDMI-A-1 (Hyprland, KDE) e HDMI-1 (GNOME) são a mesma entrada.
export const conexaoDe = (s) => String(s ?? '').trim().replace(/^HDMI-[AB]-/, 'HDMI-');
const limpo = (s) => { const t = String(s ?? '').trim(); return /^(unknown|0x0+|0+)$/i.test(t) ? '' : t; };
const monitor = (o) => ({ fabricante: marcaDe(o.fabricante), modelo: limpo(o.modelo), serie: limpo(o.serie), conexao: conexaoDe(o.conexao), principal: Boolean(o.principal), x: o.x, y: o.y, largura: Math.round(o.largura), altura: Math.round(o.altura), ...(o.reserva ? { reserva: o.reserva } : {}), ...(o.espelhos?.length ? { espelhos: o.espelhos } : {}) });

/* ---------- leitura de cada ambiente ---------- */
// GNOME: resposta de GetCurrentState em JSON (busctl --json=short).
export function lerMutter(texto) {
  const [, fisicos, logicos, props] = JSON.parse(texto).data;
  const porConexao = new Map(fisicos.map(([id, modos]) => [id[0], { id, modo: modos.find((m) => m[6]?.['is-current']?.data) }]));
  const emPixels = props?.['layout-mode']?.data === 2;
  return logicos.map(([x, y, escala, giro, principal, ligados]) => {
    const todos = ligados.map((l) => porConexao.get(l[0])).filter(Boolean), m = todos[0];
    let [w, h] = [m?.modo?.[1] ?? 0, m?.modo?.[2] ?? 0];
    if (giro % 2) [w, h] = [h, w];
    const k = emPixels ? 1 : escala || 1, dados = (z) => ({ conexao: z.id[0], fabricante: z.id[1], modelo: z.id[2], serie: z.id[3] });
    return monitor({ ...dados(m), principal, x, y, largura: w / k, altura: h / k, espelhos: todos.slice(1).map((z) => identidade(monitor({ ...dados(z), largura: 0, altura: 0 }))) });
  });
}
// Hyprland: não tem monitor principal.
export function lerHyprland(lista) {
  return lista.filter((m) => !m.disabled && (!m.mirrorOf || m.mirrorOf === 'none')).map((m) => {
    const virado = m.transform % 2 === 1, k = m.scale || 1;
    return monitor({ conexao: m.name, fabricante: m.make, modelo: m.model, serie: m.serial, x: m.x, y: m.y, largura: (virado ? m.height : m.width) / k, altura: (virado ? m.width : m.height) / k, reserva: m.reserved });
  });
}
// KDE: kscreen-doctor -j. A marca vem depois, pela identificação do próprio monitor.
export function lerKscreen(texto) {
  const saidas = JSON.parse(texto.slice(texto.indexOf('{'))).outputs.filter((o) => o.connected && o.enabled && !o.replicationSource);
  const comPrioridade = saidas.filter((o) => o.priority > 0).sort((a, b) => a.priority - b.priority)[0];
  return saidas.map((o) => {
    const modo = o.modes?.find((m) => String(m.id) === String(o.currentModeId))?.size ?? o.size ?? { width: 0, height: 0 };
    const virado = o.rotation === 2 || o.rotation === 8, k = o.scale || 1;
    return monitor({ conexao: o.name, fabricante: o.vendor, modelo: o.model, serie: o.serial, principal: o.primary === true || o === comPrioridade, x: o.pos.x, y: o.pos.y, largura: (virado ? modo.height : modo.width) / k, altura: (virado ? modo.width : modo.height) / k });
  });
}
export function lerXrandr(texto) {
  return [...texto.matchAll(/^(\S+) connected (primary )?(\d+)x(\d+)([+-]-?\d+)([+-]-?\d+)/gm)].map((m) => monitor({ conexao: m[1], principal: m[2], largura: m[3], altura: m[4], x: parseInt(m[5].replace('+-', '-'), 10), y: parseInt(m[6].replace('+-', '-'), 10) }));
}
// Identificação que o próprio monitor envia (EDID): fabricante, modelo e número de série.
export function lerEdid(b) {
  if (b.length < 128 || b.readUInt32BE(0) !== 0x00ffffff) return null;
  const v = b.readUInt16BE(8), letra = (n) => String.fromCharCode(64 + ((v >> n) & 31)), d = { fabricante: letra(10) + letra(5) + letra(0), modelo: '', serie: '' };
  for (let i = 54; i <= 108; i += 18) if (b.readUInt16BE(i) === 0) { const t = b.toString('latin1', i + 5, i + 18).split('\n')[0].trim(); if (b[i + 3] === 0xfc) d.modelo = t; if (b[i + 3] === 0xff) d.serie = t; }
  d.modelo ||= `0x${b.readUInt16LE(10).toString(16).padStart(4, '0')}`;
  d.serie ||= `0x${b.readUInt32LE(12).toString(16).padStart(8, '0')}`;
  return d;
}
async function completar(lista, pasta = '/sys/class/drm') {
  if (lista.every((m) => m.fabricante || m.modelo)) return lista;
  const nomes = await fsp.readdir(pasta).catch(() => []);
  for (const m of lista) {
    const n = nomes.find((x) => conexaoDe(x.replace(/^card\d+-/, '')) === m.conexao), d = !m.modelo && n && lerEdid(await fsp.readFile(path.join(pasta, n, 'edid')).catch(() => Buffer.alloc(0)));
    if (d) Object.assign(m, { fabricante: marcaDe(d.fabricante), modelo: limpo(d.modelo), serie: limpo(d.serie) });
  }
  return lista;
}

const MUTTER = ['org.gnome.Mutter.DisplayConfig', '/org/gnome/Mutter/DisplayConfig', 'org.gnome.Mutter.DisplayConfig'];
const LEITORES = {
  Hyprland: async () => lerHyprland(JSON.parse((await rodar('hyprctl', ['monitors', '-j'], { tempo: 3000 })).saida)),
  GNOME: async () => lerMutter((await rodar('busctl', ['--user', '--json=short', '--no-pager', 'call', ...MUTTER, 'GetCurrentState'], { tempo: 3000 })).saida),
  KDE: async () => lerKscreen((await rodar('kscreen-doctor', ['-j'], { tempo: 5000 })).saida),
  xrandr: async () => lerXrandr((await rodar('xrandr', ['--query'], { tempo: 4000 })).saida)
};
// Devolve { monitores, semPrincipal }. Sem nenhuma leitura, monitores é nulo e o Electron resolve sozinho.
export async function ler(env = process.env) {
  if (process.env.MEDUSA_MONITORES && !process.env.APPIMAGE) return JSON.parse(await fsp.readFile(process.env.MEDUSA_MONITORES, 'utf8'));
  const a = ambiente(env);
  for (const q of [a, 'xrandr']) {
    if (!LEITORES[q]) continue;
    try { const l = await completar(await LEITORES[q]()); if (l.length) return { monitores: l, semPrincipal: a === 'Hyprland' || !l.some((m) => m.principal) }; } catch { /* tenta o próximo */ }
  }
  return { monitores: null, semPrincipal: false };
}
// Avisa quando o GNOME muda os monitores. Nos outros, o Electron avisa.
export function vigiarMonitores(aoMudar) {
  if (ambiente() !== 'GNOME') return () => {};
  const p = spawn('gdbus', ['monitor', '--session', '--dest', MUTTER[0], '--object-path', MUTTER[1]], { stdio: ['ignore', 'pipe', 'ignore'], env: ambienteLimpo() });
  p.on('error', () => {});
  p.stdout.on('data', (b) => { if (String(b).includes('MonitorsChanged')) aoMudar(); });
  return () => p.kill();
}

/* ---------- ligar com o Electron ---------- */
function permutar(n, k) {
  const saida = [];
  const andar = (r) => { if (r.length === k) { saida.push(r); return; } for (let i = 0; i < n; i++) if (!r.includes(i)) andar([...r, i]); };
  andar([]);
  return saida;
}
const caixa = (l) => { const x = Math.min(...l.map((r) => r.x)), y = Math.min(...l.map((r) => r.y)); return { x, y, w: Math.max(1, Math.max(...l.map((r) => r.x + r.w)) - x), h: Math.max(1, Math.max(...l.map((r) => r.y + r.h)) - y) }; };
// Posição exata vale mais. Com escalas diferentes, o Xwayland usa outras medidas: aí compara o desenho da mesa.
function parecer(ds, ms) {
  const a = ds.map((d) => ({ x: d.bounds.x, y: d.bounds.y, w: d.bounds.width, h: d.bounds.height, n: conexaoDe(d.label) })), b = ms.map((m) => ({ x: m.x, y: m.y, w: m.largura, h: m.altura, m }));
  const ca = caixa(a), cb = caixa(b), meio = (r, c) => [(r.x + r.w / 2 - c.x) / c.w, (r.y + r.h / 2 - c.y) / c.h];
  return (i, j) => {
    const p = a[i], q = b[j], perto = (u, v) => Math.abs(u - v) <= 2;
    let custo = 0;
    if (p.n && (p.n === q.m.conexao || (q.m.modelo && p.n.includes(q.m.modelo)))) custo -= 10;
    if (!(perto(p.x, q.x) && perto(p.y, q.y))) custo += 0.5;
    if (!(perto(p.w, q.w) && perto(p.h, q.h))) custo += 0.25;
    const [x1, y1] = meio(p, ca), [x2, y2] = meio(q, cb);
    return custo + Math.hypot(x1 - x2, y1 - y2) * 4 + Math.abs(Math.log((p.w / p.h) / (q.w / q.h || 1)));
  };
}
function parear(ds, ms) {
  if (!ds.length || !ms?.length) return ds.map(() => null);
  const c = parecer(ds, ms), par = ds.map(() => null);
  if (ds.length <= 6 && ms.length <= 6) {
    const mais = ms.length >= ds.length, l = permutar(Math.max(ms.length, ds.length), Math.min(ms.length, ds.length));
    let melhor = null;
    for (const p of l) { const s = p.reduce((t, k, i) => t + (mais ? c(i, k) : c(k, i)), 0); if (!melhor || s < melhor.s) melhor = { s, p }; }
    melhor.p.forEach((k, i) => { if (mais) par[i] = ms[k]; else par[k] = ms[i]; });
  } else {
    const livres = new Set(ms.keys());
    ds.forEach((_, i) => { const k = [...livres].sort((x, y) => c(i, x) - c(i, y))[0]; if (k !== undefined) { livres.delete(k); par[i] = ms[k]; } });
  }
  return par;
}

const INTERNO = /^(eDP|LVDS|DSI)/i;
// Nome curto para mostrar. Só quando repete aparecem o modelo ou a conexão.
export function nomear(lista) {
  const base = lista.map((m, i) => ({ interno: INTERNO.test(m.conexao), nome: m.fabricante || m.modelo || m.conexao || `Monitor ${i + 1}` }));
  return lista.map((m, i) => {
    const iguais = lista.filter((_, j) => base[j].nome === base[i].nome && base[j].interno === base[i].interno);
    const modeloServe = m.modelo && iguais.filter((o) => o.modelo === m.modelo).length === 1;
    return { ...m, ...base[i], detalhe: iguais.length < 2 ? '' : modeloServe ? m.modelo : m.conexao || String(i + 1) };
  });
}

/**
 * Une o que o Electron vê com o que o ambiente diz.
 * @returns {{id,nome,detalhe,interno,fabricante,modelo,serie,conexao,principal,bounds,area}[]} da esquerda para a direita
 */
export function ligar(displays, monitores, principalId) {
  const ds = [...displays].sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y), par = parear(ds, monitores);
  const leu = par.some((m) => m?.principal);
  return nomear(ds.map((d, i) => {
    const m = par[i];
    let area = d.workArea ?? d.bounds;
    if (m?.reserva) {
      // A reserva vem em pontos do Hyprland; com escala, o Xwayland pode usar outra medida.
      const k = d.bounds.height / m.altura, [e, t, r, b] = m.reserva.map((x) => Math.round(x * k));
      area = { x: d.bounds.x + e, y: d.bounds.y + t, width: d.bounds.width - e - r, height: d.bounds.height - t - b };
    }
    return { id: d.id, fabricante: m?.fabricante ?? '', modelo: m?.modelo ?? '', serie: m?.serie ?? '', conexao: m?.conexao || conexaoDe(d.label), espelhos: m?.espelhos ?? [], principal: leu ? Boolean(m?.principal) : d.id === principalId, bounds: d.bounds, area };
  }));
}

/* ---------- guardar e achar de novo ---------- */
export function identidade(t) { return { fabricante: t.fabricante, modelo: t.modelo, serie: t.serie, conexao: t.conexao }; }
export const guardavel = (t) => ({ ...identidade(t), nome: t.nome ?? '', ...(t.bounds ? { x: t.bounds.x, y: t.bounds.y } : {}) });
export const guardavelDe = (telas, id) => { const t = telas.find((x) => String(x.id) === id); return t ? guardavel(t) : 'principal'; };
export const valido = (s) => s === 'principal' || Boolean(s && typeof s === 'object' && ['fabricante', 'modelo', 'serie', 'conexao'].every((k) => typeof s[k] === 'string'));
// Acha o monitor escolhido entre os ligados. Se só um dos lados tem número de série, a conexão confirma. O nome da entrada só decide entre dois iguais, ou quando não há mais nada.
export function acharEscolhido(telas, s) {
  if (!s || typeof s !== 'object') return null;
  const quem = (f) => telas.filter((t) => [t, ...(t.espelhos ?? [])].some(f)), entrada = (l) => l.find((t) => [t, ...(t.espelhos ?? [])].some((m) => m.conexao === s.conexao)) ?? l[0] ?? null;
  if (s.modelo) {
    const mesmos = quem((t) => t.modelo === s.modelo && (!t.fabricante || !s.fabricante || t.fabricante === s.fabricante) && (t.serie === s.serie || ((!t.serie || !s.serie) && t.conexao === s.conexao)));
    if (mesmos.length) return entrada(mesmos);
  }
  const semNome = telas.filter((t) => !t.modelo || !s.modelo);
  return semNome.find((t) => s.conexao && t.conexao === s.conexao) ?? semNome.find((t) => !t.conexao && t.bounds?.x === s.x && t.bounds?.y === s.y) ?? null;
}
// Escolhido, se estiver ligado; senão, o principal. Sem principal no ambiente, o que estava em uso.
export function telaCerta(telas, escolha, { semPrincipal = false, emUso = null } = {}) {
  return acharEscolhido(telas, escolha) ?? (semPrincipal ? acharEscolhido(telas, emUso) : null) ?? telas.find((t) => t.principal) ?? telas[0];
}
// Colunas da mesa: monitores um em cima do outro ficam na mesma coluna.
export function mesa(telas) {
  const colunas = [];
  for (const t of [...telas].sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y)) {
    const r = t.bounds, c = colunas.find((k) => Math.min(k.fim, r.x + r.width) - Math.max(k.ini, r.x) > Math.min(k.fim - k.ini, r.width) / 2);
    if (c) { c.l.push(t); c.ini = Math.min(c.ini, r.x); c.fim = Math.max(c.fim, r.x + r.width); } else colunas.push({ ini: r.x, fim: r.x + r.width, l: [t] });
  }
  return colunas.map((c) => c.l.sort((a, b) => a.bounds.y - b.bounds.y));
}
// O que as telas de escolha precisam saber.
export const paraTela = (telas, semPrincipal) => mesa(telas).map((c) => c.map((t) => ({ id: String(t.id ?? t.conexao), nome: t.nome, detalhe: t.detalhe, interno: t.interno, principal: !semPrincipal && t.principal, conexao: t.conexao, largura: t.bounds.width, altura: t.bounds.height })));
