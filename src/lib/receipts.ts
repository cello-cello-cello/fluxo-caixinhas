import type { Receipt, ReceiptCategory, Transaction } from '../types'
import { expandTransactions } from './calc'
import { isoDate, isValidIsoDate, todayIso } from './dates'
import { parseAmountToCents } from './money'

export const RECEIPT_CATEGORIES: ReceiptCategory[] = ['Telefone', 'Energia', 'Internet', 'Cartão', 'Outros']

export function isSupportedReceiptFile(file: File): boolean {
  return file.type === 'application/pdf'
    || file.type.startsWith('image/')
    || /\.(pdf|jpe?g|png|heic)$/i.test(file.name)
}

export function receiptCategoryFromTransaction(category: string): ReceiptCategory {
  return inferCategory(category)
}

export function buildReceiptForTransaction(
  prepared: PreparedReceipt,
  transaction: Transaction,
  id: string,
  createdAt = new Date().toISOString(),
): Receipt {
  return {
    id,
    ...prepared,
    amountCents: transaction.amountCents,
    date: transaction.date,
    category: receiptCategoryFromTransaction(transaction.category),
    note: transaction.description.trim().slice(0, 140),
    transactionId: transaction.sourceId ?? transaction.id,
    createdAt,
  }
}

function transactionBaseId(transaction: Transaction): string {
  return transaction.sourceId ?? transaction.id
}

export function linkedReceiptForTransaction(receipts: Receipt[], transaction: Transaction): Receipt | undefined {
  const baseId = transactionBaseId(transaction)
  return receipts.find((receipt) => receipt.transactionId === transaction.id || receipt.transactionId === baseId)
}

export function coversTransaction(receipts: Receipt[], transaction: Transaction): boolean {
  if (linkedReceiptForTransaction(receipts, transaction)) return true
  return receipts.some((receipt) => (
    receipt.amountCents > 0
    && receipt.date === transaction.date
    && receipt.amountCents === transaction.amountCents
  ))
}

export function pendingExpensesInMonth(
  transactions: Transaction[],
  receipts: Receipt[],
  monthKey: string,
): Transaction[] {
  return expandTransactions(transactions)
    .filter((transaction) => (
      transaction.type === 'saida'
      && transaction.date.startsWith(monthKey)
      && !coversTransaction(receipts, transaction)
    ))
    .sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description))
}

export interface ReceiptFields {
  amountCents: number
  date: string
  category: ReceiptCategory
}

export interface PreparedReceipt extends ReceiptFields {
  fileName: string
  mimeType: string
  sizeBytes: number
  dataUrl: string
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler arquivo'))
    reader.readAsDataURL(file)
  })
}

function estimateDataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  return Math.floor(base64.length * 3 / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0)
}

function inferCategory(text: string): ReceiptCategory {
  const normalized = text.toLocaleLowerCase('pt-BR')
  if (/telefo|celular|vivo|claro|tim\b|oi\b/.test(normalized)) return 'Telefone'
  if (/energia|eletric|cpfl|enel|light\b|cemig|copel/.test(normalized)) return 'Energia'
  if (/internet|wi-?fi|banda larga|vivax|net virtua|sky\b/.test(normalized)) return 'Internet'
  if (/cart[aã]o|visa|mastercard|\belo\b|american express|fatura/.test(normalized)) return 'Cartão'
  return 'Outros'
}

function inferAmount(text: string): number {
  const explicit = text.match(/r\$\s*([\d.,]*\d)/i)
  if (explicit) return parseAmountToCents(explicit[1]) ?? 0
  const labeled = text.match(/(?:valor|total|pago|pagamento|quantia)[^\d]{0,20}([\d]+[.,]\d{2})/i)
  return labeled ? parseAmountToCents(labeled[1]) ?? 0 : 0
}

function inferDate(text: string, fallback: string): string {
  const matches = text.match(/\b(\d{2})[/-](\d{2})[/-](\d{2,4})\b/g) ?? []
  for (const match of matches) {
    const [day, month, yearText] = match.split(/[/-]/).map(Number)
    const year = yearText < 100 ? 2000 + yearText : yearText
    if (isValidIsoDate(isoDate(year, month - 1, day))) return isoDate(year, month - 1, day)
  }
  return isValidIsoDate(fallback) ? fallback : todayIso()
}

export function extractReceiptFields(text: string, fallbackDate = todayIso()): ReceiptFields {
  return {
    amountCents: inferAmount(text),
    date: inferDate(text, fallbackDate),
    category: inferCategory(text),
  }
}

export async function compressImage(file: File, maxDimension = 1280, quality = 0.74): Promise<{ dataUrl: string; sizeBytes: number }> {
  const original = await readFileAsDataUrl(file)
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    return { dataUrl: original, sizeBytes: estimateDataUrlBytes(original) }
  }

  try {
    const bitmap = await createImageBitmap(file)
    const ratio = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * ratio))
    const height = Math.max(1, Math.round(bitmap.height * ratio))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas indisponível')
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()
    const compressed = canvas.toDataURL('image/jpeg', quality)
    if (compressed.length >= original.length) {
      return { dataUrl: original, sizeBytes: estimateDataUrlBytes(original) }
    }
    return { dataUrl: compressed, sizeBytes: estimateDataUrlBytes(compressed) }
  } catch {
    return { dataUrl: original, sizeBytes: estimateDataUrlBytes(original) }
  }
}

export async function prepareReceiptFile(file: File, fallbackDate = todayIso()): Promise<PreparedReceipt> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')

  if (isPdf) {
    const dataUrl = await readFileAsDataUrl(file)
    let fields = extractReceiptFields(file.name, fallbackDate)
    try {
      const { readPdfInvoiceLines } = await import('./pdfInvoice')
      const lines = await readPdfInvoiceLines(file)
      fields = extractReceiptFields(lines.join('\n'), fallbackDate)
    } catch {
      return {
        ...fields,
        fileName: file.name,
        mimeType: 'application/pdf',
        sizeBytes: estimateDataUrlBytes(dataUrl),
        dataUrl,
      }
    }
    return {
      ...fields,
      fileName: file.name,
      mimeType: 'application/pdf',
      sizeBytes: estimateDataUrlBytes(dataUrl),
      dataUrl,
    }
  }

  const compressed = await compressImage(file)
  return {
    ...extractReceiptFields(file.name, fallbackDate),
    fileName: file.name,
    mimeType: compressed.dataUrl.startsWith('data:image/jpeg') ? 'image/jpeg' : file.type || 'image/jpeg',
    sizeBytes: compressed.sizeBytes,
    dataUrl: compressed.dataUrl,
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
