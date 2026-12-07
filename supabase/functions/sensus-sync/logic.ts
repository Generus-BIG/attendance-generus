export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}

function nameWords(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2)
}

const KELOMPOK_MAP: Record<string, string> = {
  big1: 'BIG 1',
  big2: 'BIG 2',
  cakra: 'Cakra',
  limo: 'Limo',
  meruyung: 'Meruyung',
}

export function normalizeKelompok(raw: string): string | null {
  return KELOMPOK_MAP[raw.trim().toLowerCase().replace(/\s+/g, '')] ?? null
}

export function parseTanggalLahir(raw: string): string | null {
  const match = raw.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (!match) return null

  const [, day, month, year] = match
  const dayNumber = Number(day)
  const monthNumber = Number(month)
  const yearNumber = Number(year)
  const leapYear = yearNumber % 4 === 0 && (yearNumber % 100 !== 0 || yearNumber % 400 === 0)
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][monthNumber - 1]
  if (monthNumber < 1 || monthNumber > 12 || dayNumber < 1 || dayNumber > daysInMonth) return null

  return `${year}-${month}-${day}`
}

const KATEGORI_ALLOW = new Set(['GPN A', 'GPN B', 'AR', 'APR', 'Paud', 'ACR'])

export function mapKategori(raw: string): string | null {
  const value = raw.trim()
  if (value.toLowerCase() === 'balita') return null
  return KATEGORI_ALLOW.has(value) ? value : null
}

export function keepRow(keterangan: string): 'active' | 'khusus' | null {
  const value = keterangan.trim().toLowerCase()
  if (value === 'aktif') return 'active'
  if (value === 'khusus') return 'khusus'
  return null
}

export interface ExistingRow {
  id: string
  name: string
  kelompok: string
  gender: string
  birth_date?: string | null
  category?: string | null
  is_khusus?: boolean
}

export interface SourceRow {
  name: string
  kelompok: string
  gender: string
}

interface CensusSourceRow extends SourceRow {
  gender: 'L' | 'P'
  birth: string | null
  kategori: string
  keep: 'active' | 'khusus'
}

export function prepareSourceRows(table: string[][]) {
  const identities = new Map<string, Map<string, CensusSourceRow>>()
  let duplicateCount = 0

  for (const columns of table) {
    const kelompok = normalizeKelompok(columns[1])
    const name = columns[3].trim()
    const nameKey = normalizeName(name)
    const gender = columns[4].trim().toUpperCase()
    const birth = parseTanggalLahir(columns[5])
    const kategori = mapKategori(columns[7])
    const keep = keepRow(columns[9])
    if (!kelompok || !nameKey || !kategori || !keep || (gender !== 'L' && gender !== 'P')) continue

    const identity = JSON.stringify([nameKey, gender, birth])
    const payload = JSON.stringify([kelompok, kategori, keep])
    const copies = identities.get(identity) ?? new Map<string, CensusSourceRow>()
    if (copies.has(payload)) {
      duplicateCount++
      continue
    }
    copies.set(payload, { name, kelompok, gender, birth, kategori, keep })
    identities.set(identity, copies)
  }

  const rows: CensusSourceRow[] = []
  let conflictingIdentities = 0
  let conflictCount = 0
  for (const copies of identities.values()) {
    if (copies.size > 1) {
      conflictingIdentities++
      conflictCount += copies.size
    } else {
      rows.push(...copies.values())
    }
  }
  // A group-by-group copy can also contain a few unique rows. A snapshot
  // dominated by conflicting identities is unsafe as a whole.
  const error = identities.size === 0
    ? 'No eligible census rows found at the source.'
    : conflictingIdentities * 2 >= identities.size
      ? `Source census is inconsistent. ${conflictingIdentities} of ${identities.size} identities have conflicting groups or details. No changes were applied.`
      : null
  return { rows, duplicateCount, conflictCount, error }
}

export interface MatchRowResult {
  confidence: 'exact' | 'similar' | 'none'
  participantId: string | null
  candidates?: ExistingRow[]
}

export function matchRow(
  src: SourceRow,
  existing: ExistingRow[],
  sourceRows?: SourceRow[],
): MatchRowResult {
  const name = normalizeName(src.name)
  const gender = src.gender.trim().toUpperCase()
  const exact = existing.filter(
    (row) =>
      normalizeName(row.name) === name &&
      row.kelompok === src.kelompok &&
      row.gender.trim().toUpperCase() === gender,
  )
  const result =
    exact.length === 1
      ? { confidence: 'exact' as const, participantId: exact[0].id }
      : exact.length > 1
        ? { confidence: 'none' as const, participantId: null, candidates: exact }
        : (() => {
            const sourceWords = nameWords(src.name)
            const similar = existing.filter((row) => {
              if (row.kelompok !== src.kelompok || row.gender.trim().toUpperCase() !== gender) return false
              const existingName = normalizeName(row.name)
              const existingWords = new Set(nameWords(row.name))
              const sharedWords = sourceWords.filter((word) => existingWords.has(word)).length
              return (
                name.length > 0 &&
                (existingName.includes(name) || name.includes(existingName) || sharedWords >= 2)
              )
            })
            return similar.length > 0
              ? { confidence: 'similar' as const, participantId: null, candidates: similar }
              : { confidence: 'none' as const, participantId: null }
          })()

  // Same normalized name twice in one fetch: only demote when there are
  // candidates to disambiguate — same-name people in different kelompok are
  // just different people.
  if (
    sourceRows &&
    name &&
    sourceRows.filter((row) => normalizeName(row.name) === name).length > 1 &&
    (result.confidence === 'exact' || (result.candidates?.length ?? 0) > 0)
  ) {
    return { confidence: 'similar', participantId: null, candidates: result.candidates ?? exact }
  }
  return result
}
