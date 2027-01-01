// Letras salvas: um arquivo por música em .medusa/letras. O que a pessoa escreveu nunca é trocado sem ela confirmar.
import path from 'node:path';
import { OCULTA } from '../principal/biblioteca.js';
import { gravarSeguro } from '../principal/arquivos.js';
import { emLinhas, idiomaDe, mapaDeLinhas, AJUSTE, IDIOMAS_LETRA, LIMITE } from '../interface/js/letra-base.js';

export const PASTA_LETRAS = `${OCULTA}/letras`;
const erro = (codigo) => Object.assign(new Error(codigo), { codigo });
const SOZINHAS = ['lrclib', 'youtube', 'descricao', 'escrita'], ORIGENS = [...SOZINHAS, 'colada', 'arquivo'];
const numero = (v, a, b, p) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : p);
const uma = (s) => emLinhas(s)[0] ?? '';

function limparAjuste(a) { return { atraso: Math.round(numero(a?.atraso, -120, 120, 0) * 10) / 10, escala: numero(a?.escala, 0.4, 2.5, 1), acompanhar: a?.acompanhar === true }; }
// O arquivo pode ter sido mexido por fora: só passa o que tem o formato certo.
export function normalizar(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.linhas)) return null;
  const linhas = d.linhas.slice(0, LIMITE.linhas).map((x) => (typeof x === 'string' ? uma(x) : '')), n = linhas.length;
  if (!linhas.some(Boolean) && d.instrumental !== true) return null;
  let tempos = Array.isArray(d.tempos) && d.tempos.length === n ? d.tempos.map((t) => (Number.isFinite(t) && t >= 0 && t < 86400 ? t : null)) : null;
  if (tempos && tempos.filter((t) => t !== null).length < 2) tempos = null;
  const traducoes = {};
  for (const k of IDIOMAS_LETRA) {
    const t = d.traducoes?.[k];
    if (t && Array.isArray(t.linhas) && t.linhas.length === n) traducoes[k] = { linhas: t.linhas.map((x) => (typeof x === 'string' ? uma(x) : '')), automatica: t.automatica === true, ...(t.legenda === true ? { legenda: true } : {}), corrigidas: Array.isArray(t.corrigidas) ? [...new Set(t.corrigidas.filter((i) => Number.isInteger(i) && i >= 0 && i < n))] : [] };
  }
  return {
    versao: 1, titulo: uma(d.titulo ?? ''), artista: uma(d.artista ?? ''), linhas, tempos, instrumental: d.instrumental === true && !linhas.some(Boolean), idioma: IDIOMAS_LETRA.includes(d.idioma) ? d.idioma : null, duracao: numero(d.duracao, 0, 86400, 0),
    // As linhas que a pessoa ainda precisa conferir, depois de sincronizar.
    ...(tempos && Array.isArray(d.conferir) ? lista(d.conferir, n) : {}),
    origem: ORIGENS.includes(d.origem) ? d.origem : 'colada', fonte: Number.isInteger(d.fonte) ? d.fonte : null, minha: d.minha === true, traducoes, ajuste: limparAjuste(d.ajuste)
  };
}
function lista(l, n) { const r = [...new Set(l.filter((i) => Number.isInteger(i) && i >= 0 && i < n))].sort((a, b) => a - b); return r.length ? { conferir: r } : {}; }
export const temMinha = (l) => Boolean(l && (l.minha || Object.values(l.traducoes).some((t) => (!t.automatica && !t.legenda) || t.corrigidas.length)));

export class Letras {
  constructor(biblioteca) { this.b = biblioteca; }

  _arq(id) { if (!/^[\w-]{1,64}$/.test(id) || !this.b.dados.musicas[id]) throw erro('nao-existe'); return this.b.abs(`${PASTA_LETRAS}/${id}.json`); }
  // Leitura fora da fila: letra aberta não espera uma importação terminar.
  async ler(id) { try { return normalizar(JSON.parse(await this.b.fs.readFile(this._arq(id), 'utf8'))); } catch (e) { if (e.codigo) throw e; return null; } }
  async _gravar(id, d) {
    await this.b.pastaOculta('letras');
    const m = this.b.dados.musicas[id], n = normalizar({ ...d, titulo: m.titulo, artista: m.artista });
    if (!n) throw erro('letra-vazia');
    await gravarSeguro(this._arq(id), JSON.stringify(n, null, 1), { fs: this.b.fs });
    return n;
  }
  _mudar(id, f) { return this.b._emFila(async () => { this._arq(id); await this.b.exigirDisco(); return this._gravar(id, await f(await this.ler(id))); }); }

