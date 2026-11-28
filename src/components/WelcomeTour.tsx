import { useEffect, useRef, useState } from 'react'

export type TourTab = 'fluxo' | 'caixinhas' | 'cartoes' | 'comprovantes' | 'graficos' | 'dados'

export interface TourStep {
  title: string
  description: string
  tab: TourTab
  targets: string[]
}

export const TOUR_STEPS: TourStep[] = [
  {
    title: 'Fluxo diário',
    description: 'Toque em qualquer dia para lançar entradas e saídas. O saldo é recalculado dia a dia, inclusive na virada do ano.',
    tab: 'fluxo',
    targets: ['[data-tour="daily-flow"]'],
  },
  {
    title: 'Meses e Respiro',
    description: 'Use as setas ou arraste os meses. O Respiro mostra quanto sobra livre até a próxima entrada.',
    tab: 'fluxo',
    targets: ['[data-tour="month-strip"]', '[data-tour="respiro"]'],
  },
  {
    title: 'Caixinhas',
    description: 'Crie reservas e metas. O app sugere o melhor dia do mês para guardar dinheiro.',
    tab: 'caixinhas',
    targets: ['[data-tour="boxes"]'],
  },
  {
    title: 'Cartões',
    description: 'Controle limite, parcelas futuras e importe faturas de forma organizada.',
    tab: 'cartoes',
    targets: ['[data-tour="cards"]'],
  },
  {
    title: 'Comprovantes',
    description: 'Envie PDFs ou fotos/prints de contas, como telefone. O Fluxo cataloga valor, tipo e data para você encontrar tudo depois.',
    tab: 'comprovantes',
    targets: ['[data-tour="receipts"]'],
  },
  {
    title: 'Gráficos e Privacidade',
    description: 'Veja gráficos por categoria. O olho no topo oculta valores quando você estiver em público.',
    tab: 'graficos',
    targets: ['[data-tour="charts"]', '[data-tour="privacy-toggle"]'],
  },
  {
    title: 'Seus Dados e Backup',
    description: 'Seus dados ficam no aparelho. Exporte ou copie o backup na aba Dados.',
    tab: 'dados',
    targets: ['[data-tour="backup"]'],
  },
]

interface WelcomeTourProps {
  step: number
  onStepChange: (step: number) => void
  onFinish: () => void
}

interface HighlightRect {
  x: number
  y: number
  width: number
  height: number
}

export function WelcomeTour({ step, onStepChange, onFinish }: WelcomeTourProps) {
  const current = TOUR_STEPS[step] ?? TOUR_STEPS[0]
  const isLast = step >= TOUR_STEPS.length - 1
  const [highlights, setHighlights] = useState<HighlightRect[]>([])
  const primaryRef = useRef<HTMLButtonElement>(null)
  const selectors = current.targets.join(',')

  useEffect(() => {
    primaryRef.current?.focus()
  }, [step])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onFinish()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onFinish])

  useEffect(() => {
    let frame = 0
    let settleTimer = 0
    const schedule = (callback: FrameRequestCallback) =>
      typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(callback)
        : window.setTimeout(() => callback(0), 0)
    const cancel = (handle: number) => {
      if (typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(handle)
      else window.clearTimeout(handle)
    }

    function measure() {
      const padding = 8
      const next = [...document.querySelectorAll(selectors)]
        .map((element) => {
          const rect = element.getBoundingClientRect()
          if (rect.width === 0 || rect.height === 0) return null
          const x = Math.max(4, rect.left - padding)
          const y = Math.max(4, rect.top - padding)
          const right = Math.min(window.innerWidth - 4, rect.right + padding)
          const bottom = Math.min(window.innerHeight - 4, rect.bottom + padding)
          return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) }
        })
        .filter((item): item is HighlightRect => item !== null)
      setHighlights(next)
    }

    frame = schedule(() => {
      document.querySelector(selectors)?.scrollIntoView?.({
        behavior: 'smooth',
        block: window.innerWidth < 640 ? 'start' : 'center',
        inline: 'nearest',
      })
      measure()
      settleTimer = window.setTimeout(measure, 350)
    })
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)

    return () => {
      cancel(frame)
      window.clearTimeout(settleTimer)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [selectors])

  return (
    <>
      <svg className="pointer-events-none fixed inset-0 z-[70] h-full w-full" aria-hidden="true">
        <defs>
          <mask id="welcome-tour-mask">
            <rect width="100%" height="100%" fill="white" />
            {highlights.map((rect, index) => (
              <rect key={index} x={rect.x} y={rect.y} width={rect.width} height={rect.height} rx="18" fill="black" />
            ))}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(15,23,42,0.34)" mask="url(#welcome-tour-mask)" />
      </svg>

      {highlights.map((rect, index) => (
        <div
          key={index}
          className="pointer-events-none fixed z-[71] rounded-[18px] ring-2 ring-[#63B982] ring-offset-2 ring-offset-white/70 transition-all duration-300"
          style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
        />
      ))}

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tour de boas-vindas"
        className="fixed inset-x-3 bottom-3 z-[80] mx-auto w-auto max-w-lg rounded-[24px] border border-[#E6EAF0] bg-white p-5 shadow-lift sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:w-[min(92vw,520px)] sm:-translate-x-1/2"
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#3E8A5C]">{step + 1} de {TOUR_STEPS.length}</p>
        <h2 className="mt-2 text-xl font-extrabold tracking-tight text-[#153F78]">{current.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">{current.description}</p>

        <div className="mt-5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onFinish}
            className="min-h-11 rounded-xl px-2 text-xs font-bold text-slate-400 transition hover:text-slate-700"
          >
            Pular
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onStepChange(step - 1)}
              disabled={step === 0}
              className="btn-soft min-h-11 !px-3 !py-2 text-xs disabled:cursor-not-allowed disabled:opacity-40"
            >
              Anterior
            </button>
            <button
              ref={primaryRef}
              type="button"
              onClick={isLast ? onFinish : () => onStepChange(step + 1)}
              className="btn-primary min-h-11 !px-4 !py-2 text-xs"
            >
              {isLast ? 'Começar a usar' : 'Próximo'}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
