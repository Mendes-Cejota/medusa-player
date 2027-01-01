// Sincronizar letra: o tempo de cada linha, sem nunca tocar no texto.
import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Biblioteca } from '../src/principal/biblioteca.js';
import { Letras } from '../src/letras/letras.js';
import { palavrasOuvidas, sincronizar } from '../src/letras/sincronizar.js';
import { Sincronizador } from '../src/letras/sincronizador.js';
import { emOrdem, naoCantada } from '../src/interface/js/letra-base.js';
import { pastaTemp, tom } from './apoio.js';

const LETRA = ['The harbor lights are fading slow', 'I left my worries on the shore', 'High tide, carry me home', '', 'A paper boat is all I know', 'The captain sleeps beside the door', 'High tide, carry me home'];
// [começo, frase]: uma palavra a cada 0,4 s, no formato do whisper.
const fala = (...frases) => frases.map(([ini, texto]) => ({ tokens: texto.split(' ').map((p, i) => ({ text: ` ${p}`, p: 0.9, offsets: { from: (ini + i * 0.4) * 1000, to: (ini + i * 0.4 + 0.35) * 1000 }, t_dtw: Math.round((ini + i * 0.4 + 0.18) * 100) })) }));
const voz = (...x) => x.map((t) => [t, t + 3]);
const fazer = (linhas, frases, op = {}) => sincronizar(linhas, palavrasOuvidas(fala(...frases)), { voz: voz(...frases.map((f) => f[0])), duracao: 60, ...op });
const perto = (a, b, n = 0.35) => assert.ok(a !== null && Math.abs(a - b) <= n, `${a} devia ser perto de ${b}`);
const cresce = (t) => { const l = t.filter((x) => x !== null); assert.ok(l.every((x, i) => !i || x > l[i - 1]), l.join(' ')); };
const TUDO = [[5, 'the harbor lights are fading slow'], [9, 'i left my worries on the shore'], [13, 'high tide carry me home'], [25, 'a paper boat is all i know'], [29, 'the captain sleeps beside the door'], [33, 'high tide carry me home']];

test('acha todas as linhas, e a linha vazia vira pausa', () => {
  const r = fazer(LETRA, TUDO);
  assert.deepEqual([r.achadas, r.total, r.conferir, r.serve], [6, 6, [], true]);
  [5, 9, 13, null, 25, 29, 33].forEach((x, i) => x !== null && perto(r.tempos[i], x));
  assert.ok(r.tempos[3] > 14 && r.tempos[3] < 22); cresce(r.tempos);
});
test('palavra errada, sem acento, grudada e gíria não atrapalham', () => {
  const r = fazer(['Você não tá aqui, né?', 'Coração de gelo, pô', 'Eu tô de boa na quebrada'], [[4, 'voce nao ta aqui ne'], [8, 'corasão degelo po'], [12, 'eu to di boa na kebrada']]);
  assert.equal(r.achadas, 3); [4, 8, 12].forEach((x, i) => perto(r.tempos[i], x));
});
test('refrão repetido fica no lugar certo, mesmo com um deles sem ser ouvido', () => {
  const r = fazer(LETRA, TUDO.filter((_, i) => i !== 2), { voz: voz(5, 9, 13, 25, 29, 33) });
  perto(r.tempos[6], 33); assert.ok(r.tempos[2] > 9 && r.tempos[2] < 25); assert.deepEqual(r.conferir, [2]);
});
test('linha não ouvida só entra onde há voz', () => {
  const r = fazer(LETRA, TUDO.filter((_, i) => i !== 3), { voz: [[5, 16], [24.5, 28], [29, 36]] });
  assert.deepEqual(r.conferir, [4]); assert.ok(r.tempos[4] >= 24.4 && r.tempos[4] < 28, String(r.tempos[4]));
});
test('[Refrão] não é cantada, e parte que a música não tem não estraga o resto', () => {
  for (const x of ['[Refrão]', '(Refrão 2x)'.replace(' 2x', ''), 'Chorus:', '♪', '']) assert.ok(naoCantada(x), x);
  for (const x of ['Refrão da minha vida', 'Oh', 'Intro do meu amor']) assert.ok(!naoCantada(x), x);
  const extra = Array.from({ length: 4 }, (_, i) => `Este verso inteiro ${i} nunca foi gravado nesta versão`), r = fazer(['[Verso]', ...LETRA.slice(0, 3), ...extra, ...LETRA.slice(4)], TUDO.map(([t, x], i) => [i > 2 ? t - 9 : t, x]));
  assert.equal(r.tempos[0], null); assert.ok(!r.conferir.includes(0)); perto(r.tempos[1], 5); perto(r.tempos[8], 16); perto(r.tempos[10], 24); cresce(r.tempos);
});
test('letra de outra música é recusada, e sem som não quebra', () => {
  const r = fazer(['Amanhã eu compro um jornal', 'E leio na varanda azul', 'O gato dorme no telhado', 'Ninguém responde o telefone'], TUDO);
  assert.equal(r.serve, false);
  for (const x of [fazer(LETRA, []), sincronizar([], [], { duracao: 10 }), sincronizar(LETRA, palavrasOuvidas(null), { duracao: 0 })]) assert.equal(x.serve, false);
});
test('os tempos crescem e nunca passam do fim', () => {
  const r = fazer(LETRA, TUDO, { duracao: 30 });
  cresce(r.tempos); assert.ok(r.tempos.every((x) => x === null || x < 30));
  assert.deepEqual(emOrdem([1, 5, 3, 9, 40], [2], 30), [1, null, 3, 9, null]);
  assert.deepEqual(emOrdem([1, 8, 3, 9], [], 30), [1, 8, null, 9]);
});

