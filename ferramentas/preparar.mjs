// Baixa os programas auxiliares (ffmpeg, yt-dlp e whisper.cpp) que não ficam no repositório. Confere a soma antes de abrir.
import fs from 'node:fs'; import fsp from 'node:fs/promises'; import path from 'node:path'; import os from 'node:os';
import { createHash } from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { Readable } from 'node:stream'; import { pipeline } from 'node:stream/promises';
const { arquivo, sha256, versao } = JSON.parse(fs.readFileSync(new URL('./componentes.json', import.meta.url), 'utf8'));
const RAIZ = path.resolve(import.meta.dirname, '..'), PRONTO = path.join(RAIZ, 'binarios/.completo');
if (fs.existsSync(path.join(RAIZ, 'binarios/ffmpeg/ffmpeg')) && !process.argv.includes('--de-novo')) process.exit(0);
const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'medusa-componentes-')), destino = path.join(tmp, arquivo);
try {
  const url = `${process.env.MEDUSA_COMPONENTES ?? `https://github.com/Mendes-Cejota/medusa-player/releases/download/${versao}`}/${arquivo}`;
  console.log(`Baixando ${arquivo} (uma vez só)...`);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`o site respondeu ${r.status}`);
  await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(destino));
  const soma = createHash('sha256'); await pipeline(fs.createReadStream(destino), soma);
  if (soma.digest('hex') !== sha256) throw new Error('a soma não confere, então o arquivo foi descartado');
  execFileSync('tar', ['-xJf', destino, '-C', RAIZ], { stdio: 'inherit' });
  await fsp.writeFile(PRONTO, `${sha256}\n`);
  console.log('Pronto.');
} catch (e) { console.error(`Não consegui preparar os programas auxiliares: ${e.message}`); process.exitCode = 1; } finally { await fsp.rm(tmp, { recursive: true, force: true }); }
