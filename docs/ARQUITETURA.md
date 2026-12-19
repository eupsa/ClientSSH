# Arquitetura

Para quem vai mexer no código. Regras de código e interface: [`AGENTS.md`](../AGENTS.md). Escopo, invariantes e tarefas: [`SPEC.md`](../SPEC.md).

## Visão geral

```text
┌──────────────────────────── processo main (Node) ────────────────────────────┐
│ vault.ts + crypto.ts    cofre CSSHV2, scrypt, AES-256-GCM, gravação atômica │
│ ssh.ts                  sessões SSH (ssh2), host key, keepalive              │
│ files.ts / scp.ts       SFTP e SCP;  transfers.ts  fila de transferências    │
│ portable.ts             export/import .clientssh                             │
│ sshconfig.ts            leitura do ~/.ssh/config                             │
│ biometric.ts            Touch ID (safeStorage)                               │
│ updater.ts              atualização via GitHub releases                      │
│ ipc.ts                  todos os handlers IPC, auto-lock, lock ao dormir     │
└──────────────────────────────────┬───────────────────────────────────────────┘
                                   │ IPC tipado (contextBridge)
┌──────────────── preload/index.ts ┴──── window.api ───────────────────────────┐
└──────────────────────────────────┬───────────────────────────────────────────┘
┌──────────────────────── renderer (React, sandbox) ───────────────────────────┐
│ store.ts      fase do cofre, conexões, prefs, diálogos (Zustand)             │
│ sessions.ts   abas, status das sessões                                       │
│ transfers.ts  fila na interface;  update.ts  estado da atualização           │
│ components/   telas;  components/ui/  base Radix no visual do app            │
└──────────────────────────────────────────────────────────────────────────────┘
```

Segredos (senhas, chaves, passphrases, chave do cofre) **nunca** atravessam para o renderer. A interface manda um segredo para salvar e recebe só `hasPassword`/`hasKey`.

## Pastas

| Caminho | Conteúdo |
|---|---|
| `src/main/` | Processo principal |
| `src/preload/` | `window.api`, a única ponte |
| `src/renderer/src/` | Interface React |
| `src/shared/` | Tipos e regras puras dos dois lados (prefs, erros, update) |
| `test/` | Testes `node --test` em TypeScript (`*.test.mts`) |
| `build/` | Ícone e artes do DMG e do instalador NSIS |
| `resources/` | Recursos usados em runtime |
| `scripts/` | `release.sh`, `licenses.mjs` |

## IPC

Terminal com controle de fluxo (`flow.ts`): o renderer manda `ssh:ack` a cada 64 KiB que o xterm processou; com mais de 512 KiB sem ack o main pausa o stream SSH e retoma abaixo de 128 KiB. Saída enorme (`cat` de arquivo grande) não trava a interface.

Todo canal tem handler no main que valida a entrada e confere o remetente (`guardIpc` em `index.ts` + `sender.ts`: só a página do renderer). Respostas de operações usam `Result<T>` (`{ ok: true, value } | { ok: false, error: ErrorCode }`).

| Grupo | Canais |
|---|---|
| Cofre | `vault:status`, `vault:create`, `vault:unlock`, `vault:unlockBio`, `vault:lock`, `vault:changePassword`, `vault:newRecovery`, `vault:recover`, `vault:reset`, `vault:setBio`, `vault:activity`; evento `vault:locked` |
| Conexões | `conn:list`, `conn:save`, `conn:delete`, `conn:saveGroup`, `conn:deleteGroup`, `conn:pickKey` |
| SSH | `ssh:open`, `ssh:write`, `ssh:ack`, `ssh:resize`, `ssh:close`, `ssh:hostkeyAnswer`; eventos `ssh:data`, `ssh:status` (com `retry` em queda de rede), `ssh:hostkey` |
| Arquivos | `local:home`, `local:list`, `local:mkdir`, `local:rename`, `local:trash`, `sftp:home`, `sftp:list`, `sftp:mkdir`, `sftp:rename`, `sftp:rm`, `sftp:chmod`, `scp:home` |
| Transferências | `transfer:enqueue`, `transfer:list`, `transfer:clear`; evento `transfer:update` |
| Import/export | `io:export`, `io:pickImport`, `io:previewImport`, `io:applyImport`, `io:cancelImport`, `sshcfg:preview`, `sshcfg:import` |
| Autocompletar | `ac:history`, `ac:add` (filtra segredo de novo no main), `ac:clear`, `ac:commands` (comando fixo, cache por sessão), `snip:list`, `snip:save`, `snip:delete` |
| Preferências | `prefs:get`, `prefs:set` (no cofre), `theme:get`, `theme:set`, `window:get`, `window:set` (em `ui.json`) |
| Atualização | `update:get`, `update:check`, `update:setAuto`, `update:download`, `update:install`; evento `update:state` |
| Outros | `app:info`, `shell:openExternal` (só `http`/`https`) |

## Fluxos

