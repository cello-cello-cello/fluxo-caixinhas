import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Eye, FileText, Image as ImageIcon, Link2, Paperclip, Pencil, Search, Trash2, Upload, X } from 'lucide-react'
import { expandTransactions } from '../lib/calc'
import { formatDate, MONTH_NAMES, isValidIsoDate, todayIso } from '../lib/dates'
import { centsToInput, parseAmountToCents } from '../lib/money'
import { usePrivacy } from '../lib/privacy'
import {
  buildReceiptForTransaction,
  formatFileSize,
  isSupportedReceiptFile,
  pendingExpensesInMonth,
  prepareReceiptFile,
  RECEIPT_CATEGORIES,
} from '../lib/receipts'
import { createId } from '../lib/storage'
import type { Receipt, ReceiptCategory, Transaction, VaultItem } from '../types'
import { Cofre } from './Cofre'

interface ComprovantesProps {
  receipts: Receipt[]
  transactions: Transaction[]
  vault: VaultItem[]
  onCreate: (receipt: Receipt, transaction?: Transaction) => void
  onUpdate: (receipt: Receipt) => void
  onDelete: (id: string) => void
  onCreateVault: (item: VaultItem) => void
  onUpdateVault: (item: VaultItem) => void
  onDeleteVault: (id: string) => void
  onToast: (message: string) => void
  prefill?: Receipt | null
  onPrefillHandled?: () => void
}

interface EditForm {
  amount: string
  date: string
  category: ReceiptCategory
  note: string
  transactionId: string
}

const CATEGORY_CLASS: Record<ReceiptCategory, string> = {
  Telefone: 'bg-[#E5EFFB] text-[#153F78]',
  Energia: 'bg-[#E3F5E9] text-[#2F6B47]',
  Internet: 'bg-[#E7F6F9] text-[#238397]',
  Cartão: 'bg-[#F3EBF8] text-[#8F5290]',
  Outros: 'bg-[#E9F1F8] text-slate-600',
}

function monthLabel(value: string): string {
  const [year, month] = value.split('-').map(Number)
  return `${MONTH_NAMES[month - 1]} de ${year}`
}

function findMatchingLaunch(transactions: Transaction[], date: string, amount: string): Transaction | undefined {
  const amountCents = parseAmountToCents(amount)
  if (amountCents === null || amountCents <= 0 || !isValidIsoDate(date)) return undefined
  return transactions.find((item) => (
    item.type === 'saida' && item.date === date && item.amountCents === amountCents
  ))
}

type Section = 'mes' | 'cofre'