async function cena(t, op = {}) {
  const base = await pastaTemp(t), raiz = path.join(base, 'bib'); await fsp.mkdir(raiz);
  const b = await new Biblioteca({ raiz, lixeira: (p) => fsp.rm(p) }).abrir(), m = await b.adicionarArquivo(await tom(path.join(base, 'a.mp3')), { titulo: 'High Tide', artista: 'Lia Prado', genero: 'Pop', duracao: 60 });
  b.letras = new Letras(b);
  await b.letras.salvar(m.id, { linhas: LETRA, tempos: null, origem: 'colada', idioma: 'en' });
  const avisos = [], pedidos = [];
  const escuta = { temPrograma: async () => true, pronta: async () => op.modelo !== false, palavras: async (o) => { pedidos.push(o.idioma); o.aoProgresso(0.5); if (op.espera) await new Promise((_, n) => o.sinal.addEventListener('abort', () => n(Object.assign(new Error('x'), { codigo: 'cancelado' })))); return { transcricao: fala(...(op.frases ?? TUDO)), voz: voz(5, 9, 13, 25, 29, 33), duracao: 60 }; } };
  return { b, id: m.id, avisos, pedidos, s: new Sincronizador({ bib: () => b, disponivel: () => true, escuta, avisar: (p) => avisos.push(p) }) };
}
const acabar = async (s) => { while (s.trabalhando()) await new Promise((r) => setTimeout(r, 5)); };
test('guarda só os tempos, com o idioma da letra, e desfaz', async (t) => {
  const { b, id, s, avisos, pedidos } = await cena(t, { frases: TUDO.filter((_, i) => i !== 3) });
  await s.comecar(id); await acabar(s);
  const l = await b.letras.ler(id), f = avisos.at(-1);
  assert.deepEqual(l.linhas, LETRA); assert.deepEqual(pedidos, ['en']); assert.equal(l.minha, true);
  assert.deepEqual([f.fim, f.achadas, f.total, l.conferir], ['pronta', 5, 6, [4]]); perto(l.tempos[0], 5);
  // Corrigir uma palavra não perde o tempo das outras, e a marca continua na mesma frase.
  const novas = ['Nova primeira', ...LETRA]; await b.letras.corrigir(id, { linhas: novas, tempos: [null, ...l.tempos] });
  const c = await b.letras.ler(id); assert.deepEqual(c.conferir, [5]); assert.equal(c.tempos[1], l.tempos[0]);
  await assert.rejects(s.desfazer(id), { codigo: 'letra-mudou' });
});
test('desfazer devolve como era, e marcar na mão tira a marca', async (t) => {
  const { b, id, s } = await cena(t);
  await s.comecar(id); await acabar(s); assert.equal(s.estado(id).desfazer, true);
  await s.desfazer(id); assert.equal((await b.letras.ler(id)).tempos, null); assert.equal(s.estado(id).desfazer, false);
  const n = await s.marcar(id, LETRA, { tempos: [1, 2, 3, null, 5, 6, 7], conferir: [5] });
  assert.deepEqual([n.tempos, n.conferir], [[1, 2, 3, null, 5, 6, 7], [5]]);
  await assert.rejects(s.marcar(id, ['outra'], { tempos: [1], conferir: [] }), { codigo: 'letra-mudou' });
});
test('poucas linhas, cancelar e sem modelo não mudam nada', async (t) => {
  const a = await cena(t, { frases: [[5, 'nada disso existe por aqui'], [9, 'outra coisa bem diferente mesmo']] });
  await a.s.comecar(a.id); await acabar(a.s); assert.equal(a.avisos.at(-1).fim, 'poucas'); assert.equal((await a.b.letras.ler(a.id)).tempos, null);
  const c = await cena(t, { espera: true });
  await c.s.comecar(c.id); c.s.parar(c.id); await acabar(c.s); assert.equal(c.avisos.at(-1).fim, 'parada'); assert.equal((await c.b.letras.ler(c.id)).tempos, null);
  const m = await cena(t, { modelo: false }); await assert.rejects(m.s.comecar(m.id), { codigo: 'sem-modelo-escuta' });
});
test('todo aviso da tela usa um desenho que existe', async () => {
  const pasta = new URL('../src/interface/js/', import.meta.url), ler = (n) => fsp.readFile(new URL(n, pasta), 'utf8');
  const tipos = new Set([...(/const VARIA = \{(.*)\};/.exec(await ler('pecas.js'))[1]).matchAll(/(\w+): \[/g)].map((m) => m[1]));
  assert.ok(tipos.size > 3);
  for (const n of (await fsp.readdir(pasta)).filter((x) => x.endsWith('.js'))) for (const m of (await ler(n)).matchAll(/\b(?:aviso|cartao)\('([\w-]+)'/g)) assert.ok(tipos.has(m[1]), `${n}: ${m[1]}`);
});
