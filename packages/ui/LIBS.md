# ClientSSH — Bibliotecas (Electron + React Native)

Versões conferidas no registro do npm em **19/12/2026**. Regra: quando existe uma lib "gêmea" nas duas plataformas, use a gêmea, para o código e o comportamento ficarem parecidos.

## Resumo

| Camada | Electron | React Native | Compartilhado |
|---|---|---|---|
| Design system | `@clientssh/ui` (web) | `@clientssh/ui` (native) | tokens, hooks, textos |
| Terminal | `@xterm/xterm` | `@xterm/xterm` dentro de `react-native-webview` | `xtermTheme` |
| SSH | `ssh2` (main process) | `@dylankenneally/react-native-ssh-sftp` | modelo de host, estados |
| Ícones | `lucide-react` | `lucide-react-native` + `react-native-svg` | mesmos nomes de ícone |
| Toasts | `sonner` | `sonner-native` | API quase igual |
| Animação | `motion` | `react-native-reanimated` | tempos e easing dos tokens |
| Estado | `zustand` | `zustand` | stores iguais |
| Formulários | `react-hook-form` + `zod` | `react-hook-form` + `zod` | schemas iguais |
| i18n | `i18next` + `react-i18next` | idem | mesmos arquivos de tradução |
| Segredos | `safeStorage` (Electron) | `expo-secure-store` + `expo-local-authentication` | interface `SecretStore` |
| Persistência simples | `electron-store` | `react-native-mmkv` | interface `KVStore` |

## Compartilhadas (as duas apps e o pacote)

| Lib | Versão | Para quê |
|---|---|---|
| `react` | 19.3.1 | Base |
| `typescript` | 5.9.x (7.1.2 já saiu; migre quando o tooling acompanhar) | Tipos |
| `zustand` | 5.1.0 | Estado global (hosts, sessões, ajustes) |
| `zod` | 4.6.7 | Validação de host, porta, chave, import/export |
| `react-hook-form` | 7.94.0 | Formulários |
| `@hookform/resolvers` | 7.0.22 | Liga zod ao react-hook-form |
| `i18next` | 27.2.15 | Traduções |
| `react-i18next` | 18.0.3 | Hooks de tradução |
| `@tanstack/react-query` | 5.108.9 | Só se houver sync/nuvem/API |

## App Electron

| Lib | Versão | Para quê |
|---|---|---|
| `electron` | 45.8.2 | Runtime |
| `electron-vite` | 6.0.0 | Dev server e build (main, preload, renderer) com Vite |
| `vite` | 8.4.4 | Bundler do renderer |
| `react-dom` | 19.3.1 | Render |
| `electron-builder` | 26.18.0 | Empacotar (.dmg, .exe, AppImage). Ícones já em `clientssh-brand/assets/electron/build` |
| `electron-updater` | 6.8.11 | Atualização automática |
| `electron-log` | 5.4.4 | Logs em arquivo (sem segredos) |
| `electron-store` | 12.0.0 | Ajustes e lista de hosts (ESM only) |
| `ssh2` | 2.0.0 | Cliente SSH/SFTP no main process |
| `node-pty` | 1.1.0 | Só se tiver aba de shell local |
| `@xterm/xterm` | 6.0.0 | Terminal |
| `@xterm/addon-fit` | 0.11.0 | Ajustar ao tamanho |
| `@xterm/addon-webgl` | 0.19.0 | Render rápido |
| `@xterm/addon-search` | 0.16.0 | ⌘F |
| `@xterm/addon-web-links` | 0.12.0 | Links clicáveis |
| `@xterm/addon-unicode11` | 0.9.0 | Largura correta de emoji/CJK |
| `radix-ui` | 1.9.1 | Dialog, Menu, Tooltip, Tabs acessíveis (sem estilo; estilize com o pacote) |
| `cmdk` | 1.1.1 | Paleta de comandos ⌘K |
| `sonner` | 2.0.8 | Toasts |
| `motion` | 15.0.3 | Transições |
| `lucide-react` | 1.94.0 | Ícones |

Segredos: use `safeStorage` (nativo do Electron). **Não use `keytar`**: foi arquivado.

## App React Native (Expo)

| Lib | Versão | Para quê |
|---|---|---|
| `expo` | 58.1.4 | SDK (traz `react-native` 0.89 compatível) |
| `react-native` | 0.89.1 | Runtime |
| `expo-router` | 58.1.1 | Navegação (tabs + stack) |
| `react-native-screens` | 4.31.0 | Navegação nativa |
| `react-native-safe-area-context` | 5.11.1 | Notch e barra inferior |
| `react-native-gesture-handler` | 3.5.1 | Swipe nas linhas, pinça no terminal |
| `react-native-reanimated` | 4.8.1 | Animações |
| `react-native-webview` | 14.0.1 | Roda o xterm.js (terminal idêntico ao desktop) |
| `@dylankenneally/react-native-ssh-sftp` | 1.11.0 | SSH/SFTP nativo. **Exige development build** (não roda no Expo Go). Avalie a saúde da lib antes de fechar; alternativa é um módulo nativo próprio (Expo Modules) sobre libssh2 |
| `expo-secure-store` | 58.0.4 | Chaves e senhas no Keychain/Keystore |
| `expo-local-authentication` | 58.0.3 | Face ID / digital |
| `expo-font` | 58.0.12 | Carregar Geist (`fontAssets` do pacote) |
| `expo-splash-screen` | 58.0.15 | Segurar a splash até fontes e dados |
| `expo-haptics` | 58.0.8 | Feedback tátil |
| `expo-clipboard` | 58.0.4 | Copiar fingerprint, saída |
| `react-native-mmkv` | 4.3.2 | Ajustes e cache rápidos |
| `@shopify/flash-list` | 2.3.3 | Listas grandes de hosts/arquivos |
| `react-native-svg` | 15.16.2 | Necessária para os ícones |
| `lucide-react-native` | 1.94.0 | Mesmos ícones do desktop |
| `sonner-native` | 0.28.0 | Toasts (ou `burnt` 0.13.0 para toast nativo do iOS) |

## Ferramentas de desenvolvimento (as duas)

`eslint`, `prettier`, `vitest` (lógica e pacote), `@testing-library/react` e `@testing-library/react-native`, `storybook` (web e RN), `changesets` (versionar `@clientssh/ui`). Estas não tiveram versão conferida aqui; instale a mais recente.

## O que ficou de fora de propósito

- **Tailwind/NativeWind:** possível, mas duplicaria os tokens. O pacote já resolve estilo nas duas plataformas.
- **Tamagui / react-native-web para tudo:** une mais o código, porém troca o app Electron inteiro de stack. Só vale se for reescrever do zero.
- **UI kits prontos (MUI, Chakra, Paper):** brigam com a identidade P&B minimalista.
