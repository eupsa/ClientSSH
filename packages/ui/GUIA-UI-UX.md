# ClientSSH — Guia de UI e UX (v0.1)

Vale para o app **Electron** (desktop) e o app **React Native** (iOS/Android). As regras e os componentes saem do pacote `@clientssh/ui`, então as duas plataformas ficam iguais por construção, e não por disciplina.

## Resumo em 10 regras

1. **Preto e branco.** Cor só existe para estado: verde = conectado, âmbar = reconectando, vermelho = erro. Nunca decorativa.
2. **Dark é o padrão.** O tema claro existe, mas o terminal é sempre escuro.
3. **Nada de valor solto.** Cor, espaço, raio, fonte e tempo vêm de `@clientssh/ui/tokens`.
4. **Geist para interface, Geist Mono para dados técnicos** (host, IP, porta, fingerprint, caminho, comando, latência).
5. **Grid de 4px.** Espaços permitidos: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.
6. **Desktop é denso, celular é tocável.** Controles de 32px no desktop; mínimo de 44pt no toque.
7. **Loader só depois de 300ms.** Use `<Delayed>`; operações rápidas não piscam nada na tela.
8. **Toda espera diz o que está acontecendo** ("autenticando", "sincronizando 12 hosts"), nunca só um spinner.
9. **Teclado primeiro no desktop** (⌘K abre tudo). **Polegar primeiro no celular** (ação principal embaixo).
10. **Respeite Reduzir Movimento** e mantenha contraste AA. Os componentes já fazem isso; não desligue.

---

## 1. Como usar o pacote

```bash
# monorepo (recomendado): packages/ui + apps/desktop + apps/mobile
npm i @clientssh/ui        # ou "workspace:*" / dependência git privada
```

O mesmo import serve as duas plataformas:

```tsx
import { ThemeProvider, Button, HostRow, Handshake, Delayed, CursorLoader } from '@clientssh/ui';
```

O `package.json` do pacote usa a condição `"react-native"`: o Metro pega `src/native`, o Vite/Electron pega `dist/web`. A tela é escrita uma vez na cabeça; muda só o layout.

**Electron (renderer):**
```tsx
import '@clientssh/ui/styles.css';                     // fontes + variáveis + classes
<ThemeProvider defaultPref="dark"><App /></ThemeProvider>
```
**React Native (Expo):**
```tsx
import { useFonts } from 'expo-font';
import { fontAssets, ThemeProvider } from '@clientssh/ui';
const [ok] = useFonts(fontAssets);   // segure a splash até ok === true
```

Tokens isolados (main process do Electron, config do xterm, scripts): `import { xtermTheme, motion } from '@clientssh/ui/tokens'`.

---

## 2. Cor

| Token | Dark | Light | Uso |
|---|---|---|---|
| `bg` | #0A0A0A | #FAFAFA | Fundo da janela/tela |
| `surface` | #111111 | #FFFFFF | Painéis, cards, sidebar |
| `elevated` | #171717 | #FFFFFF | Menus, popovers, modais, hover |
| `border` / `borderStrong` | #262626 / #3A3A3A | #E4E4E4 / #CFCFCF | Divisores / bordas de input e botão secundário |
| `text` | #FAFAFA | #0A0A0A | Texto principal |
| `textMuted` | #8A8A8A | #6B6B6B | Secundário (ambos AA) |
| `textSubtle` | #5C5C5C | #8A8A8A | Placeholder e desabilitado. Nunca texto que precisa ser lido |
| `inverseBg` | #FAFAFA | #0A0A0A | Botão primário |
| `connected` / `reconnecting` / `error` | #22C55E / #F59E0B / #EF4444 | versões mais escuras | Só status |

Regras:
- **No máximo um botão primário (invertido) por tela.**
- `#8A8A8A` sobre `#FAFAFA` **não passa AA**. No tema claro o pacote já troca para `#6B6B6B`.
- Estado nunca depende só da cor: o `StatusDot` tem rótulo acessível e o `HostRow` escreve o estado em texto.
- Sem gradiente, sem sombra colorida, sem glow. Profundidade vem de `surface` → `elevated` + borda.

