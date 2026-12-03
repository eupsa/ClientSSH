import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Compass,
  FileInput,
  FolderTree,
  Fingerprint,
  HardDrive,
  HardDriveDownload,
  KeyRound,
  LifeBuoy,
  LockKeyhole,
  Plus,
  ShieldCheck,
  SquareTerminal,
  Timer
} from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { useApp } from '@/store'
import { UnlockScreen } from './unlock-screen'
import { SshImportDialog } from './ssh-import-dialog'
import { RecoveryCodeCard } from './recovery'

// Boas-vindas da 1ª abertura (SPEC I.welcome). Explica o app antes de pedir a senha mestra.
const STEPS = ['Boas-vindas', 'Segurança', 'Senha mestra', 'Recuperação', 'Primeiros passos'] as const

type Item = { Icon: typeof SquareTerminal; title: string; text: string }

const FEATURES: Item[] = [
  {
    Icon: SquareTerminal,
    title: 'Terminal SSH em abas',
    text: 'Abra vários servidores ao mesmo tempo. Cada aba reconecta com um clique se a conexão cair.'
  },
  {
    Icon: FolderTree,
    title: 'Arquivos lado a lado',
    text: 'Seu computador de um lado, o servidor do outro. Arraste para enviar ou baixar, por SFTP ou SCP.'
  },
  {
    Icon: HardDrive,
    title: 'Tudo fica neste computador',
    text: 'Sem conta, sem servidor e sem nuvem. O app só se conecta aos servidores que você abrir.'
  },
  {
    Icon: ArrowLeftRight,
    title: 'Leve para outro PC',
    text: 'Exporte suas conexões num arquivo .clientssh cifrado, com senha própria, e importe em outra máquina.'
  }
]

