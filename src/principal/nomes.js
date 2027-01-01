// Nomes de arquivos e pastas seguros em ext4, NTFS, FAT e exFAT.
const PROIBIDOS = /[\u0000-\u001f\u007f<>:"/\\|?*]/g;
const RESERVADOS = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

function cortarBytes(texto, max) {
  let s = '';
  let n = 0;
  for (const c of texto) {
    n += Buffer.byteLength(c);
    if (n > max) break;
    s += c;
  }
  return s;
}

export function limparNome(texto, reserva = 'Sem nome', max = 120) {
  let s = String(texto ?? '').normalize('NFC').replace(PROIBIDOS, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^[.\s]+/, '');
  s = cortarBytes(s, max).replace(/[. ]+$/, '');
  if (!s) return reserva;
  return RESERVADOS.test(s) ? `${s}_` : s;
}

/** O nome de um arquivo de música: o artista principal e o título. */
export const nomeDoArquivo = (principal, titulo) => limparNome([principal, titulo].filter(Boolean).join(' - '), 'Sem nome', 200);

// Compara textos ignorando acento, maiúscula e pontuação.
export function chave(texto) {
  return String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Primeiro nome livre: "x.mp3", "x (2).mp3", "x (3).mp3"...
export async function nomeLivre(base, ext, ocupado) {
  for (let i = 1; i < 10000; i++) {
    const nome = i === 1 ? base + ext : `${base} (${i})${ext}`;
    if (!(await ocupado(nome))) return nome;
  }
  throw new Error('sem-nome-livre');
}
