// Um arquivo só: sem instalar, abre o instalador. Instalado, abre o player.
import './principal/proteger.js';
import { app } from 'electron';
import { modo, jaInstalado, lugares } from './principal/onde.js';
import { abrirSolto } from './principal/processos.js';

const tem = (x) => process.argv.includes(x);
if (process.env.MEDUSA_INSTALADOR_ENSAIO && !app.isPackaged) await import('./instalador/principal.js');
else if (modo() !== 'solto' || tem('--so-usar') || tem('--conferir')) await import('./principal/main.js');
else if (jaInstalado() && !tem('--instalador')) {
  try { await abrirSolto(lugares().appimage, process.argv.slice(1).filter((a) => !a.startsWith('--'))); app.exit(0); } catch { await import('./instalador/principal.js'); }
} else await import('./instalador/principal.js');
