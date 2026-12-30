import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { type Venue, venueSchema } from '@/lib/schema'
import { supabase } from '@/lib/supabase'

export function useVenue(initial?: Venue | null) {
  const [draft, set] = useState<Partial<Venue> | null>(initial ?? null)
  // Probe the API schema without reading any form rows. Never silently
  // discard a radius when the connected database predates the migration.
  const schema = useQuery({
    queryKey: ['attendance_forms', 'venue-support'],
    enabled: !!draft,
    retry: false,
    staleTime: 0,
    queryFn: async () => {
      const { error } = await supabase
        .from('attendance_forms')
        .select('venue')
        .limit(0)
      if (error) throw error
      return true
    },
  })
  const result = venueSchema.nullable().safeParse(draft)
  return {
    draft,
    set,
    schema,
    valid: result.success && (!draft || schema.isSuccess),
    value: result.data,
    changed: draft !== (initial ?? null),
  }
}
