import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import App from '../App'
import { ONBOARDING_KEY } from '../lib/onboarding'

const TOUR_DIALOG = 'Tour de boas-vindas'

describe('Tour de boas-vindas', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('aparece apenas depois da splash e salva quando o usuário pula', () => {
    render(<App />)

    expect(screen.queryByRole('dialog', { name: TOUR_DIALOG })).not.toBeInTheDocument()

    act(() => vi.advanceTimersByTime(1200))

    const tour = screen.getByRole('dialog', { name: TOUR_DIALOG })
    expect(within(tour).getByText('1 de 7')).toBeInTheDocument()
    expect(within(tour).getByText('Fluxo diário')).toBeInTheDocument()
    expect(localStorage.getItem(ONBOARDING_KEY)).toBeNull()

    fireEvent.click(within(tour).getByRole('button', { name: 'Pular' }))

    expect(screen.queryByRole('dialog', { name: TOUR_DIALOG })).not.toBeInTheDocument()
    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('true')
  })

  it('não aparece para quem já concluiu o tour', () => {
    localStorage.setItem(ONBOARDING_KEY, 'true')

    render(<App />)
    act(() => vi.advanceTimersByTime(1200))

    expect(screen.queryByRole('dialog', { name: TOUR_DIALOG })).not.toBeInTheDocument()
  })

  it('percorre os sete passos, salva no fim e retorna o foco para o Fluxo', () => {
    render(<App />)
    act(() => vi.advanceTimersByTime(1200))

    let tour = screen.getByRole('dialog', { name: TOUR_DIALOG })
    expect(within(tour).getByRole('button', { name: 'Anterior' })).toBeDisabled()

    for (let step = 2; step <= 7; step += 1) {
      fireEvent.click(within(tour).getByRole('button', { name: 'Próximo' }))
      tour = screen.getByRole('dialog', { name: TOUR_DIALOG })
      expect(within(tour).getByText(`${step} de 7`)).toBeInTheDocument()
      if (step === 5) expect(within(tour).getByText('Comprovantes')).toBeInTheDocument()
    }

    expect(within(tour).getByText('7 de 7')).toBeInTheDocument()
    expect(within(tour).getByText('Seus Dados e Backup')).toBeInTheDocument()
    fireEvent.click(within(tour).getByRole('button', { name: 'Começar a usar' }))

    expect(screen.queryByRole('dialog', { name: TOUR_DIALOG })).not.toBeInTheDocument()
    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('true')
    expect(screen.getAllByRole('button', { name: 'Fluxo' }).every((button) => button.getAttribute('aria-current') === 'page')).toBe(true)
  })

  it('permite rever o tour na aba Dados sem apagar a conclusão', () => {
    localStorage.setItem(ONBOARDING_KEY, 'true')

    render(<App />)
    act(() => vi.advanceTimersByTime(1200))

    fireEvent.click(screen.getAllByRole('button', { name: 'Dados' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Rever tour de boas-vindas' }))

    const tour = screen.getByRole('dialog', { name: TOUR_DIALOG })
    expect(within(tour).getByText('1 de 7')).toBeInTheDocument()
    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('true')
  })
})
