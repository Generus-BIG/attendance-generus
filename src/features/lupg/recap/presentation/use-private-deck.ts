import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/auth-store'
import { loadPrivatePresentationData } from './private-presentation-data'
import { buildPrivateDeck, slideKeys } from './selection'
import { type Slide } from './slides'
import { usePresentationUpdates } from './use-presentation-updates'

const sessionChoices = new Map<string, string>()
const changeEvent = 'lupg:slide-selection'

function subscribe(listener: () => void) {
  window.addEventListener(changeEvent, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(changeEvent, listener)
    window.removeEventListener('storage', listener)
  }
}

function readChoices(key: string) {
  const pending = sessionChoices.get(key)
  if (pending !== undefined) return pending
  try {
    return localStorage.getItem(key) ?? '[]'
  } catch {
    return '[]'
  }
}

function decodeChoices(raw: string): Set<string> {
  try {
    const value: unknown = JSON.parse(raw)
    if (Array.isArray(value))
      return new Set(
        value.filter((entry): entry is string => typeof entry === 'string')
      )
  } catch {
    /* A stale browser preference can be replaced on the next edit. */
  }
  return new Set()
}

export function usePrivateDeck(
  monthKey: string,
  kelompokId?: string,
  { enabled = true, live = false }: { enabled?: boolean; live?: boolean } = {}
) {
  const userId = useAuthStore((state) => state.auth.user?.id)
  const storageKey = JSON.stringify([
    'lupg:slides:v1',
    userId,
    monthKey,
    kelompokId ?? 'desa',
  ])
  const raw = useSyncExternalStore(
    subscribe,
    () => readChoices(storageKey),
    () => '[]'
  )
  const queryKey = [
    'lupg',
    'private-presentation',
    userId,
    monthKey,
    kelompokId,
  ]
  const query = useQuery({
    queryKey,
    queryFn: () => loadPrivatePresentationData({ monthKey, kelompokId }),
    enabled: enabled && Boolean(userId),
    refetchInterval: live ? 60_000 : false,
    ...(live && { refetchOnWindowFocus: true }),
  })
  usePresentationUpdates(
    enabled && live && userId
      ? `lupg-presentation:internal:${kelompokId ?? 'desa'}`
      : undefined,
    queryKey,
    Number(monthKey.slice(0, 4))
  )
  const data = query.data
  const deck = useMemo(
    () => buildPrivateDeck(data, decodeChoices(raw)),
    [data, raw]
  )
  const setVisible = useCallback(
    (slide: Slide, visible: boolean) => {
      if (!userId) return
      const excluded = decodeChoices(readChoices(storageKey))
      // Persist the fallback selection before making any further edits.
      if (!deck.allKeys.some((key) => !excluded.has(key))) {
        for (const key of deck.selected) excluded.delete(key)
      }
      for (const key of slideKeys(slide)) {
        if (visible) excluded.delete(key)
        else excluded.add(key)
      }
      if (!deck.allKeys.some((key) => !excluded.has(key))) return
      const serialized = JSON.stringify([...excluded])
      try {
        localStorage.setItem(storageKey, serialized)
        sessionChoices.delete(storageKey)
      } catch {
        sessionChoices.set(storageKey, serialized)
      }
      window.dispatchEvent(new Event(changeEvent))
    },
    [storageKey, userId, deck]
  )
  return { ...deck, query, setVisible, userId }
}

export type PrivateDeck = ReturnType<typeof usePrivateDeck>
