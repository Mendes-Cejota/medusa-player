// Conversa com o Hyprland, se for ele. Nada aqui grava configuração: são regras temporárias,
// só para as janelas do Medusa, que somem ao sair do app ou ao recarregar o Hyprland.
import net from 'node:net';
import path from 'node:path';

const SIG = process.env.HYPRLAND_INSTANCE_SIGNATURE;
const pasta = SIG && path.join(process.env.XDG_RUNTIME_DIR || `/run/user/${process.getuid()}`, 'hypr', SIG);
export const temHyprland = Boolean(SIG);
export const TITULO = 'Medusa Player - bolinha', TITULO_MOVER = 'Medusa Player - mover', TITULO_GUARDA = 'Medusa Player - guarda';

export function hypr(pedido) {
  if (!pasta) return Promise.resolve(null);
  return new Promise((ok) => {
    let s = '';
    const c = net.connect(path.join(pasta, '.socket.sock'), () => c.write(pedido));
    c.setTimeout(1500, () => { c.destroy(); ok(null); });
    c.on('data', (b) => { s += b; });
    c.on('end', () => ok(s));
    c.on('error', () => ok(null));
  });
}
const json = async (p) => { try { return JSON.parse(await hypr(`j/${p}`)); } catch { return null; } };
export const monitores = () => json('monitors');

let temBarra = false, botoesDoApp = true, vigia = null;
// O plugin hyprbars desenha uma barra com botões em toda janela.
export async function verBarra() { temBarra = /plugin hyprbars/i.test((await hypr('plugin list')) ?? ''); return temBarra; }

export async function aplicarRegras(app = botoesDoApp) {
  if (!SIG) return;
  botoesDoApp = app;
  await verBarra();
  const sim = (x) => (x ? 'true' : 'false');
  await hypr(`eval hl.window_rule({name="medusa-player-bolinha",match={title="^${TITULO}$"},enabled=true,no_initial_focus=true,no_follow_mouse=true})`);
  await hypr(`eval hl.window_rule({name="medusa-player-mover",match={title="^${TITULO_MOVER}$"},enabled=true,no_focus=true,no_blur=true,no_anim=true})`);
  if (temBarra) await hypr(`eval hl.window_rule({name="medusa-player-barra",enabled=${sim(app)},match={class="^medusa-player$",title="^Medusa Player$"},["hyprbars:no_bar"]=true})`);
}
export async function tirarRegras() {
  vigia?.destroy();
  if (!SIG) return;
  for (const [n, m] of [['bolinha', `title="^${TITULO}$"`], ['mover', `title="^${TITULO_MOVER}$"`], ...(temBarra ? [['barra', 'class="^medusa-player$"']] : [])]) await hypr(`eval hl.window_rule({name="medusa-player-${n}",enabled=false,match={${m}}})`);
}
// Recarregar a configuração apaga as regras temporárias: aplica de novo. Também avisa mudança de monitor.
export function vigiar({ aoRecarregar, aoMonitor, aoArea }) {
  if (!pasta) return;
  vigia = net.connect(path.join(pasta, '.socket2.sock'));
  vigia.on('error', () => {});
  vigia.on('data', (b) => { const s = String(b); if (s.includes('configreloaded>>')) aoRecarregar(); if (/monitor(added|removed)|configreloaded/.test(s)) aoMonitor(); if (/(^|\n)(workspace|focusedmon|movewindow|activespecial|openwindow)>>/.test(s)) aoArea?.(); });
}

// Fixa em todas as áreas de trabalho e arredonda o recorte do vidro.
export async function vestir(titulo, { fixar = false, raio, semVidro } = {}) {
  const w = (await json('clients'))?.find((c) => c.pid === process.pid && c.title === titulo);
  if (!w) return false;
  const a = `window="address:${w.address}"`;
  if (fixar && !w.pinned && (await hypr(`dispatch hl.dsp.window.pin({${a}})`))?.trim() !== 'ok') await hypr(`dispatch pin address:${w.address}`);
  if (raio !== undefined) await hypr(`dispatch hl.dsp.window.set_prop({${a},prop="rounding",value="${raio}"})`);
  if (semVidro !== undefined) await hypr(`dispatch hl.dsp.window.set_prop({${a},prop="no_blur",value="${semVidro ? 1 : 0}"})`);
  return true;
}

