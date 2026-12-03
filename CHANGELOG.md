# Changelog

Todas as mudanças públicas do ClientSSH. Cada versão aqui vira a descrição do release no [GitHub](https://github.com/eupsa/ClientSSH/releases).

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem o [Versionamento Semântico](https://semver.org/lang/pt-BR/).

<!-- Nova versão: adicione uma seção "## [X.Y.Z] - AAAA-MM-DD" acima das anteriores. O npm run release publica o texto dela. -->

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

[1.0.0]: https://github.com/eupsa/ClientSSH/releases/tag/v1.0.0
