const { contextBridge, ipcRenderer } = require('electron');
const pedir = (c) => (...a) => ipcRenderer.invoke(`inst:${c}`, ...a);
contextBridge.exposeInMainWorld('instalador', {
  estado: pedir('estado'), lugares: pedir('lugares'), pasta: pedir('pasta'), pastaApp: pedir('pasta-app'), instalar: pedir('instalar'), soUsar: pedir('so-usar'), abrir: pedir('abrir'), fechar: pedir('fechar'),
  aoMonitores: (f) => { ipcRenderer.on('monitores', (_e, m) => f(m)); },
  aoProgresso: (f) => { ipcRenderer.on('progresso', (_e, p) => f(p)); }
});
