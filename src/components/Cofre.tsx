import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Archive, CalendarClock, Check, Copy, Eye, FileText, Image as ImageIcon, Lock, Pencil, Plus, Search, ShieldCheck, Trash2, Upload, X } from 'lucide-react'
import { formatDate, isValidIsoDate, todayIso } from '../lib/dates'
import { usePrivacy } from '../lib/privacy'
import { compressImage, formatFileSize } from '../lib/receipts'
import { createId } from '../lib/storage'
import type { VaultCategory, VaultDocument, VaultField, VaultItem, VaultQuickCard } from '../types'

interface CofreProps {
  items: VaultItem[]
  onCreate: (item: VaultItem) => void
  onUpdate: (item: VaultItem) => void
  onDelete: (id: string) => void
  onToast: (message: string) => void
}

const CATEGORIES: VaultCategory[] = ['Documento', 'Chave Pix', 'Dados Bancários', 'CPF/CNPJ', 'Instalação', 'Outros']

const CATEGORY_CLASS: Record<VaultCategory, string> = {
  Documento: 'bg-[#E5EFFB] text-[#153F78]',
  'Chave Pix': 'bg-[#E3F5E9] text-[#2F6B47]',
  'Dados Bancários': 'bg-[#E7F6F9] text-[#238397]',
  'CPF/CNPJ': 'bg-[#F3EBF8] text-[#8F5290]',
  Instalação: 'bg-[#FFF0EA] text-[#B23F2E]',
  Outros: 'bg-[#E9F1F8] text-slate-600',
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler arquivo'))
    reader.readAsDataURL(file)
  })
}

function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  return Math.floor(base64.length * 3 / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0)
}

function isSupportedFile(file: File): boolean {
  return file.type === 'application/pdf'
    || file.type.startsWith('image/')
    || /\.(pdf|jpe?g|png|heic)$/i.test(file.name)
}

async function prepareDocument(file: File, common: Pick<VaultDocument, 'id' | 'title' | 'category' | 'note' | 'expiresOn' | 'createdAt'>): Promise<VaultDocument> {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const dataUrl = await readFileAsDataUrl(file)
    return {
      ...common,
      kind: 'documento',
      fileName: file.name,
      mimeType: 'application/pdf',
      sizeBytes: dataUrlBytes(dataUrl),
      dataUrl,
    }
  }

  const compressed = await compressImage(file)
  return {
    ...common,
    kind: 'documento',
    fileName: file.name,
    mimeType: compressed.dataUrl.startsWith('data:image/jpeg') ? 'image/jpeg' : file.type || 'image/jpeg',
    sizeBytes: compressed.sizeBytes,
    dataUrl: compressed.dataUrl,
  }
}

function expiryTag(expiresOn?: string): { label: string; className: string } | null {
  if (!expiresOn || !isValidIsoDate(expiresOn)) return null
  const today = todayIso()
  const days = Math.round((Date.parse(`${expiresOn}T00:00:00`) - Date.parse(`${today}T00:00:00`)) / 86_400_000)
  if (days < 0) return { label: 'Vencido', className: 'bg-[#FFF0EA] text-[#B23F2E]' }
  if (days === 0) return { label: 'Vence hoje', className: 'bg-[#FFF0EA] text-[#B23F2E]' }
  if (days <= 30) return { label: `Vence em ${days} ${days === 1 ? 'dia' : 'dias'}`, className: 'bg-[#FFF7E8] text-[#9A6716]' }
  return { label: `Válido até ${formatDate(expiresOn)}`, className: 'bg-[#E9F1F8] text-slate-500' }
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    textarea.remove()
    return copied
  } catch {
    return false
  }
}

