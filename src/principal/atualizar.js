// Atualização pelo GitHub. O electron-updater procura, baixa e confere a soma (sha512 do latest-linux.yml).
// A troca do arquivo é feita aqui: o nome instalado nunca muda, a nova é testada antes e a anterior fica guardada.
import fsp from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { ambienteDeFora } from './processos.js';

export const PAGINA = 'https://github.com/Mendes-Cejota/medusa-player/releases/latest';
const FONTE = { provider: 'github', owner: 'Mendes-Cejota', repo: 'medusa-player' }, DIA = 864e5, HORA = 36e5;
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const erro = (codigo, detalhe) => Object.assign(new Error(codigo), { codigo, detalhe });
const existe = (p) => fsp.stat(p).then((s) => s, () => null);

const limpo = (s) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '\'').replace(/&amp;/g, '&').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();
/** Tira a lista do que mudou do texto da versão, no idioma pedido. Aceita o HTML do GitHub e o Markdown. */
export function mudancas(texto, idioma = 'pt-BR') {
  const nome = { 'pt-BR': /portugu/i, en: /english/i, es: /espa[nñ]ol/i }[idioma], partes = { '': [] };
  let agora = '';
  const linhas = String(texto ?? '').replace(/<(h[1-6]|li)\b/gi, '\n<$1').replace(/<\/(h[1-6]|li|ul)>/gi, '</$1>\n').split('\n');
  for (const l of linhas) {
    const t = /^\s*(?:<h[1-6][^>]*>|#{1,6}\s)(.*)/i.exec(l), i = /^\s*(?:<li[^>]*>|[-*]\s)(.*)/i.exec(l);
    if (t) { agora = limpo(t[1]); partes[agora] ??= []; } else if (i && limpo(i[1])) partes[agora].push(limpo(i[1]).slice(0, 200));
  }
  const certa = Object.keys(partes).find((k) => nome?.test(k) && partes[k].length) ?? Object.keys(partes).find((k) => partes[k].length);
  return certa === undefined ? [] : partes[certa].slice(0, 7);
}
// O que deu errado, em um código que a tela explica em uma frase.
export function motivo(e) {
  const s = `${e?.code ?? ''} ${e?.message ?? ''}`;
  if (e?.codigo) return e.codigo;
  if (/CHECKSUM|sha512 checksum|sha2 checksum/i.test(s)) return 'atualizar-conferencia';
  if (/ENOSPC/.test(s)) return 'atualizar-espaco';
  if (/EACCES|EPERM|EROFS/.test(s)) return 'atualizar-permissao';
  if (/ERR_INTERNET|ERR_NAME|ERR_NETWORK|ERR_CONNECTION|ERR_ADDRESS|ERR_TIMED_OUT|ERR_PROXY|ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN|socket hang up|aborted|ERR_CONTENT_LENGTH|ERR_INCOMPLETE/i.test(s)) return 'atualizar-internet';
  return 'atualizar-github';
}

/** Põe a versão nova ao lado da instalada e confere se ela abre. A que está em uso não muda. */
export async function preparar({ l, novo, testar }) {
  const pronto = `${l.appimage}.novo`;
  try {
    await fsp.rm(pronto, { force: true });
    await fsp.rename(novo, pronto).catch(async (e) => { if (e.code !== 'EXDEV') throw e; await fsp.copyFile(novo, pronto); await fsp.rm(novo, { force: true }); });
    await fsp.chmod(pronto, 0o755);
    const r = await testar(pronto);
    if (!r.abriu) throw erro('atualizar-nao-abriu', r.detalhe);
  } catch (e) { await fsp.rm(pronto, { force: true }); throw e; }
}
/** Troca o arquivo instalado pelo que já foi conferido. É rápido: só muda nomes. */
export async function efetivar({ l, versao }) {
  const alvo = l.appimage, pronto = `${alvo}.novo`, antiga = `${alvo}.anterior`, registro = await fsp.readFile(l.registro, 'utf8');
  await fsp.access(pronto);
  // A anterior fica com outro nome antes da troca: em nenhum momento falta um aplicativo no lugar.
  await fsp.rm(antiga, { force: true });
  await fsp.link(alvo, antiga).catch(() => fsp.copyFile(alvo, antiga));
  await fsp.writeFile(`${l.registro}.anterior`, registro);
  await fsp.rename(pronto, alvo);
  const st = await fsp.stat(alvo);
  await fsp.writeFile(`${l.registro}.novo`, JSON.stringify({ ...JSON.parse(registro), versao, tamanho: st.size, quandoFeito: Math.round(st.mtimeMs) }, null, 1));
  await fsp.rename(`${l.registro}.novo`, l.registro);
}
export async function trocar({ l, novo, versao, testar }) { await preparar({ l, novo, testar }); await efetivar({ l, versao }); }

const somaDe = (p) => new Promise((ok, falha) => { const h = crypto.createHash('sha512'); fs.createReadStream(p).on('error', falha).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('base64'))); });
export function maisNova(a, b) {
  const n = (v) => String(v ?? '').split(/[.-]/).slice(0, 3).map((x) => Number(x) || 0), [x, y] = [n(a), n(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

// Fica de fora do app: espera este fechar, abre a nova e, se ela não der sinal, põe a anterior de volta.
// Quando a troca foi feita ao fechar, é a própria versão nova que chama o vigia na primeira abertura, já aberta ($8).
const VIGIA = `
# O montador da versão antiga só termina quando ninguém segura o canal dele: o vigia e a nova não podem herdar.
for f in /proc/$$/fd/*; do n=\${f##*/}
  case $n in [3-9]) eval "exec $n>&-";; [1-9][0-9]*) [ -n "$BASH_VERSION" ] && eval "exec $n>&-";; esac
done 2>/dev/null
if [ -n "$8" ]; then P=$1
else
  while kill -0 "$1" 2>/dev/null; do sleep .2; done
  rm -f -- "$5"
  MEDUSA_CONFIRMAR="$5" "$2" >/dev/null 2>&1 &
  P=$!
fi
I=0
while [ $I -lt "$6" ]; do
  [ -f "$5" ] && { rm -f -- "$5"; exit 0; }
  kill -0 "$P" 2>/dev/null || { [ -f "$5" ] || break; }
  sleep .5; I=$((I+1))
done
kill "$P" 2>/dev/null; sleep 2; kill -9 "$P" 2>/dev/null
[ -f "$2.anterior" ] || exit 1
mv -f -- "$2.anterior" "$2" && mv -f -- "$3.anterior" "$3"
printf '%s' "$7" > "$4"
exec "$2" >/dev/null 2>&1
`;
export function vigiarReabertura({ l, dados, versao, pid = process.pid, espera = 90, aberta = false }) {
  spawn('/bin/sh', ['-c', VIGIA, 'sh', String(pid), l.appimage, l.registro, path.join(dados, 'versao-que-nao-abriu'), path.join(dados, 'nova-abriu'), String(espera), versao, aberta ? '1' : ''], { detached: true, stdio: 'ignore', env: ambienteDeFora() }).unref();
}

const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
/** A primeira coisa da primeira abertura depois de uma troca: se esta versão travar, a anterior volta. */
export function protegerAbertura({ l, dados, versao, vigiar = vigiarReabertura }) {
  let t = null;
  try { t = JSON.parse(fs.readFileSync(path.join(dados, 'atualizacao-feita.json'), 'utf8')); } catch { return false; }
  if (t.versao !== versao || !fs.existsSync(`${l.appimage}.anterior`)) return false;
  // Dois cliques no ícone abrem dois processos, e o segundo sai logo. Só o primeiro é vigiado.
  const dono = path.join(dados, 'vigiado');
  try {
    if (!vivo(Number(fs.readFileSync(dono, 'utf8')) || 0)) fs.rmSync(dono, { force: true });
  } catch { /* não havia */ }
  try { fs.writeFileSync(dono, String(process.pid), { flag: 'wx' }); } catch { return false; }
  try { fs.rmSync(path.join(dados, 'nova-abriu'), { force: true }); } catch { /* não havia */ }
  vigiar({ l, dados, versao, aberta: true });
  return true;
}

export class Atualizador {
  /**
   * ocupado: há download, criação de letra ou importação? Se houver, espera terminar.
   * testar(arquivo, quieto): abre a versão nova em uma pasta temporária. Quieto quer dizer sem janela e sem som.
   */
  constructor({ motor, l, dados, config, idioma, testar, avisar, instalado, versao, vigiado = false, ocupado = () => false, espera = 5000, parado = 60000, buscar = fetch }) {
    Object.assign(this, { motor, l, vigiado, dados, config, idioma, testar, avisar, instalado, ocupado, espera, parado, buscar, versao: versao ?? motor?.currentVersion?.version ?? null, achada: null, estado: 'parado', pct: 0, abriu: false, fechando: false });
    this.guardado = path.join(dados ?? '', 'atualizacao-pronta.json');
    this.trocou = path.join(dados ?? '', 'atualizacao-feita.json');
    // Só para o teste neste computador, com um servidor de mentira.
    const teste = process.env.MEDUSA_ATUALIZACOES;
    this.teste = /^http:\/\/127\.0\.0\.1:\d+\/$/.test(teste ?? '') ? teste : null;
    if (!motor) return;
    motor.autoDownload = false;
    motor.autoInstallOnAppQuit = false;
    motor.disableWebInstaller = true;
    motor.logger = null;
    // Sem número de identificação: todo computador pede do mesmo jeito.
    motor.requestHeaders = { 'x-user-staging-id': '00000000-0000-0000-0000-000000000000' };
    // Um pedaço por pedido, como no GitHub: é o caminho que trata a internet que cai no meio.
    motor.setFeedURL(this.teste ? { provider: 'generic', url: this.teste, useMultipleRangeRequest: false } : FONTE);
    motor.on('error', () => {});
    motor.on('download-progress', (p) => { this.sinalDeVida = Date.now(); this.pct = Math.min(99, Math.floor(p.percent)); this._dizer(); });
  }

  agora() { return { estado: this.estado, pct: this.pct, atual: this.versao, ...(this.achada ?? {}) }; }
  // O que acontece sozinho não abre janela nem aviso. A tela só acompanha se a pessoa pediu.
  _dizer() { this.avisar({ ...this.agora(), quieto: Boolean(this.quieto) }); }
  sozinho() { return this.config.d.atualizarSozinho !== false; }

  /** Pergunta ao GitHub. Não baixa nada. */
  async procurar() {
    if (!this.instalado || !this.motor) return this._procurarSolto();
    if (['esperando', 'baixando', 'pronta', 'guardada'].includes(this.estado)) return this.agora();
    let r;
    try { r = await this.motor.checkForUpdates(); } catch (e) { throw erro(motivo(e)); }
    if (['esperando', 'baixando', 'pronta', 'guardada'].includes(this.estado)) return this.agora();
    this._anotar({ quando: Date.now() });
    if (!r?.isUpdateAvailable) { this.achada = null; this.estado = 'igual'; return this.agora(); }
    const n = r.updateInfo.releaseNotes;
    this.achada = { versao: r.updateInfo.version, mudou: mudancas(Array.isArray(n) ? n.map((x) => x.note).join('\n') : n, this.idioma()), tamanho: r.updateInfo.files?.[0]?.size ?? 0 };
    this.estado = 'nova';
    return this.agora();
  }
  // Sem instalar, o arquivo é da pessoa: só diz que existe versão nova, com o link da página.
  async _procurarSolto() {
    let t;
    try {
      const r = await this.buscar(this.teste ? `${this.teste}latest-linux.yml` : `${PAGINA}/download/latest-linux.yml`, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw erro('atualizar-github');
      t = await r.text();
    } catch (e) { throw erro(e.codigo ?? 'atualizar-internet'); }
    const v = /^version:\s*['"]?(\d+\.\d+\.\d+)['"]?\s*$/m.exec(t)?.[1];
    if (!v) throw erro('atualizar-github');
    this._anotar({ quando: Date.now() });
    this.achada = maisNova(v, this.versao) ? { versao: v, solto: true } : null;
    this.estado = this.achada ? 'nova' : 'igual';
    return this.agora();
  }
  _anotar(x) { this.config.mudar({ atualizacao: { ...this.config.d.atualizacao, ...x } }); }

  /** Ao abrir e uma vez por dia. Ligado: baixa e deixa pronta para quando o app fechar. Desligado: só avisa. */
  async rotina({ abrindo = false } = {}) {
    const c = this.config.d.atualizacao ?? {};
    if (this.andando || ['esperando', 'baixando', 'pronta', 'guardada'].includes(this.estado)) return;
    if (!abrindo && Date.now() - (c.quando ?? 0) < DIA && !(this.denovoEm && Date.now() > this.denovoEm)) return;
    this.denovoEm = null;
    const r = await this.procurar().catch(() => null);
    // Sem resposta: tenta de novo na próxima hora.
    if (!r) { this.denovoEm = Date.now() + HORA * 0.9; return; }
    if (r.estado !== 'nova' || c.ruim === r.versao) return;
    if (r.solto || !this.sozinho()) {
      if (!(c.depois === r.versao && Date.now() - c.depoisEm < 7 * DIA)) this.avisar({ ...r, sozinho: true });
      return;
    }
    await this._buscarNova({ quieto: true }).catch((e) => {
      this.denovoEm = Date.now() + HORA * 0.9;
      if (e.codigo === 'atualizar-nao-abriu') this._anotar({ ruim: r.versao });
      // Internet que cai se resolve sozinha. O resto a pessoa precisa saber, uma vez por dia.
      if (['atualizar-internet', 'atualizar-github', 'cancelado'].includes(e.codigo) || Date.now() - (this.config.d.atualizacao.faleiEm ?? 0) < DIA) return;
      this._anotar({ faleiEm: Date.now() });
      this.avisar({ falhou: e.codigo ?? 'atualizar-github' });
    });
  }
  depois() { if (this.achada && this.estado === 'nova') this._anotar({ depois: this.achada.versao, depoisEm: Date.now() }); }

  /** Um clique faz tudo: procura, baixa, confere e troca. No fim, só falta reabrir. */
  async tudo() {
    if (this.andando) { this.quieto = false; this._dizer(); await this.andando.catch(() => {}); }
    const r = await this.procurar();
    if (r.solto || !['nova', 'guardada'].includes(r.estado)) return r;
    if (r.estado === 'nova') await this._buscarNova({ quieto: false });
    return this._instalar();
  }
  baixar() { return this.tudo(); }
  async _instalar() {
    if (this.estado !== 'guardada') return this.agora();
    try { await efetivar({ l: this.l, versao: this.achada.versao }); } catch (e) { await this._largar(); throw erro(motivo(e)); }
    await fsp.rm(this.guardado, { force: true }).catch(() => {});
    await this._registrarTroca(false);
    this.estado = 'pronta';
    this._dizer();
    return this.agora();
  }
  // Fica até a primeira abertura da versão nova: é por aqui que ela sabe que deve ser vigiada.
  _registrarTroca(contar) { return fsp.writeFile(this.trocou, JSON.stringify({ versao: this.achada.versao, antes: this.versao, mudou: contar ? this.achada.mudou : null })).catch(() => {}); }

  _buscarNova(op) {
    this.andando ??= this._buscar(op).finally(() => { this.andando = null; });
    return this.andando;
  }
  async _livre() {
    while (this.ocupado()) {
      if (this.estado !== 'esperando') { this.estado = 'esperando'; this._dizer(); }
      await dormir(this.espera);
      if (this.fechando) throw erro('cancelado');
      if (this.quieto && !this.sozinho()) throw erro('cancelado');
    }
  }
  async _buscar({ quieto }) {
    this.quieto = quieto;
    let arq = null;
    try {
      await fsp.access(this.l.app, fs.constants.W_OK | fs.constants.X_OK).catch(() => { throw erro('atualizar-permissao'); });
      const f = await fsp.statfs(this.l.app).catch(() => null);
      if (f && f.bavail * f.bsize < this.achada.tamanho * 1.2) throw erro('atualizar-espaco');
      await this._livre();
      Object.assign(this, { estado: 'baixando', pct: 0 });
      this._dizer();
      arq = await this._descer();
      if (!arq || !(await existe(arq))) throw erro('atualizar-github');
      this.pct = 99;
      await this._livre();
      this.estado = 'baixando';
      this._dizer();
      const soma = await somaDe(arq);
      await preparar({ l: this.l, novo: arq, testar: (a) => this.testar(a, this.quieto) });
      if (this.fechando || (this.quieto && !this.sozinho())) { await fsp.rm(`${this.l.appimage}.novo`, { force: true }); throw erro('cancelado'); }
      await fsp.writeFile(this.guardado, JSON.stringify({ versao: this.achada.versao, mudou: this.achada.mudou, tamanho: this.achada.tamanho, soma }));
      Object.assign(this, { estado: 'guardada', pct: 100 });
      const c = { ...this.config.d.atualizacao }; delete c.ruim;
      this.config.mudar({ atualizacao: c });
      this._dizer();
    } catch (e) {
      this.estado = 'nova';
      this.pct = 0;
      this._dizer();
      throw erro(motivo(e), e.detalhe);
    } finally { this.cancela = null; if (arq) await fsp.rm(path.dirname(arq), { recursive: true, force: true }).catch(() => {}); }
  }
  // A conexão pode ficar muda sem dar erro. Sem nenhum pedaço novo por um minuto, desiste e tenta mais tarde.
  async _descer() {
    this.sinalDeVida = Date.now();
    const cancela = this.cancela = this.motor.novoCancelamento?.();
    let relogio;
    const mudo = new Promise((_, falha) => { relogio = setInterval(() => { if (Date.now() - this.sinalDeVida > this.parado) { cancela?.cancel(); falha(erro('atualizar-internet')); } }, Math.min(2000, this.parado)); });
    const desce = this.motor.downloadUpdate(cancela);
    desce.catch(() => {});
    try { return (await Promise.race([desce, mudo]))?.[0] ?? null; } finally { clearInterval(relogio); }
  }
  async _largar() {
    this.estado = this.achada ? 'nova' : 'parado';
    await fsp.rm(this.guardado, { force: true }).catch(() => {});
    if (this.l) await fsp.rm(`${this.l.appimage}.novo`, { force: true }).catch(() => {});
  }
  // Desligou "Atualizar sozinho": o que já estava pronto não entra sem o clique.
  async mudouSozinho() { if (!this.sozinho() && this.estado === 'guardada') { await this._largar(); this._dizer(); } }

  /** O app está fechando. É aqui que a versão nova entra, sem ninguém esperar. */
  async aoFechar() {
    this.fechando = true;
    this.cancela?.cancel();
    if (this.vigiado && !this.abriu) await this._sinal();
    if (this.estado !== 'guardada' || !this.sozinho()) return false;
    try {
      await this._registrarTroca(true);
      await efetivar({ l: this.l, versao: this.achada.versao });
      await fsp.rm(this.guardado, { force: true });
      return true;
    } catch (e) { console.error('atualizar', e.message); await fsp.rm(this.trocou, { force: true }).catch(() => {}); return false; }
  }

  _sinal() { return fsp.writeFile(path.join(this.dados, 'nova-abriu'), '').catch(() => {}); }
  // Na abertura: avisa quem vigia que deu certo, e conta o que mudou ou se precisou voltar.
  async aoAbrir() {
    if (this.vigiado || process.env.MEDUSA_CONFIRMAR === path.join(this.dados, 'nova-abriu')) await this._sinal();
    this.abriu = true;
    await fsp.rm(path.join(this.dados, 'vigiado'), { force: true }).catch(() => {});
    const p = path.join(this.dados, 'versao-que-nao-abriu'), v = await fsp.readFile(p, 'utf8').catch(() => null), t = await fsp.readFile(this.trocou, 'utf8').then(JSON.parse).catch(() => null);
    if (t) await fsp.rm(this.trocou, { force: true });
    if (v !== null) {
      await fsp.rm(p, { force: true });
      this._anotar({ ruim: v.slice(0, 20) });
      await this._largar();
      return { voltou: v.slice(0, 20) };
    }
    await this._retomar();
    return t?.versao === this.versao && Array.isArray(t.mudou) ? { trocou: { versao: t.versao, antes: t.antes, mudou: t.mudou } } : null;
  }
  // O computador desligou antes da troca: a nova continua guardada, e a soma é conferida outra vez.
  async _retomar() {
    if (!this.instalado || !this.l) return;
    const g = await fsp.readFile(this.guardado, 'utf8').then(JSON.parse).catch(() => null), novo = `${this.l.appimage}.novo`;
    if (g && maisNova(g.versao, this.versao) && this.sozinho() && (await somaDe(novo).catch(() => null)) === g.soma) { this.achada = { versao: g.versao, mudou: g.mudou, tamanho: g.tamanho }; this.estado = 'guardada'; return; }
    await this._largar();
  }
}