const SECURITY: Item[] = [
  {
    Icon: LockKeyhole,
    title: 'Cofre cifrado',
    text: 'Senhas, chaves privadas e conexões ficam num cofre AES-256-GCM. Sem a senha mestra, o arquivo é ilegível.'
  },
  {
    Icon: KeyRound,
    title: 'Senha mestra só sua',
    text: 'Ela nunca é gravada em disco nem enviada a lugar nenhum. Se esquecer, só a chave de recuperação abre o cofre.'
  },
  {
    Icon: Timer,
    title: 'Trancamento automático',
    text: 'Depois de 15 minutos sem uso, ou quando a tela do sistema bloqueia, o cofre tranca. Terminais abertos continuam.'
  },
  {
    Icon: Fingerprint,
    title: 'Servidor verificado',
    text: 'Na primeira conexão mostramos a impressão digital do servidor. Se ela mudar depois, a conexão é bloqueada e você é avisado.'
  }
]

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
  const current = phase === 'unlocked' ? (recoveryCode ? 3 : 4) : Math.min(step, 2)

  const go = (n: number): void => {
    setDir(n > current ? 1 : -1)
    setStep(n)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 py-10">
      <ol className="mb-10 flex w-full max-w-xl gap-2" aria-label="Etapas">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 flex-col gap-2" aria-current={i === current ? 'step' : undefined}>
            <span className={cn('h-0.5 rounded-full transition-colors duration-500', i <= current ? 'bg-foreground' : 'bg-border')} />
            <span className={cn('text-[11px] transition-colors', i === current ? 'text-foreground' : 'text-muted-foreground')}>
              {s}
            </span>
          </li>
        ))}
      </ol>

      <div className="relative my-auto flex w-full max-w-xl flex-col">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.section
            key={current}
            custom={dir}
            initial={{ opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -24 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="flex flex-col gap-8"
          >
            {current === 0 && (
              <>
                <Heading
                  title="Bem-vindo ao ClientSSH"
                  text="Um cliente SSH para guardar seus servidores com segurança e trabalhar neles sem sair da janela."
                />
                <Items items={FEATURES} />
                <Nav next={() => go(1)} nextLabel="Começar" />
              </>
            )}
            {current === 1 && (
              <>
                <Heading
                  title="Como seus dados ficam protegidos"
                  text="Antes de criar o cofre, vale saber como ele funciona."
                />
                <Items items={SECURITY} />
                <label className="flex cursor-pointer items-start gap-3 text-sm">
                  <Checkbox checked={understood} onCheckedChange={(v) => setUnderstood(v === true)} className="mt-0.5" />
                  <span>
                    Entendi que, se eu esquecer a senha mestra <strong>e</strong> perder a chave de recuperação, perco as
                    conexões salvas neste computador.
                  </span>
                </label>
                <Nav back={() => go(0)} next={() => go(2)} nextDisabled={!understood} />
              </>
            )}
            {current === 2 && (
              <>
                <div className="-mx-6 flex">
                  <UnlockScreen mode="setup" />
                </div>
                <p className="text-center text-xs text-muted-foreground">
                  Dica: use uma frase longa que só você conheça, como quatro palavras soltas. É mais forte e mais fácil de
                  lembrar do que uma senha curta cheia de símbolos.
                </p>
                <Nav back={() => go(1)} />
              </>
            )}
            {current === 3 && recoveryCode && (
              <>
                <Heading
                  icon={<LifeBuoy className="size-9 text-muted-foreground" strokeWidth={1.5} />}
                  title="Sua chave de recuperação"
                  text="Se esquecer a senha mestra, esta chave abre o cofre e deixa você criar uma senha nova. Ela aparece só agora."
                />
                <RecoveryCodeCard code={recoveryCode} />
                <p className="text-center text-xs text-muted-foreground">
                  Guarde num gerenciador de senhas ou anote em papel, longe do computador. Quem tiver a chave abre o cofre.
                </p>
                <label className="flex cursor-pointer items-start gap-3 text-sm">
                  <Checkbox checked={saved} onCheckedChange={(v) => setSaved(v === true)} className="mt-0.5" />
                  <span>Guardei a chave de recuperação em um lugar seguro.</span>
                </label>
                <Nav next={() => setRecoveryCode(null)} nextDisabled={!saved} />
              </>
            )}
            {current === 4 && (
              <>
                <Heading
                  icon={<ShieldCheck className="size-9 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />}
                  title="Cofre criado"
                  text="Agora adicione seus servidores. Dá para trazer o que você já usa, de um backup ou do terminal, ou cadastrar um novo."
                />
                <div className="flex flex-col gap-2">
                  <Choice
                    Icon={HardDriveDownload}
                    title="Importar backup .clientssh"
                    text="Traz as conexões exportadas deste ou de outro computador. Pede a senha do arquivo."
                    onClick={() => {
                      finish()
                      openDialog('import')
                    }}
                  />
                  <Choice
                    Icon={FileInput}
                    title="Importar do ~/.ssh/config"
                    text="Traz os hosts que você já configurou, com as chaves privadas. Você escolhe quais."
                    onClick={() => setImporting(true)}
                  />
                  <Choice
                    Icon={Plus}
                    title="Nova conexão"
                    text="Informe host, usuário e a senha ou chave privada."
                    onClick={() => {
                      finish()
                      edit(null)
                    }}
                  />
                  <Choice Icon={Compass} title="Explorar o app" text="Ir direto para a tela principal." onClick={finish} />
                </div>
                <SshImportDialog
                  open={importing}
                  onClose={() => setImporting(false)}
                  onImported={finish}
                />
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
      <p className="max-w-md text-sm text-muted-foreground">{text}</p>
    </header>
  )
}

function Items({ items }: { items: Item[] }): React.JSX.Element {
  return (
    <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
      {items.map(({ Icon, title, text }) => (
        <li key={title} className="flex gap-3">
          <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-medium">{title}</h2>
            <p className="text-xs leading-relaxed text-muted-foreground">{text}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

function Choice({
  Icon,
  title,
  text,
  onClick
}: {
  Icon: typeof Plus
  title: string
  text: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-4 rounded-lg border border-border/60 px-4 py-3 text-left transition-colors hover:border-foreground/40"
    >
      <Icon className="size-5 shrink-0 text-muted-foreground group-hover:text-foreground" strokeWidth={1.5} />
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{text}</span>
      </span>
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
