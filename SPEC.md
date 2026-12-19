T32|x|endurecimento (guia de system design): CSP sem rede, IPC confere remetente, fuses, controle de fluxo do terminal, reconexão automática, addon unicode11, libs atualizadas|C5,V2,V23,V24,V25,V26
# SPEC — ClientSSH

## §G — goal

App desktop Electron, cliente SSH + SFTP/SCP 100% local. Salva conexões em cofre cifrado. Exporta/importa tudo via arquivo `.clientssh` cifrado p/ migrar entre PCs.

## §C — constraints

- C1 sem servidor. Zero rede além das conexões SSH que user abre e da checagem de atualização em github.com (I.update, desligável). Sem telemetria, sem login/conta.
- C2 plataformas: macOS (x64 + arm64), Windows, Linux. Build: `.dmg`, `.exe` (NSIS) + portable, AppImage + `.deb`. Nome do artefato mac/win ⊥ versão (ex.: `ClientSSH.dmg`, `ClientSSH-Setup.exe`, `ClientSSH-Portable.exe`). Instalador c/ arte própria no visual do app: fundo do DMG, imagens do NSIS, textos pt-BR. mac = DMG universal (x64+arm64 num arquivo só), assinatura ad-hoc, sem notarização. Linux: `ClientSSH-<arch>.AppImage/.deb`. mac também gera `ClientSSH.zip` (exigido p/ `latest-mac.yml`). Publica em releases do GitHub `eupsa/ClientSSH` via `npm run release` (I.update); `dist:*` ⊥ publica. Módulos nativos opcionais do ssh2 fora do pacote (fallback JS).
- C3 stack: Electron + electron-vite + React + TypeScript + Vite. Libs ! última versão estável compatível (ver AGENTS.md).
- C4 UI: Tailwind CSS v4, shadcn/ui (Radix), Motion, lucide-react, Geist Sans + Geist Mono (TTF do `@clientssh/ui`), sonner, cmdk, react-resizable-panels, TanStack Table + Virtual, Zustand.
- C5 terminal: `@xterm/xterm` + addons `webgl`, `fit`, `search`, `web-links`, `unicode11` (largura de emoji/CJK). Tema "clientssh" = `xtermTheme` do `@clientssh/ui`.
- C6 back (main process): `ssh2` p/ SSH, SFTP, SCP. Cripto só `node:crypto`. ⊥ módulo nativo de cripto (build cross-platform).
- C7 idioma UI: só pt-BR. Sem i18n.
- C8 protocolos: SSH terminal, SFTP, SCP. ⊥ FTP/FTPS.
- C9 auth SSH: senha + chave privada (OpenSSH/PEM: ed25519, RSA, ECDSA) c/ passphrase opcional. ⊥ agent, ⊥ keyboard-interactive/2FA, ⊥ jump host na v1.
- C10 janela: macOS `vibrancy: 'under-window'` + `titleBarStyle: 'hiddenInset'`; Win11 `backgroundMaterial: 'mica'`; Linux fundo sólido. Tema escuro padrão. Marca v1.0 (preto e branco, símbolo `>_`): fundo #0A0A0A/#FAFAFA, bordas #262626/#E4E4E4, texto secundário #8A8A8A; verde/âmbar/vermelho só p/ estado de conexão. Splash 520×320 #0A0A0A (máx 1,2s, ⊥ ao iniciar minimizado) em `build/splash/`.
- C11 fora da v1: port forwarding, sync na nuvem, FTP, multi-idioma.

## §I — interfaces

