// Liga o player ao motor do Medusa Mixer e guarda os ajustes. O arquivo de música nunca muda.
import { E, avisar } from './nucleo.js';
import { criarMixer, ESTILOS, batidaExemplo } from './motor-mixer.js';

export { ESTILOS };
export const FAIXAS = ['grave', 'batida', 'corpo', 'voz', 'brilho'], EFEITOS = ['soco', 'vinil', 'ambiente'];
let ctx, motor, ganho, medida, exemplo = null, musicaId = null, dormir = null, soando = () => false;

// Um contexto e uma fonte só. O volume do player fica depois do mixer, separado dele.
export function ligarSom(som, tocando) {
  soando = tocando;
  ctx = new AudioContext({ latencyHint: 'playback' });
  ganho = ctx.createGain();
  medida = ctx.createAnalyser();
  motor = criarMixer(ctx, ganho);
  ganho.connect(medida);
  medida.connect(ctx.destination);
  ctx.createMediaElementSource(som).connect(motor.entrada);
}
export const volumeSaida = (v) => ganho.gain.setTargetAtTime(v, ctx.currentTime, 0.015);
export async function acordar() { clearTimeout(dormir); if (ctx.state !== 'running') await ctx.resume(); }
// Sem música, o motor descansa e não gasta processador.
export function descansar() { clearTimeout(dormir); dormir = setTimeout(() => { if (!exemplo && !soando()) ctx.suspend(); }, 1500); }
export const volta = () => motor.volta();
// Tempo entre o player marcar um instante e ele sair na caixa de som.
export const atraso = () => { const s = (ctx.baseLatency || 0) + (ctx.outputLatency || 0); return Number.isFinite(s) ? Math.min(1, s) : 0; };
export const rodando = () => ctx.state === 'running' && (exemplo !== null || soando());
// Nível real que sai do mixer, para os testes.
export function nivel() { const b = new Float32Array(medida.fftSize); medida.getFloatTimeDomainData(b); return Math.sqrt(b.reduce((s, x) => s + x * x, 0) / b.length); }

const M = () => E.mixer;
export const soNesta = () => Boolean(musicaId && Object.hasOwn(M().musicas, musicaId));
export const ajuste = () => (soNesta() ? M().musicas[musicaId] : M().geral);
export const temMusica = () => musicaId !== null;
export function aplicar() { motor.ajustar({ ...ajuste(), ligado: M().ligado }); }
function guardar() { aplicar(); window.medusa.mixer(M()); }
export function trocarMusica(id) { if (id === musicaId) return; musicaId = id ?? null; aplicar(); avisar('mixer'); }

export function mudar(v, { mistura = false } = {}) {
  const a = ajuste();
  Object.assign(a, v);
  if (mistura) { a.estilo = 'Minha mistura'; M().minha = { ...a }; }
  guardar();
}
export function estilo(nome) {
  const s = M().minhas.find((m) => `s:${m.id}` === nome);
  const { giro, tempo } = ajuste();
  if (s) mudar({ ...s.ajuste, estilo: nome });
  else if (ESTILOS[nome]) mudar({ ...ESTILOS[nome], estilo: nome });
  else mudar({ ...(M().minha ?? ajuste()), giro, tempo, estilo: 'Minha mistura' });
}
export function ligar(sim) { M().ligado = sim; guardar(); }
// "Só nesta música" cria um ajuste dela. "Todas" leva o ajuste atual para todas.
export function usarEm(so) {
  if (!musicaId || so === soNesta()) return;
  if (so) M().musicas[musicaId] = { ...M().geral };
  else { M().geral = { ...M().musicas[musicaId] }; delete M().musicas[musicaId]; }
  guardar();
}
export function salvar(nome) {
  const id = Math.random().toString(36).slice(2, 10);
  M().minhas.push({ id, nome, ajuste: { ...ajuste(), estilo: `s:${id}` } });
  mudar({ estilo: `s:${id}` });
}
export function renomear(id, nome) { M().minhas.find((m) => m.id === id).nome = nome; guardar(); }
export function apagar(id) {
  M().minhas = M().minhas.filter((m) => m.id !== id);
  for (const a of [M().geral, ...Object.values(M().musicas)]) if (a.estilo === `s:${id}`) a.estilo = 'Minha mistura';
  guardar();
}
export function avisou() { M().avisouFone = true; guardar(); }

export const exemploTocando = () => exemplo !== null;
export async function ouvirExemplo() {
  if (exemplo) return pararExemplo();
  exemplo = ctx.createBufferSource();
  exemplo.buffer = batidaExemplo(ctx);
  exemplo.loop = true;
  exemplo.connect(motor.entrada);
  await acordar();
  exemplo?.start(ctx.currentTime + 0.1);
  avisar('mixer');
}
export function pararExemplo() {
  if (!exemplo) return;
  try { exemplo.stop(); } catch { /* ainda não começou */ }
  exemplo.disconnect();
  exemplo = null;
  descansar();
  avisar('mixer');
}
