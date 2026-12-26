// Distro e fone, sempre com leitura real. Sem leitura, devolve nulo.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { rodar } from './processos.js';

export function lerOsRelease(texto) {
  const d = {};
  for (const l of texto.split('\n')) {
    const m = /^([A-Z_]+)=(.*)$/.exec(l.trim());
    if (m) d[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return d;
}

export async function distro() {
  let d = {};
  for (const p of ['/etc/os-release', '/usr/lib/os-release']) {
    try { d = lerOsRelease(await fsp.readFile(p, 'utf8')); break; } catch { /* tenta o outro */ }
  }
  const nome = d.NAME || 'Linux';
  const nomes = [d.LOGO, `distributor-logo-${d.ID}`, d.ID && `${d.ID}-logo`, 'distributor-logo'].filter((n) => n && /^[\w.-]+$/.test(n));
  const pastas = ['/usr/share/icons/hicolor/scalable/apps', '/usr/share/icons/hicolor/scalable/places', '/usr/share/pixmaps', '/usr/share/icons/hicolor/256x256/apps', '/usr/share/icons/hicolor/128x128/apps', '/usr/share/icons/hicolor/64x64/apps', '/usr/share/icons/hicolor/48x48/apps'];
  try {
    for (const t of await fsp.readdir('/usr/share/icons')) pastas.push(...['scalable', '64x64', '64', '48x48', '48'].flatMap((s) => [`/usr/share/icons/${t}/${s}/places`, `/usr/share/icons/${t}/places/${s}`, `/usr/share/icons/${t}/${s}/apps`, `/usr/share/icons/${t}/apps/${s}`]));
  } catch { /* sem temas */ }
  for (const n of nomes) {
    for (const p of pastas) {
      for (const e of ['.svg', '.png']) {
        const f = path.join(p, n + e);
        if (await fsp.access(f).then(() => true, () => false)) return { nome, icone: f };
      }
    }
  }
  return { nome, icone: null };
}

export function lerFone(info) {
  const campo = (n) => new RegExp(`^\\s*${n}:\\s*(.+)$`, 'm').exec(info)?.[1]?.trim();
  if (campo('Connected') !== 'yes') return null;
  const classe = parseInt(campo('Class') ?? '0', 16);
  const som = /^audio-(headset|headphones)/.test(campo('Icon') ?? '') || ((classe >> 8) & 31) === 4 || /0000110b-/i.test(info);
  if (!som) return null;
  const b = /Battery Percentage:\s*(?:0x[\da-f]+\s*)?\(?(\d{1,3})\)?/i.exec(info);
  const v = b ? Number(b[1]) : null;
  return { nome: campo('Alias') ?? campo('Name') ?? '', bateria: v !== null && v <= 100 ? v : null };
}

// Por onde o som está saindo: 'fone', 'caixa' ou nulo quando não dá para saber.
export function lerSaida(inspecao, despejo) {
  const campo = (n) => new RegExp(`${n.replaceAll('.', '\\.')} = "([^"]*)"`).exec(inspecao)?.[1];
  const forma = [];
  try {
    const p = despejo.find((o) => /Device$/.test(o.type))?.info;
    forma.push(p?.props?.['device.form-factor']);
    const meu = Number(campo('card.profile.device'));
    const rotas = (p?.params?.Route ?? []).filter((r) => r.direction === 'Output');
    const r = rotas.find((x) => x.device === meu) ?? rotas[0];
    const i = r?.info ?? [];
    forma.push(i[i.indexOf('port.type') + 1], r?.name);
  } catch { /* sem detalhes do aparelho */ }
  const s = forma.filter((x) => typeof x === 'string').join(' ').toLowerCase();
  if (/headphone|headset|earbud|hands-?free|portable/.test(s)) return 'fone';
  if (/speaker|hdmi|lineout|line-out|line|tv|displayport/.test(s)) return 'caixa';
  return null;
}
export async function saidaDeSom() {
  try {
    const { saida } = await rodar('wpctl', ['inspect', '@DEFAULT_AUDIO_SINK@'], { tempo: 3000 });
    const id = /device\.id = "(\d+)"/.exec(saida)?.[1];
    const d = id ? JSON.parse((await rodar('pw-dump', [id], { tempo: 3000 })).saida) : [];
    return lerSaida(saida, d);
  } catch { return null; }
}

export async function fone() {
  try {
    const { saida } = await rodar('bluetoothctl', ['devices', 'Connected'], { tempo: 4000 });
    for (const m of saida.matchAll(/^Device ([0-9A-F:]{17})/gim)) {
      const { saida: info } = await rodar('bluetoothctl', ['info', m[1]], { tempo: 4000 });
      const f = lerFone(info);
      if (!f) continue;
      if (f.bateria === null) f.bateria = await pelaUPower(m[1]);
      return f;
    }
  } catch { /* sem Bluetooth */ }
  return null;
}

async function pelaUPower(mac) {
  try {
    const alvo = mac.replaceAll(':', '_').toLowerCase();
    const { saida } = await rodar('upower', ['-e'], { tempo: 4000 });
    const dev = saida.split('\n').find((l) => l.toLowerCase().includes(alvo));
    if (!dev) return null;
    const { saida: i } = await rodar('upower', ['-i', dev.trim()], { tempo: 4000 });
    if (/should be ignored/.test(i)) return null;
    const m = /percentage:\s*(\d{1,3})%/.exec(i);
    return m ? Number(m[1]) : null;
  } catch { return null; }
}