- I.vault arquivo `vault.bin` em `app.getPath('userData')`. Conteúdo: conexões, grupos, chaves privadas, senhas, host keys conhecidas, prefs.
- I.vaultfmt binário: `magic "CSSHV1"(6) | ver u8 | kdf params (N,r,p u32) | salt 16B | iv 12B | tag 16B | ciphertext`. Plaintext = JSON. Header inteiro = AAD do GCM. Formato legado: lido só p/ migrar.
- I.vaultfmt2 `magic "CSSHV2"(6) | headerLen u32 | header JSON {v:2, slots:{password, recovery?}} | iv 12B | tag 16B | ciphertext`. AAD = magic..header. Chave de dados DK (32B aleatória) cifra o corpo. Slot = `{N,r,p,salt,iv,tag,wrapped}`: scrypt(segredo, salt) embrulha DK c/ AES-256-GCM. Cofre CSSHV1 → migra p/ CSSHV2 no 1º desbloqueio (slot de senha reusa chave/sal antigos).
- I.recovery chave de recuperação: 120 bits aleatórios, base32 Crockford, `XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`. Gerada ao criar cofre ou em Configurações (pede senha mestra). Mostrada 1 vez. Entrada tolera minúscula, espaço, sem hífen, O→0, I/L→1. Abre cofre + define senha mestra nova.
- I.bio desbloqueio Touch ID, só macOS, opt-in em Configurações. DK cifrada c/ `safeStorage` em `userData/bio.bin`; lida só após `systemPreferences.promptTouchID`. Windows Hello/Linux ⊥ (Electron sem API; exigiria módulo nativo, C6).
- I.reset "Esqueci a senha" no desbloqueio: usar chave de recuperação (se houver slot) | começar do zero. Começar do zero exige digitar `APAGAR`; move `vault.bin` p/ `vault.bin.<timestamp>.old` (⊥ apaga), apaga `bio.bin`, volta p/ boas-vindas (importar backup .clientssh | ~/.ssh/config | nova conexão).
- I.export arquivo `*.clientssh`. Formato igual I.vaultfmt c/ magic `"CSSHX1"`, salt/iv próprios, senha própria da exportação. Plaintext = JSON `{schemaVersion, exportedAt, data}` c/ mesmo shape do vault.
- I.kdf scrypt `N=2^17, r=8, p=1, keylen=32`, `maxmem=256MiB`. Cifra AES-256-GCM.
- I.sshcfg leitura de `~/.ssh/config`: `Host`, `HostName`, `User`, `Port`, `IdentityFile`. Ignora `Host` c/ wildcard (`*`, `?`, `!`). `Include` ? (v1 ignora, avisa user).
- I.ipc API tipada exposta via `contextBridge` no preload: `vault.*`, `conn.*`, `ssh.*` (open/write/resize/close), `sftp.*` (list/stat/get/put/mkdir/rename/rm/chmod), `scp.*`, `local.*` (fs local p/ painel esquerdo), `io.export`, `io.import`, `sshcfg.import`.
- I.welcome boas-vindas tela cheia na 1ª abertura (sem cofre), uma ideia por tela c/ pouco texto: apresentação (app, terminal+arquivos, cofre cifrado, não perder a senha + "Entendi") → criar senha mestra → chave de recuperação (copiar/salvar, confirmar que guardou) → primeiros passos (importar ~/.ssh/config | importar backup .clientssh | nova conexão | explorar). Desemboca no tour (I.tour).
- I.tour tour guiado c/ `driver.js` (MIT, sem dep de React). Pergunta em modal tela cheia na 1ª vez após criar cofre; flag `prefs.tourSeen`; reabrível em prefs e ⌘K. Cobre app inteiro: cofre, conexões/grupos, terminal/abas, SFTP, SCP, import ssh config, export/import, prefs, auto-lock.
- I.update `electron-updater` (provider github `eupsa/ClientSSH`). Modo: Windows NSIS, AppImage, .deb = auto (baixa em 2º plano, instala ao reiniciar ou sair); mac (ad-hoc, Squirrel.Mac recusa) e Windows portátil = manual (avisa + abre `.dmg`/`.exe` da tag no navegador); dev = off. Checa 20 s após abrir e a cada 6 h se `update.json {autoCheck}` (userData, fora do cofre, padrão on). Config → Sobre → Atualizações: status, procurar agora, liga/desliga. Release: `scripts/release.sh` sobe tudo como draft, confere latest*.yml + instaladores, só então publica (tag `v<versão>` na main).
- I.ui telas: desbloqueio (senha mestra / criar cofre), sidebar conexões c/ grupos + busca, abas de sessão (terminal | arquivos), gerenciador painel duplo local/remoto (painel esquerdo troca p/ outro servidor aberto ou conexão salva → cópia servidor→servidor) c/ fila de transferências + barra de caminho editável (digitar/colar, ~, relativo; ⌘L/Ctrl+L), prefs (auto-lock, tema terminal, fonte), tema app claro/escuro/sistema + janela (fechar p/ bandeja, iniciar minimizado) (ui.json fora do cofre, vale já no desbloqueio), terminal cola c/ Ctrl+V, Ctrl+Shift+V e clique direito (c/ seleção copia), paleta ⌘K/Ctrl+K.
- I.autocomplete sugestão no terminal como texto fantasma depois do cursor (estilo fish); → ou End aceita tudo, Ctrl+→ (Mac ⌥→) aceita a próxima palavra, seguir digitando ignora; Tab continua sendo do shell. Fontes, nesta ordem de prioridade: snippets salvos → histórico do servidor (mais recente/usado primeiro) → comandos do servidor (lidos via exec fixo ao conectar, ex.: `compgen -c`, cache por conexão) → caminhos absolutos e `~/` via SFTP (relativos ⊥, o app não sabe o cwd). Linha atual = teclas digitadas desde o último Enter; pausa quando o shell mexe na linha (↑/↓, Tab, Ctrl+R) ou em tela alternativa (vim, less, htop) e volta no próximo Enter. Histórico: por conexão, no cofre cifrado, 1.000 linhas sem repetidas; ⊥ grava linha que começa com espaço nem c/ padrão de senha/token (`-p<algo>`, `password=`, `token=`, `--password`, `Authorization:`, chaves tipo `ghp_`/`sk-`); botão limpar por conexão e geral. Snippets: nome + comando + todos os servidores ou só alguns; seção "Snippets" na sidebar (criar/editar/excluir, clique envia p/ aba ativa sem Enter) e na paleta ⌘K. Ligado por padrão; Configurações → Terminal desliga geral, histórico e comandos do servidor; desliga também por conexão.

