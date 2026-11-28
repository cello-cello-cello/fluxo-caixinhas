import { describe, expect, it } from 'vitest'
import {
  buildReceiptForTransaction,
  coversTransaction,
  extractReceiptFields,
  formatFileSize,
  isSupportedReceiptFile,
  linkedReceiptForTransaction,
  pendingExpensesInMonth,
  receiptCategoryFromTransaction,
} from '../lib/receipts'
import type { PreparedReceipt } from '../lib/receipts'
import type { Receipt, Transaction } from '../types'

const prepared: PreparedReceipt = {
  fileName: 'conta.png',
  mimeType: 'image/png',
  sizeBytes: 1024,
  dataUrl: 'data:image/png;base64,aGVsbG8=',
  amountCents: 0,
  date: '2026-01-01',
  category: 'Outros',
}

const expense: Transaction = {
  id: 'luz',
  date: '2026-05-10',
  description: 'Conta de luz',
  category: 'Telefone',
  type: 'saida',
  amountCents: 8_790,
}

const receipt: Receipt = {
  id: 'r1',
  fileName: 'conta.png',
  mimeType: 'image/png',
  sizeBytes: 1024,
  dataUrl: prepared.dataUrl,
  amountCents: 8_790,
  date: '2026-05-10',
  category: 'Telefone',
  note: '',
  transactionId: 'luz',
  createdAt: '2026-05-11T12:00:00.000Z',
}

describe('comprovantes', () => {
  it('extrai valor, data e tipo de um texto de conta', () => {
    expect(extractReceiptFields('Conta de Telefone Vivo 10/05/26 R$ 87,90', '2026-01-01')).toEqual({
      amountCents: 8_790,
      date: '2026-05-10',
      category: 'Telefone',
    })
  })

  it('ignora a extensão do arquivo ao ler o valor', () => {
    expect(extractReceiptFields('conta-10-05-26-R$87,90.png', '2026-01-01').amountCents).toBe(8_790)
  })

  it('reconhece energia, internet e cartão', () => {
    expect(extractReceiptFields('CPFL Energia 02/03/2025 valor 123,45').category).toBe('Energia')
    expect(extractReceiptFields('Vivax Internet 04/04/2025 R$ 99,90').category).toBe('Internet')
    expect(extractReceiptFields('Fatura Visa 05/05/2025 R$ 250,00').category).toBe('Cartão')
  })

  it('usa a data de referência quando nenhuma data é encontrada', () => {
    expect(extractReceiptFields('sem dados', '2026-08-15')).toEqual({
      amountCents: 0,
      date: '2026-08-15',
      category: 'Outros',
    })
  })

  it('formata o tamanho do arquivo de forma legível', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(2048)).toBe('2 KB')
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2.0 MB')
  })

  it('detecta comprovantes vinculados e cobre saídas pelo mesmo valor e data', () => {
    expect(linkedReceiptForTransaction([receipt], expense)).toBe(receipt)
    expect(coversTransaction([receipt], expense)).toBe(true)
    expect(coversTransaction([], expense)).toBe(false)
    expect(pendingExpensesInMonth([expense], [], '2026-05')).toEqual([expense])
    expect(pendingExpensesInMonth([expense], [receipt], '2026-05')).toEqual([])
  })

  it('inclui ocorrências recorrentes no radar do mês', () => {
    const recurring: Transaction = {
      ...expense,
      recurrenceDay: 10,
      recurrenceEnd: '2026-07',
    }
    const pending = pendingExpensesInMonth([recurring], [], '2026-06')
    expect(pending).toHaveLength(1)
    expect(pending[0].id).toBe('luz:2026-06')
    expect(pending[0].date).toBe('2026-06-10')
  })

  it('pré-preenche um comprovante a partir do lançamento', () => {
    const built = buildReceiptForTransaction(prepared, expense, 'r2', '2026-05-11T12:00:00.000Z')
    expect(built).toMatchObject({
      id: 'r2',
      date: '2026-05-10',
      amountCents: 8_790,
      category: 'Telefone',
      note: 'Conta de luz',
      transactionId: 'luz',
    })
    expect(receiptCategoryFromTransaction('Internet')).toBe('Internet')
    expect(receiptCategoryFromTransaction('Moradia')).toBe('Outros')
    expect(isSupportedReceiptFile(new File(['pdf'], 'conta.pdf', { type: 'application/pdf' }))).toBe(true)
    expect(isSupportedReceiptFile(new File(['x'], 'conta.txt', { type: 'text/plain' }))).toBe(false)
  })
})
