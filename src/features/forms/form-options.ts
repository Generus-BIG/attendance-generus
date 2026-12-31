import { allowedCategoryLabels as formCategoryLabels } from '@/lib/generus-categories'
import { KELOMPOK } from '@/lib/schema'

export function getConfiguredKelompok(
  formType: string | null | undefined,
  kelompokName: string | null | undefined
): (typeof KELOMPOK)[number] | null {
  if (formType !== 'kelompok') return null
  const match = KELOMPOK.find((kelompok) => kelompok === kelompokName)
  return match ?? null
}

export function getFormKelompokOptions(
  formType: string | null | undefined,
  kelompokName: string | null | undefined
): readonly (typeof KELOMPOK)[number][] {
  const configuredKelompok = getConfiguredKelompok(formType, kelompokName)
  if (formType === 'kelompok')
    return configuredKelompok ? [configuredKelompok] : []
  return KELOMPOK
}

export function getFormConfiguredKelompok(formConfig: {
  formType?: string | null
  kelompokName?: string | null
}) {
  return getConfiguredKelompok(formConfig.formType, formConfig.kelompokName)
}

export { formCategoryLabels }

export function formSearchScope(config: {
  allowedCategories?: string[]
  formType?: string | null
  kelompokName?: string | null
}) {
  const group = config.formType === 'kelompok' && config.kelompokName
  const categories = formCategoryLabels(config.allowedCategories)
  if (!categories) return 'Belum ada kategori yang dibuka.'
  return (
    'Khusus peserta aktif ' +
    (group ? 'kelompok ' + group + ' ' : '') +
    'dengan kategori ' +
    categories +
    '.'
  )
}

export function normalizeSearchText(text: string) {
  return text.trim().replace(/\s+/g, ' ')
}