## §V — invariants

- V1 segredos (senha, chave privada, passphrase, chave do cofre) só vivem no main process. Renderer envia segredo p/ salvar, ⊥ lê de volta (só flag `hasPassword`/`hasKey`).
- V2 `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` no renderer. CSP estrita, ⊥ `unsafe-eval`, ⊥ carregar URL remota; `connect-src`, `object-src`, `base-uri`, `form-action` = `'none'` (só o `npm run dev` libera `ws://localhost` p/ o HMR).
- V3 vault.bin e .clientssh sempre AES-256-GCM c/ IV aleatório novo a cada escrita. ⊥ reusar IV c/ mesma chave.
- V4 senha mestra e senha de exportação ⊥ gravadas em disco/log. Só chave derivada em memória enquanto desbloqueado.
- V5 auto-lock: após inatividade (padrão 15 min, configurável, 0 = off) zera chave da memória e volta p/ tela de desbloqueio. Sessões SSH abertas continuam.
- V6 escrita do vault atômica: grava `vault.bin.tmp`, fsync, rename. Crash ⊥ corrompe cofre.
- V7 host key: 1ª conexão mostra fingerprint SHA256 e pede confirmação; salva no vault. Fingerprint diferente → bloqueia conexão + alerta forte; só segue se user aceitar explicitamente substituir.
- V8 import .clientssh: senha errada ou tag GCM inválida → erro claro, ⊥ altera vault. Conflito de id → user escolhe mesclar (manter ambos) ou substituir.
- V9 `schemaVersion` no vault e no export; app recusa versão maior que a sua c/ mensagem clara.
- V10 caminhos do fs local e remoto vindos do renderer validados no main; ⊥ shell exec c/ input do user.
- V11 zero requisição de rede fora de sockets SSH abertos pelo user e da atualização em github.com por HTTPS (C1, I.update). Sem CDN: fontes e assets empacotados. Renderer ⊥ faz rede.
- V12 ícones sem background (regra AGENTS.md).
- V13 conexão por chave só é salva se a chave abre c/ a passphrase informada/salva (mesmo parser do ssh2). Erro distingue "falta passphrase" de "passphrase errada".
- V14 chave PEM que perdeu quebras de linha (CR solto, CRLF, tudo numa linha) é refeita no formato padrão antes de validar/salvar; conteúdo ⊥ alterado.
- V15 DK ⊥ muda ao trocar senha, gerar recuperação ou recuperar: só os slots mudam. Segredo errado → auth-failed, arquivo ⊥ alterado.
- V16 chave de recuperação ⊥ gravada em claro (só slot embrulhado); vai ao renderer só p/ exibir na hora em que é gerada.
- V17 bio.bin ⊥ abre sem Touch ID confirmado; desativar ou começar do zero apaga bio.bin. DK do bio.bin que não abre o cofre → apaga bio.bin, pede senha.
- V18 Keychain/safeStorage só é tocado quando user liga o Touch ID ou destrava c/ ele; abrir o app ou consultar status ⊥ acessa o Keychain.
- V19 atualização: só do repo `eupsa/ClientSSH` por HTTPS, arquivo conferido pelo sha512 do latest*.yml, ⊥ downgrade, ⊥ pré-release. ⊥ reinicia sozinho: user confirma (aviso se há terminal aberto). Sem internet / sem release publicado ⊥ vira erro em checagem automática; listener de `error` sempre registrado; `downloadPromise` sempre c/ catch.
- V20 uma instância só (`requestSingleInstanceLock`): 2ª abertura foca a janela existente. Evita 2 processos gravando o mesmo vault.bin e instalador travado por app aberto.
- V21 c/ "fechar p/ bandeja" o X só esconde (Linux: minimiza, bandeja não é garantida); sair (menu da bandeja, ⌘Q, instalar atualização, logoff) passa por `before-quit`/`session-end` e fecha de verdade. Bandeja só existe enquanto a opção está ligada (senão não haveria como sair). App escondido nunca fica sem caminho de volta: ícone da bandeja, 2ª abertura (V20) ou, no Linux, a barra de tarefas. Regras em `closeAction`/`startAction` (window.ts, testadas).
- V22 histórico do autocomplete ⊥ grava segredo: linha só entra se apareceu na tela (eco) antes do Enter, fora de tela alternativa, e passa por `looksSecret` no renderer e de novo no main (`ac:add`). Linha que começa com espaço ⊥ grava. Histórico e snippets ficam só no cofre; excluir conexão leva os dela.
- V23 todo handler de IPC confere o remetente (`senderFrame.url` = página do renderer: `file://…/renderer/index.html` ou o servidor do Vite no dev). Outra página: `handle` rejeita, `on` descarta. `guardIpc()` em index.ts envolve o `ipcMain` antes de qualquer registro; regra pura em `sender.ts` (testada).
- V24 fuses no app empacotado (`electronFuses` no electron-builder.yml): ⊥ `RunAsNode`, ⊥ `NODE_OPTIONS`, ⊥ `--inspect`; só carrega `app.asar`, com integridade conferida (mac e Windows).
- V25 controle de fluxo do terminal: main conta bytes mandados em `ssh:data`; renderer manda `ssh:ack` a cada 64 KiB que o xterm processou (callback do `write`). > 512 KiB sem ack → `pause()` no stream; ≤ 128 KiB → `resume()` (`flow.ts`, testado).
- V26 reconexão automática só p/ queda de rede (`retryable`: reset, timeout/keepalive, recusa, sem rota, DNS) numa aba que já esteve conectada. ⊥ auth, chave do servidor recusada, chave ilegível, `exit` do shell. Espera 1, 2, 4, 8, 16, 30 s (±20%), máx. 10 tentativas; rede voltando (`online`) tenta já. Barra no topo diz a tentativa, c/ Cancelar e Reconectar agora; entrada bloqueada enquanto isso.

