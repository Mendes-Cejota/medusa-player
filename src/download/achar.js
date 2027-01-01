// Acha cada música de uma lista de nomes no YouTube: compara título, artista e duração, e diz se tem certeza.
import fs from 'node:fs';
import path from 'node:path';
import { gravarSeguro } from '../principal/arquivos.js';
import { chave } from '../principal/nomes.js';

const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
const OPCOES = 5, BUSCAR = 8, VALE = 30 * 864e5, GUARDAR = 6000, SEG = 1000;
const ESPERAS = [30, 60, 120, 300, 600, 1200];

/* ---------- comparar ---------- */
// Outra versão da música. Só serve se o nome original também disser.
const VERSOES = {
  'ao-vivo': /\b(ao vivo|live|en vivo|en directo|in concert|unplugged|na live|session|sessions)\b/, remix: /\b(remix|rmx|bootleg|mashup|vip mix|club mix|extended|flip|edit by|dj set|set mixado|megamix|medley|\w+ mix)\b/,
  cover: /\b(cover|covers|tribute|tributo|in the style of|as made famous|originally by|reaction|react|reacao|tutorial|aula|cifra|how to play|drum|bass boosted)\b/,
  velocidade: /\b(sped|speed up|speedup|nightcore|acelerad[ao]|slowed|reverb|desacelerad[ao]|daycore|slow version)\b/, karaoke: /\b(karaoke|instrumental|playback|backing track|minus one|sem voz|acapella|a cappella)\b/,
  '8d': /\b(8d|9d|16d|24d|432 ?hz|432hz)\b/, acustico: /\b(acoustic|acustic[oa]|piano version|orchestral|stripped)\b/, demo: /\b(demo|rehearsal|ensaio|outtake)\b/, longa: /\b(\d+ hours?|\d+ horas?|loop|full album|album completo|disco completo)\b/
};
const versoes = (k) => new Set(Object.entries(VERSOES).filter(([, r]) => r.test(k)).map(([n]) => n));
const FEAT = /\s*[([]\s*(?:feat|ft|featuring|part|participacao|participação|with|con|com)\b\.?[^)\]]*[)\]]|\s+(?:feat|ft|featuring|part)\.\s+.*$/gi;
// "Remastered 2011", "Radio Edit" e parecidos continuam sendo a mesma música.
const MESMA = /\s*[-–—(\[]\s*(?:\d{4}\s+)?(?:remaster(?:ed|izad[oa])?|digital remaster|radio edit|single version|album version|bonus track|deluxe|mono|stereo|explicit|clean|original mix|from (?:the )?["“'].*|trilha sonora.*|ao som de.*)(?:\s+(?:\d{4}|version|versao|versão))*\s*[)\]]?\s*$/i;
export const tituloLimpo = (t) => { let s = String(t ?? '').replace(FEAT, '').trim(), a; do { a = s; s = s.replace(MESMA, '').trim(); } while (s !== a && s); return s || String(t ?? '').trim(); };
// O que costuma vir junto no título de um vídeo e não muda a música.
const ENFEITE = /\b(official|oficial|video|videoclipe|clipe|clip|audio|musica|music|lyrics?|letras?|legendado|traducao|visualizer|visualiser|hd|hq|4k|full|remaster(ed|izad[oa])?|version|versao|original|feat|ft|featuring|part|com|with|and|e|y|the|topic|vevo|explicit|clean|novo|new|lancamento|\d{4})\b/g;
// "&", "e" e "and" valem o mesmo.
const nome = (s) => chave(s).replace(/\b(e|and|y)\b/g, ' ').replace(/\s+/g, ' ').trim();
const junto = (k) => k.replace(/ /g, '');
const tirar = (de, k) => (k ? ` ${de} `.split(` ${k} `).join(' ').trim() : de);

/** Compara um resultado com a música da lista. */
export function avaliar(x, c) {
  const alvo = nome(tituloLimpo(x.titulo)), titulo = nome(c.titulo), canal = nome(String(c.canal ?? '').replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, ''));
  const partesDe = x.artistas.length === 1 ? x.artistas[0].split(/\s*(?:&|,|\be\b|\band\b|\bx\b)\s*/i).filter((s) => s.length > 2) : [];
  const artistas = [...new Set([...x.artistas, ...partesDe].map(nome).filter(Boolean))], topico = /\s-\sTopic$/i.test(c.canal ?? ''), semDono = topico && canal === 'release';
  // Um canal é do artista quando o nome é o dele, com ou sem "oficial".
  const dono = artistas.some((a) => junto(canal.replace(/\b(oficial|official|music|musica|banda|tv|canal)\b/g, '')) === junto(a.replace(/\b(oficial|official|music|musica|banda|tv|canal)\b/g, '')) && junto(a));
  const noTitulo = artistas.some((a) => ` ${titulo} `.includes(` ${a} `));
  const partes = alvo.split(' ').filter(Boolean), tem = new Set(titulo.split(' ')), inteiro = Boolean(alvo) && ` ${titulo} `.includes(` ${alvo} `);
  const parecido = inteiro ? 1 : partes.length ? partes.filter((p) => tem.has(p)).length / partes.length * 0.9 : 0;
  let resto = tirar(titulo, alvo);
  for (const a of artistas) resto = tirar(resto, a);
  // Os convidados do nome original não contam como sobra.
  const doNome = new Set(nome(x.titulo).split(' '));
  const pode = versoes(chave(`${x.titulo} ${x.album ?? ''}`)), dela = versoes(resto);
  if (!dono) for (const v of versoes(canal)) if (['karaoke', '8d', 'cover', 'velocidade'].includes(v)) dela.add(v);
  const naLista = versoes(chave(x.titulo)), noVideo = versoes(titulo);
  const outra = [...dela].filter((v) => !pode.has(v)), falta = [...naLista].filter((v) => !noVideo.has(v) && !dela.has(v));
  const sobra = resto.replace(ENFEITE, ' ').split(' ').filter((p) => p && !doNome.has(p)).length;
  const dif = x.duracao > 0 && c.duracao > 0 ? Math.abs(x.duracao - c.duracao) : null, folga = Math.max(5, x.duracao * 0.025);
  const oficial = dono || (semDono && dif !== null && dif <= 2), artista = dono || noTitulo || semDono;
  let nota = parecido * 40 + (dono ? 26 : semDono ? 16 : noTitulo ? 12 : 0) + (dif === null ? 6 : dif <= 2 ? 24 : dif <= folga ? 18 : dif <= 12 ? 8 : dif <= 25 ? 0 : -25) + (topico || /\baudio\b/.test(titulo) ? 3 : 0) + (c.verificado ? 2 : 0) - sobra * 1.5 - outra.length * 60 - falta.length * 35;
  if (c.aoVivo) nota -= 100;
  const serve = parecido >= 0.7 && artista && !outra.length && !falta.length && !c.aoVivo && (dif === null || dif <= (dono ? 90 : Math.max(45, x.duracao * 0.2)));
  const certeza = serve && parecido === 1 && (oficial ? (dif === null ? dono && sobra === 0 : dif <= folga) : dif !== null && dif <= 2 && sobra === 0 && (c.vistas ?? 0) >= 10000);
  return { nota, serve, certeza };
}
/** Escolhe entre os resultados: {certeza: 'certeza'|'confira'|'nao', melhor, opcoes}. */
export function escolher(x, resultados) {
  const ver = (y) => resultados.map((c, i) => ({ c, i, ...avaliar(y, c) })).sort((a, b) => b.nota - a.nota || a.i - b.i);
  let l = ver(x), virado = false;
  // Em listas escritas à mão, às vezes vem "Música - Artista".
  if (x.incerto && x.artistas.length === 1 && !l[0]?.certeza) { const y = { ...x, titulo: x.artistas[0], artistas: [x.titulo] }, v = ver(y); if (v[0]?.certeza) { l = v; virado = true; } }
  const m = l.find((o) => o.certeza) ?? l.find((o) => o.serve), opcoes = l.filter((o) => o.nota > -60).slice(0, OPCOES).map((o) => o.c);
  if (m && !opcoes.includes(m.c)) opcoes.splice(OPCOES - 1, 1, m.c);
  return { certeza: m?.certeza ? 'certeza' : m ? 'confira' : 'nao', melhor: m?.c ?? null, opcoes, virado };
}
export function resultado(j) {
  if (!/^[\w-]{11}$/.test(j.id ?? '') || !j.title) return null;
  return { videoId: j.id, titulo: String(j.title).slice(0, 200), canal: String(j.channel ?? j.uploader ?? '').slice(0, 120), duracao: Number(j.duration) || 0, vistas: Number(j.view_count) || 0, verificado: j.channel_is_verified === true, aoVivo: /^(is_live|is_upcoming|post_live)$/.test(j.live_status ?? '') };
}
export const pergunta = (x) => `${x.artistas.slice(0, 2).join(' ')} ${tituloLimpo(x.titulo)}`.replace(/[\u0000-\u001f"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
const chaveDe = (x) => `${chave(x.artistas.join(' '))}|${chave(x.titulo)}|${Math.round(x.duracao)}`;

/* ---------- procurar aos poucos ---------- */
export class Achador {
  /** @param {{youtube: object, pasta: string, intervalo?: number, juntas?: number, unidade?: number}} op */
  constructor(op) {
    Object.assign(this, { intervalo: 2500, juntas: 1, unidade: SEG, agora: () => Date.now() }, op);
    this.arquivo = path.join(this.pasta, 'busca-youtube.json');
    let d = null;
    try { d = JSON.parse(fs.readFileSync(this.arquivo, 'utf8')); } catch { /* nada guardado ainda */ }
    this.guardado = new Map(d?.versao === 1 && Array.isArray(d.itens) ? d.itens.filter((e) => Array.isArray(e) && e[1] && Array.isArray(e[1].r)) : []);
    this._vez = Promise.resolve();
  }
  _guardar(ja = false) {
    clearTimeout(this._t);
    if (!ja) { this._t = setTimeout(() => this._guardar(true), 1500 * this.unidade / SEG); this._t.unref?.(); return this._vez; }
    const itens = [...this.guardado].filter(([, v]) => this.agora() - v.em < VALE).slice(-GUARDAR);
    this._vez = this._vez.then(() => gravarSeguro(this.arquivo, JSON.stringify({ versao: 1, itens }))).catch((e) => console.error('busca', e.message));
    return this._vez;
  }
  _tem(x) { const v = this.guardado.get(chaveDe(x)); return v && this.agora() - v.em < VALE ? v : null; }
  async _buscar(x, sinal) {
    const r = [];
    await this.youtube._ytdlp(['--flat-playlist', '--yes-playlist', '--no-warnings', '-j', '--', `ytsearch${BUSCAR}:${pergunta(x)}`], { tempo: 60000, sinal, aoLinha: (l) => { if (l[0] !== '{') return; try { const c = resultado(JSON.parse(l)); if (c) r.push(c); } catch { /* linha pela metade */ } } });
    this.guardado.set(chaveDe(x), { em: this.agora(), r });
    this._guardar();
    return r;
  }
  /** A pessoa escolheu: da próxima vez já vem assim. */
  lembrar(x, c) { const k = chaveDe(x), v = this.guardado.get(k) ?? { r: [] }; this.guardado.set(k, { ...v, em: this.agora(), sua: c }); this._guardar(); }

  /**
   * Procura todas, na ordem. aoAchar(x, resposta) para cada uma; aoMudar() quando pausa ou espera muda.
   * Devolve {pausar, continuar, estado, fim}. Se o site pedir para esperar, espera e continua sozinho.
   */
  procurar(itens, { sinal, aoAchar, aoMudar = () => {} }) {
    const fila = [...itens], est = { feitas: 0, total: itens.length, pausada: false, espera: null };
    let ativos = 0, ultimo = 0, intervalo = this.intervalo, relogio = null, volta = null, vezes = 0, acabar;
    const fim = new Promise((r) => { acabar = r; });
    const pronta = (x, v) => { est.feitas++; aoAchar(x, v.sua ? { certeza: 'sua', melhor: v.sua, opcoes: v.r.some((c) => c.videoId === v.sua.videoId) ? escolher(x, v.r).opcoes : [v.sua, ...escolher(x, v.r).opcoes].slice(0, OPCOES) } : escolher(x, v.r)); };
    // Dois relógios: um para o intervalo entre buscas, outro para a espera que o site pediu.
    const andar = () => {
      clearTimeout(relogio);
      if (sinal?.aborted) return acabar();
      // O que já foi procurado antes aparece na hora, sem perguntar de novo.
      for (let i = 0; i < fila.length;) { const v = this._tem(fila[i]); if (v) pronta(fila.splice(i, 1)[0], v); else i++; }
      if (!fila.length && !ativos) return acabar();
      while (!est.pausada && !est.espera && fila.length && ativos < this.juntas) {
        const falta = ultimo + intervalo - Date.now();
        if (falta > 0) { relogio = setTimeout(andar, falta); return; }
        ultimo = Date.now();
        intervalo = this.intervalo * (1 + Math.random());
        const x = fila.shift();
        ativos++;
        this._buscar(x, sinal).then((r) => { vezes = 0; pronta(x, { r }); }, (e) => {
          if (sinal?.aborted || e.codigo === 'cancelado') return;
          const pediu = ['site-espere', 'youtube-bloqueou'].includes(e.codigo);
          x.tentou = (x.tentou ?? 0) + (pediu ? 0 : 1);
          if (!pediu && e.codigo !== 'sem-internet' && x.tentou > 1) { console.error('busca', e.codigo, e.detalhe ?? ''); return pronta(x, { r: [] }); }
          fila.unshift(x);
          if (!est.espera) { const s = ESPERAS[Math.min(vezes++, ESPERAS.length - 1)]; est.espera = pediu ? 'site' : e.codigo === 'sem-internet' ? 'internet' : 'site'; // No bloqueio, quem marca a hora é o controle do app inteiro.
            volta = setTimeout(() => { est.espera = null; aoMudar(); andar(); }, Math.max(s * this.unidade, pediu ? (this.youtube.controle?.falta() ?? 0) + 50 : 0)); aoMudar(); }
        }).finally(() => { ativos--; if (!est.espera || sinal?.aborted) andar(); });
      }
    };
    sinal?.addEventListener('abort', () => { clearTimeout(relogio); clearTimeout(volta); acabar(); }, { once: true });
    queueMicrotask(andar);
    return { estado: () => ({ ...est }), fim, pausar: () => { est.pausada = true; aoMudar(); }, continuar: () => { est.pausada = false; if (est.espera) { est.espera = null; clearTimeout(volta); } aoMudar(); andar(); } };
  }
  /** O link que a pessoa colou no lugar do que o app achou. */
  async doLink(texto, sinal) {
    const i = await this.youtube.info(texto, { sinal });
    if (!i?.videoId) throw erro('link-invalido');
    return { videoId: i.videoId, url: i.url, titulo: i.titulo, canal: i.artista, duracao: i.duracao || 0, vistas: 0, verificado: false, aoVivo: false, capa: i.capas?.at(-1) ?? '' };
  }
  parar() { clearTimeout(this._t); return this.guardado.size ? this._guardar(true) : this._vez; }
}