## 3. Tipografia

| Variante | Tamanho/linha | Peso | Fonte | Quando |
|---|---|---|---|---|
| `title` | 24/32 | 600 | Geist | Título de tela (um por tela) |
| `heading` | 16/24 | 600 | Geist | Seções, título de modal |
| `body` | 14/20 | 400 | Geist | Texto corrido |
| `label` | 13/18 | 500 | Geist | Rótulo de campo, botão, nome do host |
| `caption` | 12/16 | 400 | Geist | Ajuda, metadados |
| `mono` | 13/20 | 400 | Geist Mono | Saída de comando, loaders, logs |
| `code` | 12/16 | 500 | Geist Mono | `user@host:porta`, IP, fingerprint, latência |

- No celular, **inputs usam 16pt** (abaixo disso o iOS dá zoom). O pacote já faz isso.
- Texto de interface em **sentença** ("Adicionar host"), nunca TUDO MAIÚSCULO.
- Texto de loader e status em **minúsculas, estilo terminal** ("conectando a prod-01…").
- Dados técnicos são **selecionáveis** (`selectable`); o resto da interface não (parece app nativo, não página web).

## 4. Espaço, raio e densidade

- Espaço: `space[1..16]` = 4…64px. Padding de card 16; entre campos 12; entre seções 24/32.
- Raio: `sm 4` (kbd, skeleton), `md 8` (botão, input, linha), `lg 12` (card, janela, modal). Ícone do app: 22%.
- Altura de controle: desktop `28/32/40`; toque `36/44/52`. Alvo mínimo de toque: **44pt** (o pacote usa `hitSlop`).
- Desktop: largura mínima da janela 960×600; sidebar de hosts 240–280px, redimensionável.

## 5. Componentes do pacote (mesma API nas duas plataformas)

| Componente | Para quê | Observações |
|---|---|---|
| `ThemeProvider`, `useTheme` | Tema `dark` / `light` / `system` | Dark é o padrão |
| `Text` | Todo texto | `variant`, `muted`, `selectable` |
| `Button` | Ações | `primary` (1 por tela), `secondary`, `ghost` (barras e ícones), `danger` (destrutivo). `loading` troca o ícone por braille |
| `Input` | Campos | `label`, `hint`, `error`, `mono` (host, porta, usuário), `secure` (senha), `onBlur` (validar ao sair), `keyboardType` (`numeric` na porta) |
| `Dialog` | Confirmação | `title`, `description`, `confirmLabel`, `cancelLabel`, `destructive`; Esc/voltar/fora = cancelar |
| `Card` | Agrupar conteúdo | Borda, sem sombra |
| `StatusDot` | Estado da conexão | Pisca em `connecting`/`reconnecting` |
| `HostRow` | Linha da lista de hosts | Nome + `user@host:porta` + latência/estado |
| `EmptyState` | Lista vazia | Símbolo `>_` + frase + 1 ação |
| `Kbd` | Atalho (desktop) | No native renderiza nada |
| `ClientSSHSymbol` | Marca `>_` | Só preto ou branco |
| `CursorLoader` | Espera curta e indefinida | Abrir app, carregar tela |
| `Braille` | Espera com rótulo | Sincronizar, listar arquivos |
| `Typing` | Texto sendo "digitado" | Empty states e splash; não usar em fluxo crítico |
| `Handshake` | Etapas de conexão SSH (0–4) | resolvendo host → troca de chaves → autenticando → abrindo shell |
| `Progress` | Progresso conhecido | Barra ASCII `[████░░░░] 60%` (SFTP, backup) |
| `Skeleton` | Lista/conteúdo carregando | Para conteúdo com formato conhecido |
| `Delayed` | Atrasa qualquer loader 300ms | Envolva todos os loaders |

Hooks e utilitários compartilhados: `useBlink`, `useFrame`, `useTyping`, `useDelayedVisible`, `useReducedMotion`, `formatAddress`, `formatLatency`, `formatBytes`, `asciiBar`, `connectionLabel`.

