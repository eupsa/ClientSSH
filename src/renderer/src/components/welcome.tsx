import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  FileInput,
  FolderTree,
  HardDriveDownload,
  KeyRound,
  LifeBuoy,
  LockKeyhole,
  Plus,
  ShieldCheck,
  SquareTerminal
} from 'lucide-react'
import { cn } from 'cn'
import { BrandSymbol } from '@/components/ui/brand'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useApp } from '@/store'
import { UnlockScreen } from './unlock-screen'
import { SshImportDialog } from './ssh-import-dialog'
import { RecoveryCodeCard } from './recovery'

// Boas-vindas da 1ª abertura (SPEC I.welcome): uma ideia por tela, pouco texto, depois cria o cofre.
type Slide = { Icon: typeof SquareTerminal; title: string; text: string }

const INTRO: Slide[] = [
  { Icon: SquareTerminal, title: 'Bem-vindo ao ClientSSH', text: 'Seus servidores SSH num lugar só.' },
  { Icon: FolderTree, title: 'Terminal e arquivos', text: 'Abra vários servidores em abas e arraste arquivos entre eles e seu computador.' },
  { Icon: LockKeyhole, title: 'Cofre cifrado', text: 'Senhas e chaves ficam protegidas por uma senha mestra.' },
  { Icon: KeyRound, title: 'Não perca a senha', text: 'Sem a senha mestra e sem a chave de recuperação, o cofre não abre.' }
]
const PASSWORD = INTRO.length
const RECOVERY = PASSWORD + 1
const FIRST_STEPS = PASSWORD + 2
const TOTAL = FIRST_STEPS + 1

