# Como contribuir

Obrigado por querer ajudar! Não precisa saber programar: contar um erro ou testar em outro ambiente já ajuda muito.

## Contar um erro

Abra um [relato](https://github.com/Mendes-Cejota/medusa-player/issues/new/choose) com a versão do app, a sua distribuição, o ambiente e o que aconteceu. Não envie músicas, letras completas nem caminhos com o seu nome.

## Mexer no código

1. Tenha Node.js 22.12 ou mais novo, `curl` e `tar`.
2. Rode `npm install` e `npm start`. Na primeira vez, os programas auxiliares são baixados e conferidos.
3. Rode `npm run teste` antes de enviar.

O código está em português simples, sem framework e sem etapa de compilação. Prefira mudanças pequenas, uma por pedido.

- Todo texto da tela existe em português, inglês e espanhol, em `src/interface/idiomas/`. Um teste confere se falta algum.
- A janela nunca acessa a internet nem o disco. Quem faz isso é o processo principal, em `src/principal/`.
- Nenhum teste pode usar a biblioteca de verdade: crie uma pasta temporária.
- Não envie músicas, letras, senhas nem artes de outras pessoas.

Ao contribuir, você aceita que o seu código use a licença [GPL-3.0](LICENSE). A arte segue o [ARTE.md](ARTE.md).
