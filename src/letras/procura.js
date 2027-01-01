// Acha a letra sozinho: banco de letras, legenda do YouTube, descrição do vídeo e, por último, ouvir e escrever.
// Para no primeiro que der certo. Letra da pessoa nunca é trocada.
import { gravarSeguro } from '../principal/arquivos.js';
import { PASTA_LETRAS } from './letras.js';
import { deLegendas, letraNaDescricao } from './video-letra.js';
import { chaveNome } from './nomes-letra.js';
import { separarArtistas } from '../interface/js/artistas.js';
import { LIMITOU } from '../download/controle.js';

const ARQUIVO = `${PASTA_LETRAS}/procura.json`;
export const FONTES = ['lrclib', 'youtube', 'descricao', 'ouvir'];
const PESO = { todas: 0, lote: 0.5, nova: 1, aberta: 2, nome: 3, ouvir: 3 };
const ESPERA = 30 * 86400000; // um "não achei" vale um mês
const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
const nomeDe = (m) => chaveNome(`${m.titulo}|${m.artista}`);
const quemTentar = (m) => { const l = m.artistas?.length > 1 ? m.artistas : separarArtistas(m.artista); return [...new Set(l.length > 1 ? [l[0], m.artista, ...l.slice(1, 4)] : [m.artista])]; };
const vazioTodas = () => ({ estado: 'parada', ouvir: false, feitas: {}, motivo: null });

export class Procura {
  /** @param {{bib: () => object, disponivel: () => boolean, lrclib: object, youtube: object, escuta: object, config: () => object, avisar: (p: object) => void}} op */
  constructor(op) { Object.assign(this, op); this.trabalhos = new Map(); this.filaRede = []; this.filaOuvir = []; this.adiadas = []; this.naRede = null; this.ouvindo = null; this._dados = null; this._de = null; this._vez = Promise.resolve(); this.encerrada = false; }

  /* ---------- o que já foi procurado ---------- */
  async dados() {
    const b = this.bib();
    if (!b) throw erro('sem-biblioteca');
    if (this._de === b && this._dados) return this._dados;
    let d = null;
    try { d = JSON.parse(await b.fs.readFile(b.abs(ARQUIVO), 'utf8')); } catch { /* ainda não há */ }
    this._de = b;
    this._dados = { versao: 1, musicas: d?.musicas && typeof d.musicas === 'object' ? d.musicas : {}, todas: { ...vazioTodas(), ...(d?.todas && typeof d.todas === 'object' ? d.todas : {}) } };
    if (typeof this._dados.todas.feitas !== 'object' || !this._dados.todas.feitas) this._dados.todas.feitas = {};
    return this._dados;
  }
  _guardar() {
    const b = this._de, d = this._dados;
    this._vez = this._vez.then(async () => {
      if (b.fechada || !this.disponivel() || b !== this.bib()) return;
      for (const id of Object.keys(d.musicas)) if (!b.dados.musicas[id]) delete d.musicas[id];
      await b.pastaOculta('letras');
      await gravarSeguro(b.abs(ARQUIVO), JSON.stringify(d), { fs: b.fs });
    }).catch((e) => console.error('procura', e.codigo ?? e.message));
    return this._vez;
  }

  // A pessoa apagou a letra: não volta sozinha.
  async anotar(id, fim) { const d = await this.dados(), m = this.bib().dados.musicas[id]; if (m) { d.musicas[id] = { quando: Date.now(), nome: nomeDe(m), fim, fontes: {} }; await this._guardar(); } }

  /* ---------- pedidos ---------- */
  _publico(j) { return { id: j.id, jeito: j.jeito, fontes: FONTES.map((f) => ({ id: f, estado: j.fontes[f] })), parte: j.parte, fase: j.fase, naVez: this.ouvindo === j }; }
  _avisar(j, extra = {}) { if (!j.calado) this.avisar({ tipo: 'letra', ...this._publico(j), ...extra }); }

