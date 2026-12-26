import fsp from 'node:fs/promises';
import path from 'node:path';

// Grava em arquivo temporário, força no disco, guarda a cópia anterior e só então renomeia.
export async function gravarSeguro(destino, conteudo, { anterior = null, fs = fsp, tmp = `${destino}.tmp` } = {}) {
  const h = await fs.open(tmp, 'w');
  try {
    await h.writeFile(conteudo);
    await h.sync();
  } finally {
    await h.close();
  }
  if (anterior) {
    try {
      await fs.copyFile(destino, `${anterior}.tmp`);
      await fs.rename(`${anterior}.tmp`, anterior);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  try { await fs.rename(tmp, destino); } catch (e) {
    // O temporário estava em outro disco: grava ao lado.
    if (e.code !== 'EXDEV') throw e;
    await fs.rm(tmp, { force: true });
    await gravarSeguro(destino, conteudo, { fs });
  }
}

export async function existe(p, fs = fsp) {
  try { await fs.lstat(p); return true; } catch { return false; }
}

// Move entre discos sem deixar arquivo pela metade com o nome final. Nunca sobrescreve. Com copiar, a origem fica.
export async function moverSemSobrescrever(origem, destino, fs = fsp, parcial = null, copiar = false) {
  const outro = Boolean(parcial);
  parcial ??= path.join(path.dirname(destino), `.${path.basename(destino).slice(0, 60)}.parcial`);
  try {
    await fs.copyFile(origem, parcial);
    if (await existe(destino, fs)) throw Object.assign(new Error('ja-existe'), { code: 'EEXIST' });
    await fs.rename(parcial, destino);
  } catch (e) {
    await fs.rm(parcial, { force: true });
    if (outro && e.code === 'EXDEV') return moverSemSobrescrever(origem, destino, fs, null, copiar);
    throw e;
  }
  if (!copiar) await fs.rm(origem, { force: true });
}
