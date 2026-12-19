# @clientssh/ui

Design system do ClientSSH: **tokens + hooks + componentes com a mesma API** para Electron (React DOM) e React Native.

```
src/
  tokens/   cores, tipografia, espaço, raio, movimento, tema do xterm  (sem dependências)
  core/     hooks e utilitários compartilhados + contratos de props
  web/      componentes React DOM + styles.css   → Electron
  native/   componentes React Native             → iOS/Android
fonts/      Geist e Geist Mono (SIL OFL)
GUIA-UI-UX.md   regras de UI e UX
LIBS.md         bibliotecas de cada app, com versões
```

## Uso

```tsx
// Electron (renderer)
import '@clientssh/ui/styles.css';
import { ThemeProvider, Button, HostRow } from '@clientssh/ui';

// React Native — mesmo import; o Metro resolve src/native pela condição "react-native"
import { ThemeProvider, Button, HostRow, fontAssets } from '@clientssh/ui';

// Só tokens (main process, xterm, scripts)
import { xtermTheme, motion } from '@clientssh/ui/tokens';
```

## Scripts

```bash
npm install
npm run typecheck   # web e native
npm run build       # dist/web, dist/tokens, tipos native, dist/styles.css
```

Testado: `typecheck` sem erros nas duas plataformas, `build` ok e render dos componentes web em SSR.

## Instalar nos apps

1. **Monorepo (recomendado):** `packages/ui` + `apps/desktop` + `apps/mobile`, dependência `"@clientssh/ui": "workspace:*"`.
2. **Repositório git privado:** `"@clientssh/ui": "github:SEU_USUARIO/clientssh-ui#v0.1.0"`.
3. **GitHub Packages / npm privado:** remova `"private": true` e publique.

No Expo, se o pacote estiver fora da pasta do app, adicione a pasta em `watchFolders` do `metro.config.js`.
