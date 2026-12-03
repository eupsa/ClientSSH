import { useState } from 'react'
import { Compass } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useApp } from '@/store'
import { startTour } from '@/tour'

// Oferta do tour em tela cheia, uma vez por cofre (SPEC I.tour). Qualquer escolha marca prefs.tourSeen.
// Some na hora pelo estado local: não espera o cofre gravar (senão o tour roda por baixo da oferta).
export function TourOffer(): React.JSX.Element | null {
  const seen = useApp((s) => s.prefs.tourSeen)
  const setPrefs = useApp((s) => s.setPrefs)
  // fica escondida enquanto há diálogo aberto (ex.: importar backup logo após criar o cofre)
  const busy = useApp((s) => s.dialog !== null || s.editing !== undefined)
  const [answered, setAnswered] = useState(false)
  if (seen || answered || busy) return null

  const answer = (go: boolean) => (): void => {
    setAnswered(true)
    void setPrefs({ tourSeen: true })
    // tour só depois que a oferta saiu da tela
    if (go) setTimeout(startTour, 50)
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="tour-offer-title" className="absolute inset-0 z-30 flex items-center justify-center bg-background/95 p-6 backdrop-blur-sm">
      <div className="flex max-w-md flex-col items-center gap-5 text-center">
        <Compass className="size-10 text-muted-foreground" strokeWidth={1.25} />
        <div className="flex flex-col gap-2">
          <h1 id="tour-offer-title" className="text-2xl font-semibold tracking-tight">
            Quer um tour rápido?
          </h1>
          <p className="text-sm text-muted-foreground">
            Em um minuto mostramos onde ficam as conexões, as abas, os arquivos, a exportação e as configurações. Dá para
            refazer depois pela paleta de comandos ou em Configurações → Sobre.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={answer(false)}>
            Agora não
          </Button>
          <Button autoFocus onClick={answer(true)}>
            <Compass strokeWidth={1.75} />
            Fazer o tour
          </Button>
        </div>
      </div>
    </div>
  )
}
