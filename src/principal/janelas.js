// Janela do app, bolinha de música e áreas de encaixe.
import { BaseWindow, BrowserWindow, WebContentsView, screen, Menu, shell } from 'electron';
import path from 'node:path';
import * as H from './hyprland.js';
import * as L from './lugar.js';
import * as Mo from './monitores.js';
import { ambiente } from './onde.js';
import { rodar } from './processos.js';

// Clicar fora só é reconhecido onde o foco muda com clique. No Hyprland e no i3 ele segue o mouse, e a gavetinha fecharia sozinha.
async function focoPorClique() {
  const a = ambiente();
  if (a === 'KDE' || a === 'MATE') return true;
  if (a !== 'GNOME') return false;
  try { return (await rodar('gsettings', ['get', 'org.gnome.desktop.wm.preferences', 'focus-mode'], { tempo: 2000 })).saida.includes('click'); } catch { return true; }
}

export class Janelas {
  constructor({ preload, icone, config, textos, aoFechar, aoMudar = () => {}, aoMonitores = () => {}, temQuem = () => true }) {
    Object.assign(this, { preload, icone, config, textos, aoFechar, aoMudar, aoMonitores, temQuem });
    this.estagio = 'app';
    this.saindo = false;
    this.temFone = false;
    this.encaixes = [];
    this.comApp = false; // aberta pela bandeja com o app na tela: ao fechar, não sobra bolinha
    this.menuAberto = false;
    this.fechouPorFora = 0;
  }
  get lado() { return this.config.d.bolinha.lado; }
  get aberta() { return this.estagio === 'aberta'; }

