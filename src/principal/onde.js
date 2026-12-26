// Onde cada coisa fica. Respeita as variáveis XDG_*.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function lugares(env = process.env) {
  const casa = env.HOME || os.homedir();
  const xdg = (v, padrao) => (env[v] && path.isAbsolute(env[v]) ? env[v] : path.join(casa, padrao));
  const dados = xdg('XDG_DATA_HOME', '.local/share'), conf = xdg('XDG_CONFIG_HOME', '.config'), padrao = path.join(dados, 'medusa-player');
  // O registro fica sempre no lugar padrão, e diz onde o aplicativo está quando a pessoa escolheu outra pasta.
  const registro = path.join(padrao, 'instalacao.json');
  let app = padrao;
  try { const a = JSON.parse(fs.readFileSync(registro, 'utf8')).app; if (typeof a === 'string' && path.isAbsolute(a) && path.normalize(a) === a) app = a; } catch { /* não instalado */ }
  return {
    casa, app, padrao, appimage: path.join(app, 'MedusaPlayer.AppImage'), registro, ajustes: path.join(conf, 'medusa-player'),
    desktop: path.join(dados, 'applications/medusa-player.desktop'), icones: path.join(dados, 'icons/hicolor'), comando: path.join(casa, '.local/bin/medusa-player'),
    hypr: path.join(conf, 'hypr'), inicio: path.join(conf, 'autostart/medusa-player.desktop'), teste: path.join(casa, 'Downloads/medusa-teste/medusa-dados')
  };
}
const NOMES = { budgie: 'Budgie', 'budgie-desktop': 'Budgie', xfce: 'Xfce', lxqt: 'LXQt', lxde: 'LXDE', cosmic: 'COSMIC', deepin: 'Deepin', dde: 'Deepin', unity: 'Unity' };
// Em qual ambiente a sessão está agora.
export function ambiente(env = process.env) {
  if (env.HYPRLAND_INSTANCE_SIGNATURE) return 'Hyprland';
  const l = [env.XDG_CURRENT_DESKTOP, env.XDG_SESSION_DESKTOP, env.DESKTOP_SESSION].flatMap((x) => (x ?? '').split(/[:/;]/)).map((x) => x.trim()).filter(Boolean);
  // Budgie, Unity e outros também se dizem GNOME: o nome próprio vale mais.
  const outro = l.find((x) => /^(budgie|unity|xfce|lxqt|lxde|deepin|dde|cosmic|sway|niri|river|wayfire|enlightenment|trinity|bspwm|awesome|openbox|qtile|xmonad|labwc)/i.test(x));
  if (outro) return NOMES[outro.toLowerCase()] ?? outro.slice(0, 30);
  const achou = [['hyprland', 'Hyprland'], ['kde', 'KDE'], ['plasma', 'KDE'], ['x-cinnamon', 'Cinnamon'], ['cinnamon', 'Cinnamon'], ['pantheon', 'Pantheon'], ['gnome', 'GNOME'], ['mate', 'MATE'], ['i3', 'i3']].find(([k]) => l.some((x) => x.toLowerCase().startsWith(k)))?.[1];
  return achou ?? (l.find((x) => /^[\w .+-]{2,30}$/.test(x) && !/^(default|xorg|x11|wayland|session)$/i.test(x)) || null);
}
const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
// 'instalado', 'solto' (AppImage em qualquer outra pasta) ou 'projeto'.
export function modo(env = process.env) {
  if (!env.APPIMAGE) return 'projeto';
  return real(path.dirname(env.APPIMAGE)) === real(lugares(env).app) ? 'instalado' : 'solto';
}
export function pastaDados(env, projeto) {
  if (env.MEDUSA_DADOS) return env.MEDUSA_DADOS;
  const m = modo(env);
  return m === 'instalado' ? lugares(env).ajustes : m === 'solto' ? path.join(path.dirname(env.APPIMAGE), 'medusa-dados') : path.join(projeto, '.dados-dev');
}
export function lerRegistro(env = process.env) { try { return JSON.parse(fs.readFileSync(lugares(env).registro, 'utf8')); } catch { return null; } }
// O que está instalado é este mesmo arquivo?
export function jaInstalado(env = process.env) {
  const l = lugares(env), r = lerRegistro(env);
  try { return Boolean(r) && fs.statSync(l.appimage).size === fs.statSync(env.APPIMAGE).size && r.tamanho === fs.statSync(env.APPIMAGE).size && r.quandoFeito === Math.round(fs.statSync(env.APPIMAGE).mtimeMs); } catch { return false; }
}

// A Miku e o Garoto de fone vêm com o app. GIFs de fundo, só se a pessoa tiver os seis arquivos na pasta de dados dela.
export const PASTA_GIFS = 'animacoes';
export function personagensEm(pasta, gifs = pasta) {
  const ha = (n) => fs.existsSync(path.join(pasta, n)), haGif = (n) => fs.existsSync(path.join(gifs, n));
  return { ouvintes: ['miku', 'garoto'].filter((n) => ha(`${n}_base.webp`) && ha(`${n}_cabelo.webp`)), gifs: [1, 2, 3, 4, 5, 6].filter((n) => haGif(`gif${n}.webp`) && haGif(`gif${n}_parado.webp`)) };
}