## §T — tasks

id|status|task|cites
T1|x|scaffold electron-vite React+TS, libs última versão compatível, Tailwind v4 + shadcn/ui + Geist|C3,C4
T2|x|janela: vibrancy/mica, titlebar custom, tema escuro, CSP, sandbox|C10,V2,V11
T3|x|cripto: scrypt + AES-256-GCM encode/decode I.vaultfmt + teste round-trip e tag adulterada|I.vaultfmt,I.kdf,V3,V4
T4|x|vault: criar/desbloquear/salvar atômico/auto-lock|I.vault,V1,V5,V6,V9
T5|x|tela desbloqueio + criar senha mestra|I.ui,V4
T6|x|CRUD conexões + grupos + busca na sidebar|I.ui,I.ipc,V1
T7|x|sessão SSH: ssh2 + xterm.js em abas, resize, reconectar|C5,C9,I.ipc
T8|x|host key verify + store|V7
T9|x|gerenciador SFTP painel duplo, drag entre painéis, fila transferências c/ progresso|I.ui,I.ipc,V10
T10|x|SCP upload/download|C8,I.ipc
T11|x|importar ~/.ssh/config + teste parser|I.sshcfg
T12|x|exportar/importar .clientssh c/ senha própria + merge/substituir|I.export,V8,V9
T13|x|paleta ⌘K + tela configurações (auto-lock, trancar ao dormir, trocar senha mestra, tema/fonte/cursor terminal ao vivo)|I.ui,V5
T14|x|empacotamento electron-builder mac/win/linux|C2
T16|x|tela de boas-vindas tela cheia c/ passos explicativos + criar cofre + primeiros passos (antes de T15)|I.welcome,V4,V12
T17|x|tema app claro/escuro/sistema; nativeTheme.themeSource + cores nativas barra|I.ui
T18|x|conexão SSH configurável: tempo p/ conectar, keepalive (intervalo + falhas até cair)|I.ui,V5
T19|x|esqueci a senha: começar do zero c/ confirmação digitada, cofre antigo vira .old, volta p/ boas-vindas c/ importar backup|I.reset,I.welcome
T20|x|chave de recuperação: formato CSSHV2 c/ DK + slots, migração CSSHV1, gerar/regerar, recuperar + senha nova|I.vaultfmt2,I.recovery,V3,V6,V15,V16
T21|x|desbloqueio Touch ID (safeStorage), opt-in em Configurações|I.bio,V1,V17
T23|x|README, CLAUDE.md, licença Apache-2.0 + NOTICE (créditos Pedro Araujo), THIRD_PARTY_LICENSES.md, créditos em Config → Sobre|C1
T22|x|atualização automática via GitHub releases + script de release + instância única|I.update,V11,V19,V20
T15|x|tour guiado app inteiro: modal tela cheia pós-setup + driver.js tematizado, ícones sem bg|I.tour,V11,V12
T24|x|terminal: colar c/ Ctrl+V e clique direito (c/ seleção copia) via xterm paste; janela: fechar p/ bandeja + iniciar minimizado, opt-in em ui.json|I.ui,V21
T25|x|sidebar: status ao vivo na cor do ícone (conectado/conectando), destaque da aba ativa, grupos c/ pasta + linha-guia + abrir/fechar animado, limpar busca (Esc), estado vazio c/ ações; ícones animados no hover (CSS, respeita reduzir movimento); sem textos de "100% local" na interface|I.ui,V12
T26|x|boas-vindas: uma ideia por tela (ícone, título, 1 frase), progresso em barras sem rótulo, textos enxutos na senha/recuperação/primeiros passos|I.welcome
T27|x|bandeja por plataforma (ícone 1x/2x, Linux minimiza), atualização pronta no menu da bandeja, iniciar minimizado c/ showInactive; Ctrl+V cola opcional (prefs.terminal.ctrlVPaste); clique em conexão aberta foca a aba (Ctrl/⌘+clique abre outra); boas-vindas rápidas c/ teclado; ícones animados no app todo pelo nome do ícone lucide|I.ui,I.update,V19,V21
T29|x|arquivos servidor→servidor: painel esquerdo escolhe este computador, servidor aberto ou conexão salva (abre aba em 2º plano); transfer `copy` SFTP→SFTP em fluxo, sem disco local nem credencial cruzada; painel volta p/ o computador se a sessão cair|I.ui,I.ipc,V1,V10
T28|x|autocomplete no terminal: texto fantasma + →/Ctrl+→, histórico por servidor no cofre c/ filtro de segredos, comandos do servidor, snippets (sidebar + paleta), caminhos absolutos/~ via SFTP, opções geral e por conexão|I.autocomplete,V1,V10,V11
T30|x|identidade v1.0: ícones icns/ico/png (Linux `build/icons`), bandeja por plataforma (mac template, Win claro/escuro conforme a barra), splash, tokens de cor, símbolo/wordmark e loadings da marca (`ui/brand.tsx`: Spinner braille no lugar do Loader2, Typing ao conectar, progresso ASCII nas transferências, skeleton), header do README|C10,V11,V21
T31|x|design system `@clientssh/ui` em `packages/ui` (código-fonte via alias, sem build): tokens `--cssh-*` e fontes Geist do pacote, `index.css` só mapeia p/ shadcn, `data-cssh-theme` no `<html>`, loaders do pacote atrás de `ui/brand.tsx`, terminal = `xtermTheme`|C4,C5,C10

## §B — bugs

id|date|cause|fix
B1|2026-12-02|`call()` no renderer devolve `r.value`; em Result<undefined> sucesso = undefined = tratado como erro → excluir conexão/grupo e ops de arquivo não recarregavam a lista|helper `ok()` p/ ops sem retorno; `call()` só p/ ops c/ valor
B2|2026-12-02|save de conexão por chave não abria a chave: chave c/ passphrase sem/ c/ passphrase errada só falhava ao conectar, c/ msg ambígua "ausente ou incorreta"|V13: `keyProblem()` no save + msgs separadas (key-needs-passphrase, bad-passphrase)
B3|2026-12-03|chave RSA PEM c/ quebras CR (Mac antigo) ou numa linha só recusada como inválida: ssh2 só lê PEM c/ LF|V14
B4|2026-12-03|`vault:status` chamava `safeStorage.isEncryptionAvailable()` p/ saber se havia Touch ID: no mac isso acessa o Keychain e abre pedido de permissão do sistema, travando o main na abertura|V18
B5|2026-12-03|oferta do tour só sumia quando prefs.tourSeen voltava do cofre: tour começava por baixo da tela cheia da oferta|oferta some na hora (estado local) e tour abre depois
