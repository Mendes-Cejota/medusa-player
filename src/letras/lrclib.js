// Busca de letras no LRCLIB. Só o nome, o artista, o álbum e a duração saem do computador.
import { lerLetra, idiomaDe } from '../interface/js/letra-base.js';
import { candidatos, escolher, semAcento, chaveNome } from './nomes-letra.js';

const BASE = 'https://lrclib.net/api';
const erro = (codigo, detalhe) => Object.assign(new Error(codigo), { codigo, detalhe });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

export function arrumar(r) {
  if (!r || typeof r !== 'object') return null;
  const x = r.syncedLyrics ? lerLetra(r.syncedLyrics) : null, comTempo = Boolean(x?.tempos);
  const { linhas, tempos } = comTempo ? x : lerLetra(r.plainLyrics || r.syncedLyrics || '');
  const instrumental = r.instrumental === true && !linhas.length;
  if (!linhas.length && !instrumental) return null;
  return { titulo: String(r.trackName ?? r.name ?? '').slice(0, 300), artista: String(r.artistName ?? '').slice(0, 300), album: String(r.albumName ?? '').slice(0, 300), duracao: Number(r.duration) || 0, linhas, tempos, instrumental, idioma: idiomaDe(linhas), origem: 'lrclib', fonte: Number(r.id) || null };
}

export class Lrclib {
  constructor({ versao, buscar = fetch, espera = 300 }) { this.agente = `MedusaPlayer/${versao} (https://github.com/Mendes-Cejota/medusa-player)`; this.buscar = buscar; this.espera = espera; this.livre = 0; this._vez = Promise.resolve(); this.memoria = new Map(); }

  // Um pedido por vez, com pausa entre eles. Se o serviço pedir para esperar, respeita.
  _pedir(rota, campos) {
    const p = this._vez.then(async () => {
      const falta = this.livre - Date.now();
      if (falta > 5000) throw erro('letra-espere');
      if (falta > 0) await dormir(falta);
      const u = new URL(`${BASE}/${rota}`);
      for (const [k, v] of Object.entries(campos)) if (v) u.searchParams.set(k, v);
      let r;
      try { r = await this.buscar(u, { headers: { 'User-Agent': this.agente, Accept: 'application/json' }, signal: AbortSignal.timeout(15000), redirect: 'error' }); } catch { throw erro('letra-sem-internet'); } finally { this.livre = Date.now() + this.espera; }
      if (r.status === 404 || r.status === 400) return null;
      if (r.status === 429 || r.status === 503) { this.livre = Date.now() + 1000 * Math.min(600, Math.max(5, Number(r.headers.get('retry-after')) || 30)); throw erro('letra-espere'); }
      if (!r.ok) throw erro('letra-servico');
      try { return await r.json(); } catch { throw erro('letra-servico'); }
    });
    this._vez = p.catch(() => {});
    return p;
  }

  // A mesma pergunta não sai duas vezes na mesma sessão.
  async _perguntar(rota, campos) {
    const k = JSON.stringify([rota, campos]);
    if (!this.memoria.has(k)) {
      const r = await this._pedir(rota, campos);
      if (this.memoria.size > 300) this.memoria.clear();
      this.memoria.set(k, r);
    }
    return this.memoria.get(k);
  }

  // {achada} só com confiança. Em dúvida, {opcoes} para a pessoa escolher.
  async procurar({ titulo, artista, album, duracao }, { sempreEscolher = false, sinal } = {}) {
    if (!String(titulo ?? '').trim()) throw erro('nome-vazio');
    const alvos = candidatos({ titulo, artista }), d = Math.round(Number(duracao) || 0), vistas = new Map();
    const juntar = (l) => { for (const x of Array.isArray(l) ? l : l ? [l] : []) { const r = arrumar(x); if (r) { const k = r.fonte ?? `${r.titulo}|${r.artista}|${Math.round(r.duracao)}|${Boolean(r.tempos)}`.toLowerCase(); if (!vistas.has(k)) vistas.set(k, r); } } };
    const pergunta = async (rota, campos) => { if (sinal?.aborted) throw erro('cancelado'); juntar(await this._perguntar(rota, campos)); };
    const olhar = () => escolher([...vistas.values()], alvos, d);
    // 1. Busca exata, com a duração.
    if (d) for (const a of alvos.filter((x) => x.artista && x.certeza > 1).slice(0, 3)) {
      await pergunta('get', { track_name: a.titulo, artist_name: a.artista, album_name: a === alvos[0] ? album : '', duration: d });
      if (!sempreEscolher && vistas.size) { const r = olhar(); if (r.achada?.tempos) return r; }
    }
    // 2. Busca aberta, com nota de semelhança: com artista, sem acento, tudo junto e só o título.
    const feitas = new Set(), abertas = [];
    const por = (campos) => { const k = JSON.stringify(campos).toLowerCase(); if (!feitas.has(k)) { feitas.add(k); abertas.push(campos); } };
    for (const a of alvos.slice(0, 4)) if (a.artista) por({ track_name: a.titulo, artist_name: a.artista });
    for (const a of alvos.slice(0, 2)) { if (a.artista) por({ track_name: semAcento(a.titulo), artist_name: semAcento(a.artista) }); por({ q: chaveNome(`${a.titulo} ${a.artista}`) }); }
    por({ track_name: alvos[0].titulo });
    for (const campos of abertas.slice(0, 8)) {
      await pergunta('search', campos);
      if (!vistas.size) continue;
      const r = olhar();
      if (!sempreEscolher && r.achada) return r;
    }
    const r = olhar();
    if (!sempreEscolher) return r;
    // A pessoa pediu para escolher: mostra tudo o que parece, a melhor primeiro.
    const todas = escolher([...vistas.values()], alvos.map((a) => ({ ...a })), d), l = todas.achada ? [todas.achada, ...[...vistas.values()].filter((x) => x !== todas.achada)] : todas.opcoes.length ? todas.opcoes : [...vistas.values()];
    return { achada: null, opcoes: l.slice(0, 12) };
  }
}
