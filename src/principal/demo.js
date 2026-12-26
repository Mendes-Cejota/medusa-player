// Músicas de exemplo: tons curtos gerados pelo ffmpeg, com capas inventadas.
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Letras } from '../letras/letras.js';

const ALBUNS = [
  ['concreto', 'Concreto', 'Tarumã 9', 'Rap', ['Rua de Baixo', 'Laje', 'Terceiro Andar'], [50, 53, 57, 60]],
  ['neon', 'Noite de Neon', 'Duo Garoa', 'Pop', ['Luz de Posto', 'Vitrine'], [60, 64, 67, 71]],
  ['asfalto', 'Asfalto Quente', 'Banda Mormaço', 'Rock', ['Quilômetro 40', 'Retrovisor'], [52, 55, 59, 64]],
  ['mare', 'Maré Alta', 'Lia Prado', 'MPB', ['Maré Alta', 'Farol', 'Maresia'], [57, 60, 64, 67]],
  ['domingo', 'Domingo', 'Caju Norte', 'MPB', ['Suco de Mamão', 'Rede na Varanda'], [55, 59, 62, 66]],
  ['sertao', 'Sertão Elétrico', 'Nilo Serra', 'Rock', ['Raio Seco', 'Cacto'], [53, 57, 60, 65]],
  ['frequencia', 'Frequência', 'Vera Luz', 'Eletrônica', ['Sinal Aberto', 'Onda Curta'], [48, 55, 60, 63]]
];
const LISTAS = { Treino: ['Quilômetro 40', 'Maré Alta', 'Rua de Baixo'], Dirigir: ['Rua de Baixo', 'Luz de Posto', 'Quilômetro 40'], 'Domingo de manhã': ['Suco de Mamão', 'Maré Alta'] };
// Letra inventada, só para a demonstração.
const LETRA = [['As luzes do porto se apagam devagar', 'The harbor lights are fading slow', 'Las luces del puerto se apagan despacio'], ['Deixei minhas preocupações na praia', 'I left my worries on the shore', 'Dejé mis preocupaciones en la orilla'], ['Um barco de papel é tudo o que conheço', 'A paper boat is all I know', 'Un barco de papel es todo lo que conozco'], ['E mesmo assim a água pede mais', 'And still the water asks for more', 'Y aun así el agua pide más'], ['Maré alta, me leve para casa', 'High tide, carry me home', 'Marea alta, llévame a casa'], ['Sal nas minhas mãos, sol nos meus ossos', 'Salt on my hands, sun in my bones', 'Sal en mis manos, sol en mis huesos'], ['Maré alta, eu não estou só', 'High tide, I am not alone', 'Marea alta, no estoy sola'], ['A lua canta, suave e baixinho', 'The moon is singing, soft and low', 'La luna canta, suave y bajito']];
const RECENTES = ['Rua de Baixo', 'Luz de Posto', 'Suco de Mamão', 'Quilômetro 40', 'Raio Seco', 'Sinal Aberto'];

export async function criarDemo({ biblioteca, audio, capas, temporaria, aoProgresso }) {
  await fsp.mkdir(temporaria, { recursive: true });
  const tmp = await fsp.mkdtemp(path.join(temporaria, 'demo-'));
  const total = ALBUNS.reduce((n, a) => n + a[4].length, 0);
  let feitos = 0;
  for (const nome of Object.keys(LISTAS)) await biblioteca.criar('playlists', nome);
  try {
    for (const [arte, album, artista, genero, faixas, notas] of ALBUNS) {
      for (const [i, titulo] of faixas.entries()) {
        const dur = 32 + ((feitos * 7) % 25);
        const passo = 0.32 + i * 0.06;
        // Arpejo suave: cada nota do acorde entra em um tempo e some aos poucos.
        const som = notas.map((n, k) => {
          const f = (440 * 2 ** ((n + i * 2 - 69) / 12)).toFixed(2);
          const t = `mod(t-${(k * passo).toFixed(2)}+${(notas.length * passo).toFixed(2)},${(notas.length * passo).toFixed(2)})`;
          return `0.16*exp(-2.2*${t})*(1-exp(-90*${t}))*(sin(2*PI*${f}*t)+0.3*sin(4*PI*${f}*t))`;
        }).join('+');
        const wav = path.join(tmp, 'tom.wav');
        await audio.ffmpeg(['-v', 'error', '-f', 'lavfi', '-i', `aevalsrc='${som}':s=44100:d=${dur}`, '-af', `afade=t=in:d=0.4,afade=t=out:st=${dur - 2}:d=2`, wav], { tempo: 60000 });
        const mp3 = path.join(tmp, 'tom.mp3');
        const meta = { titulo, artista, album, artistaAlbum: artista, genero, faixa: i + 1 };
        const { duracao } = await audio.converter({ entrada: wav, capa: path.join(capas, `${arte}.jpg`), meta, formato: 'mp3', saida: mp3 });
        const listas = Object.entries(LISTAS).filter(([, l]) => l.includes(titulo)).map(([n]) => n);
        await biblioteca.adicionarArquivo(mp3, { ...meta, duracao, playlists: listas, exemplo: true });
        aoProgresso?.({ feitos: ++feitos, total });
      }
    }
    const porTitulo = new Map(Object.values(biblioteca.dados.musicas).map((m) => [m.titulo, m.id]));
    // Deixa as playlists na ordem pensada e a lista "tocadas há pouco" preenchida.
    for (const [nome, titulos] of Object.entries(LISTAS)) {
      const p = biblioteca.acharPlaylist(nome);
      p.musicas = titulos.map((t) => porTitulo.get(t));
      await biblioteca.juntar('playlists', p.id, []);
    }
    const mare = biblioteca.dados.musicas[porTitulo.get('Maré Alta')], letras = new Letras(biblioteca), linhas = (i) => LETRA.map((x) => x[i]);
    const tempos = LETRA.map((_, i) => Math.round((2 + i * (mare.duracao - 4) / LETRA.length) * 10) / 10);
    await letras.salvar(mare.id, { linhas: linhas(0), tempos, idioma: 'pt', duracao: mare.duracao, origem: 'colada' });
    await letras.corrigir(mare.id, { linhas: linhas(0), tempos, para: 'en', traducao: linhas(1) });
    await letras.corrigir(mare.id, { linhas: linhas(0), tempos, para: 'es', traducao: linhas(2) });
    for (const t of [...RECENTES].reverse()) await biblioteca.tocou(porTitulo.get(t));
    return ['Maré Alta', ...RECENTES].map((t) => porTitulo.get(t));
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true });
  }
}
