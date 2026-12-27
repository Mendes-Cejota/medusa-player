// Quem é o artista de uma música que está sendo baixada. Só contas com nomes: nada sai daqui para a internet.
// A ordem: o que o site informa, o nome no título, um artista da biblioteca que aparece nos textos e, por último, o canal.
import { chaveArtista, limparArtista, separarArtistas, seguir, tirarProducao } from '../interface/js/artistas.js';

// Quem só publica música dos outros. "Records" e "Beats" não entram: existe artista com esses nomes.
const DIVULGA = /\b(?:gravadora|distribuidora|divulga\p{L}*|lyrics?|letras|legendado|nightcore|promo(?:tions?)?|playlists?)\b/iu;
// Só o lado da música costuma trazer isto.
const LADO_DA_MUSICA = /[([]|\b(?:feat|ft|part)\b\.?|["“”]/i;
const semNada = (s) => ` ${chaveArtista(s)} `;

/**
 * @param {object} info o que youtube.js leu, com "pistas"
 * @param {object} d os dados da biblioteca
 * @param {object} i indiceArtistas(d)
 * @returns {{titulo: string, artista: string, artistas: string[], producao?: string[], confira?: true}} confira: há dúvida, e a pessoa decide.
 */
export function quemCanta(info, d, i) {
  const p = info.pistas ?? { doSite: info.artista ? [info.artista] : null }, titulo = info.titulo;
  const chaveDe = (n) => seguir(d.artistas, chaveArtista(limparArtista(n))), meu = (n) => i.por.get(chaveDe(n)), primeiro = (s) => separarArtistas(s)[0] ?? '';
  const soProduz = (n) => i.produtores.has(chaveDe(n)) && !meu(n), suspeito = (n) => soProduz(n) || (DIVULGA.test(n) && !meu(n));
  const sai = (nomes, duvida, t = titulo) => { const l = nomes.map((n) => limparArtista(n)).filter(Boolean), prod = nomes.flatMap((n) => tirarProducao(n).producao); return { titulo: t, artista: l.join(', '), artistas: l, ...(prod.length ? { producao: prod } : {}), ...(duvida ? { confira: true } : {}) }; };
  // Um artista da biblioteca escrito no título ou na descrição. Ganha o nome mais comprido, e depois o que tem mais músicas.
  const nosTextos = () => {
    for (const texto of [p.tudo ?? titulo, p.texto ?? '']) {
      const s = semNada(texto), l = [...i.por.values()].filter((a) => a.k.length > 3 && s.includes(` ${chaveArtista(a.nome)} `) && !i.produtores.has(a.k));
      if (l.length) return l.sort((a, b) => b.nome.length - a.nome.length || b.musicas.length - a.musicas.length)[0].nome;
    }
    return null;
  };

  if (p.doSite?.length) {
    const nomes = p.doSite.length > 1 ? p.doSite : [p.doSite[0]], c = i.creditar({ titulo, artista: p.doSite.length > 1 ? '' : nomes[0], ...(p.doSite.length > 1 ? { artistas: nomes } : {}) });
    const todos = { ...sai([c.principal, ...c.convidados]), ...(c.producao.length ? { producao: c.producao } : {}) };
    if (!c.principal || !suspeito(c.principal)) return todos;
    // O primeiro nome é de quem produz ou divulga: procura quem canta.
    const outro = c.convidados.find((n) => !suspeito(n)) ?? nosTextos();
    if (!outro) return { ...todos, confira: true };
    const resto = c.convidados.filter((n) => chaveArtista(n) !== chaveArtista(outro));
    return { ...sai([outro, ...resto], true), ...(soProduz(c.principal) || c.producao.length ? { producao: [...c.producao, ...(soProduz(c.principal) ? [c.principal] : [])] } : {}) };
  }
  if (p.lados) {
    const [a, b] = p.lados, x = primeiro(a), y = primeiro(b), canal = chaveDe(p.canal ?? ''), direto = () => sai(separarArtistas(a), false, b), virado = () => sai(separarArtistas(b), false, a);
    if (meu(x)) return direto();
    if (meu(y)) return virado();
    if (canal && chaveDe(x) === canal) return direto();
    if (canal && chaveDe(y) === canal) return virado();
    if (p.nuvem) return meu(p.canal) ? sai([p.canal]) : sai([p.canal], true);
    // Ninguém conhecido: "Artista - Música" é o costume. Sem outra pista de que lado é a música, a pessoa confere.
    return { ...direto(), ...(LADO_DA_MUSICA.test(b) && !LADO_DA_MUSICA.test(a) ? {} : { confira: true }) };
  }
  if (p.canal && (p.oficial || meu(p.canal))) return sai([p.canal]);
  const n = nosTextos();
  return n ? sai([n], true) : sai([p.canal || info.artista || ''], true);
}