  // A tela pergunta por uma música: devolve o que está acontecendo, e começa sozinho se for o caso.
  async abrir(id) {
    const b = this.bib(), m = b?.dados.musicas[id];
    if (!m || !this.disponivel()) return { trabalho: null, ultimo: null };
    const j = this.trabalhos.get(id);
    if (j) { this._subir(j, 'aberta'); return { trabalho: this._publico(j), ultimo: null }; }
    const l = await b.letras.ler(id), r = (await this.dados()).musicas[id] ?? null;
    if (l) return { trabalho: null, ultimo: r };
    const c = this.config(), podeOuvir = c.ouvirLetra === true && (await this.escuta.pronta()) && (await this.escuta.temPrograma());
    const valida = r && r.nome === nomeDe(m) && Date.now() - r.quando < ESPERA;
    const denovo = !valida || r.fim === 'sem-internet' || (r.fim === 'nada' && r.fontes?.ouvir === 'espera' && podeOuvir);
    if (!denovo || (!c.letraBusca && !podeOuvir)) return { trabalho: null, ultimo: r };
    this.comecar(id, { jeito: valida && r.fim === 'nada' ? 'ouvir' : 'aberta', sozinha: true });
    return { trabalho: this._publico(this.trabalhos.get(id)), ultimo: r };
  }

  // Devolve uma promessa com o resultado: achou, escreveu, instrumental, duvida, nada, sem-internet, parada ou falhou.
  comecar(id, { jeito = 'aberta', nome = null } = {}) {
    const ja = this.trabalhos.get(id);
    if (ja && jeito !== 'nome') { this._subir(ja, jeito); return ja.fim; }
    if (ja) this.parar(id, true);
    const b = this.bib();
    if (!b?.dados.musicas[id]) return Promise.reject(erro('nao-existe'));
    const antes = this._de === b ? this._dados?.musicas[id]?.fontes : null;
    const j = { id, b, jeito, nome, peso: PESO[jeito] ?? 0, fase: 'rede', parte: 0, c: new AbortController(), fontes: Object.fromEntries(FONTES.map((f) => [f, 'espera'])) };
    if (jeito === 'ouvir') Object.assign(j.fontes, antes ?? {}, { ouvir: 'espera' });
    j.fim = new Promise((ok) => { j.ok = ok; });
    this.trabalhos.set(id, j);
    if (jeito === 'ouvir') { j.fase = 'ouvir'; this.filaOuvir.push(j); this._andarOuvir(); } else { this.filaRede.push(j); this._andarRede(); }
    this._avisar(j);
    return j.fim;
  }
  _subir(j, jeito) { j.peso = Math.max(j.peso, PESO[jeito] ?? 0); if (j.fase === 'ouvir') this._andarOuvir(); }
  parar(id, calado = false) {
    const j = this.trabalhos.get(id);
    if (!j) return false;
    j.calado = calado;
    j.parou = true;
    j.c.abort();
    this.filaRede = this.filaRede.filter((x) => x !== j);
    this.filaOuvir = this.filaOuvir.filter((x) => x !== j);
    this.adiadas = this.adiadas.filter((x) => x !== j);
    if (this.naRede !== j && this.ouvindo !== j) this._terminar(j, 'parada');
    return true;
  }
  /** Há letra sendo procurada ou escrita agora? */
  trabalhando() { return Boolean(this.naRede || this.ouvindo || this.filaRede.length || this.filaOuvir.length); }
  encerrar() { this.encerrada = true; for (const j of [...this.trabalhos.values()]) { j.calado = true; j.c.abort(); } this.trabalhos.clear(); this.filaRede = []; this.filaOuvir = []; this.adiadas = []; }
  /** Os downloads acabaram e o YouTube está liberado: continua as que só esperavam por ele. */
  voltar() { if (!this.adiadas.length) return; for (const j of this.adiadas.splice(0)) { j.fase = 'rede'; this.filaRede.push(j); } this._andarRede(); }
  // Trocou de biblioteca: o que estava andando era da outra.
  outraBiblioteca() { const b = this.bib(); for (const j of [...this.trabalhos.values()]) if (j.b !== b) { j.troca = true; this.parar(j.id, true); } this._dados = this._de = null; }

  _proxima(l) { l.sort((a, b) => b.peso - a.peso); return l.shift(); }
  async _terminar(j, fim, extra = {}) {
    if (this.trabalhos.get(j.id) === j) this.trabalhos.delete(j.id);
    if (!this.encerrada && !j.troca && j.b === this.bib()) {
      const d = await this.dados(), m = j.b.dados.musicas[j.id];
      // Interrompida pela troca para "Outro nome": quem conta é a nova procura.
      if (m && !(j.calado && fim === 'parada')) { d.musicas[j.id] = { quando: Date.now(), nome: nomeDe(m), fim, fontes: { ...j.fontes }, ...(extra.opcoes ? { opcoes: extra.opcoes.slice(0, 8) } : {}) }; this._guardar(); }
    }
    this._avisar(j, { fim, ...extra });
    j.ok(fim);
  }