  // Troca a letra inteira. Se a atual tiver algo da pessoa, precisa de trocar: true.
  salvar(id, nova, { trocar = false } = {}) {
    return this._mudar(id, (velha) => {
      if (temMinha(velha) && !trocar) throw erro('letra-sua');
      const minha = !SOZINHAS.includes(nova.origem), linhas = nova.linhas;
      return { linhas, tempos: nova.tempos, conferir: nova.conferir, instrumental: nova.instrumental, duracao: nova.duracao, origem: nova.origem, fonte: nova.fonte, idioma: nova.idioma ?? idiomaDe(linhas), minha, traducoes: nova.traducoes ?? {}, ajuste: AJUSTE };
    });
  }
  // Correção feita na tela: original, tempos e, se houver, a tradução de um idioma.
  corrigir(id, { linhas, tempos, para, traducao, certa = null }) {
    return this._mudar(id, (v) => {
      if (!v) throw erro('nao-existe');
      const mudou = JSON.stringify(linhas) !== JSON.stringify(v.linhas), mapa = mapaDeLinhas(v.linhas, linhas), r = { ...v, linhas, tempos, minha: v.minha || mudou, instrumental: false, traducoes: {} };
      // O que falta conferir acompanha a frase. Com outro tempo, ela já foi conferida.
      if (v.conferir) r.conferir = mapa.map((i, j) => (v.conferir.includes(i) && tempos?.[j] === v.tempos?.[i] ? j : -1)).filter((j) => j >= 0 && j !== certa);
      // As traduções acompanham as frases que ficaram.
      for (const [k, t] of Object.entries(v.traducoes)) r.traducoes[k] = { ...t, linhas: mapa.map((i) => (i < 0 ? '' : t.linhas[i])), corrigidas: mapa.map((i, j) => (t.corrigidas.includes(i) ? j : -1)).filter((j) => j >= 0) };
      if (para && traducao?.some(Boolean)) {
        const antes = r.traducoes[para], base = antes?.linhas ?? [];
        const corrigidas = traducao.map((x, i) => (x !== (base[i] ?? '') || antes?.corrigidas.includes(i) ? i : -1)).filter((i) => i >= 0);
        r.traducoes[para] = { linhas: traducao, automatica: antes?.automatica === true && corrigidas.length < traducao.length, corrigidas };
      }
      return r;
    });
  }
  // Tradução automática: as frases que a pessoa corrigiu ficam como estão, a não ser que ela mande trocar.
  porTraducao(id, para, linhas, original, { trocar = false } = {}) {
    return this._mudar(id, (v) => {
      if (!v || JSON.stringify(v.linhas) !== JSON.stringify(original) || linhas.length !== v.linhas.length) throw erro('letra-mudou');
      const t = v.traducoes[para];
      if (t && !t.automatica && !trocar) throw erro('letra-sua');
      const fixas = trocar ? [] : t?.corrigidas ?? [];
      return { ...v, traducoes: { ...v.traducoes, [para]: { linhas: linhas.map((x, i) => (fixas.includes(i) ? t.linhas[i] : x)), automatica: true, corrigidas: fixas } } };
    });
  }
  porIdioma(id, idioma) { return this._mudar(id, (v) => { if (!v) throw erro('nao-existe'); return { ...v, idioma, traducoes: Object.fromEntries(Object.entries(v.traducoes).filter(([k, t]) => k !== idioma && (!t.automatica || t.corrigidas.length))) }; }); }
  ajustar(id, ajuste) { return this._mudar(id, (v) => { if (!v) throw erro('nao-existe'); return { ...v, ajuste }; }); }
  // Só os tempos. O texto, a tradução e o dono da letra ficam como estão. Os tempos são desta gravação: nada de esticar.
  porTempos(id, original, { tempos, conferir = [], duracao, ajuste = { atraso: 0, escala: 1, acompanhar: true } }) {
    return this._mudar(id, (v) => {
      if (!v || JSON.stringify(v.linhas) !== JSON.stringify(original)) throw erro('letra-mudou');
      return { ...v, tempos, conferir, duracao: duracao || v.duracao, ajuste };
    });
  }
  apagar(id) { return this.b._emFila(async () => { await this.b.fs.rm(this._arq(id), { force: true }); }); }
}
