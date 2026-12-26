// Contas da fila, sem som e sem tela, para dar para testar.
// Cada música da fila tem uma marca ao lado: 0 veio da lista que está tocando; outro número, a pessoa pôs na fila.
// Músicas postas juntas têm a mesma marca, e Desfazer tira só elas, mesmo que a fila tenha mudado.
export const pares = (ids, marcas) => ids.map((id, i) => [id, marcas?.[i] ?? 0]);
export const separar = (l) => ({ ids: l.map(([id]) => id), marcas: l.map(([, m]) => m) });

// O que a pessoa pôs na fila e ainda não tocou.
export const minhas = (fila, marcas, indice) => pares(fila, marcas).slice(indice + 1).filter(([, m]) => m > 0);

// Tira o que entrou com essa marca. A que está tocando fica. solta: a atual ainda não começou, e também pode sair.
export function tirarMarca({ fila, marcas, indice }, marca, solta = false) {
  const fica = (m, i) => m !== marca || (i === indice && !solta), l = pares(fila, marcas);
  const antes = l.slice(0, Math.max(0, indice)).filter(([, m], i) => fica(m, i)).length, novo = l.filter(([, m], i) => fica(m, i));
  const { ids, marcas: ms } = separar(novo);
  return { fila: ids, marcas: ms, indice: ids.length ? Math.min(antes, ids.length - 1) : -1, trocou: indice >= 0 && !fica(marcas[indice] ?? 0, indice) };
}

// O álbum é o que está na vez? A música atual é dele, e mais da metade dele está por perto na fila.
// Uma música solta do álbum, dentro de uma playlist, não conta.
export function albumNaVez(fila, indice, ids) {
  if (!ids.includes(fila[indice])) return false;
  const perto = new Set(fila.slice(Math.max(0, indice - ids.length), indice + ids.length + 1));
  return ids.filter((id) => perto.has(id)).length * 2 > ids.length;
}

// Falta ler o número da faixa e do disco? Só em álbum com músicas do próprio álbum: um montado à mão fica na ordem da pessoa.
export const precisaNumerar = (a, ms) => ms.length > 1 && ms.some((m) => m.disco === undefined && !m.ausente) && ms.every((m) => m.album?.trim().toLowerCase() === a.nome.trim().toLowerCase());
