# Perguntas frequentes e problemas

## Instalação

**O Mac diz que o app "não pode ser aberto" ou que o desenvolvedor não foi verificado.**
O app ainda não tem assinatura paga da Apple. Abra uma vez, vá em **Ajustes do Sistema → Privacidade e Segurança** e clique em **Abrir Mesmo Assim**. Só é preciso na primeira vez.

**O Windows mostra "O Windows protegeu o computador".**
Clique em **Mais informações → Executar assim mesmo**. Acontece porque o instalador não tem assinatura de código.

**AppImage não abre no Linux.**
Dê permissão de execução: `chmod +x ClientSSH-*.AppImage`. Em distros sem FUSE 2, instale o pacote `libfuse2` (ou `libfuse2t64` no Ubuntu 24.04+), ou use o `.deb`.

**Qual arquivo baixo?**
Mac: `ClientSSH.dmg` (Intel e Apple Silicon no mesmo arquivo). Windows: `ClientSSH-Setup.exe` para instalar, ou `ClientSSH-Portable.exe` para rodar sem instalar. Linux: `.AppImage` ou `.deb`, em `x86_64`/`amd64` (PCs comuns) ou `arm64`.

## Senha mestra e cofre

**Esqueci a senha mestra.**
Na tela de desbloqueio, clique em **Esqueci a senha**:
- com a **chave de recuperação**, você abre o cofre e escolhe uma senha nova;
- sem ela, a única saída é **Começar do zero**. O cofre antigo fica guardado como `vault.bin.<data>.old`, caso você lembre a senha depois. Ninguém, nem o autor do app, consegue abrir o cofre sem a senha ou a chave de recuperação.

**Perdi a chave de recuperação, mas sei a senha.**
Destranque e gere outra em **Configurações → Segurança → Chave de recuperação**. A antiga deixa de valer.

**"Cofre corrompido ou ilegível."**
O arquivo `vault.bin` foi alterado ou danificado fora do app. Se você tem um backup `.clientssh`, use **Esqueci a senha → Começar do zero** e importe o backup.

**"Este cofre foi criado por uma versão mais nova do ClientSSH."**
Atualize o app. Versões antigas não abrem cofres de versões mais novas, para não estragar os dados.

**O app trancou sozinho.**
É o auto-lock: tempo sem uso (padrão 15 min) ou tela bloqueada. Ajuste em **Configurações → Segurança**. Os terminais continuam conectados.

**O Touch ID parou de funcionar.**
Destranque com a senha. Se o app avisar, ligue o Touch ID de novo em **Configurações → Segurança**. Acontece, por exemplo, depois de restaurar outro cofre.

**Abri o app duas vezes e só apareceu uma janela.**
É proposital: o app roda uma vez só, para nunca haver dois processos gravando o mesmo cofre.

## Conexão SSH

| Mensagem | O que fazer |
|---|---|
| Autenticação falhou. Confira usuário, senha ou chave. | Usuário, senha ou chave errados, ou o servidor não aceita esse método |
| Host não encontrado. | Nome do host errado ou sem DNS |
| Conexão recusada pelo servidor. | Porta errada ou o SSH não está rodando no servidor |
| Tempo esgotado ao conectar. | Servidor fora do ar, firewall ou rede lenta. Aumente **Tempo para conectar** em Configurações → Conexão |
| Host inacessível. | Sem rota até o servidor (VPN desligada, rede diferente) |
| Conexão encerrada pelo servidor. | O servidor derrubou a sessão ou a rede caiu. Se a aba estava conectada, o app tenta reconectar sozinho (até 10 vezes); senão clique em **Reconectar** |
| Chave do servidor não confirmada. Conexão cancelada. | Você recusou o fingerprint do servidor |
| A chave é protegida por passphrase. Edite a conexão e informe a passphrase. | Preencha **Passphrase da chave** na conexão |
| Passphrase incorreta. Edite a conexão e confira a passphrase da chave. | Corrija a passphrase |
| Não foi possível ler a chave privada. | Formato não suportado; use OpenSSH ou PEM (ed25519, RSA, ECDSA) |