const janelaDoApp = async () => (await json('clients'))?.find((c) => c.pid === process.pid && c.title === 'Medusa Player');
export const estaSolta = async () => { const w = await janelaDoApp(); return Boolean(w?.floating && !w.fullscreen); };
export const estaExpandida = async () => ((await janelaDoApp())?.fullscreen ?? 0) > 0;
// O Hyprland costuma ignorar o pedido de expandir que vem do app, então o pedido vai direto a ele.
export async function expandir() {
  const w = await janelaDoApp();
  return Boolean(w) && (await hypr(`dispatch hl.dsp.window.fullscreen({mode="maximized",action="toggle",window="address:${w.address}"})`))?.trim() === 'ok';
}

const semMexerNoMouse = (endereco) => hypr(`eval local p=hl.get_cursor_pos(); hl.dispatch(hl.dsp.focus({window="address:${endereco}"})); hl.dispatch(hl.dsp.cursor.move({x=p.x,y=p.y}))`);
// O hyprbars captura cliques na barra de título da janela em foco mesmo quando a bolinha está por cima.
const cobre = (b, w) => b.at[0] < w.at[0] + w.size[0] && b.at[0] + b.size[0] > w.at[0] && b.at[1] < w.at[1] && b.at[1] + b.size[1] > w.at[1] - 44;
// Só nesse caso a bolinha segura o teclado, e só enquanto o mouse está sobre ela.
export async function segurarClique() {
  if (!temBarra) return;
  const [ativa, todas] = await Promise.all([json('activewindow'), json('clients')]);
  const b = todas?.find((c) => c.pid === process.pid && c.title === TITULO);
  if (b && ativa?.at && ativa.address !== b.address && cobre(b, ativa)) await semMexerNoMouse(b.address);
}

// Clicar na bolinha faz o Hyprland dar o teclado a ela. Devolve para a janela de antes, sem mexer no mouse.
export async function devolverFoco(dentro = false) {
  const ativa = await json('activewindow');
  if (!ativa || ativa.pid !== process.pid || ativa.title !== TITULO) return;
  const visiveis = new Set((await monitores())?.map((m) => m.activeWorkspace.id));
  const antes = (await json('clients'))?.filter((c) => c.mapped && !c.hidden && visiveis.has(c.workspace.id) && !(c.pid === process.pid && c.title !== 'Medusa Player')).sort((a, b) => a.focusHistoryID - b.focusHistoryID)[0];
  if (antes && !(dentro && temBarra && cobre(ativa, antes))) await semMexerNoMouse(antes.address);
}

// A janela do instalador fica solta e no centro, do tamanho do desenho. Só ela, só enquanto está aberta.
export async function soltarNoCentro(titulo, w, h) {
  if (!SIG) return;
  for (let i = 0; i < 20; i++) {
    const c = (await json('clients'))?.find((x) => x.pid === process.pid && x.title === titulo);
    if (!c) { await new Promise((r) => setTimeout(r, 100)); continue; }
    const a = `window="address:${c.address}"`;
    if (!c.floating) await hypr(`dispatch hl.dsp.window.float({${a}})`);
    await hypr(`dispatch hl.dsp.window.resize({x=${w},y=${h},${a}})`);
    await hypr(`dispatch hl.dsp.window.center({${a}})`);
    return;
  }
}
// Em outra área de trabalho, a janela não aparece: as animações podem parar.
export async function areaVisivel() {
  const [w, ms] = await Promise.all([janelaDoApp(), monitores()]);
  return !w || !ms ? true : ms.some((m) => m.activeWorkspace?.id === w.workspace.id || m.specialWorkspace?.id === w.workspace.id);
}
// Em qual monitor a bolinha está de verdade, pela posição: em janela fixada, o campo monitor fica com o valor antigo.
export async function monitorDaBolinha() {
  if (!SIG) return null;
  const [todas, ms] = await Promise.all([json('clients'), monitores()]);
  const b = todas?.find((c) => c.pid === process.pid && c.title === TITULO && c.mapped);
  if (!b) return null;
  const x = b.at[0] + b.size[0] / 2, y = b.at[1] + b.size[1] / 2, lado = (m) => (m.transform % 2 ? [m.height, m.width] : [m.width, m.height]);
  return ms?.find((m) => { const [w, h] = lado(m); return x >= m.x && x < m.x + w / m.scale && y >= m.y && y < m.y + h / m.scale; })?.name ?? null;
}
