// Discos internos e externos, reconhecidos pelo UUID e não pelo caminho.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { rodar } from './processos.js';

const PSEUDO = new Set(['swap', 'squashfs', 'crypto_LUKS', 'LVM2_member', 'linux_raid_member', 'iso9660', 'zfs_member']);
const desescapar = (s) => s.replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)));

export function lerMontagens(texto) {
  const l = [];
  for (const linha of texto.split('\n')) {
    const [a, b] = linha.split(' - ');
    if (!b) continue;
    const c = a.split(' ');
    const [tipo, fonte] = b.split(' ');
    // Os nomes vêm em octal byte a byte; converte de volta para UTF-8.
    l.push({ raizFs: desescapar(c[3]), ponto: desescapar(c[4]), tipo, fonte: desescapar(fonte) });
  }
  return l;
}

const dentro = (ponto, p) => p === ponto || p.startsWith(ponto === '/' ? '/' : `${ponto}/`);

export class Discos extends EventEmitter {
  constructor({ fs = fsp, montagens = '/proc/self/mountinfo', uuids = '/dev/disk/by-uuid', intervalo = 2000 } = {}) {
    super();
    Object.assign(this, { fs, arqMontagens: montagens, dirUuids: uuids, intervalo });
    this.marca = null;
    this.presentes = new Set();
  }

  async _foto() {
    const texto = await this.fs.readFile(this.arqMontagens, 'utf8');
    const nomes = await this.fs.readdir(this.dirUuids).catch(() => []);
    const dev = new Map();
    for (const u of nomes) dev.set(await this.fs.realpath(path.join(this.dirUuids, u)).catch(() => ''), u);
    const montagens = [];
    for (const m of lerMontagens(texto)) {
      if (!m.fonte.startsWith('/')) continue;
      const real = await this.fs.realpath(m.fonte).catch(() => m.fonte);
      montagens.push({ ...m, uuid: dev.get(real) ?? null });
    }
    return { texto, nomes, montagens };
  }

  // Para uma pasta: em qual disco está e o caminho relativo dentro dele.
  async descrever(pasta) {
    const real = await this.fs.realpath(pasta);
    const texto = await this.fs.readFile(this.arqMontagens, 'utf8');
    const { montagens } = await this._foto();
    // Compara com todas as montagens (inclusive tmpfs e rede) para não culpar o disco errado.
    const dona = lerMontagens(texto).filter((m) => dentro(m.ponto, real)).sort((a, b) => b.ponto.length - a.ponto.length)[0];
    const m = montagens.findLast((x) => x.ponto === dona?.ponto && x.uuid);
    return { uuid: m?.uuid ?? null, rel: path.relative(dona?.ponto ?? '/', real), caminho: real, raizFs: m?.raizFs ?? null, ponto: dona?.ponto ?? '/' };
  }

  // Acha a pasta da biblioteca agora, mesmo que o ponto de montagem tenha mudado.
  async localizar(b) {
    if (!b.uuid) {
      const ok = await this.fs.stat(b.caminho).then((s) => s.isDirectory(), () => false);
      return ok ? b.caminho : null;
    }
    const { montagens } = await this._foto();
    const c = montagens.filter((m) => m.uuid === b.uuid).sort((x, y) => (y.raizFs === b.raizFs) - (x.raizFs === b.raizFs));
    for (const m of c) {
      const p = path.join(m.ponto, b.rel);
      const ok = await this.fs.stat(p).then((s) => s.isDirectory(), () => false);
      if (!ok) continue;
      const d = await this.descrever(p).catch(() => null);
      if (d?.uuid === b.uuid) return p;
    }
    return null;
  }

  async listar() {
    const { saida } = await rodar('lsblk', ['-J', '-b', '-o', 'PATH,TYPE,FSTYPE,LABEL,UUID,SIZE,FSAVAIL,FSSIZE,MOUNTPOINTS,RM,HOTPLUG,TRAN,MODEL,ROTA,PARTTYPENAME'], { tempo: 8000 });
    const lista = [];
    const andar = (n, pai) => {
      const d = { ...n, tran: n.tran ?? pai?.tran, hotplug: n.hotplug || pai?.hotplug, rm: n.rm || pai?.rm, model: n.model ?? pai?.model };
      const pontos = (n.mountpoints ?? []).filter(Boolean);
      const sistema = pontos.includes('/');
      const externo = Boolean(d.tran === 'usb' || d.hotplug || d.rm || (d.type === 'loop' && pontos.some((p) => p.startsWith('/run/media/'))));
      const servico = pontos.some((p) => /^\/(boot|efi)(\/|$)/.test(p)) || /EFI|Reserved|recovery|BIOS/i.test(d.parttypename ?? '');
      if (d.fstype && !PSEUDO.has(d.fstype) && !servico && !(d.type === 'loop' && !externo)) {
        lista.push({
          dispositivo: d.path, uuid: d.uuid, rotulo: d.label ?? '', modelo: (d.model ?? '').trim(), tipo: d.fstype, tamanho: Number(d.fssize ?? d.size),
          livre: d.fsavail == null ? null : Number(d.fsavail), ponto: sistema ? '/' : pontos.filter((p) => p.startsWith('/'))[0] ?? null, sistema, externo,
          usb: d.tran === 'usb', ssd: !d.rota
        });
      }
      (n.children ?? []).forEach((f) => andar(f, d));
    };
    JSON.parse(saida).blockdevices.forEach((b) => andar(b, null));
    const vistos = new Set();
    return lista.filter((d) => { const k = d.uuid ?? d.dispositivo; return !vistos.has(k) && vistos.add(k); })
      .sort((a, b) => b.sistema - a.sistema || a.externo - b.externo || a.dispositivo.localeCompare(b.dispositivo));
  }

  async montar(uuid) {
    if (!/^[\w-]{4,64}$/.test(uuid)) throw new Error('uuid');
    await rodar('udisksctl', ['mount', '--no-user-interaction', '-b', path.join(this.dirUuids, uuid)], { tempo: 20000 });
  }

  async verificar() {
    const f = await this._foto();
    const marca = `${f.texto}\n${f.nomes.sort().join()}`;
    const agora = new Set(f.nomes);
    const chegaram = this.marca === null ? [] : [...agora].filter((u) => !this.presentes.has(u));
    this.presentes = agora;
    const mudou = this.marca !== null && marca !== this.marca;
    this.marca = marca;
    if (mudou) this.emit('mudou', { chegaram });
    return mudou;
  }

  vigiar() {
    const passo = async () => {
      await this.verificar().catch(() => {});
      this.relogio = setTimeout(passo, this.intervalo);
    };
    passo();
  }

  parar() { clearTimeout(this.relogio); }
}
