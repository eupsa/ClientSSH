# Segurança e formatos

Como o ClientSSH protege seus acessos, o que vai para a rede e o formato exato dos arquivos. A fonte de verdade técnica é o [`SPEC.md`](../SPEC.md) (seções §I e §V).

## Resumo

| Ponto | Como é |
|---|---|
| Cifra | AES-256-GCM, IV aleatório novo a cada gravação |
| Derivação da senha | scrypt `N=2^17, r=8, p=1`, chave de 32 bytes, `maxmem` 256 MiB |
| Onde ficam os segredos | Só no processo principal (main). A interface nunca recebe senha ou chave de volta |
| Senha mestra | Nunca gravada em disco nem em log. Só a chave derivada fica em memória enquanto o cofre está aberto |
| Gravação | Atômica: `vault.bin.tmp`, `fsync`, `rename` |
| Servidores | Fingerprint SHA256 confirmado na 1ª conexão; chave diferente bloqueia a conexão |
| Rede | Só as conexões SSH que você abre e `github.com` (HTTPS) para atualização |
| Criptografia | Só `node:crypto`, sem módulo nativo |

## O cofre (`vault.bin`)

Guarda conexões, grupos, senhas, chaves privadas, passphrases, servidores conhecidos, preferências, snippets e o histórico de comandos do autocompletar. É um arquivo único, cifrado por inteiro.

### Formato CSSHV2 (atual)

```text
magic "CSSHV2" (6 bytes)
headerLen      u32
header         JSON { v: 2, slots: { password, recovery? } }
iv             12 bytes
tag            16 bytes
ciphertext     JSON do cofre cifrado
```

- Uma **chave de dados** (DK) de 32 bytes aleatórios cifra o conteúdo com AES-256-GCM.
- Cada **slot** embrulha a DK com um segredo diferente: `{ N, r, p, salt, iv, tag, wrapped }`. O scrypt deriva uma chave do segredo e do `salt` dele, e essa chave cifra a DK com AES-256-GCM.
  - slot `password`: a senha mestra;
  - slot `recovery`: a chave de recuperação.
- O cabeçalho inteiro (do `magic` ao fim do `header`) é **AAD** do GCM: mexer em qualquer byte dele faz o cofre recusar abrir.
- Trocar a senha, gerar outra chave de recuperação ou recuperar o acesso **só troca os slots**. A DK e o conteúdo continuam iguais.
- Segredo errado: erro de autenticação e o arquivo não é alterado.

### Formato CSSHV1 (legado)

```text
magic "CSSHV1" (6) | ver u8 | N, r, p (u32 cada) | salt 16 | iv 12 | tag 16 | ciphertext
```

Cofres antigos são lidos e migrados para CSSHV2 no primeiro desbloqueio. O slot de senha reaproveita a chave e o sal antigos.

### Versão do conteúdo

O JSON do cofre tem `schemaVersion` (hoje `1`). Um app mais antigo recusa abrir um cofre de versão mais nova, com mensagem clara, em vez de estragar os dados.

## Chave de recuperação

- 120 bits aleatórios, em base32 Crockford: `XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`.
- Gerada ao criar o cofre e, quando quiser, em **Configurações → Segurança** (pede a senha mestra; a anterior deixa de valer).
- Aparece **uma vez só**. Não fica gravada em claro em lugar nenhum: só o slot embrulhado.
- Ao digitar, o app aceita minúsculas, espaços, sem hífen, e troca `O` por `0` e `I`/`L` por `1`.

## Touch ID (macOS)

- Opcional, ligado em **Configurações → Segurança**.
- A DK é cifrada com o `safeStorage` do Electron (chave guardada no Keychain do Mac) e gravada em `bio.bin`.
- O `bio.bin` só é lido **depois** de `systemPreferences.promptTouchID` confirmar a digital.
- O app só toca no Keychain quando você liga o Touch ID ou destranca com ele. Abrir o app ou consultar o status nunca acessa o Keychain (assim o macOS não abre pedidos de permissão do nada).
- Desligar o Touch ID ou começar do zero apaga o `bio.bin`. Se a DK do `bio.bin` não abrir o cofre (por exemplo, depois de restaurar outro cofre), o app apaga o `bio.bin` e pede a senha.

## Começar do zero

Exige digitar `APAGAR`. O `vault.bin` **não é apagado**: vira `vault.bin.<timestamp>.old` na mesma pasta. O `bio.bin` é apagado. O app volta para as boas-vindas.

