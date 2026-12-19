import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/jetbrains-mono'
import '@clientssh/ui/styles.css' // tokens, fontes Geist e classes do design system
import './index.css'
import App from './App'
import { trackActivity } from './activity'
import { wireTheme } from './theme'

// Plataforma no <html> p/ CSS escolher fundo translúcido (mac/win) ou sólido (linux)
document.documentElement.dataset.platform = window.api.platform
trackActivity()
wireTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
