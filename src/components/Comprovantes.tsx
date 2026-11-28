import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Eye, FileText, Image as ImageIcon, Link2, Pencil, Search, Trash2, Upload, X } from 'lucide-react'
import { formatDate, MONTH_NAMES, isValidIsoDate, todayIso } from '../lib/dates'
import { centsToInput, parseAmountToCents } from '../lib/money'
import { usePrivacy } from '../lib/privacy'
import { formatFileSize, prepareReceiptFile, RECEIPT_CATEGORIES } from '../lib/receipts'
import { createId } from '../lib/storage'
import type { Receipt, ReceiptCategory, Transaction } from '../types'

interface ComprovantesProps {
  receipts: Receipt[]
  transactions: Transaction[]
  onCreate: (receipt: Receipt) => void
  onUpdate: (receipt: Receipt) => void
  onDelete: (id: string) => void
  onToast: (message: string) => void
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

export function Comprovantes({ receipts, transactions, onCreate, onUpdate, onDelete, onToast }: ComprovantesProps) {
  const { formatBRL } = usePrivacy()
  const fileInput = useRef<HTMLInputElement>(null)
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

  function openEdit(receipt: Receipt) {
    setError(null)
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

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return

    setProcessing(true)
    let lastPrepared: Receipt | null = null
    for (const file of files) {
      if (file.type !== 'application/pdf' && !file.type.startsWith('image/') && !/\.(pdf|jpe?g|png|heic)$/i.test(file.name)) {
        onToast(`Formato não suportado: ${file.name}`)
        continue
      }
      try {
        const prepared = await prepareReceiptFile(file, todayIso())
        lastPrepared = {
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
    if (lastPrepared) {
      setError(null)
      setDraftIsNew(true)
      setDraft(lastPrepared)
      setForm({
        amount: centsToInput(lastPrepared.amountCents),
        date: lastPrepared.date,
        category: lastPrepared.category,
        note: '',
        transactionId: '',
      })
      onToast('Confira os dados antes de salvar.')
    }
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
    const saved: Receipt = {
      ...draft,
      amountCents: zero ? 0 : amountCents ?? 0,
      date: form.date,
      category: form.category,
      note: form.note.trim().slice(0, 140),
      transactionId: form.transactionId || undefined,
    }
    if (draftIsNew) onCreate(saved)
    else onUpdate(saved)
    setDraft(null)
    onToast('Comprovante salvo.')
  }

  function linkedTransaction(receipt: Receipt): Transaction | undefined {
    return transactions.find((item) => item.id === receipt.transactionId)
  }

  return (
    <section data-tour="receipts">
      <header className="mb-5">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Comprovantes</h2>
        <p className="mt-1 text-sm text-slate-500">Guarde contas, boletos e prints com valor, tipo e data organizados.</p>
      </header>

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
    </section>
  )
}
