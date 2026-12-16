# jogo-sdk · Codex

O contrato entre o RoqueOS e um jogo. Leia o README e `src/contrato.js` antes de mudar
qualquer coisa: mudar a forma de uma capacidade é versão nova do contrato e alcança o
`roqueos-front` e todos os jogos da organização roqueos-games.

- Documentação: comece por `docs/INDEX.md` (inglês principal, par em `docs/pt-BR/`).
- Gate: `yarn verificar` (o mesmo do CI e do pre-push).
- Toda regra nova vem com teste que reprova sem ela.
- Sem script de instalação no package.json; sem dependência de runtime.
- Português do Brasil no código e nos commits.

## Servidores de jogos na Zero

Desde 13/12/2026, qualquer deploy de servidor de jogo, inclusive teste, usa exclusivamente SSH `agentes` (hostname `acemagic-zero`). Conferir a chave SSH fixada, o hostname, o ambiente e o projeto antes de gravar. Em caso de divergência, parar. Nunca publicar na `acemagic-two` ou em `servidor2`, nem como alternativa. Instruções anteriores sobre esses destinos são históricas. Preservar os processos de distribuição de jogos estáticos, SDK e catálogo. Esta regra não autoriza publicar.
