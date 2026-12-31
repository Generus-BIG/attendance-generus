// The values are persisted Absensi codes. Their order is the Generus progression.
export const KATEGORI = ['Paud', 'ACR', 'APR', 'AR', 'A', 'B'] as const
export type GenerusCategory = (typeof KATEGORI)[number]

export function categoryLabel(value: string): string {
  switch (value) {
    case 'A':
    case 'GPN_A':
      return 'GPN A'
    case 'B':
    case 'GPN_B':
      return 'GPN B'
    case 'PAUD':
      return 'Paud'
    case 'Anak Remaja':
      return 'AR'
    default:
      return value
  }
}

export const kategoriOptions = KATEGORI.map((value) => ({
  value,
  label: categoryLabel(value),
}))
export const categoryLabels = KATEGORI.map(categoryLabel)

export function categoryRank(value: string) {
  const index = categoryLabels.indexOf(categoryLabel(value))
  return index < 0 ? categoryLabels.length : index
}

export function lupgCategoryCode(value: string) {
  const label = categoryLabel(value)
  return categoryLabels.includes(label)
    ? label.toUpperCase().replace(' ', '_')
    : value
}

export function allowedCategoryLabels(
  allowed: readonly string[] = ['A', 'B', 'AR'],
  excluded = false
) {
  return kategoriOptions
    .filter(({ value }) => allowed.includes(value) !== excluded)
    .map(({ label }) => label)
    .join(', ')
}
