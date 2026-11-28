import { useCallback, useEffect, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { calculateBreathingRoom } from '../lib/calc'
import { daysInMonth, formatDate, isWeekend, MONTH_NAMES, MONTH_SHORT, todayIso, weekdayShort } from '../lib/dates'
import { usePrivacy } from '../lib/privacy'
import type { AnnualFlow, Transaction } from '../types'

export type ViewMode = 'month' | 'year'

interface FluxoAnualProps {
  flow: AnnualFlow
  focusedMonth: number
  onFocusedMonth: (month: number) => void
  viewMode: ViewMode
  onViewMode: (mode: ViewMode) => void
  onOpenDay: (date: string) => void
  onOpenMonth: (month: number) => void
  onEditTransaction: (transaction: Transaction) => void
}

type MiniTone = 'moss' | 'navy' | 'coral' | 'auto'

const TONE_CLASS: Record<MiniTone, string> = {
  moss: 'text-[#3E8A5C]',
  navy: 'text-[#153F78]',
  coral: 'text-[#CE5A42]',
  auto: '',
}

const RESPIRO_STATUS = {
  positive: { label: 'Tranquilo', dot: 'bg-[#3E8A5C]', text: 'text-[#3E8A5C]' },
  zero: { label: 'Atenção', dot: 'bg-[#D89B32]', text: 'text-[#C98720]' },
  negative: { label: 'Negativo', dot: 'bg-[#CE5A42]', text: 'text-[#CE5A42]' },
} as const

function balanceTone(value: number): string {
  return value < 0 ? 'text-[#CE5A42]' : 'text-[#3E8A5C]'
}

function negativeDaySurface(value: number): string {
  return value < 0 ? 'bg-[#FFF0EA] ring-1 ring-[#CE5A42]/30' : ''
}

export function FluxoAnual({
  flow,
  focusedMonth,
  onFocusedMonth,
  viewMode,
  onViewMode,
  onOpenDay,
  onOpenMonth,
  onEditTransaction,
}: FluxoAnualProps) {
  const { formatBRL: formatMoney, formatBRLCompact: formatMoneyCompact } = usePrivacy()
  const month = flow.months[focusedMonth]
  const monthStripRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef({ active: false, startX: 0, startScroll: 0, moved: false })
  const suppressClickRef = useRef(false)
  const clickTimerRef = useRef<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const today = todayIso()
  const respiro = calculateBreathingRoom(flow, focusedMonth, today)
  const respiroStatus =
    respiro.amountCents > 0
      ? RESPIRO_STATUS.positive
      : respiro.amountCents === 0
        ? RESPIRO_STATUS.zero
        : RESPIRO_STATUS.negative

  const finishDrag = useCallback(() => {
    const drag = dragRef.current
    if (!drag.active) return
    drag.active = false
    setDragging(false)
    if (!drag.moved) return
    suppressClickRef.current = true
    if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current)
    clickTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false
      clickTimerRef.current = null
    }, 0)
  }, [])

  useEffect(() => {
    function handleMove(event: MouseEvent) {
      const drag = dragRef.current
      const strip = monthStripRef.current
      if (!drag.active || !strip) return
      const delta = event.clientX - drag.startX
      if (Math.abs(delta) > 6) drag.moved = true
      strip.scrollLeft = drag.startScroll - delta
    }

    window.addEventListener('mousemove', handleMove)
    window.addEventListener('mouseup', finishDrag)
    return () => {
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('mouseup', finishDrag)
      if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current)
    }
  }, [finishDrag])

  const scrollToMonth = useCallback((index: number) => {
    const button = monthStripRef.current?.querySelector<HTMLButtonElement>(`[data-month="${index}"]`)
    button?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }, [])

  useEffect(() => {
    scrollToMonth(focusedMonth)
  }, [focusedMonth, scrollToMonth])

  function startDrag(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    const strip = monthStripRef.current
    if (!strip) return
    dragRef.current = { active: true, startX: event.clientX, startScroll: strip.scrollLeft, moved: false }
    setDragging(true)
  }

  function handleClickCapture(event: ReactMouseEvent<HTMLDivElement>) {
    if (!suppressClickRef.current) return
    event.preventDefault()
    event.stopPropagation()
    suppressClickRef.current = false
  }

  function moveMonth(delta: number) {
    const next = Math.min(11, Math.max(0, focusedMonth + delta))
    onFocusedMonth(next)
    scrollToMonth(next)
  }

  return (
    <section>
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Ano de {flow.year}</h2>
        </div>
        <div className="inline-flex w-fit rounded-2xl border border-[#E6EAF0] bg-white p-1 shadow-soft" role="group" aria-label="Modo de visualização">
          {(
            [
              ['month', 'Mês focado'],
              ['year', 'Ano completo'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => onViewMode(value)}
              aria-pressed={viewMode === value}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                viewMode === value ? 'bg-white text-[#153F78] shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => moveMonth(-1)}
          disabled={focusedMonth === 0}
          aria-label="Mês anterior"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[#E6EAF0] bg-white text-[#153F78] shadow-soft transition hover:border-[#153F78] hover:bg-[#E5EFFB] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft size={18} />
        </button>

        <div
          ref={monthStripRef}
          role="group"
          aria-label="Meses do ano"
          data-testid="month-strip"
          data-tour="month-strip"
          onMouseDown={startDrag}
          onClickCapture={handleClickCapture}
          className={`no-scrollbar flex flex-1 touch-pan-x gap-2 overflow-x-auto pb-1 ${dragging ? 'cursor-grabbing select-none' : 'cursor-grab'}`}
        >
          {flow.months.map((item) => (
            <button
              key={item.month}
              data-month={item.month}
              type="button"
              onClick={() => onFocusedMonth(item.month)}
              aria-label={`${MONTH_NAMES[item.month]}: fechamento ${formatMoney(item.closingBalanceCents)}`}
              aria-current={focusedMonth === item.month ? 'true' : undefined}
                className={`min-w-[104px] shrink-0 rounded-[14px] border bg-white px-4 py-3 text-left shadow-soft transition ${
                  focusedMonth === item.month
                    ? 'border-[#153F78] bg-[#E5EFFB]'
                    : `border-[#E6EAF0] hover:border-[#153F78] ${negativeDaySurface(item.closingBalanceCents)}`
                }`}
            >
              <span className={`block text-[11px] font-bold uppercase tracking-wide ${focusedMonth === item.month ? 'text-[#153F78]' : 'text-slate-400'}`}>
                {MONTH_SHORT[item.month]}
              </span>
              <span className={`money mt-1 block text-xs font-extrabold ${balanceTone(item.closingBalanceCents)}`}>
                {formatMoneyCompact(item.closingBalanceCents)}
              </span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => moveMonth(1)}
          disabled={focusedMonth === 11}
          aria-label="Próximo mês"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[#E6EAF0] bg-white text-[#153F78] shadow-soft transition hover:border-[#153F78] hover:bg-[#E5EFFB] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <article data-tour="respiro" className="card mb-5 flex items-center justify-between gap-4 p-4 sm:p-5" aria-label="Respiro">
        <div className="flex items-center gap-3">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${respiroStatus.dot}`} aria-hidden="true" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Respiro</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {respiro.hasIncome ? 'Próxima entrada' : 'Limite do mês'} · {formatDate(respiro.date)}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className={`money text-lg font-extrabold tabular-nums ${respiroStatus.text}`}>{formatMoney(respiro.amountCents)}</p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-400">{respiroStatus.label}</p>
        </div>
      </article>

      {viewMode === 'month' ? (
        <article className="card p-5 sm:p-6">
          <header className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-xl font-extrabold text-slate-900">
                {MONTH_NAMES[month.month]} <span className="text-slate-300">·</span> {flow.year}
              </h3>
            </div>
            <button type="button" className="btn-primary !px-3 !py-2.5 text-xs" onClick={() => onOpenMonth(month.month)}>
              <Plus size={15} /> Novo
            </button>
          </header>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MiniStat label="Entradas" value={month.incomeCents} tone="moss" />
            <MiniStat label="Saídas" value={month.expenseCents} tone="coral" />
            <MiniStat label="Para caixinhas" value={month.toBoxCents} tone="navy" />
            <MiniStat label="Fechamento" value={month.closingBalanceCents} tone="auto" />
          </div>

          <div data-tour="daily-flow" className="mt-6 divide-y divide-[#E6EAF0] border-t border-[#E6EAF0]">
            {month.days.map((day) => {
              const weekday = weekdayShort(flow.year, month.month, day.day)
              const weekend = isWeekend(flow.year, month.month, day.day)
              const isToday = day.date === today

              return (
                <div key={day.date} className="py-2">
                  <button
                    type="button"
                    onClick={() => onOpenDay(day.date)}
                    aria-label={`${day.day} de ${MONTH_NAMES[month.month]}, ${weekday}${isToday ? ', hoje' : ''}: saldo ${formatMoney(day.balanceCents)}`}
                    className={`grid w-full grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 rounded-[14px] border border-transparent px-2.5 py-2.5 text-left transition hover:border-[#E6EAF0] hover:bg-white ${negativeDaySurface(day.balanceCents)}`}
                  >
                    <span
                      className={`grid h-11 w-11 shrink-0 place-content-center rounded-xl border text-center transition ${
                        isToday
                          ? 'border-[#153F78] bg-[#E5EFFB]'
                          : weekend
                            ? 'border-[#F6D9CE] bg-[#FFF6F1]'
                            : 'border-[#E6EAF0] bg-[#F8FAFC]'
                      }`}
                    >
                      <span className={`text-sm font-extrabold leading-none ${isToday ? 'text-[#153F78]' : weekend ? 'text-[#CE5A42]' : 'text-slate-500'}`}>
                        {day.day}
                      </span>
                      <span className={`mt-0.5 text-[9px] font-bold leading-none ${weekend ? 'text-[#CE5A42]' : 'text-slate-400'}`}>
                        {weekday}
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className={`block truncate text-sm font-semibold ${day.transactions.length === 0 ? 'text-slate-300' : 'text-slate-700'}`}>
                        {day.transactions.length === 0
                          ? '—'
                          : day.transactions.map((item) => item.description).slice(0, 2).join(', ')}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1.5">
                        {day.incomeCents > 0 && (
                          <span className="chip bg-[#E3F5E9] text-[#3E8A5C]">+ {formatMoneyCompact(day.incomeCents)}</span>
                        )}
                        {day.expenseCents > 0 && (
                          <span className="chip bg-[#FFF0EA] text-[#CE5A42]">− {formatMoneyCompact(day.expenseCents)}</span>
                        )}
                        {(day.toBoxCents > 0 || day.fromBoxCents > 0) && (
                          <span className="chip bg-[#E5EFFB] text-[#153F78]">Caixinha</span>
                        )}
                      </span>
                    </span>
                      <span className="text-right">
                        <span className={`money block text-sm font-extrabold ${balanceTone(day.balanceCents)}`}>
                          {formatMoney(day.balanceCents)}
                        </span>
                      </span>
                  </button>
                  {day.transactions.length > 0 && (
                    <div className="ml-14 mt-1 flex flex-wrap gap-1.5 pb-1">
                      {day.transactions.map((transaction) => (
                        <button
                          key={transaction.id}
                          type="button"
                          onClick={() => onEditTransaction(transaction)}
                          className="min-h-8 rounded-lg border border-[#E6EAF0] bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:border-[#153F78] hover:bg-white hover:text-[#153F78]"
                        >
                          {transaction.description} · {formatMoneyCompact(transaction.amountCents)}
                          {transaction.recurrenceDay
                            ? transaction.recurrenceEnd
                              ? ` · Mensal até ${transaction.recurrenceEnd.slice(5)}/${transaction.recurrenceEnd.slice(0, 4)}`
                              : ' · Mensal'
                            : ''}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </article>
      ) : (
        <article className="card !p-3 sm:!p-6">
          <div className="mb-3 flex items-center justify-between gap-3 px-2">
            <p className="flex items-center gap-2 text-xs text-slate-500">
              <CalendarDays size={15} className="text-[#153F78]" />
              Arraste para o lado para ver os 12 meses
            </p>
            <div className="hidden items-center gap-3 text-[11px] font-semibold text-slate-400 sm:flex">
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#3E8A5C]" /> entrada</span>
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#CE5A42]" /> saída</span>
              <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#153F78]" /> caixinha</span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[16px] border border-[#E6EAF0] bg-white">
            <table className="w-full min-w-[1120px] border-collapse text-left">
              <thead>
                    <tr className="bg-[#F1F5F9]">
                      <th scope="col" className="sticky left-0 z-10 w-16 bg-[#F1F5F9] px-3 py-3 text-[11px] font-bold uppercase tracking-wider text-[#153F78]">
                    Dia
                  </th>
                  {flow.months.map((item) => (
                    <th key={item.month} scope="col" className="min-w-[84px] px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => onOpenMonth(item.month)}
                        className="text-[11px] font-extrabold uppercase tracking-wide text-[#153F78] transition hover:text-[#0B2447]"
                        title={`Adicionar lançamento em ${MONTH_NAMES[item.month]}`}
                      >
                        {MONTH_SHORT[item.month]}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => {
                  const hasDay = day <= daysInMonth(flow.year, focusedMonth)
                  const rowWeekday = hasDay ? weekdayShort(flow.year, focusedMonth, day) : ''
                  const rowWeekend = hasDay && isWeekend(flow.year, focusedMonth, day)

                  return (
                    <tr key={day} className="border-t border-[#E9F1F8]">
                      <th scope="row" className="sticky left-0 z-10 bg-white/95 px-3 py-1.5 text-left backdrop-blur">
                        <span className="block text-[11px] font-bold text-slate-500">{String(day).padStart(2, '0')}</span>
                        <span className={`mt-0.5 block text-[9px] font-semibold ${rowWeekend ? 'text-[#CE5A42]' : 'text-slate-400'}`}>
                          {rowWeekday}
                        </span>
                      </th>
                      {flow.months.map((item) => {
                        const dayFlow = day <= daysInMonth(flow.year, item.month) ? item.days[day - 1] : null
                        if (!dayFlow) {
                          return (
                            <td key={item.month} className="px-1 py-1.5 text-center">
                              <span className="block py-2 text-[11px] text-slate-200">—</span>
                            </td>
                          )
                        }

                        const weekday = weekdayShort(flow.year, item.month, day)
                        const weekend = isWeekend(flow.year, item.month, day)
                        const isToday = dayFlow.date === today

                        return (
                          <td key={item.month} className="px-1 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => onOpenDay(dayFlow.date)}
                              aria-label={`${day} de ${MONTH_NAMES[item.month]}, ${weekday}${isToday ? ', hoje' : ''}: saldo ${formatMoney(dayFlow.balanceCents)}`}
                              className={`relative w-full rounded-xl px-1.5 py-1.5 transition hover:bg-[#E5EFFB] ${
                                dayFlow.balanceCents < 0
                                  ? negativeDaySurface(dayFlow.balanceCents)
                                  : isToday
                                    ? 'bg-[#E5EFFB] ring-1 ring-[#153F78]'
                                    : dayFlow.transactions.length > 0
                                      ? 'bg-slate-50/70'
                                      : ''
                              }`}
                            >
                              <span className={`money block text-[10px] font-bold ${balanceTone(dayFlow.balanceCents)}`}>
                                {formatMoneyCompact(dayFlow.balanceCents)}
                              </span>
                              <span className={`mt-0.5 block text-[9px] font-semibold ${weekend ? 'text-[#CE5A42]' : 'text-slate-400'}`}>
                                {weekday}
                              </span>
                              <span className="mt-1 flex justify-center gap-1">
                                {dayFlow.incomeCents > 0 && <i className="h-1.5 w-1.5 rounded-full bg-[#3E8A5C]" />}
                                {dayFlow.expenseCents > 0 && <i className="h-1.5 w-1.5 rounded-full bg-[#CE5A42]" />}
                                {(dayFlow.toBoxCents > 0 || dayFlow.fromBoxCents > 0) && (
                                  <i className="h-1.5 w-1.5 rounded-full bg-[#153F78]" />
                                )}
                              </span>
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#E6EAF0] bg-[#F1F5F9]">
                  <th scope="row" className="sticky left-0 z-10 bg-[#F1F5F9] px-3 py-3 text-[10px] font-extrabold uppercase text-[#153F78]">
                    Fecha
                  </th>
                  {flow.months.map((item) => (
                    <td key={item.month} className={`money px-2 py-3 text-center text-[10px] font-extrabold ${balanceTone(item.closingBalanceCents)}`}>
                      {formatMoneyCompact(item.closingBalanceCents)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </article>
      )}
    </section>
  )
}

function MiniStat({ label, value, tone }: { label: string; value: number; tone: MiniTone }) {
  const { formatBRL: formatMoney } = usePrivacy()
  return (
    <div className="rounded-[14px] border border-[#E6EAF0] bg-[#F8FAFC] p-4">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={`money mt-1 text-base font-extrabold sm:text-lg ${tone === 'auto' ? balanceTone(value) : TONE_CLASS[tone]}`}>
        {formatMoney(value)}
      </p>
    </div>
  )
}
