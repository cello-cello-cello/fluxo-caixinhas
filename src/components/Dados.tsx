import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ClipboardPaste, Copy, Database, Download, FileJson, FileSpreadsheet, RotateCcw, Sparkles, Upload } from 'lucide-react'
import { centsToInput, parseAmountToCents } from '../lib/money'
import { usePrivacy } from '../lib/privacy'
import { formatFileSize } from '../lib/receipts'
import { getLocalStorageUsageBytes } from '../lib/storage'
import type { BackupInfo } from '../lib/storage'
import type { AppState } from '../types'

interface DadosProps {
  state: AppState
  demoActive: boolean
  onToggleDemo: () => void
  onSettings: (year: number, initialBalanceCents: number) => void
  onImportJson: (file: File) => void
  onImportCsv: (file: File) => void
  onExportJson: () => void
  onCopyBackup: () => Promise<boolean>
  onPasteBackup: (text: string) => boolean
  backupInfo: BackupInfo | null
  onReplayTour: () => void
  onExportTransactionsCsv: () => void
  onExportBoxesCsv: () => void
  onReset: () => void
}

export function Dados({
  state,
  demoActive,
  onToggleDemo,
  onSettings,
  onImportJson,
  onImportCsv,
  onExportJson,
  onCopyBackup,
  onPasteBackup,
  backupInfo,
  onReplayTour,
  onExportTransactionsCsv,
  onExportBoxesCsv,
  onReset,
}: DadosProps) {
  const [year, setYear] = useState(String(state.year))
  const [balance, setBalance] = useState(centsToInput(state.initialBalanceCents))
  const [error, setError] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const jsonInput = useRef<HTMLInputElement>(null)
  const csvInput = useRef<HTMLInputElement>(null)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'ok' | 'error'>('idle')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [pasteError, setPasteError] = useState<string | null>(null)
  const { formatBRL } = usePrivacy()

  useEffect(() => setYear(String(state.year)), [state.year])
  useEffect(() => setBalance(centsToInput(state.initialBalanceCents)), [state.initialBalanceCents])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsedYear = Number(year)
    const parsedBalance = parseAmountToCents(balance)
    const zero = /^(0[.,]?0*)$/.test(balance.trim())

    if (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2200) {
      setError('Informe um ano entre 1900 e 2200.')
      return
    }
    if (!parsedBalance && !zero) {
      setError('Informe um saldo base válido. Use 0 para começar do zero.')
      return
    }

    setError(null)
    onSettings(parsedYear, parsedBalance ?? 0)
  }

  async function handleCopy() {
    const copied = await onCopyBackup()
    setCopyStatus(copied ? 'ok' : 'error')
  }

  function handlePaste(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pasteText.trim()) {
      setPasteError('Cole o texto do backup para restaurar.')
      return
    }
    if (!onPasteBackup(pasteText)) {
      setPasteError('Texto inválido. Nada foi alterado.')
      return
    }
    setPasteOpen(false)
    setPasteText('')
    setPasteError(null)
  }

  function backupLabel(): string {
    if (!backupInfo) return 'Nenhum backup exportado ou copiado neste dispositivo.'
    const date = new Date(backupInfo.at)
    const when = Number.isNaN(date.getTime())
      ? backupInfo.at
      : date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    return `Último backup ${backupInfo.kind === 'copy' ? 'copiado' : 'exportado'} em ${when}.`
  }

  return (
    <section>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Dados</h2>
        <button
          type="button"
          data-tour="replay-tour"
          onClick={onReplayTour}
          className="btn-soft min-h-10 !px-3 !py-2 text-xs"
        >
          <Sparkles size={14} /> Rever tour de boas-vindas
        </button>
      </header>

      <article className="card mb-4 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy-soft text-navy">
            <Sparkles size={17} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-bold text-slate-900">Modo demonstração</h3>
              {demoActive && <span className="chip bg-moss-soft text-moss-dark">Ativo</span>}
            </div>
            <p className="mt-1 max-w-xl text-sm text-slate-500">
              {demoActive
                ? 'Você está vendo dados fictícios. Seus valores reais ficaram guardados.'
                : 'Explore o app com dados fictícios. Seus valores reais não são alterados.'}
            </p>
          </div>
        </div>
        <button type="button" onClick={onToggleDemo} className="btn-primary w-full shrink-0 sm:w-auto">
          {demoActive ? 'Voltar aos meus dados' : 'Modo demonstração'}
        </button>
      </article>

      <div className="grid gap-4 lg:grid-cols-2">
        <article className="card flex h-full flex-col p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#E5EFFB] text-[#153F78]">
              <Database size={17} />
            </span>
            <h3 className="text-[15px] font-bold text-slate-900">Configurações do ano</h3>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="config-ano">Ano</label>
                <input id="config-ano" type="number" className="field money" min={1900} max={2200} value={year} onChange={(event) => setYear(event.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="config-saldo">Saldo base do 1º ano (R$)</label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">R$</span>
                  <input id="config-saldo" className="field money !pl-11" inputMode="decimal" value={balance} onChange={(event) => setBalance(event.target.value)} />
                </div>
              </div>
            </div>
            {error && <p role="alert" className="rounded-2xl bg-navy-soft px-4 py-3 text-sm font-semibold text-navy">{error}</p>}
            <button type="submit" className="btn-primary w-full sm:w-auto">Salvar configurações</button>
          </form>
          <p className="mt-4 text-xs leading-relaxed text-slate-400">
            Saldo base atual: <span className="money font-bold text-slate-600">{formatBRL(state.initialBalanceCents)}</span>
          </p>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">Defina o saldo inicial do 1º ano.</p>
        </article>

        <article data-tour="backup" className="card flex h-full flex-col p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#E3F5E9] text-[#2F6B47]">
              <Download size={17} />
            </span>
            <h3 className="text-[15px] font-bold text-slate-900">Exportar</h3>
          </div>
          <div className="space-y-2">
            <button type="button" className="btn-soft w-full justify-start hover:border-[#153F78]" onClick={onExportJson}>
              <FileJson size={16} className="text-[#153F78]" /> Exportar JSON
            </button>
            <button type="button" className="btn-soft w-full justify-start hover:border-[#2F6B47]" onClick={handleCopy}>
              <Copy size={16} className="text-[#2F6B47]" /> Copiar backup
            </button>
            <button type="button" className="btn-soft w-full justify-start hover:border-[#2F6B47]" onClick={onExportTransactionsCsv}>
              <FileSpreadsheet size={16} className="text-[#2F6B47]" /> CSV do ano
            </button>
            <button type="button" className="btn-soft w-full justify-start hover:border-[#153F78]" onClick={onExportBoxesCsv}>
              <FileSpreadsheet size={16} className="text-[#153F78]" /> CSV de caixinhas
            </button>
          </div>
          {copyStatus !== 'idle' && (
            <p role="status" className={`mt-3 text-[11px] font-bold ${copyStatus === 'ok' ? 'text-moss-dark' : 'text-rose-700'}`}>
              {copyStatus === 'ok' ? 'Backup copiado! Envie para o iPhone e cole na aba Dados.' : 'Não foi possível copiar neste navegador.'}
            </p>
          )}
          <p className="mt-4 text-[11px] text-slate-400">{backupLabel()}</p>
          <p className="mt-1 text-[11px] text-slate-400">Espaço local usado (inclui comprovantes e cofre): {formatFileSize(getLocalStorageUsageBytes())}</p>
          <p className="mt-2 text-xs text-slate-400">O JSON inclui os itens do cofre. CSV em pt-BR para planilhas.</p>
        </article>

        <article className="card flex h-full flex-col p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#E5EFFB] text-[#153F78]">
              <Upload size={17} />
            </span>
            <h3 className="text-[15px] font-bold text-slate-900">Importar</h3>
          </div>
          <input
            ref={jsonInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onImportJson(file)
              event.target.value = ''
            }}
          />
          <input
            ref={csvInput}
            type="file"
            accept="text/csv,.csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onImportCsv(file)
              event.target.value = ''
            }}
          />
          <div className="space-y-2">
            <button type="button" className="btn-soft w-full justify-start hover:border-[#153F78]" onClick={() => jsonInput.current?.click()}>
              <FileJson size={16} className="text-[#153F78]" /> Importar JSON
            </button>
            <button type="button" className="btn-soft w-full justify-start hover:border-[#2F6B47]" onClick={() => setPasteOpen((open) => !open)} aria-expanded={pasteOpen}>
              <ClipboardPaste size={16} className="text-[#2F6B47]" /> Colar backup
            </button>
            <button type="button" className="btn-soft w-full justify-start hover:border-[#2F6B47]" onClick={() => csvInput.current?.click()}>
              <FileSpreadsheet size={16} className="text-[#2F6B47]" /> Importar CSV
            </button>
          </div>
          {pasteOpen && (
            <form onSubmit={handlePaste} className="mt-3 rounded-2xl border border-[#E6EAF0] bg-slate-50/70 p-3">
              <label className="label" htmlFor="backup-colar">Texto do backup</label>
              <textarea
                id="backup-colar"
                className="field min-h-24 resize-y font-mono text-[11px]"
                placeholder="Cole aqui o texto copiado no outro dispositivo"
                value={pasteText}
                onChange={(event) => {
                  setPasteText(event.target.value)
                  if (pasteError) setPasteError(null)
                }}
              />
              {pasteError && <p role="alert" className="mt-2 text-[11px] font-bold text-rose-700">{pasteError}</p>}
              <div className="mt-2 flex gap-2">
                <button type="submit" className="btn-primary min-h-9 flex-1 !py-2 text-xs">Restaurar dados</button>
                <button type="button" className="btn-soft min-h-9 !py-2 text-xs" onClick={() => {
                  setPasteOpen(false)
                  setPasteText('')
                  setPasteError(null)
                }}>Cancelar</button>
              </div>
            </form>
          )}
          <p className="mt-4 text-xs text-slate-400">Use o CSV exportado aqui.</p>
        </article>

        <article className="card flex h-full flex-col p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#FFF0EA] text-[#B23F2E]">
              <RotateCcw size={17} />
            </span>
            <h3 className="text-[15px] font-bold text-slate-900">Recomeçar</h3>
          </div>
          <p className="text-sm text-slate-500">Apaga os dados deste dispositivo.</p>
          <button
            type="button"
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true)
                return
              }
              onReset()
              setConfirmReset(false)
            }}
            className={`mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-sm font-extrabold transition sm:w-auto ${
              confirmReset
                ? 'border-[#CE5A42] bg-[#CE5A42] text-white shadow-md ring-2 ring-[#CE5A42] ring-offset-2'
                : 'border-[#E6EAF0] text-slate-600 hover:border-[#CE5A42] hover:text-[#B23F2E]'
            }`}
          >
            <RotateCcw size={16} /> {confirmReset ? 'Confirmar limpeza' : 'Limpar todos os dados'}
          </button>
        </article>
      </div>
    </section>
  )
}
