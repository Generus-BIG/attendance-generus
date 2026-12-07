import { useEffect, useEffectEvent } from 'react'
import { useQueryClient, type QueryKey } from '@tanstack/react-query'
import { type RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

const changeDelay = 400
const pendingLeaves = new Map<string, Promise<unknown>>()

export function usePresentationUpdates(
  topic: string | undefined,
  queryKey: QueryKey,
  year?: number
) {
  const queryClient = useQueryClient()
  const refresh = useEffectEvent(() => {
    const filters = { queryKey, exact: true }
    if (queryClient.isFetching(filters)) return false
    void queryClient.invalidateQueries(filters)
    return true
  })
  const includesYear = useEffectEvent(
    (eventYear: unknown) =>
      year === undefined || eventYear == null || eventYear === year
  )

  useEffect(() => {
    if (!topic) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let channel: RealtimeChannel | undefined

    function scheduleRefresh() {
      if (stopped || timer !== undefined) return
      timer = setTimeout(() => {
        timer = undefined
        // A fetch already in progress may have started before this change.
        if (!refresh()) scheduleRefresh()
      }, changeDelay)
    }

    async function subscribe(channelTopic: string) {
      // Supabase reuses a channel by topic until its previous leave completes.
      await pendingLeaves.get(channelTopic)
      if (stopped) return
      channel = supabase
        .channel(channelTopic, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, ({ payload }) => {
          if (includesYear(payload?.year)) scheduleRefresh()
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') scheduleRefresh()
        })
    }

    void subscribe(topic)

    return () => {
      stopped = true
      clearTimeout(timer)
      if (channel) {
        const leaving = supabase.removeChannel(channel)
        pendingLeaves.set(topic, leaving)
        void leaving.finally(() => pendingLeaves.delete(topic))
      }
    }
  }, [topic])
}
