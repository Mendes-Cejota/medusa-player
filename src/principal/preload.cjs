const { contextBridge, ipcRenderer } = require('electron');
const pedir = (canal) => (...a) => ipcRenderer.invoke(canal, ...a);
const ouvir = (canal) => (f) => { const g = (_e, ...a) => f(...a); ipcRenderer.on(canal, g); return () => ipcRenderer.removeListener(canal, g); };

contextBridge.exposeInMainWorld('medusa', {
  inicio: pedir('inicio'),
  config: pedir('config'),
  sessao: (s) => ipcRenderer.send('sessao', s),
  janela: pedir('janela'),
  sair: pedir('sair'),
  abrirInstalador: pedir('abrir-instalador'),
  tocando: (e) => ipcRenderer.send('tocando', e),
  comando: (c, v) => ipcRenderer.send('comando', c, v),
  menuBolinha: () => ipcRenderer.send('menu-bolinha'),
  arrastar: (d) => ipcRenderer.send('arrastar', d),
  moverApp: (d) => ipcRenderer.send('mover-app', d),
  devolverFoco: (dentro) => ipcRenderer.send('devolver-foco', dentro),
  segurarClique: () => ipcRenderer.send('segurar-clique'),
  mixer: (d) => ipcRenderer.send('mixer', d),
  monitores: { listar: pedir('monitores'), usar: pedir('monitores:usar') },
  lugares: { estado: pedir('lugares:estado'), pasta: pedir('lugares:pasta'), salvar: pedir('lugares:salvar') },
  saidaDeSom: pedir('saida-de-som'),
  biblioteca: {
    escolher: pedir('bib:escolher'), usar: pedir('bib:usar'), usarDisco: pedir('bib:usar-disco'), exemplo: pedir('bib:exemplo'), importar: pedir('bib:importar'),
    criar: pedir('bib:criar'), juntar: pedir('bib:juntar'), tirar: pedir('bib:tirar'), renomear: pedir('bib:renomear'), apagar: pedir('bib:apagar'),
    favoritar: pedir('bib:favoritar'), tocou: pedir('bib:tocou'), remover: pedir('bib:remover'), mostrar: pedir('bib:mostrar'), organizar: pedir('bib:organizar'), numerar: pedir('bib:numerar'), desfazer: pedir('bib:desfazer')
  },
  artistas: { renomear: pedir('artistas:renomear'), sincronizar: pedir('artistas:sincronizar'), desfazer: pedir('artistas:desfazer'), naoSao: pedir('artistas:nao-sao'), regra: pedir('artistas:regra'), escolher: pedir('artistas:escolher'), gravar: pedir('artistas:gravar'), repetida: pedir('artistas:repetida'), foto: pedir('artistas:foto'), abrirImagem: pedir('artistas:imagem'), imagemDoLink: pedir('artistas:imagem-link'), pararImagem: pedir('artistas:imagem-parar') },
  fotos: { ver: pedir('fotos:ver'), procurar: pedir('fotos:procurar'), usar: pedir('fotos:usar'), pular: pedir('fotos:pular'), cancelar: pedir('fotos:cancelar'), fechar: pedir('fotos:fechar'), depois: pedir('fotos:depois'), retomar: pedir('fotos:retomar') },
  discos: { listar: pedir('discos:listar'), montar: pedir('discos:montar') },
  baixar: { info: pedir('baixar:info'), comecar: pedir('baixar:comecar'), cancelar: pedir('baixar:cancelar'), descartar: pedir('baixar:descartar'), modulo: pedir('baixar:modulo'), atualizar: pedir('baixar:atualizar'), registro: pedir('baixar:registro') },
  lista: { entrada: pedir('lista:entrada'), ler: pedir('lista:ler'), opcoes: pedir('lista:opcoes'), trocar: pedir('lista:trocar'), pausar: pedir('lista:pausar'), trecho: pedir('lista:trecho'), cancelar: pedir('lista:cancelar'), comecar: pedir('lista:comecar') },
  fila: { ver: pedir('fila:ver'), genero: pedir('fila:genero'), pausar: pedir('fila:pausar'), continuar: pedir('fila:continuar'), cancelar: pedir('fila:cancelar'), denovo: pedir('fila:denovo'), dispensar: pedir('fila:dispensar') },
  letra: { ler: pedir('letra:ler'), procurar: pedir('letra:procurar'), salvar: pedir('letra:salvar'), corrigir: pedir('letra:corrigir'), idioma: pedir('letra:idioma'), ajustar: pedir('letra:ajustar'), apagar: pedir('letra:apagar'), arquivo: pedir('letra:arquivo'), traduzir: pedir('letra:traduzir'), abrir: pedir('letra:abrir'), achar: pedir('letra:achar'), parar: pedir('letra:parar'), todas: pedir('letra:todas'), google: pedir('letra:google'), copiada: pedir('letra:copiada') },
  escuta: { estado: pedir('escuta:estado'), baixar: pedir('escuta:baixar'), cancelar: pedir('escuta:cancelar'), apagar: pedir('escuta:apagar') },
  tradutor: { estado: pedir('tradutor:estado'), falta: pedir('tradutor:falta'), baixar: pedir('tradutor:baixar'), cancelar: pedir('tradutor:cancelar'), apagar: pedir('tradutor:apagar') },
  deFora: { pegar: pedir('fora:pegar'), importar: pedir('fora:importar'), cancelar: pedir('fora:cancelar') },
  clipe: { baixar: pedir('clipe:baixar'), usar: pedir('clipe:usar'), soltar: pedir('clipe:soltar') },
  capaviva: { por: pedir('capaviva:por'), escolher: pedir('capaviva:escolher'), quadro: pedir('capaviva:quadro'), preparar: pedir('capaviva:preparar'), cancelar: pedir('capaviva:cancelar') },
  ritmo: pedir('ritmo'),
  creditos: pedir('creditos'),
  abrirCriador: pedir('abrir-criador'),
  conferido: (n) => ipcRenderer.send('conferido', n),
  gif: { escolher: pedir('gif:escolher'), usar: pedir('gif:usar'), desistir: pedir('gif:desistir') },
  atualizar: { procurar: pedir('atualizar:procurar'), tudo: pedir('atualizar:tudo'), estado: pedir('atualizar:estado'), novidade: pedir('atualizar:novidade'), depois: pedir('atualizar:depois'), reabrir: pedir('atualizar:reabrir'), pagina: pedir('atualizar:pagina') },
  desinstalar: { lista: pedir('desinstalar:lista'), fazer: pedir('desinstalar:fazer') },
  papel: { escolher: pedir('papel:escolher') },
  ao: { atualizacao: ouvir('atualizacao'), deFora: ouvir('de-fora'), biblioteca: ouvir('biblioteca'), discos: ouvir('discos'), discoSaiu: ouvir('disco-saiu'), discoVoltou: ouvir('disco-voltou'), progresso: ouvir('progresso'), fone: ouvir('fone'), comando: ouvir('comando'), tocando: ouvir('tocando'), estagio: ouvir('estagio'), perguntarLugar: ouvir('perguntar-lugar'), perguntarSair: ouvir('perguntar-sair'), mover: ouvir('mover'), visivel: ouvir('visivel'), aparencia: ouvir('aparencia'), monitores: ouvir('monitores') }
});
