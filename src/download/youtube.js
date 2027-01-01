// Módulo de download, isolado do resto: YouTube e SoundCloud, sempre pelo yt-dlp.
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { rodar, ambienteLimpo } from '../principal/processos.js';
import { chave } from '../principal/nomes.js';
import { lerLink, seguirCurto } from './link.js';
import { tirarProducao } from '../interface/js/artistas.js';
import { escolherLegendas } from '../letras/video-letra.js';
import { legendaVale, venceEm } from './respostas.js';

const REPO = 'https://github.com/yt-dlp/yt-dlp/releases';
const num = (v) => v.split('.').map((n) => n.padStart(6, '0')).join('.');
const erro = (codigo, detalhe) => Object.assign(new Error(codigo), { codigo, detalhe });

export function classificar(texto) {
  const t = String(texto ?? '');
  if (/No space left on device|Errno 28/i.test(t)) return 'disco-cheio';
  // Vem antes de tudo: os avisos que acompanham este erro também falam de conexão e de formato.
  if (/not a bot/i.test(t)) return 'youtube-bloqueou';
  // O YouTube diz "try again later" quando limita: não é um vídeo removido.
  if (!/\[soundcloud/i.test(t) && /HTTP Error 429|Too Many Requests|rate-limited by YouTube|content isn.t available, try again later/i.test(t)) return 'site-espere';
  if (/\[youtube:tab\]/i.test(t) && /playlist does not exist|playlist is private|HTTP Error 40[034]|unviewable|not available|No longer available/i.test(t)) return 'lista-fora';
  if (/\[soundcloud:set\]/i.test(t) && /HTTP Error 40[134]/.test(t)) return 'lista-fora';
  if (/\[soundcloud/i.test(t)) {
    if (/HTTP Error 404/.test(t)) return 'sc-removida';
    if (/HTTP Error 40[13]/.test(t)) return 'sc-privada';
    if (/geo.?restrict|not available (?:from|in) your|your (?:country|region|location)/i.test(t)) return 'sc-regiao';
    if (/DRM protected|Go\+|subscri|premium/i.test(t)) return 'sc-assinantes';
    if (/HTTP Error 429|rate limit/i.test(t)) return 'sc-espere';
    if (/No video formats|format is not available/i.test(t)) return 'sc-sem-audio';
  }
  if (/name resolution|getaddrinfo|Network is unreachable|No route to host|Name or service not known|Connection refused|timed out|ConnectionReset|Connection reset|Unable to connect|TransportError/i.test(t)) return 'sem-internet';
  if (/confirm your age|age.restricted/i.test(t)) return 'video-idade';
  if (/Private video|Video unavailable|has been removed|not available|is unavailable|account.*terminated|members.only|been terminated|Premieres in|live event will begin/i.test(t) && !/format is not available/i.test(t)) return 'video-indisponivel';
  // O site recusou ou respondeu de um jeito que o módulo não entendeu. Quem diz se o módulo está velho é novaVez, que confere.
  if (/HTTP Error 403|Unable to extract|format is not available|challenge solving failed|nsig|Only images are available|HTTP Error 400|HTTP Error 410|out of date/i.test(t)) return 'youtube-recusou';
  return 'falha-download';
}

export const generoDoSite = (j) => String((Array.isArray(j.genres) ? j.genres[0] : null) || j.genre || '').trim().slice(0, 80);
// "Artista - Música (Official Video)" vira artista e título; a pessoa ainda pode corrigir.
export function arrumarInfo(j) {
  const limpar = (s) => String(s ?? '').replace(/\s*[([](?:official|oficial|clipe|video|vídeo|lyric|letra|audio|áudio|visualizer|hd|4k)[^)\]]*[)\]]/gi, '').replace(/\s+/g, ' ').trim();
  const canal = String(j.channel ?? j.uploader ?? '').replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim();
  let titulo = j.track || '';
  let artista = j.artists?.join(', ') || j.artist || j.creator || '';
  const doSite = j.artists?.length ? [...j.artists] : artista ? [artista] : null;
  let lados = null;
  if (!titulo) {
    const t = limpar(j.title), separado = tirarProducao(t).texto, corte = /^(.{1,80}?)\s+[-–—]\s+(.+)$/.exec(separado) ? /^(.{1,80}?)\s+[-–—]\s+(.+)$/.exec(t) : null, fim = /^(.+)\s+[-–—]\s+([^-–—]+)$/.exec(t);
    // "Música - Artista", ao contrário: quem publicou diz qual dos lados é o artista.
    const virado = fim && chave(canal) && chave(fim[2]) === chave(canal) && chave(fim[1]) !== chave(canal);
    if (corte) lados = [corte[1].trim(), corte[2].trim()];
    const m = virado ? [t, fim[2], fim[1]] : /^(.{1,80}?)\s+[-–—]\s+(.+)$/.exec(t);
    if (m && !artista) { artista = m[1].trim(); titulo = m[2].trim(); } else titulo = m && artista ? m[2].trim() : t;
  }
  const minis = (j.thumbnails ?? []).filter((t) => /^https:\/\//.test(t.url ?? ''));
  const quadrada = minis.filter((t) => t.width && t.width === t.height).sort((a, b) => b.width - a.width)[0];
  const maior = [...minis].sort((a, b) => (b.width ?? 0) - (a.width ?? 0) || (b.preference ?? -99) - (a.preference ?? -99))[0];
  return {
    videoId: j.id, titulo: titulo || j.id, artista: artista || canal,
    // De onde saiu o nome do artista: quem decide quem canta é quem-canta.js, com o que há na biblioteca.
    pistas: { doSite, lados, canal, oficial: /\s-\sTopic$|VEVO$/i.test(String(j.channel ?? j.uploader ?? '')), tudo: limpar(j.title), texto: String(j.description ?? '').slice(0, 1500) },
    album: j.album || '', ...(/^(various artists|v[áa]rios artistas|varios artistas)$/i.test(j.album_artist ?? j.album_artists?.[0] ?? '') ? { coletanea: true } : {}), ...(j.channel_id ? { canal: { id: j.channel_id, nome: String(j.channel ?? j.uploader ?? '') } } : {}), ano: String(j.release_year || ''), genero: generoDoSite(j), duracao: j.duration || 0,
    capas: [...new Set([quadrada?.url, maior?.url, j.thumbnail, `https://i.ytimg.com/vi/${j.id}/hqdefault.jpg`].filter(Boolean))], aoVivo: Boolean(j.is_live)
  };
}

// SoundCloud: o nome da faixa e quem publicou. "Artista - Música" vira só uma sugestão, que a pessoa confirma.
export function arrumarFaixa(j, link) {
  const titulo = String(j.title || j.track || '').replace(/\s+/g, ' ').trim(), dono = String(j.uploader ?? '').trim();
  const s = arrumarInfo({ id: '', title: titulo });
  const minis = (j.thumbnails ?? []).filter((t) => /^https:\/\//.test(t.url ?? ''));
  return {
    site: 'soundcloud', videoId: link.id, url: link.url, titulo: titulo || link.id, artista: j.artists?.join(', ') || j.artist || dono, album: j.album || '', ano: String(j.release_year || ''), genero: generoDoSite(j), duracao: j.duration || 0,
    pistas: { doSite: j.artists?.length ? [...j.artists] : j.artist ? [j.artist] : null, lados: s.artista && s.titulo ? [s.artista, s.titulo] : null, canal: dono, oficial: false, nuvem: true, tudo: titulo, texto: String(j.description ?? '').slice(0, 1500) },
    sugestao: s.artista && s.titulo ? { artista: s.artista, titulo: s.titulo } : null,
    capas: [...new Set([minis.find((t) => t.id === 'original')?.url, minis.find((t) => t.id === 't500x500')?.url, j.thumbnail].filter(Boolean))], aoVivo: false, soPrevia: faixaSoTemPrevia(j)
  };
}
export const faixaSoTemPrevia = (j) => { const f = (j.formats ?? []).filter((x) => x.acodec !== 'none'); return f.length > 0 && f.every((x) => /preview/i.test(x.format_id ?? '')); };
// O arquivo é bem menor que a faixa: é só um pedaço.
export const pareceCortada = (arquivo, faixa) => faixa > 0 && arquivo < faixa - Math.max(3, faixa * 0.03);

// Resposta sem prazo anotado é de quem chamou, que acabou de pedir.
const aindaVale = async (arquivo) => { try { const v = JSON.parse(await fsp.readFile(arquivo, 'utf8')).medusa?.vence; return !v || Date.now() < v; } catch { return false; } };

export class YouTube {
  /** @param {{embutido:string, pastaModulo:string, temporaria:string, audio:object, node:string, controle?: object, respostas?: object}} op */
  constructor(op) { Object.assign(this, op); }

  get atualizado() { return path.join(this.pastaModulo, 'yt-dlp'); }
  get anterior() { return `${this.atualizado}.anterior`; }

  async _versao(p) {
    try { return (await rodar(p, ['--ignore-config', '--version'], { tempo: 30000 })).saida.trim(); } catch { return null; }
  }

  // Usa o módulo atualizado se ele abrir e for mais novo que o embutido.
  async modulo() {
    if (this._modulo) return this._modulo;
    let [a, b] = await Promise.all([this._versao(this.atualizado), this._versao(this.embutido)]);
    // O atualizado parou de abrir: volta o que funcionava antes dele.
    if (!a && (a = await this._versao(this.anterior))) await fsp.rename(this.anterior, this.atualizado);
    this._modulo = a && num(a) >= num(b ?? '0') ? { caminho: this.atualizado, versao: a, origem: 'atualizado' } : { caminho: this.embutido, versao: b, origem: 'embutido' };
    return this._modulo;
  }

  // O YouTube passa pelo controle: um pedido por vez, e nenhum durante um bloqueio. O SoundCloud não espera por ele.
  async _ytdlp(args, op = {}) {
    const nuvem = op.site ? op.site === 'soundcloud' : /soundcloud\.com/i.test(args.at(-1));
    return nuvem || !this.controle ? this._rodar(args, op) : this.controle.usar(() => this._rodar(args, op), op);
  }
  async _rodar(args, op = {}) {
    const { caminho, versao } = await this.modulo();
    const base = ['--ignore-config', '--no-playlist', '--no-colors', '--socket-timeout', '20', '--retries', '3', '--cache-dir', path.join(this.pastaModulo, 'cache'), '--no-js-runtimes', '--js-runtimes', `node:${this.node}`];
    try {
      return await rodar(caminho, [...base, ...args], { ...op, env: ambienteLimpo({ ELECTRON_RUN_AS_NODE: '1' }) });
    } catch (e) {
      if (e.codigo === 'cancelado') throw e;
      if (e.estourou) throw erro('sem-internet', 'tempo esgotado');
      const linha = (e.saidaErro ?? e.message).split('\n').filter((l) => /ERROR/.test(l)).pop() ?? e.message;
      const codigo = classificar(e.saidaErro ?? e.message);
      this.registro?.anotar({ etapa: op.etapa ?? 'outra', codigo, texto: e.saidaErro ?? e.message, link: args.at(-1), modulo: versao, vez: op.vez });
      throw erro(codigo, linha.slice(0, 400));
    }
  }

  // O YouTube às vezes recusa um pedido e aceita o seguinte. Tenta mais uma vez, uma só. Se ele pediu para esperar ou bloqueou, não insiste.
  async _novaVez(f, sinal) {
    try { return await f(1); } catch (e) {
      if (e.codigo !== 'youtube-recusou') throw e;
      await new Promise((r) => { const t = setTimeout(r, this.espera ?? 2500); sinal?.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); });
      if (sinal?.aborted) throw erro('cancelado');
      try { return await f(2); } catch (e2) {
        if (e2.codigo === 'youtube-recusou' && (await this._haModuloNovo())) throw erro('modulo-desatualizado', e2.detalhe);
        throw e2;
      }
    }
  }
  // Pergunta no máximo uma vez por hora. Sem resposta, não afirma nada.
  async _haModuloNovo() {
    if (Date.now() - (this._viu?.quando ?? 0) > 36e5) {
      const versao = await (this.buscar ?? fetch)(`${REPO}/latest`, { redirect: 'follow', signal: AbortSignal.timeout(8000) }).then((r) => /\/tag\/([\d.]+)$/.exec(r.url)?.[1] ?? null, () => null);
      this._viu = { quando: Date.now(), versao };
    }
    const { versao } = await this.modulo();
    return Boolean(this._viu.versao && versao && num(this._viu.versao) > num(versao));
  }

  // Pergunta ao YouTube sobre um vídeo e guarda a resposta, que serve também para a letra e para a foto.
  async _consultar(l, { sinal, prioridade, etapa }) {
    const { saida } = await this._novaVez((vez) => this._ytdlp(['-J', '--', l.url], { tempo: 90000, sinal, etapa, vez, prioridade }), sinal), j = JSON.parse(saida);
    await this.respostas?.guardar(j);
    return { j, saida };
  }

  /** Com guardar, a resposta do site fica em um arquivo, e baixar não precisa perguntar de novo. Se o mesmo vídeo já foi consultado e a resposta ainda vale, nem pergunta. */
  async info(texto, { sinal, guardar, prioridade } = {}) {
    // Em playlists, o SoundCloud às vezes só dá o número da faixa. O endereço de verdade vem na resposta.
    const numero = /^sc-numero:(\d{1,20})$/.exec(texto)?.[1];
    let l = numero ? { site: 'soundcloud', url: `https://api-v2.soundcloud.com/tracks/${numero}` } : lerLink(texto);
    if (l.curto) l = await seguirCurto(l.curto, this.buscar);
    if (l.erro) throw erro(l.erro);
    const pronta = l.site === 'youtube' ? await this.respostas?.viva(l.id) : null;
    const { j, saida } = pronta ? { j: pronta, saida: JSON.stringify(pronta) } : await this._consultar(l, { sinal, prioridade, etapa: 'buscar' });
    if (guardar) await fsp.writeFile(guardar, l.site !== 'youtube' || pronta ? saida : JSON.stringify({ ...j, medusa: { em: Date.now(), vence: venceEm(j) } }));
    if (l.site === 'soundcloud') {
      if (numero) { l = lerLink(j.webpage_url); if (l.erro || l.site !== 'soundcloud') throw erro('sc-removida'); }
      if (j._type === 'playlist' || j.entries) throw erro('link-varias');
      if (!/^soundcloud$/i.test(j.extractor_key ?? j.extractor ?? '')) throw erro('link-invalido');
      const f = arrumarFaixa(j, l);
      if (f.soPrevia) throw erro('sc-previa');
      return f;
    }
    const i = { site: 'youtube', ...arrumarInfo(j) };
    if (i.aoVivo) throw erro('video-ao-vivo');
    return i;
  }

  // O que o vídeo traz de letra: legendas feitas por pessoas e a descrição. Só texto, nada de áudio nem de vídeo.
  // A descrição e a lista de legendas vêm da resposta já guardada. Só o texto de uma legenda que existe ainda precisa ser pedido.
  async textos(videoId, { sinal, para = 'pt', prioridade = 'fundo' } = {}) {
    const l = lerLink(`https://www.youtube.com/watch?v=${videoId}`);
    if (l.erro) throw erro(l.erro);
    const j = (await this.respostas?.ler(videoId)) ?? (await this._consultar(l, { sinal, prioridade, etapa: 'letra' })).j, q = escolherLegendas(j, para);
    const r = { descricao: String(j.description ?? '').slice(0, 60000), duracao: j.duration || 0, legenda: null };
    if (!q) return r;
    const pasta = await this.pastaNova();
    try {
      const quais = [q.original, q.traducao].filter(Boolean);
      let de = ['--', l.url];
      if (quais.every((k) => legendaVale(j, k))) { const f = path.join(pasta, 'site.json'); await fsp.writeFile(f, JSON.stringify(j)); de = ['--ignore-no-formats-error', '--load-info-json', f]; }
      // Sem --write-auto-subs: as legendas automáticas nunca entram.
      await this._ytdlp(['--skip-download', '--write-subs', '--no-write-auto-subs', '--sub-langs', quais.map((x) => x.replace(/[^\w-]/g, '')).join(','), '--sub-format', 'json3/vtt', '-o', path.join(pasta, 'l.%(ext)s'), ...de], { tempo: 90000, sinal, prioridade, site: 'youtube', etapa: 'letra' });
      const nomes = await fsp.readdir(pasta), ler = async (k) => { const n = k && nomes.find((x) => x.startsWith(`l.${k}.`)); return n ? fsp.readFile(path.join(pasta, n), 'utf8') : null; };
      const original = await ler(q.original);
      if (original) r.legenda = { original, traducao: await ler(q.traducao), codigo: q.original, para };
    } finally { await fsp.rm(pasta, { recursive: true, force: true }); }
    return r;
  }

  /** De quem é o canal do vídeo. Quase sempre já veio na resposta guardada. */
  async canalDe(videoId, { sinal } = {}) {
    const l = lerLink(`https://www.youtube.com/watch?v=${videoId}`);
    if (l.erro) throw erro(l.erro);
    const j = (await this.respostas?.ler(videoId)) ?? (await this._consultar(l, { sinal, prioridade: 'fundo', etapa: 'foto' })).j;
    return { id: j.channel_id, nome: j.channel ?? j.uploader };
  }

  // Baixa com a resposta guardada. Se ela não servir mais, vai pelo link.
  async _doVideo(l, pasta, args, op) {
    const j = await this.respostas?.viva(l.id);
    if (j) {
      const f = path.join(pasta, `site-${l.id}.json`);
      await fsp.writeFile(f, JSON.stringify(j));
      try { return await this._ytdlp([...args, '--load-info-json', f], { ...op, site: 'youtube' }); } catch (e) { if (e.codigo !== 'youtube-recusou') throw e; } finally { await fsp.rm(f, { force: true }); }
    }
    return this._ytdlp([...args, '--', l.url], op);
  }

  // Só a imagem do vídeo, em resolução baixa, para a pessoa escolher um trecho.
  async clipe(videoId, { pasta, sinal, aoProgresso }) {
    const l = lerLink(`https://www.youtube.com/watch?v=${videoId}`);
    if (l.erro) throw erro(l.erro);
    await this._doVideo(l, pasta, ['-f', 'bv*[height<=480][vcodec^=avc1]/bv*[height<=480][vcodec^=vp]/bv*[height<=480]/b[height<=480]/bv*[height<=720]/b', '-S', 'res:480,+size', '--max-filesize', '400M', '--newline', '--progress',
      '--progress-template', 'download:MEDUSA %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s', '--no-part', '--no-mtime', '-o', path.join(pasta, 'clipe.%(ext)s')], {
      sinal, aoLinha: (x) => { const m = /^MEDUSA (\S+) (\S+) (\S+)/.exec(x), total = m && (Number(m[2]) || Number(m[3])); if (total) aoProgresso?.(Math.min(1, Number(m[1]) / total)); }
    });
    const nome = (await fsp.readdir(pasta)).find((n) => n.startsWith('clipe.'));
    if (!nome) throw erro('clipe-grande');
    return path.join(pasta, nome);
  }

  // Um áudio pequeno, só para a pessoa ouvir um trecho antes de escolher.
  async trecho(videoId, { pasta, sinal }) {
    const l = lerLink(`https://www.youtube.com/watch?v=${videoId}`);
    if (l.erro) throw erro(l.erro);
    // Quem ouve o trecho costuma baixar depois: a resposta já fica guardada.
    if (this.respostas && !(await this.respostas.viva(videoId))) await this._consultar(l, { sinal, etapa: 'trecho' });
    await this._doVideo(l, pasta, ['-f', 'worstaudio[acodec!=none]/worst', '--max-filesize', '25M', '--no-part', '--no-mtime', '-o', path.join(pasta, `${videoId}.%(ext)s`)], { tempo: 90000, sinal });
    const nome = (await fsp.readdir(pasta)).find((n) => n.startsWith(`${videoId}.`));
    if (!nome) throw erro('falha-download', 'trecho');
    return path.join(pasta, nome);
  }
  // O mesmo, no SoundCloud. Só a prévia não serve: a pessoa precisa saber que ela não baixa.
  async trechoDaNuvem(url, nome, { pasta, sinal }) {
    const l = lerLink(url);
    if (l.erro || l.site !== 'soundcloud') throw erro('link-invalido');
    try { await this._ytdlp(['-f', 'worstaudio[format_id!*=preview]/worst[format_id!*=preview]', '--no-part', '--no-mtime', '-o', path.join(pasta, `${nome}.%(ext)s`), '--', l.url], { tempo: 90000, sinal, site: 'soundcloud', etapa: 'trecho' }); } catch (e) { throw e.codigo === 'sc-sem-audio' ? erro('sc-previa') : e; }
    const arq = (await fsp.readdir(pasta)).find((n) => n.startsWith(`${nome}.`));
    if (!arq) throw erro('falha-download', 'trecho');
    return path.join(pasta, arq);
  }

  // Baixa a capa e devolve um JPG quadrado.
  async capa(info, pasta) {
    for (const url of info.capas) {
      try {
        const u = new URL(url);
        if (u.protocol !== 'https:' || !/(^|\.)(ytimg\.com|googleusercontent\.com|ggpht\.com|sndcdn\.com)$/.test(u.hostname)) continue;
        const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
        if (!r.ok) continue;
        const bruto = path.join(pasta, 'capa.bruta');
        await fsp.writeFile(bruto, Buffer.from(await r.arrayBuffer()));
        return await this.audio.capaQuadrada(bruto, path.join(pasta, 'capa.jpg'));
      } catch { /* tenta a próxima */ }
    }
    return null;
  }

  async pastaNova() {
    await fsp.mkdir(this.temporaria, { recursive: true });
    return fsp.mkdtemp(path.join(this.temporaria, 'baixar-'));
  }

  // Devolve o caminho de um arquivo pronto. Quem guarda na biblioteca é a Biblioteca.
  async baixar({ info, meta, formato, capa, pasta, aoProgresso, sinal, respostaDoSite, prioridade }) {
    // O áudio vem do mesmo link que a pessoa colou. Prévia do SoundCloud nunca entra na escolha.
    const l = lerLink(info.site === 'soundcloud' ? info.url : `https://www.youtube.com/watch?v=${info.videoId}`), sc = l.site === 'soundcloud';
    if (l.erro) throw erro(l.erro);
    const SEM = '[format_id!*=preview]';
    const quais = sc ? `bestaudio${SEM}/best${SEM}` : formato === 'm4a' ? 'bestaudio[ext=m4a]/bestaudio/best' : 'bestaudio/best';
    // A pessoa pode ter demorado horas para responder às perguntas.
    if (!sc && respostaDoSite && !(await aindaVale(respostaDoSite))) respostaDoSite = null;
    // Na segunda vez pergunta de novo ao site: os endereços da primeira resposta podem ter vencido.
    await this._novaVez((vez) => this._ytdlp([
      '-f', quais, '--newline', '--progress',
      '--progress-template', 'download:MEDUSA %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s',
      '--no-part', '--no-mtime', '-o', path.join(pasta, 'audio.%(ext)s'), ...(respostaDoSite && vez === 1 ? ['--load-info-json', respostaDoSite] : ['--', l.url])
    ], {
      sinal, etapa: 'baixar', vez, prioridade, site: l.site,
      aoLinha: (x) => {
        const m = /^MEDUSA (\S+) (\S+) (\S+)/.exec(x);
        const total = m && (Number(m[2]) || Number(m[3]));
        if (total) aoProgresso?.({ fase: 'baixando', parte: Math.min(1, Number(m[1]) / total) });
      }
    }), sinal);
    const nome = (await fsp.readdir(pasta)).find((n) => n.startsWith('audio.'));
    if (!nome) throw erro('falha-download', 'nenhum arquivo');
    const inteira = async (arq) => { const s = await this.audio.sondar(arq); return Number(s.format.duration) || 0; };
    if (sc && pareceCortada(await inteira(path.join(pasta, nome)), info.duracao)) throw erro('sc-previa');
    const saida = path.join(pasta, `pronto.${formato}`);
    const { duracao } = await this.audio.converter({
      entrada: path.join(pasta, nome), capa, meta: { ...meta, comentario: sc ? `https://soundcloud.com/${info.videoId.slice(3)}` : `https://youtu.be/${info.videoId}` }, formato, saida, sinal,
      aoProgresso: (parte) => aoProgresso?.({ fase: 'convertendo', parte })
    });
    return { arquivo: saida, duracao };
  }

  // A versão oficial mais nova. Só pergunta, não baixa.
  async _oficial() {
    let r;
    try { r = await (this.buscar ?? fetch)(`${REPO}/latest`, { redirect: 'follow', signal: AbortSignal.timeout(20000) }); } catch { throw erro('sem-internet'); }
    const versao = /\/tag\/([\d.]+)$/.exec(r.url)?.[1];
    if (!versao) throw erro('atualizar-falhou', 'versão não encontrada');
    return versao;
  }
  // Baixa a versão oficial, confere a soma SHA-256 e só então troca. A que estava em uso fica guardada, para voltar se a nova não abrir.
  async atualizar(aoProgresso, versao = null) {
    versao ??= await this._oficial();
    const atual = await this.modulo(), pegar = this.buscar ?? fetch;
    if (atual.versao === versao) return { ...atual, jaEra: true };
    const nome = process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
    const base = `${REPO}/download/${versao}`;
    let soma, resposta;
    try {
      soma = await (await pegar(`${base}/SHA2-256SUMS`, { signal: AbortSignal.timeout(20000) })).text();
      resposta = await pegar(`${base}/${nome}`, { signal: AbortSignal.timeout(300000) });
    } catch { throw erro('sem-internet'); }
    const certa = soma.split('\n').map((l) => l.trim().split(/\s+\*?/)).find((l) => l[1] === nome)?.[0];
    if (!resposta.ok || !/^[\da-f]{64}$/.test(certa ?? '')) throw erro('atualizar-falhou', 'soma não encontrada');
    await fsp.mkdir(this.pastaModulo, { recursive: true });
    const tmp = `${this.atualizado}.novo`;
    const h = crypto.createHash('sha256');
    const f = await fsp.open(tmp, 'w', 0o755);
    const total = Number(resposta.headers.get('content-length')) || 0;
    let n = 0;
    try {
      for await (const p of resposta.body) { h.update(p); await f.writeFile(p); n += p.length; if (total) aoProgresso?.(n / total); }
      await f.sync();
    } catch { throw erro('sem-internet'); } finally { await f.close(); }
    if (h.digest('hex') !== certa) { await fsp.rm(tmp, { force: true }); throw erro('soma-errada'); }
    await fsp.chmod(tmp, 0o755);
    if (!(await this._versao(tmp))) { await fsp.rm(tmp, { force: true }); throw erro('atualizar-falhou', 'o módulo novo não abriu'); }
    await fsp.rm(this.anterior, { force: true });
    await fsp.link(this.atualizado, this.anterior).catch(() => {});
    await fsp.rename(tmp, this.atualizado);
    this._modulo = null;
    const m = await this.modulo();
    if (m.versao !== versao) throw erro('atualizar-falhou', 'o módulo novo não abriu');
    return m;
  }

  /**
   * Confere no máximo uma vez por dia se há versão oficial nova e troca sozinho, sem incomodar. Uma versão que não abriu não é baixada de novo.
   * @param {{config: {d: object, mudar: Function}, ocupado: () => boolean}} op
   */
  async rotina({ config, ocupado = () => false }) {
    const c = config.d.modulo ?? {}, anotar = (x) => config.mudar({ modulo: { ...config.d.modulo, ...x } });
    if (config.d.moduloSozinho === false) return 'desligado';
    if (this._trocando || ocupado()) return 'ocupado';
    // Uma data no futuro é relógio mexido: não conta.
    if (c.quando <= Date.now() && Date.now() - c.quando < 864e5) return 'conferido';
    this._trocando = true;
    let versao;
    try {
      versao = await this._oficial();
      anotar({ quando: Date.now() });
      const atual = await this.modulo();
      if (versao === c.ruim || (atual.versao && num(versao) <= num(atual.versao))) return 'igual';
      await this.atualizar(undefined, versao);
      return 'atualizado';
    } catch (e) {
      if (/não abriu/.test(e.detalhe ?? '')) anotar({ ruim: versao });
      if (e.codigo !== 'sem-internet') console.error('modulo', e.codigo ?? e, e.detalhe ?? '');
      return 'falhou';
    } finally { this._trocando = false; }
  }
}
