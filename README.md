# ITO — Competitivo

Jogo de cartas multiplayer no navegador, inspirado na mecânica do ITO, em versão competitiva:
cada jogador recebe um número secreto de 1 a 100, escreve uma dica sobre o tema da rodada e
todos tentam adivinhar **quem escreveu cada dica** e **a ordem dos números**. Vence quem chegar
primeiro a **10 pontos**.

## Como jogar

Abra o `index.html` no navegador (ou o link do GitHub Pages), crie uma sala e compartilhe o código.
São de 2 a 10 jogadores, cada um no próprio celular ou computador.

## Estrutura

```
index.html              estrutura das telas e carregamento dos scripts
backend/                dados e regras (sem interface)
  firebase.js           configuração do Firebase Realtime Database
  rooms.js              toda leitura/escrita das salas
  game/rules.js         meta de pontos, pontuação e sorteio da rodada
  game/themes.js        banco de 200 temas
  game/rng.js           sorteio com semente
frontend/               interface
  css/styles.css
  js/ui.js              estado da tela e utilidades
  js/router.js          leva cada jogador à tela certa conforme o status da sala
  js/screens/           um arquivo por tela
```

Não há etapa de build: os scripts são carregados diretamente pelo `index.html`.
