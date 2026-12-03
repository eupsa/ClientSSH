import { Terminal } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function App(): React.JSX.Element {
  return (
    <main className="flex h-screen flex-col items-center justify-center gap-4">
      <Terminal className="size-10 text-muted-foreground" strokeWidth={1.5} />
      <h1 className="text-2xl font-semibold tracking-tight">ClientSSH</h1>
      <p className="font-mono text-sm text-muted-foreground">ssh user@host</p>
      <Button>Nova conexão</Button>
    </main>
  )
}