  /* ---------- caminhos 1 a 3 ---------- */
  async _andarRede() {
    if (this.naRede || this.encerrada) return;
    const j = this._proxima(this.filaRede);
    if (!j) return;
    this.naRede = j;
    let r;
    try { r = await this._rede(j); } catch (e) { r = j.c.signal.aborted ? 'parada' : 'falhou'; if (r === 'falhou') console.error('letra', e.codigo ?? e); }
    this.naRede = null;
    // Não prende as outras: elas ainda podem achar no banco de letras.
    if (r === 'depois' && !j.c.signal.aborted) { j.fase = 'depois'; this.adiadas.push(j); this._avisar(j); }
    else if (r === 'ouvir' && !j.c.signal.aborted) { j.fase = 'ouvir'; this.filaOuvir.push(j); this._avisar(j); this._andarOuvir(); } else await this._terminar(j, j.c.signal.aborted ? 'parada' : r.fim ?? r, r.extra);
    this._andarRede();
    this._andarOuvir();
  }
  _por(j, fonte, estado) { j.fontes[fonte] = estado; this._avisar(j); }
  // Só grava se a música continuar sem letra, ou se a pessoa pediu outra.
  async _salvar(j, letra) {
    if (j.c.signal.aborted) throw erro('cancelado');
    const velha = await j.b.letras.ler(j.id);
    if (velha && j.jeito !== 'nome') return velha;
    return j.b.letras.salvar(j.id, letra);
  }
  async _rede(j) {
    const c = this.config(), m = j.b.dados.musicas[j.id];
    if (!m || (j.jeito !== 'nome' && (await j.b.letras.ler(j.id)))) return { fim: 'achou' };
    const nome = j.nome ?? { titulo: m.titulo, artista: m.artista, album: m.album };
    let semInternet = false;
    if (!c.letraBusca) { for (const f of FONTES.slice(0, 3)) j.fontes[f] = 'desligada'; } else {
      // Voltou para ver só o YouTube: o banco de letras já respondeu.
      if (!(j.adiada && j.fontes.lrclib === 'nao-achei')) try {
        this._por(j, 'lrclib', 'agora');
        const op = { sinal: j.c.signal, sempreEscolher: j.jeito === 'nome' }, nomes = j.nome ? [j.nome.artista] : quemTentar(m);
        // Com vários cantores: primeiro o principal, depois todos juntos e os outros, um por um.
        let r = { achada: null, opcoes: [] };
        for (const artista of nomes) {
          const y = await this.lrclib.procurar({ ...nome, artista, duracao: m.duracao }, op);
          if (y.achada) { r = y; break; }
          if (!r.opcoes.length) r = y;
        }
        if (r.achada) { j.fontes.lrclib = 'achei'; const l = await this._salvar(j, r.achada); return { fim: r.achada.instrumental ? 'instrumental' : 'achou', extra: { letra: l } }; }
        if (r.opcoes.length) { this._por(j, 'lrclib', 'duvida'); return { fim: 'duvida', extra: { opcoes: r.opcoes } }; }
        this._por(j, 'lrclib', 'nao-achei');
        // Outro nome sem resultado: a letra que já existe continua.
        if (j.jeito === 'nome' && (await j.b.letras.ler(j.id))) return 'nada';
      } catch (e) {
        if (j.c.signal.aborted) throw e;
        if (e.codigo === 'letra-sua') return { fim: 'achou' };
        if (!String(e.codigo).startsWith('letra-')) throw e;
        semInternet = e.codigo === 'letra-sem-internet';
        this._por(j, 'lrclib', semInternet ? 'sem-internet' : 'falhou');
      }
      const video = /^[\w-]{11}$/.test(m.videoId ?? '') ? m.videoId : null;
      if (semInternet || !video) { j.fontes.youtube = j.fontes.descricao = semInternet ? 'sem-internet' : 'nao-tem'; this._avisar(j); } else {
        this._por(j, 'youtube', 'agora');
        let x = null;
        try { x = await this.youtube.textos(video, { sinal: j.c.signal }); } catch (e) { if (j.c.signal.aborted) throw e; if (e.codigo === 'youtube-depois' || LIMITOU.has(e.codigo)) { j.adiada = true; j.fontes.descricao = 'depois'; this._por(j, 'youtube', 'depois'); return 'depois'; } if (e.codigo === 'sem-internet') semInternet = true; j.fontes.youtube = j.fontes.descricao = semInternet ? 'sem-internet' : 'falhou'; this._avisar(j); }
        if (x) {
          const l = x.legenda && deLegendas(x.legenda.original, x.legenda.traducao, x.legenda);
          if (l) { j.fontes.youtube = 'achei'; return { fim: 'achou', extra: { letra: await this._salvar(j, { ...l, duracao: x.duracao }) } }; }
          this._por(j, 'youtube', 'nao-tem');
          this._por(j, 'descricao', 'agora');
          const k = letraNaDescricao(x.descricao);
          if (k) { j.fontes.descricao = 'achei'; return { fim: 'achou', extra: { letra: await this._salvar(j, k) } }; }
          this._por(j, 'descricao', 'nao-tem');
        }
      }
    }
    j.semInternet = semInternet;
    if (j.b.letras && c.ouvirLetra === true && !j.semOuvir && (await this.escuta.temPrograma()) && (await this.escuta.pronta())) return 'ouvir';
    return semInternet ? 'sem-internet' : 'nada';
  }