**Destrancar**: `vault:unlock` → scrypt no slot `password` → abre a DK → decifra o corpo → sessão `{ dk, header, data }` em memória. O renderer busca `prefs` e só então muda para `unlocked`.

**Auto-lock**: o renderer reporta atividade (`vault:activity`); o main conta o tempo e, ao estourar, zera a sessão e emite `vault:locked`. `powerMonitor` (`lock-screen`, `suspend`) tranca se `lockOnSleep`. Sessões SSH não são fechadas.

**Conectar**: `ssh:open` → ssh2 conecta com os segredos do cofre → `hostVerifier` compara com o cofre → se desconhecida ou diferente, emite `ssh:hostkey` e espera `ssh:hostkeyAnswer` → shell PTY → dados por `ssh:data`.

**Transferir**: o renderer enfileira (`transfer:enqueue`); o main expande pastas, transfere por SFTP ou SCP e emite `transfer:update` com o progresso. Servidor → servidor (`copy`) lê do SFTP de uma sessão e escreve no SFTP da outra em fluxo (`createReadStream` → `createWriteStream`), sem arquivo temporário. Conflitos de nome são resolvidos na interface antes de enfileirar.

**Atualizar**: `updater.ts` decide o modo com `update-core.ts` (`auto`, `manual` ou `off`), configura o `electron-updater` e manda `update:state` a cada mudança. Detalhes em [SEGURANCA.md](SEGURANCA.md#atualização-automática).

## Testes

```bash
npm test
```

Cobrem cofre (formato, migração, recuperação, reset), cripto, prefs, export/import, `~/.ssh/config`, host key, SSH (erros), SFTP/SCP, transferências, caminhos, CSP, janela, tema, paleta e atualizador. Lógica pura fica em arquivos sem `electron` para poder ser testada direto.

Para testar o app de ponta a ponta sem tocar no seu cofre, rode o Electron com `HOME` e `--user-data-dir` apontando para uma pasta temporária e `--remote-debugging-port` para dirigir pela CDP.

## Build e release

| Comando | Saída |
|---|---|
| `npm run dist:mac` | `ClientSSH.dmg` + `ClientSSH.zip` (universal), `latest-mac.yml` |
| `npm run dist:win` | `ClientSSH-Setup.exe` (NSIS, pt-BR), `ClientSSH-Portable.exe`, `latest.yml` |
| `npm run dist:linux` | AppImage e `.deb` para x64 e arm64, `latest-linux*.yml` |
| `npm run release` | Tudo acima, publicado no GitHub |

Configuração em `electron-builder.yml`. Os nomes dos artefatos não têm versão, então os links `releases/latest/download/<arquivo>` funcionam sempre. Os módulos nativos opcionais do `ssh2` ficam fora do pacote (ele usa o fallback em JS). `LICENSE`, `NOTICE` e `THIRD_PARTY_LICENSES.md` vão dentro do app.

Marca (v1.0): `build/icon.icns` (mac), `build/icon.ico` (Windows), `build/icons/*.png` (Linux). `build/tray/` e `build/splash/` vão em `extraResources` (`tray/`, `splash/`); em dev o main lê de `build/`. A splash é uma janela sandboxed com CSP `default-src 'none'`, sem rede, que mostra o símbolo e o status ("iniciando → carregando chaves → pronto") por no máximo 1,2s (`splash-timing.ts`) e não abre ao iniciar minimizado. No renderer, o design system é o `@clientssh/ui` em `packages/ui`, usado pelo código-fonte (aliases em `electron.vite.config.ts` e `paths` no `tsconfig.web.json`, sem build próprio): `styles.css` traz os tokens `--cssh-*` (claro/escuro por `data-cssh-theme`, que `theme.ts` põe no `<html>`) e as fontes Geist (TTF, OFL em `packages/ui/fonts/LICENSE.txt`); `index.css` só mapeia esses tokens para as variáveis do shadcn. `components/ui/brand.tsx` encaixa o símbolo e os loaders do pacote nas telas.

`npm run release` (`scripts/release.sh`):

1. recusa se faltar a seção da versão no `CHANGELOG.md`, se houver mudanças sem commit, se a `main` não estiver no GitHub ou se a versão já foi publicada;
2. roda os testes e o build;
3. publica tudo como **rascunho** (`--publish always`, `releaseType: draft`);
4. confere se os `latest*.yml` e os instaladores chegaram;
5. sobe o `SHA256SUMS.txt` e só então publica o release (tag `v<versão>` na `main`), com a seção da versão do `CHANGELOG.md` como descrição.

Precisa do GitHub CLI autenticado (`gh auth login`); o token vem de `gh auth token` e nunca é gravado em arquivo.

## Dependências

- Toda biblioteca nova entra na última versão estável (`npm view <pacote> version`).
- Depois de mudar dependências: `npm run licenses` para atualizar `THIRD_PARTY_LICENSES.md`.
- Runtime do main: `ssh2`, `electron-updater`. O resto vai no bundle do renderer.
