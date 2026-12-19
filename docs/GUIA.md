# Guia de uso do ClientSSH

Tudo o que o app faz, tela por tela. Para segurança e formatos de arquivo, veja [SEGURANCA.md](SEGURANCA.md). Para problemas e mensagens de erro, veja [FAQ.md](FAQ.md).

- [Primeira abertura](#primeira-abertura)
- [Destrancar o cofre](#destrancar-o-cofre)
- [Tela principal](#tela-principal)
- [Conexões](#conexões)
- [Grupos e busca](#grupos-e-busca)
- [Terminal](#terminal)
- [Autocompletar e snippets](#autocompletar-e-snippets)
- [Arquivos (SFTP e SCP)](#arquivos-sftp-e-scp)
- [Importar do ~/.ssh/config](#importar-do-sshconfig)
- [Levar para outro computador](#levar-para-outro-computador)
- [Paleta de comandos](#paleta-de-comandos)
- [Configurações](#configurações)
- [Atalhos de teclado](#atalhos-de-teclado)
- [Onde ficam os arquivos do app](#onde-ficam-os-arquivos-do-app)
- [O que o app não faz](#o-que-o-app-não-faz)

---

## Primeira abertura

Na primeira vez aparecem as **boas-vindas**, uma tela por vez (`Enter` ou `→` avança, `←` volta):

1. **Apresentação** (quatro telas curtas): o que o app faz, o cofre cifrado e o aviso de não perder a senha. Na última, marque **Entendi** e clique em **Criar cofre**.
2. **Senha mestra**: escolha a senha que abre o cofre. Mínimo de 8 caracteres; digite duas vezes.
3. **Chave de recuperação** (`XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`): copie e guarde num gerenciador de senhas ou no papel. Ela aparece só agora. Para continuar, marque que guardou.
4. **Primeiros passos**: importar do `~/.ssh/config`, importar um backup `.clientssh`, criar a primeira conexão ou só explorar.

Depois o app oferece um **tour guiado** de um minuto. Dá para pular e fazer depois pela paleta (`⌘K`) ou em **Configurações → Sobre**.

## Destrancar o cofre

Ao abrir o app, ou depois do auto-lock, digite a **senha mestra**.

- **Touch ID** (Mac): se estiver ligado em Configurações, o app pede a digital sozinho. A senha continua valendo.
- **Esqueci a senha**: abre duas opções.
  - **Usar a chave de recuperação**: digite a chave (maiúsculas, minúsculas, espaços ou sem hífen, tanto faz) e escolha uma senha nova. A chave de recuperação continua valendo.
  - **Começar do zero**: cria um cofre novo e vazio. Precisa digitar `APAGAR` para confirmar. O cofre antigo não é apagado: fica guardado como `vault.bin.<data>.old` na pasta do app, caso você lembre a senha depois. Em seguida dá para trazer as conexões de um backup `.clientssh` ou do `~/.ssh/config`.

Errar a senha não apaga nem altera nada.

## Tela principal

- **Barra lateral** (esquerda): busca (`Esc` limpa), botões de nova conexão, novo grupo e importar `~/.ssh/config`; a lista de conexões e grupos (clique no grupo para abrir ou fechar); embaixo, **Exportar**, **Importar** e **Configurações**. O ícone do servidor fica **verde** quando há uma aba conectada a ele e **amarelo piscando** enquanto conecta; a conexão da aba em uso fica destacada. Clicar numa conexão que já tem aba aberta leva para essa aba; `Ctrl`+clique (`⌘`+clique no Mac) abre outra.
- **Abas** (topo): **Início**, uma aba por servidor aberto e a aba de Configurações quando aberta. Na direita da barra de abas, cada servidor alterna entre **Terminal** e **Arquivos**.
- **Cadeado** (canto superior direito): tranca o cofre na hora. Terminais abertos continuam conectados.

## Conexões

Clique em **+** (Nova conexão) e preencha:

| Campo | Observação |
|---|---|
| Nome | Como aparece na lista |
| Host | Endereço ou IP |
| Porta | Padrão 22 |
| Usuário | Usuário do servidor |
| Grupo | Opcional |
| Autenticação | **Senha** ou **Chave privada** |

**Senha**: fica no cofre. Ao editar, deixe o campo vazio para manter a senha salva.

**Chave privada**: escolha o arquivo (`Escolher arquivo…`) ou cole o conteúdo (`-----BEGIN OPENSSH PRIVATE KEY-----`). Aceita OpenSSH e PEM: **ed25519, RSA e ECDSA**. Se a chave tem passphrase, preencha **Passphrase da chave**. O app só salva a conexão se a chave abrir com essa passphrase, e avisa se faltou a passphrase ou se ela está errada. Chaves copiadas que perderam as quebras de linha (tudo numa linha só, ou com quebras de Mac antigo) são reorganizadas sozinhas.

Na lista, **clique numa conexão para abrir o terminal**. Passe o mouse para **editar** ou **excluir**. Para mudar de grupo, edite a conexão e escolha o grupo.

### Primeira conexão a um servidor

O app mostra o **fingerprint SHA256** da chave do servidor e pergunta se você confia nele. Confirme só se o fingerprint bater com o do servidor. A partir daí, a chave fica salva.

Se um dia a chave do servidor **mudar**, a conexão é bloqueada com o alerta **"A chave do servidor mudou!"**. Isso pode ser um servidor reinstalado ou alguém interceptando a conexão. Só clique em **Substituir chave e conectar** se tiver certeza de que a troca é legítima.

## Grupos e busca

- **Novo grupo** (ícone de pasta com +): organize por projeto, cliente ou ambiente. Grupos podem ser recolhidos.
- **Busca**: filtra por nome, host ou usuário enquanto você digita. Sem resultado, aparece "Nada encontrado.".

## Terminal

Cada servidor abre numa **aba**, e dá para ter vários ao mesmo tempo.

- **Buscar no terminal**: `⌘F` (Mac) ou `Ctrl+F`. `Enter` vai para o próximo, `Shift+Enter` para o anterior, `Esc` fecha.
- **Copiar e colar** no Windows e Linux: `Ctrl+Shift+C` copia; `Ctrl+V` ou `Ctrl+Shift+V` cola (o `Ctrl+C` continua mandando interrupção ao servidor). Quem usa `Ctrl+V` no vim pode desligar **Ctrl+V cola** em **Configurações → Terminal**; aí só `Ctrl+Shift+V` e o clique direito colam. No Mac, `⌘C` e `⌘V`. **Clique direito**: com texto selecionado copia, sem seleção cola. Texto colado vai como está, sem caracteres estranhos: quebras de linha viram Enter e programas que pedem colagem protegida (bracketed paste) a recebem.
- **Links** no terminal abrem no navegador ao clicar.
- **Conexão caiu?** Se foi a rede (Wi-Fi caiu, VPN, servidor reiniciando), o app tenta reconectar sozinho: 1s, 2s, 4s… até 30s, no máximo 10 vezes, e na hora em que a rede volta. Uma barra no topo mostra a tentativa, com **Reconectar agora** e **Cancelar**. Senha errada, chave do servidor recusada ou `exit` no shell não reconectam: aparece o motivo e o botão **Reconectar**.
- Aparência (tema, fonte, tamanho, altura da linha, cursor) em **Configurações → Terminal**, valendo na hora para todos os terminais abertos.

O histórico guarda as últimas 10.000 linhas.

## Autocompletar e snippets

Enquanto você digita, o resto do comando aparece **apagado** depois do cursor:

- `→` ou `End` aceita a sugestão inteira; `Ctrl+→` (`⌥→` no Mac) aceita só a próxima palavra. Seguir digitando ignora. O `Tab` continua sendo do shell.
- As sugestões vêm, nesta ordem, dos seus **snippets**, dos **comandos que você já rodou naquele servidor**, dos **programas instalados no servidor** (lidos ao conectar) e de **caminhos** que começam com `/` ou `~/` (pelo SFTP). Caminhos relativos não são sugeridos, porque o app não sabe em que pasta o shell está.
- A sugestão some quando o shell mexe na linha sozinho (`↑`, `Tab`, `Ctrl+R`) ou dentro de programas de tela cheia (vim, less, htop), e volta no próximo Enter.
- **Histórico**: até 1.000 comandos por servidor, no cofre cifrado. Não guarda linhas que começam com espaço, nem as que parecem ter senha ou token (`-pSENHA`, `password=`, `token=`, `Authorization:`, chaves como `ghp_` e `sk-`), nem o que você digita sem eco (a senha do `sudo`, por exemplo).
- **Snippets**: comandos salvos com nome, na seção **Snippets** da barra lateral (`+` cria; lápis edita; lixeira apaga) e na paleta (`⌘K`). Clique manda o comando para o terminal da aba ativa **sem Enter**, para você conferir antes. Cada snippet vale para todos os servidores ou só para os que você marcar.
- Desligar: **Configurações → Terminal → Autocompletar** (geral, histórico ou programas do servidor, e **Limpar histórico**). Só um servidor: **Editar conexão → Autocompletar comandos neste servidor**, que também tem **Limpar histórico**.

## Arquivos (SFTP e SCP)

Na aba de um servidor, clique em **Arquivos**. Seu computador fica à **esquerda** e o servidor à **direita**.

- **Servidor para servidor**: no título do painel da esquerda (**Este computador ⌄**) escolha outro servidor: um já aberto em outra aba (**Servidores abertos**) ou qualquer conexão salva (**Conectar e abrir aqui**, que conecta numa aba em segundo plano). Daí é só arrastar, ou usar **Enviar para …**, de um servidor para o outro. Os arquivos passam pelo app em fluxo, sem ficar no seu disco, e nenhum servidor recebe a senha ou a chave do outro. Precisa de SFTP nos dois. Se o servidor da esquerda desconectar, o painel volta para o computador.

- **Navegar**: duplo clique ou `Enter` abre a pasta; `Backspace` ou a seta **Pasta acima** sobe um nível; clique num trecho do caminho para voltar até ele.
- **Digitar ou colar um caminho**: `⌘L` / `Ctrl+L`, o botão **Digitar caminho** ou um clique no espaço vazio da barra. Aceita caminho absoluto, `~` (sua pasta pessoal ou a do usuário no servidor) e relativo. `Enter` vai, `Esc` cancela.
- **Enviar e baixar**: arraste os arquivos de um lado para o outro, ou solte numa pasta da lista para mandar direto para ela. Pastas vão inteiras. Também dá para arrastar arquivos do Finder ou do Explorer direto para o lado do servidor.
- **Substituir?** Se já existe arquivo com o mesmo nome no destino, o app pergunta antes de sobrescrever.
- **Selecionar**: clique; `⌘`/`Ctrl` + clique para vários; `⌘A` / `Ctrl+A` seleciona tudo.
- **Nova pasta**, **Renomear** (`F2`), **Excluir** (`Delete`, ou `⌘⌫` no Mac, com confirmação) e **Atualizar**. No seu computador, excluir manda para a **Lixeira**; no servidor, apaga de vez.
- **Permissões** (chmod): no servidor, quando a conexão usa SFTP.
- **Ordenar**: clique no cabeçalho Nome, Tamanho ou Modificado.
- **Fila de transferências** (embaixo): progresso de cada envio, download e cópia entre servidores; **Limpar concluídas** limpa a lista.

### SFTP ou SCP

O app usa **SFTP** quando o servidor oferece. Se o servidor só tem **SCP** (sem SFTP), a visão Arquivos entra no modo SCP: o lado do servidor vira um campo de caminho onde você digita a pasta, e envio e download continuam funcionando. Navegação em lista e permissões precisam de SFTP.

Se a conexão cair na visão Arquivos, aparece o motivo e o botão **Reconectar**.

## Importar do ~/.ssh/config

Botão **Importar ~/.ssh/config** na barra lateral, na paleta ou em **Configurações → Dados**.

O app lê `Host`, `HostName`, `User`, `Port` e `IdentityFile` e mostra uma prévia. Você escolhe quais hosts importar. As chaves privadas apontadas por `IdentityFile` vão para o cofre. Sem `IdentityFile`, o app procura as chaves padrão, como o OpenSSH faz.

Fica de fora: hosts com curinga (`*`, `?`, `!`) e as diretivas `Include` e `Match`. Quando o arquivo usa `Include`, a prévia avisa.

## Levar para outro computador

**Exportar** (barra lateral ou **Configurações → Dados**): gera um arquivo `.clientssh` com todas as conexões, grupos, senhas, chaves e servidores conhecidos, cifrado com uma **senha própria da exportação** (não precisa ser a senha mestra). O arquivo é gravado com permissão só do seu usuário.

**Importar**: escolha o arquivo e digite a senha da exportação. O app mostra um resumo (quantas conexões, grupos e servidores conhecidos) antes de importar. Senha errada ou arquivo alterado: nada muda no seu cofre.

Use também como **backup**.

## Paleta de comandos

`⌘K` no Mac. No Windows e Linux, `Ctrl+Shift+K` em qualquer lugar, ou `Ctrl+K` fora do terminal.

Digite parte do nome para:

- **Abas abertas**: pular para uma aba.
- **Abrir terminal**: qualquer conexão, buscando por nome, usuário, host ou grupo.
- **Ações**: nova conexão, novo grupo, importar `~/.ssh/config`, exportar, importar, ir para o início, configurações, tour guiado, trancar cofre.
- **Tema do app**: claro, escuro ou sistema.

A busca casa palavras inteiras, sem diferença de acento ou maiúscula.

## Configurações

Abra pelo ícone de engrenagem, pela paleta ou com `⌘,` / `Ctrl+,`. Tudo salva na hora.

### Aparência

**Tema do app**: Claro, Escuro ou Sistema. O tema vale inclusive na tela de desbloqueio.

**Janela**: **Fechar para a bandeja** faz o X esconder o app num ícone perto do relógio (no Mac, na barra de menus), com as sessões abertas; clique no ícone para voltar e use **Sair** no menu dele para fechar de vez. **Iniciar minimizado** abre o app minimizado na barra de tarefas, ou só na bandeja se a outra opção estiver ligada. As duas ficam em `ui.json` e valem antes do desbloqueio. Com o app na bandeja, uma versão nova aparece no menu do ícone (**Atualização pronta para instalar…**), que abre a janela para confirmar. **No Linux** o ícone da bandeja só aparece em ambientes com suporte (KDE, ou GNOME com a extensão AppIndicator), então lá o X **minimiza** em vez de esconder, e iniciar minimizado usa a barra de tarefas: o app nunca fica sem caminho de volta.

### Segurança

| Opção | Valores |
|---|---|
| Trancar após inatividade | Nunca, 1, 5, 15 (padrão), 30 minutos, 1, 2 ou 4 horas |
| Trancar ao bloquear a tela | Liga/desliga (padrão ligado). Também ao suspender o computador |
| Desbloquear com Touch ID | Só no Mac com Touch ID. A senha continua valendo |
| Trancar agora | Tranca na hora |
| Chave de recuperação | Gerar nova chave (pede a senha mestra). A anterior deixa de valer |
| Senha mestra | Trocar senha (pede a atual). Chave de recuperação e Touch ID continuam valendo |

Trancar o cofre não fecha os terminais abertos.

### Terminal

| Opção | Valores |
|---|---|
| Tema | ClientSSH, Meia-noite, Floresta, Papel |
| Fonte | Geist Mono, JetBrains Mono, monoespaçada do sistema |
| Tamanho | 10 a 24 (padrão 13) |
| Altura da linha | 1.0 a 1.6 (padrão 1.2) |
| Cursor | Bloco, Barra, Sublinhado |
| Cursor piscando | Liga/desliga |
| Ctrl+V cola (Win/Linux) | Liga/desliga |
| Autocompletar | Sugerir comandos, lembrar comandos digitados, sugerir programas do servidor, limpar histórico |

Uma prévia mostra o resultado. **Restaurar padrão** volta tudo como era.

### Conexão

| Opção | Valores | O que faz |
|---|---|---|
| Tempo para conectar | 10, 20, 30 (padrão), 60 ou 120 s | Quanto esperar o servidor responder |
| Manter conexão viva | Desligado, a cada 10, 15 (padrão), 30 ou 60 s | Sinal periódico para a sessão parada não cair |
| Desconectar após falhas | 3, 5, 10 (padrão) ou 20 sem resposta | Quando considerar a conexão perdida |

Vale para as próximas conexões; terminais já abertos mantêm o valor de quando conectaram.

### Dados

Quantas conexões estão salvas, **Exportar**, **Importar** e **Importar ~/.ssh/config**.

### Sobre

Versão do app, do Electron, do Chromium e do Node; autor e licença; link para o código-fonte; **Atualizações**; **Tour guiado**.

**Atualizações**:

- **Procurar agora** confere se há versão nova.
- **Procurar sozinho**: ao abrir o app e a cada 6 horas (padrão ligado). Só consulta `github.com`.
- No **Windows (instalador)**, **AppImage** e **.deb**, a versão nova é baixada em segundo plano. Quando termina, aparece **Atualização pronta** com o botão **Reiniciar**. Se houver terminal aberto, o app pede confirmação antes. Se você só fechar o app, a atualização é instalada na saída.
- No **Mac** e no **Windows portátil**, aparece **Nova versão disponível** com o botão **Baixar**, que abre o arquivo da versão nova no navegador. Instale por cima: o cofre continua.

## Atalhos de teclado

No Windows e Linux, troque `⌘` por `Ctrl`.

| Atalho | Onde | O que faz |
|---|---|---|
| `⌘K` (Win/Linux: `Ctrl+Shift+K`, ou `Ctrl+K` fora do terminal) | Qualquer lugar | Paleta de comandos |
| `⌘,` | Qualquer lugar | Configurações |
| `⌘F` | Terminal | Buscar no terminal |
| `Ctrl+Shift+C` / `Ctrl+V` ou `Ctrl+Shift+V` | Terminal (Win/Linux) | Copiar / colar (clique direito também: copia a seleção ou cola) |
| `⌘L` | Arquivos | Digitar ou colar caminho |
| `Enter` | Arquivos | Abrir pasta |
| `Backspace` | Arquivos | Pasta acima |
| `⌘A` | Arquivos | Selecionar tudo |
| `F2` | Arquivos | Renomear |
| `Delete` / `⌘⌫` | Arquivos | Excluir |
| `Esc` | Diálogos, busca, caminho | Fechar / cancelar |
| Setas, `Esc` | Tour | Avançar, voltar, sair |

## Onde ficam os arquivos do app

| Sistema | Pasta |
|---|---|
| macOS | `~/Library/Application Support/ClientSSH/` |
| Windows | `%APPDATA%\ClientSSH\` |
| Linux | `~/.config/ClientSSH/` |

| Arquivo | Conteúdo |
|---|---|
| `vault.bin` | O cofre cifrado (conexões, senhas, chaves, servidores conhecidos, preferências) |
| `vault.bin.<data>.old` | Cofre antigo guardado ao "começar do zero" |
| `bio.bin` | Chave do Touch ID, cifrada pelo Keychain (só no Mac, se ligado) |
| `ui.json` | Tema do app, fechar para a bandeja e iniciar minimizado (não é segredo) |
| `update.json` | Se o app procura atualizações sozinho |

Para fazer backup, use **Exportar** em vez de copiar o `vault.bin`: o arquivo exportado tem senha própria e importa em qualquer sistema.

Desinstalar o app não apaga essa pasta. Para remover tudo, apague a pasta depois de desinstalar.

## O que o app não faz

Nesta versão:

- autenticação por **ssh-agent**, **keyboard-interactive / 2FA** e **jump host / ProxyJump**;
- **port forwarding** (túneis);
- **FTP / FTPS**;
- sincronização em nuvem;
- outros idiomas além do português;
- desbloqueio biométrico no Windows (Windows Hello) e no Linux.