  /* ---------- caminho 4 ---------- */
  async _andarOuvir() {
    if (this.encerrada) return;
    if (this.ouvindo) {
      // A música que a pessoa abriu passa na frente da que está sendo feita para a biblioteca.
      const a = this.ouvindo, melhor = this.filaOuvir.reduce((n, x) => Math.max(n, x.peso), -1);
      if (melhor >= PESO.nova && a.peso < PESO.nova && !a.volta) { a.volta = true; a.c2.abort(); }
      return;
    }
    // As letras de uma playlist: primeiro todos os caminhos rápidos. Ouvir fica por último, e nunca junto com downloads.
    const espera = (x) => x.jeito === 'lote' && x.peso === PESO.lote && (this.naRede || this.filaRede.length > 0 || this.segurar?.());
    const j = this._proxima(this.filaOuvir.filter((x) => !espera(x)));
    if (!j) return;
    this.filaOuvir.splice(this.filaOuvir.indexOf(j), 1);
    this.ouvindo = j;
    j.volta = false;
    j.c2 = new AbortController();
    j.fontes.ouvir = 'agora';
    j.parte = 0;
    this._avisar(j);
    let fim = 'falhou', extra = {};
    try {
      const m = j.b.dados.musicas[j.id];
      if (!m || !this.disponivel()) throw erro('disco-fora');
      const l = await this.escuta.escrever({ arquivo: j.b.abs(m.caminho), duracao: m.duracao, titulo: j.nome?.titulo ?? m.titulo, artista: j.nome?.artista ?? m.artista, sinal: AbortSignal.any([j.c.signal, j.c2.signal]), aoProgresso: (p) => { if (Math.floor(p * 100) !== Math.floor(j.parte * 100)) { j.parte = p; this._avisar(j); } } });
      const s = await this._salvar(j, l);
      j.fontes.ouvir = l.instrumental ? 'instrumental' : 'achei';
      fim = l.instrumental ? 'instrumental' : 'escreveu';
      extra = { letra: s };
    } catch (e) {
      if (j.volta && !j.c.signal.aborted) { this.ouvindo = null; j.fontes.ouvir = 'espera'; j.parte = 0; this.filaOuvir.push(j); this._avisar(j); return this._andarOuvir(); }
      if (j.c.signal.aborted) { fim = 'parada'; j.fontes.ouvir = 'parada'; } else if (e.codigo === 'letra-sua') fim = 'achou'; else { j.fontes.ouvir = 'falhou'; extra = { erro: e.codigo ?? 'erro', detalhe: e.detalhe }; console.error('ouvir', e.codigo ?? e, e.detalhe ?? ''); }
    }
    this.ouvindo = null;
    await this._terminar(j, fim, extra);
    this._andarOuvir();
  }