export function Comprovantes({
  receipts,
  transactions,
  vault,
  onCreate,
  onUpdate,
  onDelete,
  onCreateVault,
  onUpdateVault,
  onDeleteVault,
  onToast,
  prefill,
  onPrefillHandled,
}: ComprovantesProps) {
  const { formatBRL } = usePrivacy()
  const fileInput = useRef<HTMLInputElement>(null)
  const pendingInput = useRef<HTMLInputElement>(null)
  const [section, setSection] = useState<Section>('mes')
  const [month, setMonth] = useState('todos')
  const [category, setCategory] = useState<'todos' | ReceiptCategory>('todos')
  const [search, setSearch] = useState('')
  const [processing, setProcessing] = useState(false)
  const [draft, setDraft] = useState<Receipt | null>(null)
  const [draftIsNew, setDraftIsNew] = useState(false)
  const [form, setForm] = useState<EditForm>({ amount: '', date: todayIso(), category: 'Outros', note: '', transactionId: '' })
  const [error, setError] = useState<string | null>(null)
  const [viewing, setViewing] = useState<Receipt | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [launchAlso, setLaunchAlso] = useState(false)
  const [showPending, setShowPending] = useState(false)
  const [pendingTarget, setPendingTarget] = useState<Transaction | null>(null)

  const expandedTransactions = useMemo(() => expandTransactions(transactions), [transactions])
  const radarMonth = month === 'todos' ? todayIso().slice(0, 7) : month
  const pending = useMemo(
    () => pendingExpensesInMonth(transactions, receipts, radarMonth),
    [transactions, receipts, radarMonth],
  )
  const matchingLaunch = useMemo(
    () => (draftIsNew && launchAlso ? findMatchingLaunch(expandedTransactions, form.date, form.amount) : undefined),
    [draftIsNew, launchAlso, expandedTransactions, form.date, form.amount],
  )

  const monthOptions = useMemo(
    () => [...new Set(receipts.map((receipt) => receipt.date.slice(0, 7)))].sort().reverse(),
    [receipts],
  )

  const groups = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR')
    const filtered = receipts
      .filter((receipt) => {
        if (month !== 'todos' && !receipt.date.startsWith(month)) return false
        if (category !== 'todos' && receipt.category !== category) return false
        if (!term) return true
        const linked = transactions.find((item) => item.id === receipt.transactionId)?.description ?? ''
        return [receipt.fileName, receipt.category, receipt.note, linked]
          .join(' ')
          .toLocaleLowerCase('pt-BR')
          .includes(term)
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))

    const byMonth = new Map<string, Map<ReceiptCategory, Receipt[]>>()
    for (const receipt of filtered) {
      const monthKey = receipt.date.slice(0, 7)
      const byCategory = byMonth.get(monthKey) ?? new Map<ReceiptCategory, Receipt[]>()
      const list = byCategory.get(receipt.category) ?? []
      list.push(receipt)
      byCategory.set(receipt.category, list)
      byMonth.set(monthKey, byCategory)
    }
    return [...byMonth.entries()].map(([monthKey, byCategory]) => ({
      monthKey,
      categories: [...byCategory.entries()],
    }))
  }, [receipts, month, category, search, transactions])

  useEffect(() => {
    if (!draft && !viewing) return
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [draft, viewing])

  function openPrepared(receipt: Receipt) {
    setError(null)
    setLaunchAlso(false)
    setDraftIsNew(true)
    setDraft(receipt)
    setForm({
      amount: centsToInput(receipt.amountCents),
      date: receipt.date,
      category: receipt.category,
      note: receipt.note,
      transactionId: receipt.transactionId ?? '',
    })
  }

  function openEdit(receipt: Receipt) {
    setError(null)
    setLaunchAlso(false)
    setDraftIsNew(false)
    setDraft(receipt)
    setForm({
      amount: centsToInput(receipt.amountCents),
      date: receipt.date,
      category: receipt.category,
      note: receipt.note,
      transactionId: receipt.transactionId ?? '',
    })
  }

  useEffect(() => {
    if (!prefill || !onPrefillHandled) return
    setSection('mes')
    openPrepared(prefill)
    setLaunchAlso(false)
    onPrefillHandled()
  }, [prefill, onPrefillHandled])

  async function prepareFiles(files: File[], target?: Transaction): Promise<Receipt | null> {
    setProcessing(true)
    let lastPrepared: Receipt | null = null
    for (const file of files) {
      if (!isSupportedReceiptFile(file)) {
        onToast(`Formato não suportado: ${file.name}`)
        continue
      }
      try {
        const prepared = await prepareReceiptFile(file, target?.date ?? todayIso())
        lastPrepared = target
          ? buildReceiptForTransaction(prepared, target, createId())
          : {
            id: createId(),
            ...prepared,
            note: '',
            createdAt: new Date().toISOString(),
          }
      } catch {
        onToast(`Não foi possível ler ${file.name}.`)
      }
    }
    setProcessing(false)
    return lastPrepared
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    const receipt = await prepareFiles(files)
    if (!receipt) return
    openPrepared(receipt)
    onToast('Confira os dados antes de salvar.')
  }

  function startPendingAttach(transaction: Transaction) {
    setPendingTarget(transaction)
    pendingInput.current?.click()
  }

  async function handlePendingFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    const target = pendingTarget
    setPendingTarget(null)
    if (!file || !target) return
    const receipt = await prepareFiles([file], target)
    if (!receipt) return
    openPrepared(receipt)
    onToast('Confira os dados antes de salvar.')
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    const zero = /^(0[.,]?0*)$/.test(form.amount.trim())
    const amountCents = parseAmountToCents(form.amount)
    if (amountCents === null && !zero) {
      setError('Informe um valor válido.')
      return
    }
    if (!isValidIsoDate(form.date)) {
      setError('Informe uma data válida.')
      return
    }
    if (draftIsNew && launchAlso && (zero || amountCents === 0)) {
      setError('Informe um valor maior que zero para lançar no Fluxo.')
      return
    }

    let saved: Receipt = {
      ...draft,
      amountCents: zero ? 0 : amountCents ?? 0,
      date: form.date,
      category: form.category,
      note: form.note.trim().slice(0, 140),
      transactionId: form.transactionId || undefined,
    }
    let newTransaction: Transaction | undefined
    if (draftIsNew && launchAlso && !saved.transactionId) {
      newTransaction = {
        id: createId(),
        date: saved.date,
        description: saved.note || saved.category,
        category: saved.category,
        type: 'saida',
        amountCents: saved.amountCents,
      }
      saved = { ...saved, transactionId: newTransaction.id }
    }
    if (draftIsNew) onCreate(saved, newTransaction)
    else onUpdate(saved)
    setDraft(null)
    setLaunchAlso(false)
    onToast(
      newTransaction
        ? 'Comprovante salvo e saída lançada no Fluxo.'
        : saved.transactionId
          ? 'Comprovante salvo e vinculado ao Fluxo.'
          : 'Comprovante salvo.',
    )
  }

  function linkedTransaction(receipt: Receipt): Transaction | undefined {
    return expandedTransactions.find((item) => (
      item.id === receipt.transactionId || (receipt.transactionId !== undefined && item.sourceId === receipt.transactionId)
    ))
  }

  return (
    <section data-tour="receipts">
      <header className="mb-5">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Comprovantes</h2>
        <p className="mt-1 text-sm text-slate-500">Guarde contas, boletos e prints com valor, tipo e data organizados.</p>
      </header>

      <div role="tablist" aria-label="Seções de comprovantes" className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-[#E6EAF0] bg-white p-1 shadow-soft">
        <button
          type="button"
          role="tab"
          aria-selected={section === 'mes'}
          onClick={() => setSection('mes')}
          className={`min-h-10 rounded-xl px-3 text-xs font-extrabold transition sm:text-sm ${section === 'mes' ? 'bg-[#153F78] text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50'}`}
        >
          Comprovantes do Mês
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'cofre'}
          onClick={() => setSection('cofre')}
          className={`min-h-10 rounded-xl px-3 text-xs font-extrabold transition sm:text-sm ${section === 'cofre' ? 'bg-[#153F78] text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50'}`}
        >
          Cofre Fixo
        </button>
      </div>

      {section === 'cofre' ? (
        <Cofre
          items={vault}
          onCreate={onCreateVault}
          onUpdate={onUpdateVault}
          onDelete={onDeleteVault}
          onToast={onToast}
        />
      ) : (
        <>
      <article data-tour="receipt-upload" className="card mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[15px] font-bold text-slate-900">Enviar comprovante</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            PDF, JPG, PNG ou foto/print do iPhone. Imagens são comprimidas antes de salvar.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2">
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf,image/*,.jpg,.jpeg,.png,.heic"
            multiple
            className="hidden"
            onChange={handleFiles}
          />
          <button type="button" className="btn-primary w-full sm:w-auto" onClick={() => fileInput.current?.click()}>
            <Upload size={16} /> Escolher arquivos
          </button>
          {processing && <p role="status" className="text-[11px] font-bold text-[#153F78]">Lendo arquivos...</p>}
        </div>
      </article>

      <article className="card mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FFF0EA] text-[#B23F2E]">
            <Paperclip size={17} />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900">Radar de comprovantes</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
              {pending.length === 0
                ? `Todas as saídas de ${monthLabel(radarMonth)} estão com comprovante.`
                : `${pending.length} ${pending.length === 1 ? 'saída' : 'saídas'} de ${monthLabel(radarMonth)} sem comprovante.`}
            </p>
          </div>
        </div>
        {pending.length > 0 && (
          <>
            <input
              ref={pendingInput}
              type="file"
              accept="application/pdf,.pdf,image/*,.jpg,.jpeg,.png,.heic"
              aria-label="Anexar arquivo de comprovante pendente"
              className="hidden"
              onChange={handlePendingFile}
            />
            <button
              type="button"
              onClick={() => setShowPending((previous) => !previous)}
              aria-pressed={showPending}
              className="btn-soft min-h-10 w-full !px-4 !py-2 text-xs sm:w-auto"
            >
              {showPending ? 'Ocultar pendentes' : 'Ver pendentes'}
            </button>
          </>
        )}
      </article>

      {showPending && pending.length > 0 && (
        <article className="card mb-5">
          <header className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#153F78]">
              Pendentes de comprovante · {monthLabel(radarMonth)}
            </h3>
            <span className="chip bg-[#FFF0EA] text-[#B23F2E]">{pending.length}</span>
          </header>
          <ul className="mt-2 divide-y divide-slate-100">
            {pending.map((item) => (
              <li key={item.id} className="flex items-center gap-2 py-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#FFF0EA] text-[#B23F2E]">
                  <Paperclip size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-800">{item.description}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">
                    {formatDate(item.date)} · {item.category}
                    {item.recurrenceDay ? ' · Mensal' : ''}
                  </p>
                </div>
                <span className="money shrink-0 text-xs font-extrabold text-[#B23F2E]">{formatBRL(item.amountCents)}</span>
                <button
                  type="button"
                  onClick={() => startPendingAttach(item)}
                  aria-label={`Anexar comprovante de ${item.description}`}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-navy-soft px-3 text-xs font-extrabold text-navy transition hover:bg-[#d7e6f8]"
                >
                  <Upload size={14} /> Anexar
                </button>
              </li>
            ))}
          </ul>
        </article>
      )}

      <article className="card mb-5 grid gap-3 sm:grid-cols-[1fr_180px_180px]">
        <div>
          <label className="label" htmlFor="comprovante-busca">Buscar</label>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              id="comprovante-busca"
              className="field !pl-10"
              placeholder="Arquivo, tipo, observação ou lançamento"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="comprovante-mes">Mês</label>
          <select id="comprovante-mes" className="field" value={month} onChange={(event) => setMonth(event.target.value)}>
            <option value="todos">Todos</option>
            {monthOptions.map((value) => <option key={value} value={value}>{monthLabel(value)}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="comprovante-tipo">Tipo</label>
          <select
            id="comprovante-tipo"
            className="field"
            value={category}
            onChange={(event) => setCategory(event.target.value as 'todos' | ReceiptCategory)}
          >
            <option value="todos">Todos</option>
            {RECEIPT_CATEGORIES.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
      </article>

      {groups.length === 0 ? (
        <article className="card flex flex-col items-center gap-3 p-8 py-12 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-navy-soft text-navy">
            <FileText size={24} />
          </span>
          <p className="text-sm font-bold text-slate-700">Nenhum comprovante encontrado</p>
          <p className="max-w-sm text-xs text-slate-400">Envie um PDF ou uma foto de conta para começar.</p>
        </article>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <div key={group.monthKey}>
              <h3 className="mb-3 text-xs font-extrabold uppercase tracking-[0.12em] text-[#153F78]">
                {monthLabel(group.monthKey)}
              </h3>
              <div className="space-y-5">
                {group.categories.map(([groupCategory, items]) => (
                  <div key={groupCategory}>
                    <p className="mb-2 flex items-center gap-2 text-[11px] font-bold text-slate-400">
                      <span className={`chip ${CATEGORY_CLASS[groupCategory]}`}>{groupCategory}</span>
                      {items.length} {items.length === 1 ? 'arquivo' : 'arquivos'}
                    </p>
                    <div className="grid gap-3 lg:grid-cols-2">
                      {items.map((receipt) => {
                        const linked = linkedTransaction(receipt)
                        const removing = confirmDeleteId === receipt.id
                        return (
                          <article key={receipt.id} className="rounded-[16px] border border-[#E6EAF0] bg-white p-4 shadow-soft">
                            <div className="flex items-start gap-3">
                              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#E5EFFB] text-[#153F78]">
                                {receipt.mimeType === 'application/pdf' ? <FileText size={17} /> : <ImageIcon size={17} />}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-bold text-slate-800">{receipt.fileName}</p>
                                <p className="mt-0.5 text-[11px] text-slate-400">
                                  {formatDate(receipt.date)} · {formatFileSize(receipt.sizeBytes)}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="money text-sm font-extrabold text-slate-900">{formatBRL(receipt.amountCents)}</p>
                                <span className={`chip mt-1 ${CATEGORY_CLASS[receipt.category]}`}>{receipt.category}</span>
                              </div>
                            </div>
                            {receipt.note && <p className="mt-3 text-xs leading-relaxed text-slate-500">{receipt.note}</p>}
                            {linked && (
                              <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-[#2F6B47]">
                                <Link2 size={13} /> Vinculado a {linked.description}
                              </p>
                            )}
                            <div className="mt-4 flex flex-wrap gap-2">
                              <button type="button" className="btn-soft min-h-9 !px-3 !py-2 text-xs" onClick={() => setViewing(receipt)}>
                                <Eye size={14} /> Ver arquivo
                              </button>
                              <button type="button" className="btn-soft min-h-9 !px-3 !py-2 text-xs" onClick={() => openEdit(receipt)}>
                                <Pencil size={14} /> Editar
                              </button>
                              <button type="button" className="btn-soft min-h-9 !px-3 !py-2 text-xs" onClick={() => openEdit(receipt)}>
                                <Link2 size={14} /> Vincular
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (removing) {
                                    onDelete(receipt.id)
                                    setConfirmDeleteId(null)
                                    return
                                  }
                                  setConfirmDeleteId(receipt.id)
                                }}
                                className={`min-h-9 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                                  removing
                                    ? 'border-[#CE5A42] bg-[#CE5A42] text-white'
                                    : 'border-[#E6EAF0] text-slate-500 hover:border-[#CE5A42] hover:text-[#B23F2E]'
                                }`}
                              >
                                <Trash2 size={14} /> {removing ? 'Confirmar exclusão' : 'Excluir'}
                              </button>
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {draft && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDraft(null) }}>
          <div role="dialog" aria-modal="true" aria-label="Editar comprovante" className="modal-card sm:max-w-lg sm:rounded-[20px]">
            <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
              <header className="modal-header">
                <div>
                  <p className="modal-kicker">Comprovante</p>
                  <h3 className="text-base font-extrabold text-slate-900">Conferir dados</h3>
                </div>
                <button type="button" onClick={() => setDraft(null)} aria-label="Fechar edição" className="grid h-10 w-10 place-items-center rounded-xl border border-[#E6EAF0] text-slate-400 transition hover:text-slate-900">
                  <X size={17} />
                </button>
              </header>
              <div className="modal-body space-y-4">
                <div>
                  <label className="label" htmlFor="comprovante-valor">Valor (R$)</label>
                  <input
                    id="comprovante-valor"
                    className="field money"
                    inputMode="decimal"
                    value={form.amount}
                    onChange={(event) => setForm((previous) => ({ ...previous, amount: event.target.value }))}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="comprovante-data">Data do pagamento</label>
                  <input
                    id="comprovante-data"
                    type="date"
                    className="field"
                    value={form.date}
                    onChange={(event) => setForm((previous) => ({ ...previous, date: event.target.value }))}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="comprovante-categoria">Tipo/Categoria</label>
                  <select
                    id="comprovante-categoria"
                    className="field"
                    value={form.category}
                    onChange={(event) => setForm((previous) => ({ ...previous, category: event.target.value as ReceiptCategory }))}
                  >
                    {RECEIPT_CATEGORIES.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </div>
                {draftIsNew && (
                  <div className="rounded-2xl border border-[#153F78]/15 bg-[#E5EFFB]/60 p-3">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-800" htmlFor="comprovante-lancar-fluxo">
                      <input
                        id="comprovante-lancar-fluxo"
                        type="checkbox"
                        className="h-4 w-4 shrink-0 accent-[#153F78]"
                        checked={launchAlso}
                        onChange={(event) => {
                          const checked = event.target.checked
                          setLaunchAlso(checked)
                          if (checked) {
                            const match = findMatchingLaunch(expandedTransactions, form.date, form.amount)
                            setForm((previous) => ({ ...previous, transactionId: match?.id ?? previous.transactionId }))
                          }
                        }}
                      />
                      Lançar também no Fluxo
                    </label>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                      Cria uma saída com a data, o valor e a categoria acima.
                    </p>
                    {launchAlso && matchingLaunch && (
                      <div aria-live="polite" className="mt-2 rounded-xl bg-white p-3">
                        <p className="text-[11px] font-bold text-[#B23F2E]">Já existe um lançamento parecido</p>
                        <p className="mt-1 text-xs text-slate-600">
                          {formatDate(matchingLaunch.date)} · {matchingLaunch.description} ·{' '}
                          <span className="money font-extrabold">{formatBRL(matchingLaunch.amountCents)}</span>
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setForm((previous) => ({ ...previous, transactionId: matchingLaunch.id }))}
                            className="min-h-9 rounded-xl bg-navy-soft px-3 text-xs font-extrabold text-navy transition hover:bg-[#d7e6f8]"
                          >
                            Vincular ao existente
                          </button>
                          <button
                            type="button"
                            onClick={() => setForm((previous) => ({ ...previous, transactionId: '' }))}
                            className="min-h-9 rounded-xl border border-[#E6EAF0] px-3 text-xs font-extrabold text-slate-500 transition hover:border-[#B23F2E] hover:text-[#B23F2E]"
                          >
                            Criar outro
                          </button>
                        </div>
                      </div>
                    )}
                    {launchAlso && !matchingLaunch && !form.transactionId && (
                      <p aria-live="polite" className="mt-2 text-[11px] font-semibold text-[#2F6B47]">
                        Nenhum lançamento igual encontrado. Uma saída será criada.
                      </p>
                    )}
                  </div>
                )}
                <div>
                  <label className="label" htmlFor="comprovante-observacao">Observação curta</label>
                  <textarea
                    id="comprovante-observacao"
                    className="field min-h-20 resize-y"
                    maxLength={140}
                    placeholder="Ex.: conta de telefone de agosto"
                    value={form.note}
                    onChange={(event) => setForm((previous) => ({ ...previous, note: event.target.value }))}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="comprovante-lancamento">Vincular a lançamento do Fluxo (opcional)</label>
                  <select
                    id="comprovante-lancamento"
                    className="field"
                    value={form.transactionId}
                    onChange={(event) => setForm((previous) => ({ ...previous, transactionId: event.target.value }))}
                  >
                    <option value="">Sem vínculo</option>
                    {[...transactions]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((transaction) => (
                        <option key={transaction.id} value={transaction.id}>
                          {formatDate(transaction.date)} · {transaction.description}
                        </option>
                      ))}
                  </select>
                </div>
                <p className="text-[11px] text-slate-400">
                  {draft.fileName} · {formatFileSize(draft.sizeBytes)}
                </p>
                {error && <p role="alert" className="rounded-xl bg-[#FFF0EA] px-3 py-2 text-xs font-bold text-[#B23F2E]">{error}</p>}
              </div>
              <footer className="modal-footer flex justify-end gap-2">
                <button type="button" className="btn-soft" onClick={() => setDraft(null)}>Cancelar</button>
                <button type="submit" className="btn-primary">Salvar comprovante</button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {viewing && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setViewing(null) }}>
          <div role="dialog" aria-modal="true" aria-label="Visualizar comprovante" className="modal-card sm:max-w-2xl sm:rounded-[20px]">
            <header className="modal-header">
              <div className="min-w-0">
                <p className="modal-kicker">Arquivo</p>
                <h3 className="truncate text-base font-extrabold text-slate-900">{viewing.fileName}</h3>
              </div>
              <button type="button" onClick={() => setViewing(null)} aria-label="Fechar visualização" className="grid h-10 w-10 place-items-center rounded-xl border border-[#E6EAF0] text-slate-400 transition hover:text-slate-900">
                <X size={17} />
              </button>
            </header>
            <div className="modal-body flex min-h-64 items-center justify-center bg-[#F8FAFC]">
              {viewing.mimeType === 'application/pdf' ? (
                <a href={viewing.dataUrl} target="_blank" rel="noreferrer" className="btn-primary">
                  <FileText size={16} /> Abrir PDF
                </a>
              ) : (
                <img src={viewing.dataUrl} alt={viewing.fileName} className="max-h-[65vh] w-auto rounded-xl" />
              )}
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </section>
  )
}
