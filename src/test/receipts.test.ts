import { describe, expect, it } from 'vitest'
import { extractReceiptFields, formatFileSize } from '../lib/receipts'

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
})
