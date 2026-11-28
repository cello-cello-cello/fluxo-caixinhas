import type { TransactionType, VaultCategory } from '../types'

export const CHART_COLORS = {
  navy: '#153F78',
  navyDark: '#0B2447',
  navyMuted: '#5C8FC2',
  moss: '#3E8A5C',
  mossDark: '#2F6B47',
  mossMuted: '#78B98A',
  coral: '#CE5A42',
  coralMuted: '#E48A6E',
  terracotta: '#B34A45',
  amber: '#C98720',
  petrol: '#238397',
  plum: '#8F5290',
  olive: '#7E9435',
  brown: '#99704A',
  violet: '#6C63C4',
  cyan: '#2BA8BE',
  rose: '#C35F79',
  steel: '#54768D',
  slate: '#7D98B8',
  track: '#E9F1F8',
} as const

export const CATEGORIES = [
  { name: 'Salário', color: CHART_COLORS.moss },
  { name: 'Dívida', color: CHART_COLORS.terracotta },
  { name: 'Rotativo', color: CHART_COLORS.plum },
  { name: 'Cartão', color: CHART_COLORS.olive },
  { name: 'Telefone', color: CHART_COLORS.navyMuted },
  { name: 'Moradia', color: CHART_COLORS.navy },
  { name: 'Alimentação', color: CHART_COLORS.coralMuted },
  { name: 'Transporte', color: CHART_COLORS.petrol },
  { name: 'Saúde', color: CHART_COLORS.mossDark },
  { name: 'Lazer', color: CHART_COLORS.amber },
  { name: 'Educação', color: CHART_COLORS.navyDark },
  { name: 'Assinaturas', color: CHART_COLORS.mossMuted },
  { name: 'Outros', color: CHART_COLORS.slate },
]

const FALLBACK_CATEGORY_COLORS = [
  CHART_COLORS.coral,
  CHART_COLORS.brown,
  CHART_COLORS.violet,
  CHART_COLORS.cyan,
  CHART_COLORS.rose,
  CHART_COLORS.steel,
] as const

export const TRANSACTION_TYPES: { value: TransactionType; label: string }[] = [
  { value: 'entrada', label: 'Entrada' },
  { value: 'saida', label: 'Saída' },
  { value: 'guardar', label: 'Guardar na caixinha' },
  { value: 'resgatar', label: 'Resgatar da caixinha' },
]

export const VAULT_CATEGORIES: VaultCategory[] = [
  'Documento',
  'Chave Pix',
  'Dados Bancários',
  'CPF/CNPJ',
  'Instalação',
  'Outros',
]

export const BOX_COLORS = [
  CHART_COLORS.moss,
  CHART_COLORS.navy,
  CHART_COLORS.mossDark,
  CHART_COLORS.navyDark,
  CHART_COLORS.navyMuted,
  CHART_COLORS.mossMuted,
  CHART_COLORS.coralMuted,
  CHART_COLORS.slate,
]

function colorHash(name: string): number {
  let hash = 0
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0
  }
  return hash
}

export function categoryColor(name: string): string {
  const exact = CATEGORIES.find((category) => category.name === name)
  if (exact) return exact.color
  return FALLBACK_CATEGORY_COLORS[colorHash(name) % FALLBACK_CATEGORY_COLORS.length] ?? CHART_COLORS.slate
}
