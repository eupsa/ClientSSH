# Changelog

Todas as mudanças públicas do ClientSSH. Cada versão aqui vira a descrição do release no [GitHub](https://github.com/eupsa/ClientSSH/releases).

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem o [Versionamento Semântico](https://semver.org/lang/pt-BR/).

<!-- Nova versão: adicione uma seção "## [X.Y.Z] - AAAA-MM-DD" acima das anteriores. O npm run release publica o texto dela. -->

## [1.1.0] - 2026-12-04

Autocompletar no terminal, cópia direta entre servidores e o app na bandeja.

### Baixar

| Sistema | Arquivo |
|---|---|
| macOS (Intel e Apple Silicon) | `ClientSSH.dmg` |
| Windows 10/11 | `ClientSSH-Setup.exe` (instalador) ou `ClientSSH-Portable.exe` (sem instalar) |
| Linux x64 | `ClientSSH-x86_64.AppImage` ou `ClientSSH-amd64.deb` |
| Linux ARM64 | `ClientSSH-arm64.AppImage` ou `ClientSSH-arm64.deb` |

Quem já tem a 1.0.0 instalada pelo instalador do Windows, AppImage ou `.deb` recebe esta versão sozinho. No Mac e no Windows portátil, o app avisa e abre o download.

### Novidades

- **Autocompletar no terminal**: o resto do comando aparece apagado enquanto você digita. `→` aceita tudo, `Ctrl+→` (`⌥→` no Mac) aceita uma palavra. As sugestões vêm dos seus snippets, dos comandos que você já rodou naquele servidor, dos programas instalados nele e de caminhos (`/` e `~/`). O histórico fica no cofre cifrado e não guarda senhas nem tokens, nem o que você digita sem eco (como a senha do `sudo`).
- **Snippets**: salve comandos com nome na barra lateral ou use pela paleta (`⌘K`). Um clique manda o comando para o terminal, sem Enter. Valem para todos os servidores ou só para os escolhidos.
- **Copiar entre servidores**: na visão Arquivos, o painel da esquerda pode mostrar outro servidor (aberto ou salvo). Arraste de um para o outro: os arquivos passam pelo app sem ficar no seu disco, e nenhum servidor recebe a senha do outro.
- **Colar no terminal** com `Ctrl+V` e com o clique direito (com texto selecionado, o clique direito copia). Quem usa `Ctrl+V` no vim pode devolvê-lo ao servidor em **Configurações → Terminal**.
- **Fechar para a bandeja** e **iniciar minimizado**, em **Configurações → Aparência → Janela**. Com o app na bandeja, uma versão nova aparece no menu do ícone. No Linux o X minimiza, porque nem todo ambiente mostra a bandeja.
- **Barra lateral nova**: o ícone do servidor fica verde quando conectado e pisca enquanto conecta, a conexão da aba em uso fica destacada, os grupos têm pasta e abrem com animação, e a busca limpa com `Esc`.
- **Ícones animados** nos botões do app todo (respeita a opção do sistema de reduzir movimento).
- **Boas-vindas mais curtas**: uma ideia por tela, com `Enter` e as setas para avançar.

### Mudanças

- Clicar numa conexão que já tem aba aberta leva para essa aba. Para abrir outra, use `Ctrl`+clique (`⌘`+clique no Mac).

### Correções

- `Ctrl+V` e o clique direito não colavam no terminal; agora colam sem inserir caracteres estranhos.

## [1.0.0] - 2026-12-03

Primeira versão do **ClientSSH**: cliente SSH, SFTP e SCP para desktop, 100% local, com cofre cifrado. Sem conta, sem nuvem, sem telemetria.

### Baixar

| Sistema | Arquivo |
|---|---|
| macOS (Intel e Apple Silicon) | `ClientSSH.dmg` |
| Windows 10/11 | `ClientSSH-Setup.exe` (instalador) ou `ClientSSH-Portable.exe` (sem instalar) |
| Linux x64 | `ClientSSH-x86_64.AppImage` ou `ClientSSH-amd64.deb` |
| Linux ARM64 | `ClientSSH-arm64.AppImage` ou `ClientSSH-arm64.deb` |

> **Primeira abertura**: os instaladores ainda não têm assinatura da Apple nem da Microsoft.
> - **macOS**: abra o app uma vez, depois vá em **Ajustes do Sistema → Privacidade e Segurança → Abrir Mesmo Assim**.
> - **Windows**: em "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**.
> - **Linux (AppImage)**: `chmod +x ClientSSH-*.AppImage`.

### Destaques

- **Terminal SSH em abas**: vários servidores ao mesmo tempo, busca no histórico, 4 temas, 3 fontes, cursor configurável e reconexão com um clique.
- **Arquivos lado a lado**: seu computador à esquerda, o servidor à direita. Arraste para enviar ou baixar por **SFTP** ou **SCP** (servidores sem SFTP também funcionam), com fila de transferências, pastas inteiras, confirmação antes de sobrescrever e caminho digitado ou colado (`⌘L` / `Ctrl+L`).
- **Cofre cifrado**: conexões, senhas, chaves privadas e servidores conhecidos num arquivo só, com AES-256-GCM e scrypt.
- **Chave de recuperação**: abre o cofre se você esquecer a senha mestra.
- **Touch ID** no Mac (opcional).
- **Auto-lock** por inatividade e ao bloquear a tela, sem derrubar os terminais abertos.
- **Verificação do servidor**: fingerprint SHA256 na primeira conexão e bloqueio se a chave mudar.
- **Leve para outro computador**: exporte tudo num `.clientssh` cifrado com senha própria.
- **Importe do `~/.ssh/config`**, com as chaves privadas.
- **Grupos, busca e paleta de comandos** (`⌘K` / `Ctrl+Shift+K`).
- **Tour guiado** na primeira vez.
- **Atualização automática** a partir desta versão: Windows (instalador), AppImage e `.deb` atualizam sozinhos; Mac e Windows portátil avisam e abrem o download.
- Tema claro, escuro ou do sistema, com a janela nativa de cada sistema.

Autenticação por **senha** ou **chave privada** (OpenSSH/PEM: ed25519, RSA, ECDSA), com passphrase opcional.

### Ainda não nesta versão

ssh-agent, 2FA / keyboard-interactive, jump host, port forwarding, FTP e sincronização em nuvem.

### Documentação

- [Guia de uso](https://github.com/eupsa/ClientSSH/blob/main/docs/GUIA.md)
- [Perguntas frequentes](https://github.com/eupsa/ClientSSH/blob/main/docs/FAQ.md)
- [Segurança e formatos](https://github.com/eupsa/ClientSSH/blob/main/docs/SEGURANCA.md)

Confira a integridade dos arquivos com o `SHA256SUMS.txt`.

---

Código aberto sob a [Apache License 2.0](https://github.com/eupsa/ClientSSH/blob/main/LICENSE). Criado por **Pedro Araujo**.

[1.1.0]: https://github.com/eupsa/ClientSSH/releases/tag/v1.1.0
[1.0.0]: https://github.com/eupsa/ClientSSH/releases/tag/v1.0.0