**Regra de ouro:** se um componente precisar existir nos dois apps, ele nasce no pacote com o contrato de props em `src/core` e duas implementações (`web` e `native`). Tela nenhuma estiliza botão "na mão".

## 6. Qual loader usar

| Situação | Componente |
|---|---|
| < 300ms | Nada |
| Espera curta sem texto (trocar de tela) | `CursorLoader` |
| Espera com contexto | `Braille label="…"` |
| Conectar a um host | `Handshake step={n}` |
| Transferência/backup com tamanho conhecido | `Progress value label` |
| Lista carregando | `Skeleton rows` |
| Botão aguardando resposta | `Button loading` (o botão fica desabilitado) |
| Splash | Máx. **1,2s**, fundo #0A0A0A, sem flash branco (assets em `clientssh-brand/assets/splash`) |

## 7. Estados de conexão (UX)

| Estado | Visual | Comportamento |
|---|---|---|
| `idle` | ponto cinza, "desconectado" | Clique/toque conecta |
| `connecting` | ponto âmbar piscando + `Handshake` | Cancelar sempre visível (Esc / botão) |
| `connected` | ponto verde + latência em ms | Aba/sessão ativa |
| `reconnecting` | ponto âmbar piscando, banner fino no topo do terminal | Reconexão automática com backoff (1s, 2s, 4s… até 30s); terminal fica legível, entrada bloqueada |
| `error` | ponto vermelho + mensagem acionável | Botões: "Tentar de novo" e "Editar host" |

- **Primeira conexão a um host:** mostrar o fingerprint (`code`, SHA256) e pedir confirmação. **Fingerprint mudou:** tela de alerta `danger`, sem "conectar mesmo assim" como ação primária.
- Nunca perder a sessão por causa da UI: fechar aba com processo rodando pede confirmação.

## 8. Mensagens e erros

- Formato: **o que aconteceu + o que fazer**. "Não foi possível autenticar em prod-01. Verifique a chave ou o usuário." Nunca "Erro 255".
- O detalhe técnico (stderr do ssh) fica num "Mostrar detalhes" em `mono`, copiável.
- Erro de campo aparece embaixo do campo, ao sair dele ou ao enviar; nunca enquanto a pessoa digita.
- Confirmação destrutiva repete o nome do objeto: "Excluir o host prod-01?" com botão `danger` "Excluir".
- Toasts só para resultado de ação em segundo plano ("Chave copiada"). Erro que exige ação não vai em toast.
- Idioma: pt-BR via i18n (`i18next`) desde o primeiro dia; nada de texto fixo no componente de tela.

## 9. Movimento

- Duração `120ms` (hover, pressionar), `200ms` (abrir menu/modal), `300ms` (troca de tela). Easing `cubic-bezier(.2,0,0,1)`.
- Cursor pisca 530ms/530ms em **corte seco**, sem fade.
- Nada anima por enfeite. Animação explica de onde algo veio ou que algo está vivo.
- Com Reduzir Movimento: loaders param no primeiro quadro, transições viram corte. Já implementado no pacote.

## 10. Terminal

- Electron: `@xterm/xterm` com `xtermTheme` do pacote. Celular: o **mesmo xterm.js dentro de `react-native-webview`**, então a renderização é idêntica.
- Fonte Geist Mono 13 (desktop) / 12 (celular), line-height 1.25, cursor bloco piscando, scrollback 10.000.
- Fundo sempre `#0A0A0A`, nos dois temas.
- Copiar ao selecionar é opcional (Ajustes); colar com várias linhas pede confirmação.
- Celular: barra acima do teclado com `Esc`, `Tab`, `Ctrl`, `Alt`, setas, `|`, `/`, `~`, `-`. Pinça ajusta o tamanho da fonte.
- Links clicáveis (`addon-web-links`), busca no buffer (`addon-search`, ⌘F).

## 11. Layout e navegação

