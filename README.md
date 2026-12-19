<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/readme-header-dark-1280x320.png">
  <img alt="ClientSSH" src="./.github/assets/readme-header-light-1280x320.png" width="100%">
</picture>

**Cliente SSH, SFTP e SCP para o seu computador, com cofre cifrado.**

Guarde seus servidores num cofre cifrado, abra vários terminais em abas e mova arquivos arrastando, tudo numa janela só.

[![Último release](https://img.shields.io/github/v/release/eupsa/ClientSSH?label=vers%C3%A3o&color=0a0a0a)](https://github.com/eupsa/ClientSSH/releases/latest)
[![Licença Apache-2.0](https://img.shields.io/badge/licen%C3%A7a-Apache--2.0-0a0a0a)](LICENSE)
![macOS | Windows | Linux](https://img.shields.io/badge/macOS%20%7C%20Windows%20%7C%20Linux-0a0a0a)
[![Downloads](https://img.shields.io/github/downloads/eupsa/ClientSSH/total?label=downloads&color=0a0a0a)](https://github.com/eupsa/ClientSSH/releases)

[Baixar](#baixar) · [Recursos](#recursos) · [Documentação](#documentação) · [Segurança](#segurança) · [Desenvolvimento](#desenvolvimento) · [Licença e créditos](#licença-e-créditos)

</div>

---

## Recursos

- **Terminal SSH em abas**: vários servidores ao mesmo tempo, busca no histórico (`⌘F` / `Ctrl+F`), temas, fontes e cursor configuráveis, reconexão com um clique.
- **Arquivos lado a lado**: seu computador à esquerda, o servidor à direita. Arraste para enviar ou baixar, por **SFTP** ou **SCP** (servidores sem SFTP também funcionam). Fila de transferências com progresso, criar pasta, renomear, excluir e digitar ou colar um caminho (`⌘L` / `Ctrl+L`).
- **Cofre cifrado**: hosts, usuários, senhas, chaves privadas e servidores conhecidos ficam num arquivo único cifrado com a sua senha mestra.
- **Chave de recuperação**: se você esquecer a senha mestra, a chave de recuperação abre o cofre e você escolhe uma senha nova.
- **Touch ID** no Mac (opcional) para destrancar.
- **Auto-lock**: tranca sozinho depois de um tempo sem uso ou quando a tela bloqueia. Os terminais abertos continuam conectados.
- **Leve para outro computador**: exporte tudo num arquivo `.clientssh` cifrado com senha própria e importe na outra máquina.
- **Importe do `~/.ssh/config`**: escolha quais hosts viram conexões, com as chaves privadas.
- **Grupos e busca** para organizar muitos servidores.
- **Paleta de comandos** (`⌘K` / `Ctrl+Shift+K`): abre qualquer conexão, aba ou ação pelo teclado.
- **Tour guiado** na primeira vez, e de novo quando quiser.
- **Atualização automática** pelos releases deste repositório.
- Tema claro, escuro ou do sistema, com a janela nativa de cada sistema (vibrancy no Mac, mica no Windows 11).

Autenticação por **senha** ou **chave privada** (OpenSSH/PEM: ed25519, RSA, ECDSA) com passphrase opcional.

## Baixar

Baixe na [página do último release](https://github.com/eupsa/ClientSSH/releases/latest):

| Sistema | Arquivo |
|---|---|
| macOS (Intel e Apple Silicon) | [`ClientSSH.dmg`](https://github.com/eupsa/ClientSSH/releases/latest/download/ClientSSH.dmg) |
| Windows 10/11 (instalador) | [`ClientSSH-Setup.exe`](https://github.com/eupsa/ClientSSH/releases/latest/download/ClientSSH-Setup.exe) |
| Windows (portátil, sem instalar) | [`ClientSSH-Portable.exe`](https://github.com/eupsa/ClientSSH/releases/latest/download/ClientSSH-Portable.exe) |
| Linux x64 | [`ClientSSH-x86_64.AppImage`](https://github.com/eupsa/ClientSSH/releases/latest/download/ClientSSH-x86_64.AppImage) ou [`ClientSSH-amd64.deb`](https://github.com/eupsa/ClientSSH/releases/latest/download/ClientSSH-amd64.deb) |
| Linux ARM64 | [`ClientSSH-arm64.AppImage`](https://github.com/eupsa/ClientSSH/releases/latest/download/ClientSSH-arm64.AppImage) ou [`ClientSSH-arm64.deb`](https://github.com/eupsa/ClientSSH/releases/latest/download/ClientSSH-arm64.deb) |

### Primeira abertura

Os instaladores ainda não têm assinatura paga da Apple nem da Microsoft, então o sistema avisa na primeira vez:

- **macOS**: abra o app uma vez. Depois vá em **Ajustes do Sistema → Privacidade e Segurança** e clique em **Abrir Mesmo Assim**.
- **Windows**: na tela "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**.
- **Linux (AppImage)**: dê permissão de execução com `chmod +x ClientSSH-*.AppImage` e abra.

### Atualizações

| Instalação | Como atualiza |
|---|---|
| Windows (instalador), AppImage, `.deb` | Baixa em segundo plano e instala quando você reinicia o app. O `.deb` pede a senha do sistema. |
| macOS, Windows portátil | Avisa que há versão nova e abre o download. Instale por cima: o cofre continua. |

O app procura atualizações 20 s depois de abrir e a cada 6 horas, só em `github.com`. Dá para desligar em **Configurações → Sobre → Atualizações**.

## Documentação

| Documento | Para quê |
|---|---|
| [Guia de uso](docs/GUIA.md) | Todas as telas, opções, atalhos e onde ficam os arquivos |
| [Perguntas frequentes](docs/FAQ.md) | Instalação, senha esquecida, mensagens de erro e como resolver |
| [Segurança e formatos](docs/SEGURANCA.md) | Cofre, criptografia, Touch ID, exportação, rede e atualização |
| [Arquitetura](docs/ARQUITETURA.md) | Processos, IPC, fluxos, testes, build e release |
| [CHANGELOG.md](CHANGELOG.md) | O que mudou em cada versão |
| [SPEC.md](SPEC.md) | Escopo, interfaces, invariantes e tarefas |

## Segurança

O ClientSSH foi feito para guardar acessos a servidores, então a segurança vem antes de tudo:

- **Cofre**: AES-256-GCM com IV novo a cada gravação. A chave sai da senha mestra por **scrypt** (N=2¹⁷, r=8, p=1). Uma chave de dados aleatória cifra o conteúdo; a senha mestra e a chave de recuperação só embrulham essa chave. A gravação é atômica (arquivo temporário, `fsync` e `rename`), então uma queda de energia não corrompe o cofre.
- **Segredos só no processo principal**: a interface nunca recebe senhas nem chaves privadas de volta, só sabe se elas existem. O renderer roda com `contextIsolation`, `sandbox` e CSP estrita.
- **Senha mestra nunca gravada**: nem em disco, nem em log. Esquecer a senha sem a chave de recuperação significa perder o cofre.
- **Host key verificada**: na primeira conexão o app mostra o fingerprint SHA256 e pede confirmação. Se a chave do servidor mudar, a conexão é bloqueada com um alerta.
- **Sem rede escondida**: o app só se conecta aos servidores SSH que você abre e, para procurar atualizações, ao `github.com`. Sem telemetria, sem CDN: fontes e ícones vão dentro do app.
- **Touch ID** guarda a chave no Keychain do Mac e só é lido depois da digital confirmada.

Detalhes completos em [docs/SEGURANCA.md](docs/SEGURANCA.md).

Achou uma falha de segurança? Não abra issue pública. Use [Security → Report a vulnerability](https://github.com/eupsa/ClientSSH/security/advisories/new).

## Desenvolvimento

Requisitos: **Node.js 22+** e npm. Para gerar o instalador do Windows a partir do Mac ou do Linux, o electron-builder baixa o que precisa sozinho.

```bash
git clone https://github.com/eupsa/ClientSSH.git
cd ClientSSH
npm install
npm run dev
```

| Comando | O que faz |
|---|---|
| `npm run dev` | Abre o app com recarga automática |
| `npm test` | Testes (`node --test`) |
| `npm run typecheck` | Checa os tipos do main e do renderer |
| `npm run build` | Typecheck e build de produção em `out/` |
| `npm run dist:mac` / `dist:win` / `dist:linux` | Gera os instaladores em `dist/` (não publica nada) |
| `npm run licenses` | Atualiza `THIRD_PARTY_LICENSES.md` |
| `npm run release` | Publica a versão do `package.json` nos releases do GitHub |

### Stack

Electron, electron-vite, React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), xterm.js, ssh2, Zustand, cmdk, sonner, driver.js e lucide-react. A criptografia usa só `node:crypto`.

### Estrutura

```text
src/
  main/       processo principal: cofre, cripto, SSH/SFTP/SCP, transferências, atualização
  preload/    API tipada exposta à interface (contextBridge)
  renderer/   interface React
  shared/     tipos e regras usados pelos dois lados
test/         testes do main e das regras puras
build/        ícones e artes dos instaladores
scripts/      release e licenças de terceiros
SPEC.md       escopo, interfaces, invariantes e tarefas
```

O [`SPEC.md`](SPEC.md) é a fonte de verdade do projeto e o [`AGENTS.md`](AGENTS.md) traz as regras de código e de interface.

### Publicar uma versão

1. Suba a versão: `npm version patch --no-git-tag-version` (ou `minor` / `major`) e escreva a seção da versão no [`CHANGELOG.md`](CHANGELOG.md).
2. Faça commit e push na `main`.
3. Rode `npm run release` (precisa do [GitHub CLI](https://cli.github.com) logado com `gh auth login`).

O script recusa publicar com mudanças sem commit, com a `main` sem push ou com uma versão já publicada. Ele sobe tudo como rascunho, confere se os instaladores e os arquivos `latest*.yml` chegaram, e só então publica. Assim os apps nunca enxergam um release pela metade.

## Contribuindo

Issues e pull requests são bem-vindos. Antes de abrir um PR:

- leia o [`SPEC.md`](SPEC.md) e o [`AGENTS.md`](AGENTS.md);
- rode `npm test` e `npm run typecheck`;
- mantenha a interface em português do Brasil.

## Licença e créditos

O ClientSSH é código aberto sob a [Apache License 2.0](LICENSE), criado por **Pedro Araujo**.

Você pode usar, modificar e redistribuir, inclusive em projetos comerciais, desde que mantenha os créditos: toda cópia ou trabalho derivado precisa levar o [`LICENSE`](LICENSE), o [`NOTICE`](NOTICE) e os avisos de copyright, e indicar o que foi modificado. O nome "ClientSSH" e o ícone não estão licenciados para uso como marca de outro produto.

As bibliotecas de terceiros e suas licenças estão em [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).
