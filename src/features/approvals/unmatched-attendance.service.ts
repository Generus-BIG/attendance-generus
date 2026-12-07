import { type Database } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

type QueueRow = Database['public']['Views']['unmatched_attendance']['Row']

export type UnmatchedAttendance = QueueRow & { id: string; status: string }

export type AttendanceLinkCandidate = {
  id: string
  name: string
  group: { value: string } | null
  category: { value: string } | null
}

const PAGE_SIZE = 25

export async function listUnmatchedAttendance(
  page: number,
  signal: AbortSignal
) {
  const from = page * PAGE_SIZE
  const { data, error } = await supabase
    .from('unmatched_attendance')
    .select(
      'id,timestamp,temp_name,temp_group,status,form_title,form_kelompok_id'
    )
    .order('timestamp', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false })
    .range(from, from + PAGE_SIZE)
    .abortSignal(signal)

  if (error) throw error

  const rows = data as UnmatchedAttendance[]
  return { rows: rows.slice(0, PAGE_SIZE), hasNext: rows.length > PAGE_SIZE }
}

export async function searchAttendanceLinkCandidates(
  formKelompokId: string | null,
  name: string,
  signal: AbortSignal
) {
  let query = supabase
    .from('participants')
    .select(
      'id,name,group:lookup_values!participants_group_id_fkey(value),category:lookup_values!participants_category_id_fkey(value)'
    )
    .eq('status_active', true)
    .order('name')
    .order('id')
    .limit(25)
    .abortSignal(signal)

  if (formKelompokId) query = query.eq('group_id', formKelompokId)
  if (name) query = query.ilike('name', `%${name.replace(/[\\%_]/g, '\\$&')}%`)

  const { data, error } = await query
  if (error) throw error
  return data as unknown as AttendanceLinkCandidate[]
}

export async function linkUnmatchedAttendance(
  attendanceId: string,
  participantId: string
) {
  const { data, error } = await supabase.rpc('link_unmatched_attendance', {
    p_attendance_id: attendanceId,
    p_participant_id: participantId,
  })
  if (error) throw error
  return data === true
}

export async function deleteUnmatchedAttendance(attendanceId: string) {
  const { data, error } = await supabase.rpc('delete_unmatched_attendance', {
    p_attendance_id: attendanceId,
  })
  if (error) throw error
  return data === true
}