**"A chave do servidor mudou!"**
O servidor apresentou uma chave diferente da que foi confirmada antes. Pode ser servidor reinstalado, IP reaproveitado ou **alguém interceptando a conexão**. Confirme com quem administra o servidor antes de clicar em **Substituir chave e conectar**.

**A sessão cai quando fico um tempo parado.**
Em **Configurações → Conexão**, ligue **Manter conexão viva** (a cada 15 s é o padrão) ou diminua o intervalo.

**Meu servidor usa 2FA, ssh-agent ou jump host.**
Ainda não é suportado nesta versão. Funcionam senha e chave privada (com ou sem passphrase).

**Ao importar, a chave foi recusada como "Chave privada inválida".**
O app aceita OpenSSH (`-----BEGIN OPENSSH PRIVATE KEY-----`) e PEM (`-----BEGIN RSA/EC PRIVATE KEY-----`). Chaves `.ppk` do PuTTY precisam ser convertidas antes: no PuTTYgen, **Conversions → Export OpenSSH key**.

## Arquivos

**Não aparece a lista de arquivos do servidor, só um campo de caminho.**
O servidor não tem SFTP; o app está no modo **SCP**. Digite o caminho da pasta e envie ou baixe normalmente. Lista, renomear e permissões precisam de SFTP.

**"Sem permissão."**
Seu usuário não pode ler ou gravar naquela pasta (no seu computador ou no servidor).

**"Sem espaço em disco."**
O destino lotou. Libere espaço e tente de novo.

**"Arquivo não encontrado."**
O arquivo foi movido ou apagado enquanto a transferência esperava na fila.

**Como colo um caminho?**
`⌘L` / `Ctrl+L` na visão Arquivos, ou clique no espaço vazio da barra de caminho. Aceita `~`, absoluto e relativo.

## Importar e exportar

**"Senha incorreta para este arquivo."**
A senha do `.clientssh` é a que você escolheu ao **exportar**, não a senha mestra.

**"Arquivo inválido ou corrompido."**
O arquivo não é um `.clientssh` do app ou foi alterado depois de exportado.

**"Este arquivo foi exportado por uma versão mais nova do ClientSSH."**
Atualize o app no computador de destino.

**O `~/.ssh/config` não trouxe alguns hosts.**
Ficam de fora hosts com curinga (`*`, `?`, `!`) e o que vem por `Include` ou `Match`. A prévia avisa quando há `Include`.

## Atualizações

**O app não instala a atualização sozinho no Mac.**
O macOS só deixa um app se atualizar sozinho quando ele tem assinatura paga da Apple. No Mac, o app avisa e abre o download do `.dmg`: arraste para **Aplicativos** e substitua. O cofre continua.

**Uso a versão portátil do Windows.**
A portátil não se atualiza sozinha: o app avisa e abre o download do `ClientSSH-Portable.exe` novo.

**No Linux (`.deb`) a atualização pede senha.**
Instalar um `.deb` precisa de permissão de administrador; o sistema pede a sua senha.

**"Não foi possível procurar atualizações."**
O GitHub não respondeu como esperado. Tente mais tarde ou baixe direto em [Releases](https://github.com/eupsa/ClientSSH/releases).

**Quero que o app não acesse a internet.**
Desligue **Configurações → Sobre → Atualizações → Procurar sozinho**. Aí o app só fala com os servidores SSH que você abrir.

## Desinstalar

Desinstalar não apaga o cofre. Para remover tudo, apague também a pasta de dados:

| Sistema | Pasta |
|---|---|
| macOS | `~/Library/Application Support/ClientSSH/` |
| Windows | `%APPDATA%\ClientSSH\` |
| Linux | `~/.config/ClientSSH/` |

Antes, se quiser guardar as conexões, use **Exportar**.
