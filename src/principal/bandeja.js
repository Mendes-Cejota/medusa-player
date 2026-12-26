// Ícone na bandeja do sistema (StatusNotifierItem). Sem bandeja no ambiente, o app segue normal.
import { Tray, Menu, nativeImage } from 'electron';
import { rodar } from './processos.js';

const VIGIA = 'org.kde.StatusNotifierWatcher';
async function dono() {
  try { return /"([^"]+)"/.exec((await rodar('busctl', ['--user', '--no-pager', 'call', 'org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'GetNameOwner', 's', VIGIA], { tempo: 3000 })).saida)?.[1] ?? null; }
  catch (e) { return e.code === 'ENOENT' ? 'sem-busctl' : null; }
}

export class Bandeja {
  constructor({ icone, textos, acoes }) { Object.assign(this, { icone, textos, acoes, tray: null, quer: false, tocando: false, aberta: false, lado: 'dir', semBolinha: false, dono: null }); }

  mostrar(sim) {
    this.quer = sim;
    clearTimeout(this._t);
    if (sim) this._conferir(0); else this._tirar();
  }
  // Ao ligar o computador, a barra pode aparecer depois do app. Se ela reiniciar, o ícone volta.
  async _conferir(n) {
    const d = await dono();
    if (!this.quer) return;
    if (d !== this.dono) { this._tirar(); this.dono = d; }
    if (d && !this.tray) this._por();
    this._t = setTimeout(() => this._conferir(n + 1), this.tray || n > 40 ? 60000 : 3000);
  }
  _por() {
    try {
      this.tray = new Tray(nativeImage.createFromPath(this.icone));
      this.tray.setToolTip('Medusa Player');
      this.tray.on('click', () => this.acoes.clique());
      this.menu();
    } catch (e) { console.error('bandeja', e.message); this.tray = null; }
  }
  _tirar() { this.tray?.destroy(); this.tray = null; }

  // No Linux, mudar um item não muda o menu já entregue ao sistema: a cada novidade ele é montado de novo.
  estado({ tocando = this.tocando, aberta = this.aberta, lado = this.lado, semBolinha = this.semBolinha }) {
    if (tocando === this.tocando && aberta === this.aberta && lado === this.lado && semBolinha === this.semBolinha) return;
    Object.assign(this, { tocando, aberta, lado, semBolinha });
    this.menu();
  }
  menu() {
    if (!this.tray) return;
    const t = this.textos(), a = this.acoes, { aberta } = this, qual = this.lado === 'topo' ? 'Gavetinha' : this.semBolinha ? 'Controles' : 'Bolinha';
    const m = Menu.buildFromTemplate([
      { label: t.player[this.tocando ? 'pausar' : 'tocar'], click: a.alternar }, { label: t.player.proxima, click: a.proxima }, { label: t.player.anterior, click: a.anterior },
      // O item leva a ordem que estava escrita nele, e não "inverter": assim nunca abre o que era para fechar.
      { type: 'separator' }, { label: t.bandeja[`${aberta ? 'fechar' : 'abrir'}${qual}`], click: () => a.gaveta(!aberta) }, { label: t.bandeja.abrir, click: a.abrir }, { type: 'separator' }, { label: t.bolinha.sair, click: a.sair }
    ]);
    m.on('menu-will-show', () => a.menuAberto(true));
    m.on('menu-will-close', () => a.menuAberto(false));
    this.tray.setContextMenu(m);
  }
  encerrar() { this.quer = false; clearTimeout(this._t); this._tirar(); }
}
