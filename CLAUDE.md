# Medusa Player: guia para continuar o trabalho

Player de música para Linux, em Electron, distribuído em AppImage. Toca músicas do computador, baixa por link (yt-dlp e ffmpeg), organiza por gênero, álbum e playlist, procura e traduz letras, tem mixer 8D, temas, uma bolinha na borda da tela e instalador próprio.

Fale em português do Brasil, em linguagem simples: quem pede as mudanças não é programador.

## Estrutura

| Pasta | O que tem |
|---|---|
| `src/entrada.js` | Primeiro arquivo a rodar. Decide entre app, instalador e conferência. |
| `src/principal/` | Processo principal: `main.js` (ligações), `biblioteca.js`, `config.js`, `atualizar.js`, `playlists.js` (lê a playlist e entrega à fila), `protocolo.js` (`medusa://`), `preload.cjs` (o que a janela pode pedir). |
| `src/download/` | `link.js` (entende o que foi colado), `youtube.js` (yt-dlp), `lista.js` (lê playlists), `generos.js` (sugestão de gênero e MusicBrainz), `fila.js` (baixa e continua de onde parou). |
| `src/letras/`, `src/tradutor/` | Procura, escuta e tradução de letras. |
| `src/instalador/` | Instalar, atualizar por cima e desinstalar. |
| `src/interface/` | A janela: `js/`, `css/app.css` e os textos em `idiomas/`. |
| `src/interface/arte/dancas/` | As danças da Medusa: 144 quadros de 480×480 em três folhas por dança. `js/dancas.js` faz as contas, `js/preparo-dancas.js` prepara os quadros e `js/fundo.js` desenha. |
| `testes/` | Testes automáticos. `testes/playlists/` guarda respostas gravadas dos sites, com nomes inventados. |
| `ferramentas/` | Baixa os programas auxiliares e ajusta o pacote. |

## Comandos

Precisa de Node.js 22.12 ou mais novo.

- `npm install`: dependências, só dentro do projeto.
- `npm start`: abre em desenvolvimento.
- `npm run teste`: todos os testes.
- `npm run appimage`: gera `saida/MedusaPlayer-<versão>.AppImage` e `saida/latest-linux.yml`. Não publica nada.

## Regras

- O que não foi pedido continua como está. Não refaça o que funciona.
- Não instale nada no sistema. Nada de `sudo`, gerenciador de pacotes, `pip` nem `npm -g`.
- Nunca teste na biblioteca de quem usa o computador, nem atualize a instalação da pessoa. Use uma pasta pessoal temporária. `MEDUSA_DADOS` muda a pasta de dados.
- Todo texto novo existe em português, inglês e espanhol. Um teste compara as três listas.
- A janela não acessa a internet nem o disco. Só o processo principal.
- Não tente burlar bloqueio de site. Se ele pedir para esperar, o app espera. Não peça senha nem cookies.
- MusicBrainz: no máximo um pedido por segundo, app identificado no `User-Agent` e resposta guardada.
- O gênero que a pessoa escolheu nunca é trocado por uma sugestão. Na dúvida, use Geral.
- Nenhum arquivo pela metade na biblioteca.
- Os GIFs de fundo de uso pessoal, músicas, letras, dados pessoais e segredos nunca vão para o GitHub nem para o AppImage.
- Não simule resultado nem diga que testou o que não testou.
- Trabalhe em um ramo separado e registre cada parte no Git local.

## Atualização

- O app lê o `latest-linux.yml` da versão mais recente no GitHub e confere a soma do arquivo.
- A versão nova é testada antes da troca. O nome do arquivo instalado não muda, e a anterior fica ao lado como `.anterior`. Se a nova não abrir, a anterior volta.
- `MEDUSA_ATUALIZACOES=http://127.0.0.1:<porta>/` aponta para um servidor local, só para testes.
- Quem usa a versão publicada só recebe a próxima por esse caminho. Teste sempre da versão publicada para a nova.

## Publicar

Só depois de a pessoa autorizar **aquela versão**, com o AppImage já visto por ela.

1. Mude a versão em `package.json` e `package-lock.json`. Escreva `NOVIDADES.md` nos três idiomas: é o texto do GitHub e do botão de atualizar.
2. Rode todos os testes, gere o AppImage e confira que não há GIF pessoal, dado pessoal nem segredo no pacote.
3. Atualize os três READMEs, o `CHANGELOG.md` e o `CREDITOS.md`.
4. Junte o ramo ao `main`, envie sem `--force` e marque `v<versão>`.
5. Crie a versão como rascunho com o AppImage, o `latest-linux.yml` e o `SHA256SUMS`. Confira os três e publique.
6. Em uma pasta pessoal temporária, abra a versão publicada anterior e confirme que Procurar atualização encontra, baixa e abre a nova.

Nunca apague a versão 1.1.2: `ferramentas/componentes.json` baixa dela os programas auxiliares.