export function Welcome(): React.JSX.Element {
  const phase = useApp((s) => s.phase)
  const finish = useApp((s) => s.finishWelcome)
  const edit = useApp((s) => s.edit)
  const openDialog = useApp((s) => s.openDialog)
  const recoveryCode = useApp((s) => s.recoveryCode)
  const setRecoveryCode = useApp((s) => s.setRecoveryCode)
  const [saved, setSaved] = useState(false)
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [understood, setUnderstood] = useState(false)
  const [importing, setImporting] = useState(false)
  // cofre criado → chave de recuperação (se acabou de ser gerada) → primeiros passos
  const current = phase === 'unlocked' ? (recoveryCode ? RECOVERY : FIRST_STEPS) : Math.min(step, PASSWORD)

  const go = (n: number): void => {
    setDir(n > current ? 1 : -1)
    setStep(n)
  }

  const slide = INTRO[current]
  const lastIntro = current === PASSWORD - 1
  const canNext = !!slide && !(lastIntro && !understood)

  // Enter / → avança e ← volta nas telas de apresentação (fora de campos de texto)
  useEffect(() => {
    if (!slide) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.target instanceof HTMLInputElement || e.defaultPrevented) return
      if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) return // o botão focado já clica
      if ((e.key === 'Enter' || e.key === 'ArrowRight') && canNext) go(current + 1)
      else if (e.key === 'ArrowLeft' && current > 0) go(current - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 py-10">
      <ol className="mb-10 flex w-full max-w-xs gap-1.5" aria-label={`Passo ${current + 1} de ${TOTAL}`}>
        {Array.from({ length: TOTAL }, (_, i) => (
          <li
            key={i}
            aria-current={i === current ? 'step' : undefined}
            className={cn('h-1 flex-1 rounded-full transition-colors duration-500', i <= current ? 'bg-foreground' : 'bg-border')}
          />
        ))}
      </ol>

      <div className="relative my-auto flex w-full max-w-md flex-col">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.section
            key={current}
            custom={dir}
            initial={{ opacity: 0, x: dir * 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -12 }}
            transition={{ duration: 0.1, ease: 'easeOut' }}
            className="flex flex-col gap-8"
          >
            {slide && (
              <>
                <Heading
                  icon={current === 0 ? <BrandSymbol size={56} /> : <slide.Icon className="size-12 text-muted-foreground" strokeWidth={1.25} />}
                  title={slide.title}
                  text={slide.text}
                />
                {lastIntro && (
                  <label className="flex cursor-pointer items-center justify-center gap-3 text-sm">
                    <Checkbox checked={understood} onCheckedChange={(v) => setUnderstood(v === true)} />
                    Entendi
                  </label>
                )}
                <Nav
                  back={current > 0 ? () => go(current - 1) : undefined}
                  next={() => go(current + 1)}
                  nextLabel={current === 0 ? 'Começar' : lastIntro ? 'Criar cofre' : 'Continuar'}
                  nextDisabled={!canNext}
                />
              </>
            )}
            {current === PASSWORD && (
              <>
                <div className="-mx-6 flex">
                  <UnlockScreen mode="setup" />
                </div>
                <p className="text-center text-xs text-muted-foreground">Dica: uma frase longa é mais forte e mais fácil de lembrar.</p>
                <Nav back={() => go(PASSWORD - 1)} />
              </>
            )}
            {current === RECOVERY && recoveryCode && (
              <>
                <Heading
                  icon={<LifeBuoy className="size-12 text-muted-foreground" strokeWidth={1.25} />}
                  title="Chave de recuperação"
                  text="Abre o cofre se você esquecer a senha. Ela aparece só agora."
                />
                <RecoveryCodeCard code={recoveryCode} />
                <label className="flex cursor-pointer items-center justify-center gap-3 text-sm">
                  <Checkbox checked={saved} onCheckedChange={(v) => setSaved(v === true)} />
                  Guardei a chave em lugar seguro
                </label>
                <Nav next={() => setRecoveryCode(null)} nextDisabled={!saved} />
              </>
            )}
            {current === FIRST_STEPS && (
              <>
                <Heading
                  icon={<ShieldCheck className="size-12 text-emerald-600 dark:text-emerald-400" strokeWidth={1.25} />}
                  title="Cofre criado"
                  text="Agora adicione seus servidores."
                />
                <div className="flex flex-col gap-2">
                  <Choice Icon={FileInput} title="Importar do ~/.ssh/config" onClick={() => setImporting(true)} />
                  <Choice
                    Icon={HardDriveDownload}
                    title="Importar backup .clientssh"
                    onClick={() => {
                      finish()
                      openDialog('import')
                    }}
                  />
                  <Choice
                    Icon={Plus}
                    title="Nova conexão"
                    onClick={() => {
                      finish()
                      edit(null)
                    }}
                  />
                  <Choice Icon={Compass} title="Explorar o app" onClick={finish} />
                </div>
                <SshImportDialog open={importing} onClose={() => setImporting(false)} onImported={finish} />
              </>
            )}
          </motion.section>
        </AnimatePresence>
      </div>
    </div>
  )
}

function Heading({ title, text, icon }: { title: string; text: string; icon?: React.ReactNode }): React.JSX.Element {
  return (
    <header className="flex flex-col items-center gap-3 text-center">
      {icon}
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
    </header>
  )
}

function Choice({ Icon, title, onClick }: { Icon: typeof Plus; title: string; onClick: () => void }): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-3 rounded-lg border border-border/60 px-4 py-3 text-left text-sm font-medium transition-colors hover:border-foreground/40"
    >
      <Icon className="size-5 shrink-0 text-muted-foreground group-hover:text-foreground" strokeWidth={1.5} />
      <span className="flex-1">{title}</span>
      <ArrowRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" strokeWidth={1.5} />
    </button>
  )
}

function Nav({
  back,
  next,
  nextLabel = 'Continuar',
  nextDisabled
}: {
  back?: () => void
  next?: () => void
  nextLabel?: string
  nextDisabled?: boolean
}): React.JSX.Element {
  return (
    <div className="flex items-center justify-between">
      {back ? (
        <Button type="button" variant="ghost" onClick={back}>
          <ArrowLeft /> Voltar
        </Button>
      ) : (
        <span />
      )}
      {next && (
        <Button type="button" onClick={next} disabled={nextDisabled}>
          {nextLabel} <ArrowRight />
        </Button>
      )}
    </div>
  )
}
