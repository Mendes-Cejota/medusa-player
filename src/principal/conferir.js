// Teste feito pelo instalador no arquivo já instalado: abre, mostra a bolinha por um instante e ouve a saída do mixer.
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
export async function conferir({ janelas, mandar, ipcMain, sair }) {
  const passo = (n) => process.stdout.write(`MEDUSA-PASSO ${n}\n`);
  const r = { som: false, bolinha: false };
  passo(1);
  try {
    await janelas.comecarNaBolinha();
    passo(2);
    await dormir(900);
    const b = janelas.seta.getBounds();
    r.bolinha = janelas.seta.isVisible() && b.width > 0 && b.height > 0 && (await janelas.seta.webContents.executeJavaScript("Boolean(document.querySelector('.bola,.gavetinha'))"));
    passo(3);
    const nivel = await new Promise((ok) => {
      ipcMain.once('conferido', (_e, n) => ok(Number(n) || 0));
      setTimeout(() => ok(0), 9000);
      mandar('comando', 'conferir');
    });
    r.som = nivel > 0.0005;
    r.nivel = nivel;
    passo(4);
  } catch (e) { r.erro = e.message; }
  await new Promise((ok) => process.stdout.write(`MEDUSA-FIM ${JSON.stringify(r)}\n`, ok));
  await sair();
}
