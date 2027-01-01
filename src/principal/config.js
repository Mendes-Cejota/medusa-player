import fsp from 'node:fs/promises';
import fs from 'node:fs';
import path from 'node:path';
import { gravarSeguro } from './arquivos.js';

const PADRAO = {
  idioma: null, tema: 'Medusa Noite', claro: false, cor: -1, fundo: 'Flores', embacado: 4, escurecer: 20, formato: 'mp3', volume: 0.7,
  bibliotecas: [], atual: null, sessoes: {}, menu: {}, janela: null, botoes: null, bolinha: null,
  monitor: null, // null: ainda não perguntado; 'principal'; ou a identificação do monitor (ver monitores.js)
 
  ouvinte: 'miku', cabelo: 'tema', animacao: 'parado', quantos: 'medio', unica: null, dicaUnica: false, aoPausar: 'tudo', medusaTocando: true, ultimaDanca: null, bandeja: true, semBolinha: false, fundoBolinha: 'tema', gif: null,
  letraBusca: true, letraModo: 'dupla', letraPara: null, letraAberta: true, ouvirLetra: null, modeloEscuta: null,
  introducao: null, // 'nova' (primeira vez), 'anterior' (veio de outra versão) ou 'vista'
  atualizarSozinho: true,
  moduloSozinho: true, // o módulo de download, uma vez por dia
  seBloquear: 'perguntar', // se o YouTube bloquear: 'perguntar', 'sozinho' (procura no SoundCloud) ou 'esperar'
  modulo: {}, // quando conferiu e a versão que não abriu
  iconeSistema: 'auto', iconeMeu: null, iconeV: 0, // 'auto', uma das logos do app ou 'minha'
  atualizacao: {}, // quando procurou, versão adiada e versão que não abriu
  aoAbrir: null // "Abrir com": null pergunta; 'tocar' ou 'importar'
};

export class Config {
  constructor(pasta) {
    this.arquivo = path.join(pasta, 'config.json');
    let d = {};
    this.nova = false;
    try { d = JSON.parse(fs.readFileSync(this.arquivo, 'utf8')); } catch { this.nova = true; }
    this.d = { ...structuredClone(PADRAO), ...d };
    delete this.d.setinhaY;
    this.d.introducao ??= this.nova ? 'nova' : 'anterior';
    // Até a 1.1.0 ficava só o nome dado pelo ambiente, que em outro ambiente não vale. Serve apenas para sugerir.
    this.telaAntiga = this.d.bolinha?.tela ?? null;
    // Os GIFs 7 e 8 saíram na 1.0.1: quem usava passa para Parado.
    if (/^gif[78]$/.test(this.d.animacao)) this.d.animacao = 'parado';
    this.d.bolinha = { lado: 'dir', y: 0.5, lembrar: false, ...this.d.bolinha };
    delete this.d.bolinha.tela;
    // "Só a capa" virou o botão de minimizar, que é lembrado à parte.
    if (this.d.letraModo === 'capa') Object.assign(this.d, { letraModo: 'dupla', letraAberta: false });
    this._vez = Promise.resolve();
  }

  mudar(parte) { Object.assign(this.d, parte); this.guardar(); }

  guardar() {
    clearTimeout(this._t);
    this._t = setTimeout(() => this.agora(), 400);
  }

  agora() {
    clearTimeout(this._t);
    this._vez = this._vez.then(() => gravarSeguro(this.arquivo, JSON.stringify(this.d, null, 1))).catch((e) => console.error('config', e.message));
    return this._vez;
  }

  agoraMesmo() { try { fs.writeFileSync(`${this.arquivo}.tmp`, JSON.stringify(this.d, null, 1)); fs.renameSync(`${this.arquivo}.tmp`, this.arquivo); } catch { /* disco cheio */ } }
}
