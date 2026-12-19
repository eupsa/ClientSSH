import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// @clientssh/ui vive em packages/ui e entra pelo código-fonte (sem build do pacote).
const ui = resolve('packages/ui/src')

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: {
      alias: [
        { find: /^@clientssh\/ui\/tokens$/, replacement: `${ui}/tokens/index.ts` },
        { find: /^@clientssh\/ui\/styles\.css$/, replacement: `${ui}/web/styles.css` },
        { find: /^@clientssh\/ui$/, replacement: `${ui}/web/index.tsx` },
        { find: '@', replacement: resolve('src/renderer/src') }
      ]
    },
    plugins: [
      react(),
      tailwindcss(),
      // Só no `npm run dev`: o HMR do Vite precisa de websocket local. O build mantém connect-src 'none' (V2).
      {
        name: 'csp-dev-hmr',
        apply: 'serve',
        transformIndexHtml: (html) => html.replace("connect-src 'none'", 'connect-src ws://localhost:*')
      }
    ]
  }
})