## Auto-lock

- Depois do tempo sem uso escolhido (padrão 15 min; `Nunca` desliga), a chave sai da memória e o app volta para a tela de desbloqueio.
- Também tranca ao bloquear a tela ou suspender o computador, se a opção estiver ligada (padrão).
- **As sessões SSH abertas continuam conectadas.** Trancar protege o cofre, não derruba o trabalho em andamento.

## Exportação (`.clientssh`)

```text
magic "CSSHX1" | (mesmo layout do CSSHV1) | salt e iv próprios | ciphertext
plaintext = JSON { schemaVersion, exportedAt, data }
```

- Cifrado com uma **senha própria da exportação**, independente da senha mestra.
- `data` tem o mesmo formato do conteúdo do cofre: conexões, grupos, segredos e servidores conhecidos.
- O arquivo é gravado com permissão `0600` (só o seu usuário lê).
- Na importação, senha errada ou tag GCM inválida dão erro e **o cofre não muda**. Arquivo de versão mais nova é recusado com aviso para atualizar o app.

## Servidores conhecidos (host key)

- Na primeira conexão o app mostra o fingerprint **SHA256** da chave do servidor e pede confirmação.
- A chave confirmada fica no cofre, por host e porta.
- Se o servidor apresentar outra chave, a conexão é **bloqueada** com um alerta forte. Só segue se você escolher substituir a chave explicitamente.

## Isolamento da interface

- O renderer roda com `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true`.
- CSP estrita, sem `unsafe-eval`, sem carregar nenhuma URL remota. `connect-src 'none'`: a interface não abre conexão de rede nenhuma (nem `fetch`, nem websocket). Navegação e janelas novas são bloqueadas.
- A interface só fala com o main por uma API tipada (`window.api`), nunca com `ipcRenderer` cru. Todo handler confere que a mensagem veio da página do próprio app; outra página é recusada.
- No app instalado, os fuses do Electron desligam `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` e `--inspect`, e o app só carrega o próprio `app.asar`, conferido por hash. Ninguém usa o ClientSSH como um Node genérico nem injeta código por variável de ambiente.
- Caminhos de arquivo (locais e remotos) vindos da interface são validados no main. Nada de input do usuário vai para um shell.
- Links clicados no terminal abrem no navegador do sistema, e só `http` e `https`.

## O que vai para a rede

1. **Conexões SSH/SFTP/SCP** que você abre, direto para o servidor, pela porta configurada.
2. **Atualização**: `https://github.com/eupsa/ClientSSH` (o feed de releases e os arquivos do release). Desligável em **Configurações → Sobre → Atualizações**. O GitHub vê o seu IP, como em qualquer download.

Copiar de um servidor para outro passa pelo app (lê de um, escreve no outro); os servidores não falam entre si e nenhum recebe a credencial do outro.

O autocompletar não abre conexão nova: lê a lista de programas do servidor por um comando fixo na própria sessão SSH (`ls` de cada pasta do `$PATH`) e lista pastas pelo SFTP da mesma sessão. O histórico fica só no cofre e não guarda linhas que parecem ter senha ou token, linhas que começam com espaço, nem o que é digitado sem eco (senha do `sudo`): o app só grava uma linha se ela apareceu na tela.

Nada mais: sem telemetria, sem conta, sem servidor próprio, sem CDN (fontes e ícones vão dentro do app).

## Atualização automática

- Fonte única: os releases do repositório `eupsa/ClientSSH`, por HTTPS.
- Cada arquivo baixado é conferido pelo **sha512** que está no `latest*.yml` do mesmo release.
- Nunca faz downgrade nem instala pré-release.
- Nunca reinicia sozinho: o app avisa e você escolhe quando reiniciar (com confirmação se houver terminal aberto).
- **Limite conhecido**: os instaladores não têm assinatura de código da Apple nem da Microsoft, e os manifestos de atualização não são assinados. A segurança da atualização depende da conta GitHub dona do repositório. Ela deve ter verificação em duas etapas.

## Uma instância só

O app roda uma única vez por usuário. Abrir de novo só traz a janela existente para a frente. Isso evita dois processos gravando o mesmo `vault.bin` ao mesmo tempo e o instalador da atualização travar com o app aberto.

## Relatar uma vulnerabilidade

Não abra issue pública. Use [Security → Report a vulnerability](https://github.com/eupsa/ClientSSH/security/advisories/new) no GitHub.
