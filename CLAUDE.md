@AGENTS.md

# ClientSSH — guia para o Claude

App desktop Electron: cliente SSH, SFTP e SCP 100% local, com cofre cifrado. Interface só em pt-BR.
Responda ao usuário em português do Brasil.

## Antes de mudar qualquer coisa

1. Leia o `SPEC.md`: escopo (§G, §C), interfaces (§I), invariantes (§V), tarefas (§T) e bugs (§B).
2. Siga o `AGENTS.md` (importado acima): ícones, componentes, versões de biblioteca, rede.
3. Mudou comportamento? Atualize o `SPEC.md` no mesmo commit (§I/§V/§T). Bug corrigido ganha linha no §B e, se der, uma invariante nova.

## Documentação

`README.md` (visão geral) e `docs/`: `GUIA.md` (uso), `FAQ.md` (problemas e erros), `SEGURANCA.md` (cofre, formatos, rede), `ARQUITETURA.md` (IPC, fluxos, build). Mudou tela, opção, atalho, mensagem de erro ou formato? Atualize o doc correspondente no mesmo commit.

## Comandos

```bash
npm run dev          # app com recarga
npm test             # node --test em test/**/*.test.mts
npm run typecheck    # main + renderer
npm run build        # typecheck + electron-vite build
npm run dist:mac     # instalador em dist/ (dist:win, dist:linux); nunca publica
npm run licenses     # regenera THIRD_PARTY_LICENSES.md (rode ao mudar dependências)
npm run release      # publica no GitHub: só com pedido explícito do usuário
```

Não há lint. Verificação = `npm test` + `npm run typecheck` (e `npm run build` se mexeu em config ou bundle).

## Arquitetura

- `src/main/`: processo principal. Cofre (`vault.ts`, `crypto.ts`), SSH/SFTP/SCP (`ssh.ts`, `files.ts`, `scp.ts`, `transfers.ts`), host keys (`hostkey.ts`), import/export (`portable.ts`, `sshconfig.ts`), Touch ID (`biometric.ts`), atualização (`updater.ts` + `update-core.ts`), IPC (`ipc.ts`).
- `src/preload/index.ts`: única ponte para a interface (`window.api`). Funções específicas, nunca `ipcRenderer` cru.
- `src/renderer/src/`: React. Estado em Zustand (`store.ts` = cofre/prefs/diálogos, `sessions.ts` = abas, `update.ts`, `transfers.ts`). Componentes de base em `components/ui/` (Radix).
- `src/shared/`: tipos e regras puras usados pelos dois lados.
- Lógica pura fica em arquivo sem import de `electron` para poder ser testada (ex.: `update-core.ts`, `path-input.ts`, `palette-filter.ts`).

## Regras que mais quebram

- **Segredos só no main** (V1): o renderer manda senha/chave para salvar, nunca recebe de volta (só `hasPassword`/`hasKey`).
- **Rede** (V11): só sockets SSH abertos pelo usuário e `github.com` para atualização. Nada de CDN, fetch no renderer ou telemetria.
- **Keychain** (V18, B4): nunca chame `safeStorage` em status ou na abertura do app; no Mac isso abre um pedido do sistema e trava o main. Só ao ligar o Touch ID ou destrancar com ele.
- **Cofre**: gravação sempre por `atomicWrite`; trocar senha/recuperação mexe só nos slots, nunca na chave de dados (V15).
- **Atualização** (V19): listener de `error` sempre registrado, `downloadPromise` sempre com catch, nunca reiniciar sem o usuário confirmar.
- **Instância única** (V20): não remova o `requestSingleInstanceLock`.
- Toda dependência nova: `npm view <pacote> version`, última estável, depois `npm run licenses`.

## Testar o app de verdade

- Nunca use o cofre real do usuário. Abra uma instância isolada com `HOME` e `--user-data-dir` num diretório temporário, e `--remote-debugging-port` para dirigir pela CDP.
- O terminal usa WebGL: o texto do xterm não aparece no DOM, confira por screenshot.
- O convite do tour também é `role=dialog`; ao procurar diálogos, pegue o último.
- Depois de `npm run build`, reinicie o Electron: o reload mantém o CSS antigo.
- Servidor SSH de teste que regenera a host key a cada início dispara o alerta de chave trocada; use "Substituir chave e conectar".

## Commits

- Mensagem curta no estilo Conventional Commits, citando a tarefa/invariante quando houver (`T22`, `V19`).
- Não faça commit, push ou release sem o usuário pedir.
