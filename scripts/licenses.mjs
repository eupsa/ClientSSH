// Gera THIRD_PARTY_LICENSES.md com as bibliotecas que vão dentro do app.
// Uso: npm run licenses (rode depois de mudar dependências).
import { execSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// pacotes do renderer: vão no bundle mesmo sendo devDependencies
const RENDERER = [
  'react', 'react-dom', 'scheduler', 'zustand', 'sonner', 'cmdk', 'lucide-react', 'motion', 'radix-ui',
  'react-resizable-panels', '@tanstack/react-virtual', 'class-variance-authority', 'cn', 'driver.js',
  '@xterm/xterm', '@xterm/addon-fit', '@xterm/addon-search', '@xterm/addon-web-links', '@xterm/addon-webgl',
  '@fontsource-variable/geist', '@fontsource-variable/geist-mono', '@fontsource-variable/jetbrains-mono',
  'tw-animate-css', 'tailwindcss', 'electron'
]

const seen = new Map()
function add(dir) {
  const pj = join(dir, 'package.json')
  if (!existsSync(pj)) return
  const p = JSON.parse(readFileSync(pj, 'utf8'))
  if (!p.name || seen.has(p.name)) return
  const lic = typeof p.license === 'string' ? p.license : p.license?.type ?? (p.licenses ?? []).map((l) => l.type).join(' OR ') ?? '?'
  const repo = typeof p.repository === 'string' ? p.repository : p.repository?.url ?? p.homepage ?? ''
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f))
  seen.set(p.name, { name: p.name, version: p.version, license: lic || '?', repo: repo.replace(/^git\+/, '').replace(/\.git$/, ''), text: file ? readFileSync(join(dir, file), 'utf8').replace(/\r\n?/g, '\n').trim() : '' })
  // dependências de runtime do pacote (recursivo)
  // o pacote npm electron só baixa o binário: as dependências dele não vão no app
  if (p.name !== 'electron') for (const d of Object.keys(p.dependencies ?? {})) add(join('node_modules', d))
}

// main: dependências de produção e as transitivas
const prod = execSync('npm ls --omit=dev --all --parseable', { encoding: 'utf8' }).split('\n').filter((l) => l.includes('node_modules'))
for (const dir of prod) add(dir)
for (const n of RENDERER) add(join('node_modules', n))
// radix-ui reexporta os @radix-ui/*
for (const d of existsSync('node_modules/@radix-ui') ? readdirSync('node_modules/@radix-ui') : []) add(join('node_modules/@radix-ui', d))

const list = [...seen.values()].filter((p) => p.name !== 'clientssh').sort((a, b) => a.name.localeCompare(b.name))
const out = [
  '# Licenças de terceiros',
  '',
  'O ClientSSH usa as bibliotecas abaixo. Cada uma segue a sua própria licença; o texto completo vem logo depois da tabela.',
  'O Electron também inclui o Chromium: os avisos dele vão junto do app instalado (`LICENSES.chromium.html`).',
  '',
  '_Gerado por `npm run licenses`._',
  '',
  '| Pacote | Versão | Licença |',
  '|---|---|---|',
  ...list.map((p) => `| ${p.repo.startsWith('http') ? `[${p.name}](${p.repo})` : p.name} | ${p.version} | ${p.license} |`),
  '',
  ...list.flatMap((p) => [`## ${p.name} ${p.version}`, '', `Licença: ${p.license}`, '', p.text ? '```text\n' + p.text.replace(/```/g, "'''") + '\n```' : '_Sem arquivo de licença no pacote; veja o repositório._', ''])
]
writeFileSync('THIRD_PARTY_LICENSES.md', out.join('\n'))
console.log(`${list.length} pacotes em THIRD_PARTY_LICENSES.md`)
const odd = list.filter((p) => !/^(MIT|ISC|Apache-2\.0|BSD-[23]-Clause|0BSD|OFL-1\.1|BlueOak-1\.0\.0|\(MIT OR CC0-1\.0\)|MIT-0|Unlicense|Python-2\.0|CC0-1\.0|BSD)$/.test(p.license))
if (odd.length) console.log('Conferir licença:', odd.map((p) => `${p.name}=${p.license}`).join(', '))