export function Cofre({ items, onCreate, onUpdate, onDelete, onToast }: CofreProps) {
  const { hidden } = usePrivacy()
  const fileInput = useRef<HTMLInputElement>(null)
  const replaceInput = useRef<HTMLInputElement>(null)
  const copyTimer = useRef<number | null>(null)
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState<VaultItem | null>(null)
  const [draftIsNew, setDraftIsNew] = useState(false)
  const [viewing, setViewing] = useState<VaultDocument | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR')
    return [...items]
      .filter((item) => {
        if (!term) return true
        const searchable = [
          item.title,
          item.category,
          item.note,
          ...(item.kind === 'consulta' ? item.fields.flatMap((field) => [field.label, field.value]) : [item.fileName]),
        ].join(' ')
        return searchable.toLocaleLowerCase('pt-BR').includes(term)
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [items, search])

  useEffect(() => {
    if (!draft && !viewing) return
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [draft, viewing])

  useEffect(() => () => {
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
  }, [])

  function openNewQuickCard() {
    setError(null)
    setDraftIsNew(true)
    setDraft({
      id: createId(),
      kind: 'consulta',
      title: '',
      category: 'Outros',
      note: '',
      fields: [{ id: createId(), label: '', value: '' }],
      createdAt: new Date().toISOString(),
    })
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!isSupportedFile(file)) {
      onToast('Formato não suportado: use PDF ou imagem.')
      return
    }

    setProcessing(true)
    try {
      const title = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Documento'
      const item = await prepareDocument(file, {
        id: createId(),
        title,
        category: 'Documento',
        note: '',
        createdAt: new Date().toISOString(),
      })
      setError(null)
      setDraftIsNew(true)
      setDraft(item)
      onToast('Confira os dados antes de guardar.')
    } catch {
      onToast('Não foi possível ler o arquivo.')
    } finally {
      setProcessing(false)
    }
  }

  async function handleReplace(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !draft || draft.kind !== 'documento') return
    if (!isSupportedFile(file)) {
      onToast('Formato não suportado: use PDF ou imagem.')
      return
    }

    setProcessing(true)
    try {
      const replaced = await prepareDocument(file, {
        id: draft.id,
        title: draft.title,
        category: draft.category,
        note: draft.note,
        expiresOn: draft.expiresOn,
        createdAt: draft.createdAt,
      })
      setDraft(replaced)
    } catch {
      onToast('Não foi possível ler o arquivo.')
    } finally {
      setProcessing(false)
    }
  }

  function updateCommon(patch: Partial<Pick<VaultItem, 'title' | 'category' | 'note' | 'expiresOn'>>) {
    setDraft((previous) => previous ? { ...previous, ...patch } : null)
  }

  function updateField(id: string, patch: Partial<VaultField>) {
    setDraft((previous) => {
      if (!previous || previous.kind !== 'consulta') return previous
      return {
        ...previous,
        fields: previous.fields.map((field) => field.id === id ? { ...field, ...patch } : field),
      }
    })
  }

  function addField() {
    setDraft((previous) => {
      if (!previous || previous.kind !== 'consulta') return previous
      return { ...previous, fields: [...previous.fields, { id: createId(), label: '', value: '' }] }
    })
  }

  function removeField(id: string) {
    setDraft((previous) => {
      if (!previous || previous.kind !== 'consulta') return previous
      return { ...previous, fields: previous.fields.filter((field) => field.id !== id) }
    })
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    const title = draft.title.trim()
    if (!title) {
      setError('Informe um título.')
      return
    }

    let saved: VaultItem
    if (draft.kind === 'consulta') {
      const fields = draft.fields
        .map((field) => ({ ...field, label: field.label.trim().slice(0, 60), value: field.value.trim().slice(0, 240) }))
        .filter((field) => field.label && field.value)
      if (fields.length === 0) {
        setError('Informe ao menos um campo com rótulo e valor.')
        return
      }
      saved = { ...draft, title, note: draft.note.trim().slice(0, 140), fields }
    } else {
      saved = { ...draft, title, note: draft.note.trim().slice(0, 140) }
    }

    if (draftIsNew) onCreate(saved)
    else onUpdate(saved)
    setDraft(null)
    setError(null)
    onToast(draftIsNew ? 'Item guardado no cofre.' : 'Item do cofre atualizado.')
  }

  async function handleCopy(item: VaultQuickCard) {
    if (hidden) return
    const text = item.fields.map((field) => `${field.label}: ${field.value}`).join('\n')
    const copied = await copyText(text)
    if (!copied) {
      onToast('Não foi possível copiar neste navegador.')
      return
    }
    setCopiedId(item.id)
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => setCopiedId(null), 1800)
  }

  return (
    <section aria-label="Cofre de documentos" className="pt-1">
      <div className="card mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#E5EFFB] text-[#153F78]">
            <ShieldCheck size={18} />
          </span>
          <div>
            <p className="text-[15px] font-bold text-slate-900">Cofre de Documentos Importantes</p>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-500">
              Guarde arquivos e dados de consulta rápida fora do fluxo do mês. Tudo fica neste dispositivo.
            </p>
          </div>
        </div>
        <span className="chip bg-[#E3F5E9] text-[#2F6B47]">
          <Archive size={13} /> {items.length} {items.length === 1 ? 'item' : 'itens'}
        </span>
      </div>

      <div className="mb-5 flex flex-col gap-2 sm:flex-row">
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf,image/*,.jpg,.jpeg,.png,.heic"
          aria-label="Enviar arquivo para o cofre"
          className="hidden"
          onChange={handleFile}
        />
        <button type="button" className="btn-primary flex-1" onClick={() => fileInput.current?.click()}>
          <Upload size={16} /> Enviar documento
        </button>
        <button type="button" className="btn-soft flex-1" onClick={openNewQuickCard}>
          <Plus size={16} /> Criar consulta rápida
        </button>
      </div>
      {processing && <p role="status" className="mb-4 text-[11px] font-bold text-[#153F78]">Preparando arquivo...</p>}

      <article className="card mb-5">
        <label className="label" htmlFor="cofre-busca">Buscar no cofre</label>
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            id="cofre-busca"
            className="field !pl-10"
            placeholder="Título, categoria ou conteúdo do cartão"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </article>

      {hidden && (
        <p className="mb-5 flex items-center gap-2 rounded-2xl border border-[#153F78]/15 bg-[#E5EFFB]/60 px-4 py-3 text-xs font-semibold text-[#153F78]">
          <Lock size={14} /> Modo privacidade ativo: valores mascarados e pré-visualizações ocultas.
        </p>
      )}

      {filtered.length === 0 ? (
        <article className="card flex flex-col items-center gap-3 p-8 py-12 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-navy-soft text-navy">
            <Archive size={24} />
          </span>
          <p className="text-sm font-bold text-slate-700">Nada no cofre ainda</p>
          <p className="max-w-sm text-xs text-slate-400">Envie um documento ou crie um cartão com chaves e códigos importantes.</p>
        </article>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((item) => {
            const tag = expiryTag(item.expiresOn)
            const removing = confirmDeleteId === item.id
            return (
              <article key={item.id} className="card flex flex-col p-4">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#E5EFFB] text-[#153F78]">
                    {item.kind === 'documento'
                      ? item.mimeType === 'application/pdf' ? <FileText size={17} /> : <ImageIcon size={17} />
                      : <Copy size={17} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-800">{item.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {item.kind === 'documento'
                        ? `${item.fileName} · ${formatFileSize(item.sizeBytes)}`
                        : `${item.fields.length} ${item.fields.length === 1 ? 'campo' : 'campos'}`}
                    </p>
                  </div>
                  {tag && <span className={`chip shrink-0 ${tag.className}`}>{tag.label}</span>}
                </div>

                <span className={`chip mt-3 w-fit ${CATEGORY_CLASS[item.category]}`}>{item.category}</span>
                {item.note && <p className="mt-3 text-xs leading-relaxed text-slate-500">{item.note}</p>}

                {item.kind === 'documento' ? (
                  <div className="mt-3 flex min-h-16 items-center justify-center rounded-2xl border border-dashed border-[#E6EAF0] bg-slate-50/70 p-3">
                    {hidden ? (
                      <p className="flex items-center gap-2 text-[11px] font-semibold text-slate-400">
                        <Lock size={13} /> Pré-visualização oculta
                      </p>
                    ) : item.mimeType === 'application/pdf' ? (
                      <p className="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                        <FileText size={14} /> PDF pronto para abrir
                      </p>
                    ) : (
                      <img src={item.dataUrl} alt={item.title} className="max-h-28 w-auto rounded-xl" />
                    )}
                  </div>
                ) : (
                  <dl className="mt-3 space-y-1.5 rounded-2xl bg-slate-50/70 p-3">
                    {item.fields.map((field) => (
                      <div key={field.id} className="flex flex-wrap items-baseline justify-between gap-2">
                        <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{field.label}</dt>
                        <dd className="money max-w-full break-all text-xs font-bold text-slate-700">
                          {hidden ? '••••••' : field.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {item.kind === 'documento' && (
                    <button
                      type="button"
                      className="btn-soft min-h-9 !px-3 !py-2 text-xs"
                      disabled={hidden}
                      title={hidden ? 'Desative o modo privacidade para visualizar' : undefined}
                      onClick={() => setViewing(item)}
                    >
                      <Eye size={14} /> Ver arquivo
                    </button>
                  )}
                  {item.kind === 'consulta' && (
                    <button
                      type="button"
                      className="btn-soft min-h-9 !px-3 !py-2 text-xs"
                      disabled={hidden}
                      title={hidden ? 'Desative o modo privacidade para copiar' : undefined}
                      onClick={() => void handleCopy(item)}
                    >
                      {copiedId === item.id ? <Check size={14} /> : <Copy size={14} />}
                      {copiedId === item.id ? 'Copiado!' : 'Copiar'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-soft min-h-9 !px-3 !py-2 text-xs"
                    onClick={() => {
                      setError(null)
                      setDraftIsNew(false)
                      setDraft(item)
                    }}
                  >
                    <Pencil size={14} /> Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (removing) {
                        onDelete(item.id)
                        setConfirmDeleteId(null)
                        return
                      }
                      setConfirmDeleteId(item.id)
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
      )}

      {draft && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDraft(null) }}>
          <div role="dialog" aria-modal="true" aria-label={draftIsNew ? 'Novo item do cofre' : 'Editar item do cofre'} className="modal-card sm:max-w-xl sm:rounded-[20px]">
            <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
              <header className="modal-header">
                <div>
                  <p className="modal-kicker">Cofre</p>
                  <h3 className="text-base font-extrabold text-slate-900">{draftIsNew ? 'Guardar no cofre' : 'Editar item'}</h3>
                </div>
                <button type="button" onClick={() => setDraft(null)} aria-label="Fechar cofre" className="grid h-10 w-10 place-items-center rounded-xl border border-[#E6EAF0] text-slate-400 transition hover:text-slate-900">
                  <X size={17} />
                </button>
              </header>
              <div className="modal-body space-y-4">
                <div>
                  <label className="label" htmlFor="cofre-titulo">Título</label>
                  <input
                    id="cofre-titulo"
                    className="field"
                    maxLength={80}
                    value={draft.title}
                    onChange={(event) => updateCommon({ title: event.target.value })}
                    placeholder="Ex.: Chave Pix principal"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="cofre-categoria">Categoria</label>
                    <select
                      id="cofre-categoria"
                      className="field"
                      value={draft.category}
                      onChange={(event) => updateCommon({ category: event.target.value as VaultCategory })}
                    >
                      {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="cofre-validade">Validade ou renovação (opcional)</label>
                    <input
                      id="cofre-validade"
                      type="date"
                      className="field"
                      value={draft.expiresOn ?? ''}
                      onChange={(event) => updateCommon({ expiresOn: event.target.value || undefined })}
                    />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="cofre-observacao">Observação curta</label>
                  <textarea
                    id="cofre-observacao"
                    className="field min-h-20 resize-y"
                    maxLength={140}
                    value={draft.note}
                    onChange={(event) => updateCommon({ note: event.target.value })}
                    placeholder="Ex.: usar apenas para transferências recebidas"
                  />
                </div>

                {draft.kind === 'documento' ? (
                  <div className="rounded-2xl border border-[#E6EAF0] bg-slate-50/70 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-slate-700">{draft.fileName} · {formatFileSize(draft.sizeBytes)}</p>
                      <input
                        ref={replaceInput}
                        type="file"
                        accept="application/pdf,.pdf,image/*,.jpg,.jpeg,.png,.heic"
                        aria-label="Trocar arquivo do documento"
                        className="hidden"
                        onChange={handleReplace}
                      />
                      <button type="button" className="btn-soft min-h-9 !px-3 !py-2 text-xs" onClick={() => replaceInput.current?.click()}>
                        <Upload size={14} /> Trocar arquivo
                      </button>
                    </div>
                    {hidden && <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-[#153F78]"><Lock size={13} /> Pré-visualização oculta no modo privacidade.</p>}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs font-bold text-slate-700">Campos de consulta rápida</p>
                    {draft.fields.map((field, index) => (
                      <div key={field.id} className="grid gap-2 rounded-2xl border border-[#E6EAF0] bg-slate-50/70 p-3 sm:grid-cols-[1fr_1.3fr_auto]">
                        <input
                          className="field"
                          aria-label={`Rótulo do campo ${index + 1}`}
                          maxLength={60}
                          placeholder="Rótulo"
                          value={field.label}
                          onChange={(event) => updateField(field.id, { label: event.target.value })}
                        />
                        <input
                          className="field"
                          aria-label={`Valor do campo ${index + 1}`}
                          maxLength={240}
                          placeholder="Valor"
                          value={field.value}
                          onChange={(event) => updateField(field.id, { value: event.target.value })}
                        />
                        <button type="button" aria-label={`Remover campo ${index + 1}`} className="btn-soft min-h-11 !px-3" onClick={() => removeField(field.id)}>
                          <X size={15} />
                        </button>
                      </div>
                    ))}
                    <button type="button" className="btn-soft w-full" onClick={addField}>
                      <Plus size={15} /> Adicionar campo
                    </button>
                  </div>
                )}
                {error && <p role="alert" className="rounded-xl bg-[#FFF0EA] px-3 py-2 text-xs font-bold text-[#B23F2E]">{error}</p>}
              </div>
              <footer className="modal-footer flex justify-end gap-2">
                <button type="button" className="btn-soft" onClick={() => setDraft(null)}>Cancelar</button>
                <button type="submit" className="btn-primary">Salvar no cofre</button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {viewing && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setViewing(null) }}>
          <div role="dialog" aria-modal="true" aria-label="Visualizar documento do cofre" className="modal-card sm:max-w-2xl sm:rounded-[20px]">
            <header className="modal-header">
              <div className="min-w-0">
                <p className="modal-kicker">Documento</p>
                <h3 className="truncate text-base font-extrabold text-slate-900">{viewing.title}</h3>
              </div>
              <button type="button" onClick={() => setViewing(null)} aria-label="Fechar documento" className="grid h-10 w-10 place-items-center rounded-xl border border-[#E6EAF0] text-slate-400 transition hover:text-slate-900">
                <X size={17} />
              </button>
            </header>
            <div className="modal-body flex min-h-64 items-center justify-center bg-[#F8FAFC]">
              {hidden ? (
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-500">
                  <Lock size={16} /> Pré-visualização oculta no modo privacidade.
                </p>
              ) : viewing.mimeType === 'application/pdf' ? (
                <a href={viewing.dataUrl} target="_blank" rel="noreferrer" className="btn-primary">
                  <FileText size={16} /> Abrir PDF
                </a>
              ) : (
                <img src={viewing.dataUrl} alt={viewing.title} className="max-h-[65vh] w-auto rounded-xl" />
              )}
            </div>
          </div>
        </div>
      )}

      <p className="mt-5 flex items-center gap-1.5 text-[11px] text-slate-400">
        <CalendarClock size={13} /> Os itens do cofre entram no espaço local e no backup da aba Dados.
      </p>
    </section>
  )
}
