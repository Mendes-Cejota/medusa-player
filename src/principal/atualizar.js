// Atualização pelo GitHub. O electron-updater procura, baixa e confere a soma (sha512 do latest-linux.yml).
// A troca do arquivo é feita aqui: o nome instalado nunca muda, a nova é testada antes e a anterior fica guardada.
import fsp from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ambienteDeFora } from './processos.js';

export const PAGINA = 'https://github.com/Mendes-Cejota/medusa-player/releases/latest';
const FONTE = { provider: 'github', owner: 'Mendes-Cejota', repo: 'medusa-player' }, DIA = 864e5;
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

/** Troca o arquivo instalado pelo novo. Só vale depois que o novo abriu no teste. */
export async function trocar({ l, novo, versao, testar }) {
  const alvo = l.appimage, pronto = `${alvo}.novo`, antiga = `${alvo}.anterior`, registro = await fsp.readFile(l.registro, 'utf8');
  try {
    await fsp.rm(pronto, { force: true });
    await fsp.rename(novo, pronto).catch(async (e) => { if (e.code !== 'EXDEV') throw e; await fsp.copyFile(novo, pronto); await fsp.rm(novo, { force: true }); });
    await fsp.chmod(pronto, 0o755);
    const r = await testar(pronto);
    if (!r.abriu) throw erro('atualizar-nao-abriu', r.detalhe);
  } catch (e) { await fsp.rm(pronto, { force: true }); throw e; }
  // A anterior fica com outro nome antes da troca: em nenhum momento falta um aplicativo no lugar.
  await fsp.rm(antiga, { force: true });
  await fsp.link(alvo, antiga).catch(() => fsp.copyFile(alvo, antiga));
  await fsp.writeFile(`${l.registro}.anterior`, registro);
  await fsp.rename(pronto, alvo);
  const st = await fsp.stat(alvo);
  await fsp.writeFile(`${l.registro}.novo`, JSON.stringify({ ...JSON.parse(registro), versao, tamanho: st.size, quandoFeito: Math.round(st.mtimeMs) }, null, 1));
  await fsp.rename(`${l.registro}.novo`, l.registro);
}

// Fica de fora do app: espera este fechar, abre a nova e, se ela não der sinal, põe a anterior de volta.
const VIGIA = `
# O montador da versão antiga só termina quando ninguém segura o canal dele: o vigia e a nova não podem herdar.
for f in /proc/$$/fd/*; do n=\${f##*/}
  case $n in [3-9]) eval "exec $n>&-";; [1-9][0-9]*) [ -n "$BASH_VERSION" ] && eval "exec $n>&-";; esac
done 2>/dev/null
while kill -0 "$1" 2>/dev/null; do sleep .2; done
rm -f -- "$5"
MEDUSA_CONFIRMAR="$5" "$2" >/dev/null 2>&1 &
P=$!
I=0
while [ $I -lt "$6" ]; do
  [ -f "$5" ] && { rm -f -- "$5"; exit 0; }
  sleep .5; I=$((I+1))
done
kill "$P" 2>/dev/null; sleep 2; kill -9 "$P" 2>/dev/null
[ -f "$2.anterior" ] || exit 1
mv -f -- "$2.anterior" "$2" && mv -f -- "$3.anterior" "$3"
printf '%s' "$7" > "$4"
exec "$2" >/dev/null 2>&1
`;
export function vigiarReabertura({ l, dados, versao, pid = process.pid, espera = 90 }) {
  spawn('/bin/sh', ['-c', VIGIA, 'sh', String(pid), l.appimage, l.registro, path.join(dados, 'versao-que-nao-abriu'), path.join(dados, 'nova-abriu'), String(espera), versao], { detached: true, stdio: 'ignore', env: ambienteDeFora() }).unref();
}

export class Atualizador {
  constructor({ motor, l, dados, config, idioma, testar, avisar, instalado }) {
    Object.assign(this, { motor, l, dados, config, idioma, testar, avisar, instalado, achada: null, estado: 'parado', pct: 0 });
    if (!motor) return;
    motor.autoDownload = false;
    motor.autoInstallOnAppQuit = false;
    motor.disableWebInstaller = true;
    motor.logger = null;
    // Sem número de identificação: todo computador pede do mesmo jeito.
    motor.requestHeaders = { 'x-user-staging-id': '00000000-0000-0000-0000-000000000000' };
    // Só para o teste neste computador, com um servidor de mentira.
    const teste = process.env.MEDUSA_ATUALIZACOES;
    motor.setFeedURL(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(teste ?? '') ? { provider: 'generic', url: teste } : FONTE);
    motor.on('error', () => {});
    motor.on('download-progress', (p) => { this.pct = Math.min(99, Math.floor(p.percent)); this.avisar({ estado: 'baixando', pct: this.pct }); });
  }

