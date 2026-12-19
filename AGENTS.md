# Regras para agentes — ClientSSH

Leia `SPEC.md` antes de qualquer mudança. Ele é a fonte de verdade do escopo (§G, §C, §I), das invariantes (§V) e das tarefas (§T).

## Ícones

- Ícones sempre **sem background**: nada de círculo, quadrado, "chip" ou fundo colorido atrás do ícone.
- Use `lucide-react` direto, com `currentColor` herdando a cor do texto. Destaque de estado vem da cor do traço ou da opacidade, nunca de um fundo.
- Botões só de ícone (`variant="ghost"`) podem ter hover sutil no botão inteiro, mas o ícone em repouso fica sem fundo.
- **Use bastante ícone**: todo botão de ação com texto leva ícone antes do texto (Salvar = `Check`, Excluir = `Trash2`, Baixar = `Download`…; "Cancelar" fica só texto). Também levam ícone: títulos de diálogo, rótulos de campo, cabeçalhos de painel/seção, estados vazios, avisos e status. Carregando = `<Spinner />` (braille, `components/ui/brand.tsx`) no lugar do ícone; nunca `Loader2`.
- Mesmo ícone para a mesma ideia no app todo (ex.: servidor = `Server`, computador = `Laptop`, chave = `KeyRound`/`FileKey`, importar `~/.ssh/config` = `FileInput`). Traço `strokeWidth={1.75}`.

## Marca

- Design system: `@clientssh/ui` (`packages/ui`). Cor, raio, fonte e movimento vêm dos tokens dele (`--cssh-*` no CSS, `@clientssh/ui/tokens` no TS); não crie cor solta. Muda o visual base? Mude no pacote.
- Componentes em `components/ui/brand.tsx` (encaixe do pacote no app): `BrandSymbol` (`>_`; abaixo de 24px usa a variante pixel), `Wordmark`, e os loaders `Spinner`, `Typing`, `AsciiProgress`, `Skeleton`; `Handshake`, `CursorLoader`, `Braille` etc. vêm direto de `@clientssh/ui`. Não redesenhe o logo à mão.
- Logo só na cor do texto (`currentColor` do foreground): sem cor, gradiente, sombra ou fundo.
- Cores de estado (`text-/bg-state-connected`, `-reconnecting`, `-error`) só para estado de conexão.
- Loader de área só aparece depois de 300ms (`<Spinner delay />`, `Skeleton`, classe `cssh-delay`); spinner dentro de botão aparece na hora.
- Movimento: `ease-brand` (200ms); com `prefers-reduced-motion` os loaders ficam estáticos.

## Componentes

- **Nada de componente nativo** do navegador/SO na interface: sem `title=` (tooltip nativo), `<input type="checkbox|radio|date|number|file">`, `<select>`, `<progress>`, `alert/confirm/prompt`, barra de rolagem padrão.
- Use os do app: `Tip` (`components/ui/tooltip.tsx`), `Checkbox`, `Select`, `Dialog`/`AlertDialog`, `ConfirmDialog`, toasts do `sonner`. Faltou um? Crie em `components/ui/` sobre Radix, no visual do app.
- Tooltip: todo botão só de ícone tem `Tip` com o rótulo (e `kbd` se houver atalho). Caminhos longos usam `Tip mono`.
- Exceção: diálogos de arquivo do sistema (abrir/salvar) e menus nativos da janela/app.

## Versões de bibliotecas

- Toda lib nova ou atualizada entra na **última versão estável**. Confira antes com `npm view <pacote> version` em vez de confiar na memória.
- Só use uma versão mais antiga se a mais nova for incompatível (peer dependency, versão do Electron/Node, bug conhecido). Nesse caso, registre o motivo num comentário no `package.json` do PR ou na descrição do commit.
- Nada de versões beta, rc ou canary, salvo pedido explícito.
- Depois de instalar, rode o build e os testes para confirmar a compatibilidade.

## Gerais

- Sem servidor e sem chamadas de rede além das conexões SSH abertas pelo usuário e da checagem de atualização no GitHub (SPEC §C1, §V11, I.update).
- Segredos ficam só no processo main (SPEC §V1).
- Interface só em pt-BR.
