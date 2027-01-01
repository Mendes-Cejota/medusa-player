// As logos que vão dentro do app, pelo ID exato do os-release. De onde veio cada uma e a licença: CREDITOS.md.
export const LOGOS = { bazzite: 'Bazzite', calculate: 'Calculate Linux', debian: 'Debian', elementary: 'elementary OS', endeavouros: 'EndeavourOS', gentoo: 'Gentoo', linuxmint: 'Linux Mint', nixos: 'NixOS', pop: 'Pop!_OS', void: 'Void Linux' };
export const PINGUIM = 'pinguim';
export const arteDe = (id) => `arte/distros/${id}.svg`;
/** 'auto', 'minha' (uma imagem da pessoa) ou uma das logos do app. */
export const iconeValido = (v) => v === 'auto' || v === 'minha' || v === PINGUIM || Object.hasOwn(LOGOS, v);
