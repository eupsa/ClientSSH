# Regras para agentes — ClientSSH

Leia `SPEC.md` antes de qualquer mudança. Ele é a fonte de verdade do escopo (§G, §C, §I), das invariantes (§V) e das tarefas (§T).

## Ícones

- Ícones sempre **sem background**: nada de círculo, quadrado, "chip" ou fundo colorido atrás do ícone.
- Use `lucide-react` direto, com `currentColor` herdando a cor do texto. Destaque de estado vem da cor do traço ou da opacidade, nunca de um fundo.
- Botões só de ícone (`variant="ghost"`) podem ter hover sutil no botão inteiro, mas o ícone em repouso fica sem fundo.

## Versões de bibliotecas

- Toda lib nova ou atualizada entra na **última versão estável**. Confira antes com `npm view <pacote> version` em vez de confiar na memória.
- Só use uma versão mais antiga se a mais nova for incompatível (peer dependency, versão do Electron/Node, bug conhecido). Nesse caso, registre o motivo num comentário no `package.json` do PR ou na descrição do commit.
- Nada de versões beta, rc ou canary, salvo pedido explícito.
- Depois de instalar, rode o build e os testes para confirmar a compatibilidade.

## Gerais

- Sem servidor e sem chamadas de rede além das conexões SSH abertas pelo usuário (SPEC §C1, §V11).
- Segredos ficam só no processo main (SPEC §V1).
- Interface só em pt-BR.
