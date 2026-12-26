// Tradução no próprio computador, com o Bergamot (o tradutor do Firefox). Roda em um processo separado, de prioridade baixa:
// a música não trava, e a memória volta toda quando ele fecha. Não usa a internet.
// Recebe {modelos: [{de, para, model, lex, vocab}], linhas: [...]} e responde {parte} e {linhas}.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const ALINHA = { model: 256, lex: 64, vocab: 64 };
const CONFIG = { 'beam-size': 1, normalize: '1.0', 'word-penalty': 0, 'max-length-break': 128, 'mini-batch-words': 1024, workspace: 128, 'max-length-factor': '2.0', 'skip-cost': true, 'cpu-threads': 0, quiet: true, 'quiet-translation': true, 'gemm-precision': 'int8shiftAlphaAll', alignment: 'soft' };

function carregar() {
  const pasta = path.join(__dirname, 'bergamot');
  // O arquivo da Mozilla é usado como veio: aqui só pegamos a função que ele cria.
  const loadBergamot = vm.runInThisContext(`(function (window, importScripts, process, require, module, self) {${fs.readFileSync(path.join(pasta, 'bergamot-translator.js'), 'utf8')}\nreturn loadBergamot;})`)(undefined, () => {}, undefined, undefined, undefined, Object.assign(Object.create(globalThis), { location: { href: '' } }));
  return new Promise((ok, falha) => {
    const b = loadBergamot({ INITIAL_MEMORY: 41943040, print: () => {}, printErr: () => {}, onAbort: () => falha(new Error('motor')), onRuntimeInitialized: () => setImmediate(() => ok(b)), wasmBinary: fs.readFileSync(path.join(pasta, 'bergamot-translator.wasm')) });
  });
}
function modelo(b, m) {
  const mem = {};
  for (const [k, n] of Object.entries(ALINHA)) {
    const dados = fs.readFileSync(m[k]);
    mem[k] = new b.AlignedMemory(dados.byteLength, n);
    mem[k].getByteArrayView().set(dados);
  }
  const v = new b.AlignedMemoryList();
  v.push_back(mem.vocab);
  const c = `\n${Object.entries(CONFIG).map(([k, x]) => `            ${k}: ${x}\n`).join('')}            `;
  return new b.TranslationModel(m.de, m.para, c, mem.model, mem.lex, v, null);
}
async function traduzir({ modelos, linhas }, avisar) {
  const b = await carregar(), ms = modelos.map((m) => modelo(b, m)), servico = new b.BlockingService({ cacheSize: 0 });
  const saida = linhas.map(() => ''), vistas = new Map();
  let feitas = 0;
  for (const [i, l] of linhas.entries()) {
    const s = String(l).trim();
    // Linha vazia ou só com sinais fica como está; refrão repetido é traduzido uma vez só.
    if (!/\p{L}/u.test(s)) saida[i] = s;
    else {
      if (!vistas.has(s)) {
        const textos = new b.VectorString(), ops = new b.VectorResponseOptions();
        textos.push_back(s);
        ops.push_back({ qualityScores: false, alignment: false, html: false });
        const r = ms.length === 2 ? servico.translateViaPivoting(ms[0], ms[1], textos, ops) : servico.translate(ms[0], textos, ops);
        vistas.set(s, r.get(0).getTranslatedText().replace(/\s+/g, ' ').trim());
        r.delete(); textos.delete(); ops.delete();
      }
      saida[i] = vistas.get(s);
    }
    avisar(++feitas / linhas.length);
  }
  return saida;
}
module.exports = { traduzir };

if (process.send) {
  try { os.setPriority(10); } catch { /* sem permissão: segue normal */ }
  process.on('disconnect', () => process.exit(0));
  process.once('message', async (p) => {
    try { const linhas = await traduzir(p, (parte) => process.send({ parte })); process.send({ linhas }, () => process.exit(0)); } catch (e) { process.send({ erro: String(e?.message ?? e) }, () => process.exit(1)); }
  });
}