  /* ---------- a biblioteca inteira ---------- */
  async resumo() {
    const { todas: t } = await this.dados(), n = { achou: 0, escreveu: 0, instrumental: 0, faltou: 0, duvida: 0 }, b = this.bib();
    for (const r of Object.values(t.feitas)) n[r in n ? r : 'faltou']++;
    const feitas = Object.keys(t.feitas).length, m = b.dados.musicas[this.atual ?? ''];
    return { estado: t.estado, ouvir: t.ouvir, motivo: t.motivo, feitas, total: Math.max(t.total ?? 0, feitas), ...n, atual: t.estado === 'andando' && m ? { id: m.id, titulo: m.titulo, artista: m.artista, parte: this.trabalhos.get(m.id)?.parte ?? 0 } : null };
  }
  async _contar() { this.avisar({ tipo: 'letras', ...(await this.resumo()) }); }
  async _faltam() {
    const b = this.bib(), { todas: t } = await this.dados(), l = [];
    for (const m of Object.values(b.dados.musicas)) if (!m.ausente && !(m.id in t.feitas) && !(await b.letras.ler(m.id))) l.push(m.id);
    return l;
  }
  // Para a tela perguntar com o número certo antes de começar.
  async quantasFaltam() { const b = this.bib(); let n = 0; for (const m of Object.values(b?.dados.musicas ?? {})) if (!m.ausente && !(await b.letras.ler(m.id))) n++; return n; }
  async todas({ ouvir = false, denovo = false } = {}) {
    const d = await this.dados();
    if (d.todas.estado === 'andando' && this.laco) return this.resumo();
    if (denovo || d.todas.estado === 'fim' || d.todas.estado === 'parada') d.todas = vazioTodas();
    Object.assign(d.todas, { estado: 'andando', ouvir: Boolean(ouvir), motivo: null });
    const l = await this._faltam();
    d.todas.total = Object.keys(d.todas.feitas).length + l.length;
    await this._guardar();
    this.laco = this._todas(this._de).finally(() => { this.laco = null; });
    return this.resumo();
  }
  async continuar() { const d = await this.dados(); if (d.todas.estado !== 'pausada') return this.resumo(); return this.todas({ ouvir: d.todas.ouvir }); }
  async pausar(motivo = null) {
    const d = await this.dados();
    if (d.todas.estado !== 'andando') return this.resumo();
    Object.assign(d.todas, { estado: 'pausada', motivo });
    const j = this.trabalhos.get(this.atual);
    if (j && j.peso === PESO.todas) { j.troca = true; this.parar(j.id); }
    await this._guardar();
    this._contar();
    return this.resumo();
  }
  // O app fechou no meio: continua de onde parou.
  async retomar() { const b = this.bib(); if (!b || !this.disponivel()) return; const d = await this.dados(); if (d.todas.estado === 'andando' && !this.laco) await this.todas({ ouvir: d.todas.ouvir }); }
  async _todas(b) {
    const d = await this.dados(), vale = () => !this.encerrada && this.bib() === b && this._dados === d && d.todas.estado === 'andando';
    for (;;) {
      if (!vale()) return;
      if (!this.disponivel()) return void (await this.pausar('disco-fora'));
      const [id] = await this._faltam();
      if (!id) break;
      this.atual = id;
      this._contar();
      const m = b.dados.musicas[id], antes = d.musicas[id], ouvir = d.todas.ouvir && this.config().ouvirLetra === true && (await this.escuta.pronta());
      // O que já foi procurado há pouco não é pedido de novo.
      const valida = antes && antes.nome === nomeDe(m) && Date.now() - antes.quando < ESPERA && !['sem-internet', 'parada', 'falhou'].includes(antes.fim);
      let r;
      if (valida && antes.fim === 'duvida') r = 'duvida';
      else if (valida && antes.fim === 'nada' && !ouvir) r = 'nada';
      else r = await this.comecar(id, { jeito: valida && antes.fim === 'nada' ? 'ouvir' : 'todas' }).catch(() => 'falhou');
      const certo = ['achou', 'escreveu', 'instrumental', 'duvida'].includes(r);
      // Fechou bem na hora em que esta ficou pronta: ela entra na conta mesmo assim.
      if (!vale()) { if (certo && this._dados === d && b.dados.musicas[id]) { d.todas.feitas[id] = r; await this._guardar(); } return; }
      if (r === 'parada') { if (this.trabalhos.has(id)) continue; }
      if (r === 'sem-internet') return void (await this.pausar('sem-internet'));
      if (!this.disponivel()) return void (await this.pausar('disco-fora'));
      if (b.dados.musicas[id]) d.todas.feitas[id] = certo ? r : 'faltou';
      await this._guardar();
      this._contar();
    }
    this.atual = null;
    d.todas.estado = 'fim';
    await this._guardar();
    this._contar();
  }
}