  _prefs() {
    return { preload: this.preload, contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', spellcheck: false, devTools: !process.env.APPIMAGE };
  }

  _trancar(c) {
    c.setWindowOpenHandler(() => ({ action: 'deny' }));
    c.on('will-navigate', (e) => e.preventDefault());
    c.on('will-attach-webview', (e) => e.preventDefault());
  }

  async preparar() {
    Menu.setApplicationMenu(null);
    await this._medir();
    await H.aplicarRegras(this.config.d.botoes !== 'sistema');
    const deNovo = async () => { if (this.saindo) return; await this._medir(); this._posicionar(); this.aoMonitores(); };
    const logo = () => { clearTimeout(this._t); this._t = setTimeout(deNovo, 300); };
    H.vigiar({ aoRecarregar: () => H.aplicarRegras(), aoMonitor: () => setTimeout(deNovo, 600), aoArea: () => { clearTimeout(this._a); this._a = setTimeout(async () => { this.naArea = await H.areaVisivel(); this.avisarVisivel(); }, 120); } });
    for (const e of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(e, logo);
    this.pararVigia = Mo.vigiarMonitores(logo);
    // Trocar só o principal nem sempre vira aviso do Electron.
    let p = screen.getPrimaryDisplay().id;
    this._p = setInterval(() => { const n = screen.getPrimaryDisplay().id; if (n !== p) { p = n; logo(); } }, 4000);
    this.focoPorFora = await focoPorClique();
  }

  // Diz à tela se alguém está vendo a janela. Escondida, as animações param.
  avisarVisivel() {
    const v = Boolean(this.app?.isVisible() && !this.app.isMinimized() && this.naArea !== false);
    if (v === this.vendo || !this.web || this.web.isDestroyed()) return;
    this.vendo = v;
    this.web.send('visivel', v);
  }

  /* ---------- app ---------- */
  // O conteúdo fica separado da moldura. Trocar a moldura não recarrega a tela nem para a música.
  async criarApp({ mostrar = true } = {}) {
    this.vista = new WebContentsView({ webPreferences: this._prefs() });
    this.vista.setBackgroundColor('#1b2029');
    this.web = this.vista.webContents;
    this._trancar(this.web);
    // Quando a tela morre, a música para: recarrega e continua.
    this.web.on('render-process-gone', (_e, d) => { if (!this.saindo && d.reason !== 'clean-exit') this.web.reload(); });
    this._moldura(this._lugarDoApp());
    await this.web.loadURL('medusa://app/index.html');
    this.vendo = true;
    if (!mostrar) this.avisarVisivel();
    if (mostrar) this._mostrarApp();
    this.web.focus();
  }

  _lugarDoApp() { return L.lugarDaJanela(this.config.d.janela ?? { width: 1360, height: 850 }, this.telas, this._tela()); }
  // Alguns gerenciadores escolhem outro lugar ao mostrar a janela: repete o pedido uma vez.
  _mostrarApp() {
    const r = this.app.isVisible() || this.app.isMaximized() ? null : L.lugarDaJanela(this._ondeApp ?? this.app.getBounds(), this.telas, this._tela());
    this.app.show();
    if (!r || H.temHyprland) return;
    this.acertando = true;
    this.app.setBounds(r);
    setTimeout(() => { if (!this.saindo && !this.app.isDestroyed()) { const b = this.app.getBounds(); if (Math.abs(b.x - r.x) > 60 || Math.abs(b.y - r.y) > 60) this.app.setBounds(r); } }, 150);
    setTimeout(() => { this.acertando = false; }, 500);
  }

  _moldura(j, maximizada = false) {
    const w = new BaseWindow({ ...j, minWidth: 760, minHeight: 560, frame: this.config.d.botoes === 'sistema', show: false, backgroundColor: '#1b2029', title: 'Medusa Player', icon: this.icone });
    const ajustar = () => { const [width, height] = w.getContentSize(); this.vista.setBounds({ x: 0, y: 0, width, height }); };
    w.contentView.addChildView(this.vista);
    ajustar();
    const lembrar = () => { if (this.app !== w || this.acertando || w.isMaximized() || w.isMinimized() || w.isFullScreen() || !w.isVisible()) return; const b = w.getBounds(); this._ondeApp = b; this.config.mudar({ janela: b }); };
    w.on('resize', () => { ajustar(); lembrar(); });
    w.on('move', lembrar);
    w.on('close', (e) => { if (!this.saindo && this.app === w) { e.preventDefault(); this.minimizar(); } });
    w.on('focus', () => this.web.focus());
    for (const e of ['show', 'hide', 'minimize', 'restore']) w.on(e, () => setTimeout(() => { if (!this.saindo) this.avisarVisivel(); }, 30));
    w.doSistema = this.config.d.botoes === 'sistema';
    if (maximizada) w.maximize();
    this.app = w;
  }

  async trocarBotoes() {
    await H.aplicarRegras(this.config.d.botoes !== 'sistema');
    const velha = this.app, visivel = velha.isVisible(), b = velha.getBounds(), noHypr = visivel && await H.estaExpandida(), max = !H.temHyprland && velha.isMaximized();
    if (velha.doSistema === (this.config.d.botoes === 'sistema')) return;
    velha.contentView.removeChildView(this.vista);
    this._moldura(b, max);
    this._ondeApp = b;
    if (visivel) this._mostrarApp();
    velha.destroy();
    if (noHypr) setTimeout(async () => { if (!this.saindo && !(await H.estaExpandida())) H.expandir(); }, 250);
    this.web.focus();
  }

  // Pergunta o lugar, a não ser que já tenha uma escolha lembrada.
  minimizar() {
    const b = this.config.d.bolinha;
    if (this.config.d.semBolinha) {
      // Sem a bolinha, o app fica no ícone da bandeja. Sem o ícone, a janela só minimiza, para nunca sumir com a música tocando.
      // No Hyprland e no i3 não existe minimizar: ali ela fecha e volta pelo menu do sistema.
      if (this.temBandeja() || ['Hyprland', 'i3'].includes(ambiente())) return this.paraBolinha(b.lado, b.lembrar);
      return this.app.minimize();
    }
    if (b.lembrar || this.perguntando) return this.paraBolinha(b.lado);
    this.perguntando = true;
    this.app.show();
    this.web.send('perguntar-lugar', b.lado);
  }

  paraBolinha(lado = this.config.d.bolinha.lado, lembrar = this.config.d.bolinha.lembrar) {
    this.perguntando = false;
    this.config.mudar({ bolinha: { ...this.config.d.bolinha, lado, lembrar } });
    if (this.app.isVisible()) this._notarUso();
    this.comApp = false;
    this._mudar('bola');
    this.app.hide();
    this._mostrar();
  }

  // Sem principal no ambiente e sem escolha, vale o monitor onde o app estava.
  _notarUso() { const t = this.telas.find((x) => x.id === screen.getDisplayMatching(this.app.getBounds()).id); if (t) this.emUso = Mo.guardavel(t); }

  abrirApp(tela) {
    this.seta?.hide();
    this.comApp = false;
    this._mudar('app');
    if (this.app.isMinimized()) this.app.restore();
    this._mostrarApp();
    this.app.focus();
    this.web.focus();
    if (tela) this.web.send('comando', tela);
  }

  // No Hyprland o arrasto nativo de janelas X11 não funciona: o app move a janela solta por conta própria.
  async moverApp({ fase, x, y }) {
    if (fase === 'inicio') { const b = this.app.getBounds(), m = { dx: x - b.x, dy: y - b.y, pronto: false }; this.movendo = m; m.pronto = await H.estaSolta(); return; }
    const m = this.movendo;
    if (m?.pronto && fase !== 'cancela') this.app.setPosition(Math.round(x - m.dx), Math.round(y - m.dy));
    if (fase !== 'meio') this.movendo = null;
  }

  async maximizar() { if (H.temHyprland && await H.expandir()) return; if (this.app.isMaximized()) this.app.unmaximize(); else this.app.maximize(); }

  /* ---------- bolinha ---------- */
  async criarBolinha() {
    // Sem foco possível: fora da lista de janelas, sempre por cima e sem ir para o mosaico.
    this.seta = new BrowserWindow({ width: 54, height: 54, frame: false, transparent: true, resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, show: false, title: H.TITULO, webPreferences: this._prefs() });
    this._trancar(this.seta.webContents);
    this.seta.on('page-title-updated', (e) => e.preventDefault());
    this.seta.on('close', (e) => { if (!this.saindo) e.preventDefault(); });
    await this.seta.loadURL('medusa://app/bolinha.html');
  }

  async _medir() {
    const { monitores, semPrincipal } = await Mo.ler(), ligados = screen.getAllDisplays();
    if (!ligados.length && this.telas) return; // todos desligados por um instante
    this.semPrincipal = semPrincipal;
    this.telas = Mo.ligar(ligados, monitores, screen.getPrimaryDisplay().id);
  }
  // O monitor escolhido. Desligado, vale o principal, e a escolha continua guardada para quando ele voltar.
  _tela() { return Mo.telaCerta(this.telas, this.config.d.monitor, { semPrincipal: this.semPrincipal, emUso: this.emUso }); }
  // Para Ajustes e para a pergunta da primeira vez.
  listarMonitores() {
    const s = this.config.d.monitor, achei = Mo.acharEscolhido(this.telas, s);
    return { colunas: Mo.paraTela(this.telas, this.semPrincipal), semPrincipal: this.semPrincipal, escolha: s === 'principal' ? 'principal' : achei ? String(achei.id) : s ? 'desligado' : null, desligado: s && s !== 'principal' && !achei ? s.nome || s.fabricante || s.modelo || s.conexao : null, usando: String(this._tela().id) };
  }
  // Sem principal, o monitor que a 1.1.0 usava já vem marcado.
  sugerido() { const n = this.config.telaAntiga?.nome; return n ? (this.telas.find((t) => t.conexao === Mo.conexaoDe(n))?.id?.toString() ?? null) : null; }
  refazer() { this._posicionar(); }
  usarMonitor(id) {
    const t = this.telas.find((x) => String(x.id) === id);
    if (id !== 'principal' && !t) return false;
    this.config.mudar({ monitor: id === 'principal' ? 'principal' : Mo.guardavel(t) });
    this._posicionar();
    return true;
  }

  _posicionar() {
    if (!this.seta || this.seta.isDestroyed()) return;
    const b = this.config.d.bolinha, { raio, ...r } = L.posicao(b, this.aberta, this.temFone, this._tela().area, this.temQuem());
    this.seta.setBounds(r);
    if (this.seta.isVisible()) H.vestir(H.TITULO, { raio, semVidro: b.lado === 'topo' });
  }

  // Com a bolinha desligada, só a gavetinha aberta aparece.
  _recolhida() { return this.config.d.semBolinha && this.estagio === 'bola'; }
  // A escolha em Ajustes vale na hora.
  mudouBolinha() { if (this.estagio === 'bola') { if (this._recolhida()) this.seta.hide(); else this._mostrar(); } }

  async _mostrar() {
    await this._medir();
    if (this.estagio === 'app' || this._recolhida()) return;
    this._posicionar();
    this.seta.showInactive();
    this._firmar();
    const topo = this.lado === 'topo';
    // O gerenciador leva um instante para conhecer a janela.
    for (const ms of [40, 200, 900]) setTimeout(() => { if (!this.saindo && this.seta.isVisible()) H.vestir(H.TITULO, { fixar: true, raio: topo ? 0 : this.estagio === 'aberta' ? 42 : 27, semVidro: topo }); }, ms);
  }

  _mudar(e) {
    this.estagio = e;
    for (const c of [this.web, this.seta?.webContents]) if (c && !c.isDestroyed()) c.send('estagio', e, this.lado, e === 'app' || this.comApp);
    this._sentinela(e === 'aberta');
    this.aoMudar();
  }

  fone(tem) { if (this.temFone === tem) return; this.temFone = tem; if (this.estagio === 'aberta') this._posicionar(); }
  abrirAba() { this._mudar('aberta'); this._posicionar(); if (!this.seta.isVisible()) this._mostrar(); }
  esconderAba() {
    if (!this.aberta) return;
    const comApp = this.comApp;
    this.comApp = false;
    if (comApp) { this.seta.hide(); this._mudar('app'); return; }
    this._mudar('bola');
    if (this._recolhida()) { this.seta.hide(); return; }
    this._posicionar();
  }
  // Pela bandeja. O menu diz o que quer, abrir ou fechar: repetir o pedido não desfaz nada.
  async abrirPelaBandeja() {
    if (this.aberta) return;
    this.comApp = this.estagio === 'app' && this.app.isVisible();
    this._mudar('aberta');
    this._posicionar();
    if (!this.seta.isVisible()) await this._mostrar();
  }
  // Clique simples no ícone. Se este mesmo clique já fechou por ser fora da gavetinha, ela continua fechada.
  alternar() {
    if (this.aberta) return this.esconderAba();
    if (Date.now() - this.fechouPorFora < 400) return;
    return this.abrirPelaBandeja();
  }

  /* A gavetinha não recebe o teclado. Enquanto está aberta, uma janela invisível de 1 ponto fica com ele:
     Esc fecha, e perder o foco quer dizer que a pessoa clicou fora. */
  _sentinela(ligar) {
    const s = this.guarda;
    if (!ligar || !this.focoPorFora || this.saindo) { this.guarda = null; for (const w of [s, ...(this.chao ?? [])]) if (w && !w.isDestroyed()) w.destroy(); this.chao = []; return; }
    if (s) return;
    const { x, y } = this._tela().area;
    const w = this.guarda = new BrowserWindow({ x, y, width: 1, height: 1, type: 'utility', frame: false, transparent: true, hasShadow: false, resizable: false, minimizable: false, skipTaskbar: true, show: false, title: H.TITULO_GUARDA, webPreferences: { ...this._prefs(), preload: undefined } });
    this._trancar(w.webContents);
    w.on('page-title-updated', (e) => e.preventDefault());
    w.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'Escape') { e.preventDefault(); this.esconderAba(); } });
    let teve = false;
    w.on('focus', () => { teve = true; });
    w.on('blur', () => setTimeout(() => {
      // Abrir o menu da bandeja também tira o foco: nesse caso quem decide é o menu.
      if (!teve || this.guarda !== w || w.isDestroyed() || w.isFocused() || this.menuAberto || this.levando) return;
      this.fechouPorFora = Date.now();
      this.esconderAba();
    }, 180));
    w.loadURL('about:blank').catch(() => {});
    // No GNOME, clicar no papel de parede não muda o foco. Uma camada transparente atrás de todas as janelas recebe esse clique.
    this.chao = ambiente() !== 'GNOME' ? [] : this.telas.map((t) => {
      const c = new BaseWindow({ ...t.area, type: 'desktop', frame: false, transparent: true, hasShadow: false, resizable: false, skipTaskbar: true, show: false, enableLargerThanScreen: true, title: H.TITULO_GUARDA });
      c.showInactive();
      return c;
    });
    w.show();
    w.focus();
  }
  devolverFoco(dentro) { return H.devolverFoco(dentro); }
  segurarClique() { return H.segurarClique(); }

  por(lado, tela) {
    this.comApp = false;
    this.config.mudar({ bolinha: { ...this.config.d.bolinha, lado, ...tela } });
    this._mudar('bola');
    if (this._recolhida()) { this.seta.hide(); return; }
    this._posicionar();
    this._firmar();
  }
  // O Hyprland pode devolver a posição antiga quando outra janela fecha junto. Confere e repete.
  _firmar() {
    const vale = () => !this.saindo && this.estagio !== 'app' && !this.levando;
    for (const ms of [90, 250, 600]) setTimeout(async () => {
      if (!vale()) return;
      this._posicionar();
      // Ele também pode abrir a bolinha no monitor em foco, sem avisar. Pedir o mesmo lugar não faz nada: sai um ponto e volta.
      const onde = await H.monitorDaBolinha(), certo = this._tela()?.conexao;
      if (!onde || !certo || onde === certo || !vale() || !this.telas.some((t) => t.conexao === onde)) return;
      const b = this.seta.getBounds(); this.seta.setBounds({ ...b, x: b.x + 1 }); this._posicionar();
    }, ms);
  }

  // Sem Ctrl, sobe e desce na mesma borda. Com Ctrl, mostra as três áreas e encaixa na mais próxima.
  arrastar({ fase, ctrl, x, y, dy = 0 }) {
    const p = { x, y };
    if (fase === 'pega') return this._pegarTeclado(true);
    if (fase === 'fim' || fase === 'cancela' || fase === 'solta') this._pegarTeclado(false);
    if (fase === 'solta') return;
    if (fase === 'inicio') { this.levando = Boolean(ctrl); if (ctrl) this._abrirEncaixes(p); return; }
    if (fase === 'meio' && ctrl && !this.levando) { this.levando = true; this._abrirEncaixes(p); return; }
    if (this.levando) {
      const e = L.encaixe(this.telas, p);
      if (fase === 'meio') { this.ponto = p; this._avisarEncaixes(e); return; }
      this.levando = false;
      setTimeout(() => this._fecharEncaixes(), 40);
      if (fase !== 'fim') return;
      // Levar para outro monitor muda também a escolha dele.
      if (e.tela.id !== this._tela().id) { this.config.mudar({ monitor: Mo.guardavel(e.tela) }); this.aoMonitores(); }
      this.por(e.lado, { y: e.lado === 'topo' ? this.config.d.bolinha.y : e.y });
      return;
    }
    const b = this.config.d.bolinha;
    if (this.lado === 'topo' || fase === 'cancela') return;
    b.y = L.alturaDe(this._tela().area, y - dy);
    this._posicionar();
    if (fase === 'fim') this.config.guardar();
  }

  // Em Wayland, o Ctrl só chega a quem está com o teclado, e a bolinha nunca está. Enquanto ela é segurada, um ponto invisível fica com ele.
  _pegarTeclado(sim) {
    const m = this.mao;
    this.mao = null;
    if (m && !m.isDestroyed()) m.destroy();
    if (!sim || !this.focoPorFora || this.aberta) return;
    const { x, y } = this._tela().area;
    this.mao = new BaseWindow({ x, y, width: 1, height: 1, type: 'utility', frame: false, transparent: true, hasShadow: false, resizable: false, skipTaskbar: true, show: false, title: H.TITULO_GUARDA });
    this.mao.show();
    this.mao.focus();
  }

  _abrirEncaixes(p) {
    this.ponto = p;
    this.encaixes = this.telas.map((t) => {
      const w = new BrowserWindow({ ...t.bounds, frame: false, transparent: true, resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false, show: false, enableLargerThanScreen: true, title: H.TITULO_MOVER, webPreferences: this._prefs() });
      this._trancar(w.webContents);
      w.setIgnoreMouseEvents(true);
      w.on('page-title-updated', (e) => e.preventDefault());
      w.loadURL('medusa://app/mover.html').then(() => { if (w.isDestroyed()) return; w.setBounds(t.bounds); w.showInactive(); if (this.levando) this._avisarEncaixes(L.encaixe(this.telas, this.ponto)); }).catch(() => {});
      return { w, t };
    });
  }
  _avisarEncaixes(e) {
    for (const { w, t } of this.encaixes) {
      if (w.isDestroyed()) continue;
      const rel = (r) => ({ ...r, x: r.x - t.bounds.x, y: r.y - t.bounds.y });
      const z = L.zonas(t.area), aqui = t === e.tela;
      w.webContents.send('mover', { zonas: Object.fromEntries(L.LADOS.map((l) => [l, rel(z[l])])), alvo: aqui ? e.lado : null, ponto: aqui ? rel(this.ponto) : null, area: rel(t.area) });
    }
  }
  _fecharEncaixes() { if (this.levando) return; for (const { w } of this.encaixes) if (!w.isDestroyed()) w.destroy(); this.encaixes = []; }

  menuBolinha() {
    const t = this.textos().bolinha, b = this.config.d.bolinha;
    this.menuAberto = true;
    Menu.buildFromTemplate([
      ...[['esq', t.esquerdo], ['topo', t.topo], ['dir', t.direito]].map(([l, label]) => ({ label, type: 'radio', checked: b.lado === l, click: () => this.por(l) })),
      { type: 'separator' },
      { label: t.abrirApp, click: () => this.abrirApp() },
      { label: t.sair, click: () => this.aoFechar() }
    ]).popup({ window: this.seta, callback: () => { this.menuAberto = false; } });
  }

  async encerrar() { this.saindo = true; this.levando = false; clearInterval(this._p); this.pararVigia?.(); this._sentinela(false); this._pegarTeclado(false); this._fecharEncaixes(); await H.tirarRegras(); }
  // Início automático: só a bolinha aparece, sem perguntar nada.
  comecarNaBolinha() { this._mudar('bola'); return this._mostrar(); }
  mostrarNaPasta(p) { shell.showItemInFolder(path.normalize(p)); }
}
