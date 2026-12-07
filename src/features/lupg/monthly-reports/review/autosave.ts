type Write = (changed: readonly number[]) => Promise<void>

export type AutosaveEntry = {
  values: string[]
  changed?: number[]
  status: 'waiting' | 'saving' | 'saved' | 'error' | 'invalid'
  message?: string
  write?: Write
}

export function createReviewAutosave() {
  let snapshot = new Map<string, AutosaveEntry>()
  const listeners = new Set<() => void>()
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  const writing = new Set<string>()

  function publish(key: string, entry?: AutosaveEntry) {
    snapshot = new Map(snapshot)
    if (entry) snapshot.set(key, entry)
    else snapshot.delete(key)
    for (const listener of listeners) listener()
  }

  function cancelTimer(key: string) {
    clearTimeout(timers.get(key))
    timers.delete(key)
  }

  async function flush(key: string) {
    cancelTimer(key)
    const entry = snapshot.get(key)
    if (entry?.status !== 'waiting' || !entry.write || writing.has(key)) return

    const saving: AutosaveEntry = { ...entry, status: 'saving' }
    writing.add(key)
    publish(key, saving)
    try {
      await entry.write(entry.changed ?? [])
      const latest = snapshot.get(key)
      if (latest === saving) {
        publish(key, { values: entry.values, status: 'saved' })
      } else if (latest?.changed && entry.changed) {
        const changed = latest.changed.filter(
          (field) =>
            !entry.changed?.includes(field) ||
            latest.values[field] !== entry.values[field]
        )
        if (changed.length) {
          publish(key, { ...latest, changed })
        } else {
          cancelTimer(key)
          publish(key, { values: latest.values, status: 'saved' })
        }
      }
    } catch (error) {
      if (snapshot.get(key) === saving) {
        publish(key, {
          ...entry,
          status: 'error',
          message:
            error instanceof Error ? error.message : 'Gagal menyimpan isian.',
        })
      }
    } finally {
      writing.delete(key)
      if (!timers.has(key) && snapshot.get(key)?.status === 'waiting') {
        await flush(key)
      }
    }
  }

  return {
    getSnapshot: (): ReadonlyMap<string, AutosaveEntry> => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    edit(
      key: string,
      values: string[],
      write: Write,
      options: {
        validation?: string
        matchesSaved?: boolean
        changed?: number[]
      } = {}
    ) {
      cancelTimer(key)
      if (options.matchesSaved && !writing.has(key)) {
        publish(key)
        return
      }
      if (options.validation) {
        publish(key, {
          values,
          changed: options.changed,
          status: 'invalid',
          message: options.validation,
        })
        return
      }
      publish(key, {
        values,
        changed: options.changed,
        status: 'waiting',
        write,
      })
      timers.set(
        key,
        setTimeout(() => void flush(key), 400)
      )
    },
    flush,
    async retry(key: string) {
      const entry = snapshot.get(key)
      if (entry?.status !== 'error') return
      publish(key, { ...entry, status: 'waiting', message: undefined })
      await flush(key)
    },
  }
}

export type ReviewAutosave = ReturnType<typeof createReviewAutosave>