**Electron**
- Barra de título `hiddenInset` (macOS) / `titleBarOverlay` (Windows), cor `#0A0A0A`.
- Sidebar: hosts (com grupos e busca) · Área principal: abas de sessão · Rodapé da aba: estado, latência, encoding.
- Atalhos: ⌘K paleta de comandos (`cmdk`), ⌘T nova sessão, ⌘W fechar, ⌘1–9 ir para aba, ⌘, ajustes, ⌘F buscar no terminal, ⌘⇧D dividir painel. Mostre atalhos com `Kbd` nos menus e tooltips.
- Menu de contexto nativo (`Menu` do Electron) no terminal e na lista de hosts.

**React Native**
- Abas embaixo: **Hosts · Sessões · Chaves · Ajustes**. Stack dentro de cada aba (`expo-router`).
- Ação principal ("Adicionar host", "Conectar") na metade de baixo da tela.
- Deslizar na linha do host: conectar / editar / excluir. Segurar: menu de contexto.
- Respeitar safe area e teclado (`react-native-safe-area-context`, `KeyboardAvoidingView`).
- Feedback tátil leve (`expo-haptics`) ao conectar, desconectar e em erro.

## 12. Segurança percebida

- Senha e passphrase sempre `secure`, nunca em log, nunca no estado global persistido.
- Desktop: segredos com `safeStorage` do Electron. Celular: `expo-secure-store` + desbloqueio por Face ID/digital (`expo-local-authentication`) para abrir chaves.
- Chave privada nunca é exibida inteira; mostre tipo, bits e fingerprint.
- Bloqueio automático após inatividade (configurável).

## 13. Acessibilidade

- Contraste mínimo AA (4,5:1 texto, 3:1 bordas de controle). Os tokens já respeitam.
- Foco visível só no teclado (`:focus-visible`), contorno de 2px `focus`.
- Todo botão só com ícone tem `accessibilityLabel`.
- Loaders têm `role="status"` / `progressbar` com rótulo.
- Ordem de tabulação segue a leitura; Esc fecha modal e cancela conexão.
- Dynamic Type no iOS: não fixe altura de texto; deixe as linhas crescerem.

## 14. O que muda entre plataformas (e o que não muda)

| Igual sempre | Pode mudar |
|---|---|
| Tokens, cores, fontes, textos, ícones (Lucide), loaders, estados, mensagens, regras de erro, tema do terminal | Densidade (32px vs 44pt), navegação (sidebar+abas vs tab bar), atalhos de teclado vs gestos, menus nativos, posição da ação principal |

## 15. Checklist para cada tela/PR

- [ ] Só tokens; nenhum hex, px ou ms solto
- [ ] No máximo 1 botão primário
- [ ] Dados técnicos em mono e selecionáveis
- [ ] Loaders dentro de `Delayed` e com rótulo
- [ ] Estados vazio, carregando, erro e sucesso desenhados
- [ ] Erros dizem o que fazer
- [ ] Funciona com teclado (desktop) e com 44pt (celular)
- [ ] Testado em dark, light e Reduzir Movimento
- [ ] Textos no i18n

---

## O que ainda falta (próximas versões)

- **Ver o app Electron atual.** Este guia e o pacote foram feitos a partir da marca; não tive acesso ao código do app. Comparar telas reais com o guia é o próximo passo.
- Componentes que ainda não estão no pacote: `Modal` com conteúdo livre, `Menu`, `Tooltip`, `Tabs`, `Toast`, `Switch`, `Select`, `SearchField`, `Banner` de reconexão, `TerminalView` (wrapper de xterm para Electron e WebView).
- Storybook (web) + Storybook RN para ver tudo lado a lado; testes visuais.
- Ícones: definir a lista oficial do Lucide e tamanho (16 desktop / 20–24 toque).
- Publicação do pacote: npm privado, GitHub Packages ou monorepo com workspaces.
- Tema do terminal configurável pelo usuário (hoje fixo no padrão da marca).
- Layout de tablet/iPad (sidebar + terminal como no desktop).