  agora() { return { estado: this.estado, pct: this.pct, atual: this.motor?.currentVersion?.version ?? null, ...(this.achada ?? {}) }; }

  /** Pergunta ao GitHub. Não baixa nada. */
  async procurar() {
    if (!this.instalado || !this.motor) throw erro('atualizar-solto');
    if (this.estado === 'baixando' || this.estado === 'pronta') return this.agora();
    let r;
    try { r = await this.motor.checkForUpdates(); } catch (e) { throw erro(motivo(e)); }
    this.config.mudar({ atualizacao: { ...this.config.d.atualizacao, quando: Date.now() } });
    if (!r?.isUpdateAvailable) { this.achada = null; this.estado = 'igual'; return this.agora(); }
    const n = r.updateInfo.releaseNotes;
    this.achada = { versao: r.updateInfo.version, mudou: mudancas(Array.isArray(n) ? n.map((x) => x.note).join('\n') : n, this.idioma()), tamanho: r.updateInfo.files?.[0]?.size ?? 0 };
    this.estado = 'nova';
    return this.agora();
  }

  // Uma vez por dia, em silêncio. Quem clicou em Depois só é lembrado da mesma versão uma semana mais tarde.
  async rotina() {
    const c = this.config.d.atualizacao ?? {};
    if (!this.instalado || this.estado === 'baixando' || this.estado === 'pronta' || Date.now() - (c.quando ?? 0) < DIA) return;
    const r = await this.procurar().catch(() => null);
    if (r?.estado === 'nova' && c.ruim !== r.versao && !(c.depois === r.versao && Date.now() - c.depoisEm < 7 * DIA)) this.avisar({ ...r, sozinho: true });
  }
  depois() { if (this.achada) this.config.mudar({ atualizacao: { ...this.config.d.atualizacao, depois: this.achada.versao, depoisEm: Date.now() } }); }

  /** Só roda com o clique da pessoa. */
  async baixar() {
    if (this.estado === 'pronta') return this.agora();
    if (this.estado !== 'nova') throw erro('pedido-invalido');
    await fsp.access(this.l.app, fs.constants.W_OK | fs.constants.X_OK).catch(() => { throw erro('atualizar-permissao'); });
    const f = await fsp.statfs(this.l.app).catch(() => null);
    if (f && f.bavail * f.bsize < this.achada.tamanho * 1.2) throw erro('atualizar-espaco');
    Object.assign(this, { estado: 'baixando', pct: 0 });
    this.avisar({ estado: 'baixando', pct: 0 });
    let arq = null;
    try {
      [arq] = await this.motor.downloadUpdate();
      if (!arq || !(await existe(arq))) throw erro('atualizar-github');
      await trocar({ l: this.l, novo: arq, versao: this.achada.versao, testar: this.testar });
      this.estado = 'pronta';
      this.pct = 100;
      const c = { ...this.config.d.atualizacao }; delete c.ruim;
      this.config.mudar({ atualizacao: c });
      return this.agora();
    } catch (e) {
      this.estado = 'nova';
      this.pct = 0;
      throw erro(motivo(e), e.detalhe);
    } finally { if (arq) await fsp.rm(path.dirname(arq), { recursive: true, force: true }).catch(() => {}); }
  }

  // Na abertura: avisa quem vigia que deu certo, e conta se precisou voltar.
  async aoAbrir() {
    if (process.env.MEDUSA_CONFIRMAR === path.join(this.dados, 'nova-abriu')) await fsp.writeFile(process.env.MEDUSA_CONFIRMAR, '').catch(() => {});
    const p = path.join(this.dados, 'versao-que-nao-abriu'), v = await fsp.readFile(p, 'utf8').catch(() => null);
    if (v === null) return null;
    await fsp.rm(p, { force: true });
    this.config.mudar({ atualizacao: { ...this.config.d.atualizacao, ruim: v.slice(0, 20) } });
    return v.slice(0, 20);
  }
}
