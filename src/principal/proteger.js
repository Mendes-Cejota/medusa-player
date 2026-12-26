// Roda antes de todo o resto do app. Depois de uma atualização feita ao fechar, vigia a primeira abertura.
import { app } from 'electron';
import { modo, lugares, pastaDados } from './onde.js';
import { protegerAbertura } from './atualizar.js';

const vale = modo() === 'instalado' && !process.argv.includes('--conferir') && !process.env.MEDUSA_CONFIRMAR;
export const vigiado = vale && protegerAbertura({ l: lugares(), dados: pastaDados(process.env, app.getAppPath()), versao: app.getVersion() });
