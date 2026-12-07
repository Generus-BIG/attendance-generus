import { type Database } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'
import { type SensusRow, type SensusSnapshotRow } from '../types'

type BatchTable =
  | 'lupg_program_reports'
  | 'lupg_metric_reports'
  | 'lupg_sarpras_reports'
  | 'lupg_shodaqoh'

export async function fetchReportRows<T extends BatchTable>(
  table: T,
  reportIds: string[]
): Promise<Database['public']['Tables'][T]['Row'][]> {
  if (!reportIds.length) return []

  const { data, error } = await supabase
    .from(table)
    .select('*')
    .in('monthly_report_id', reportIds)
  if (error) throw error
  return (data ?? []) as Database['public']['Tables'][T]['Row'][]
}

export async function fetchKelompokList() {
  const { data, error } = await supabase
    .from('lookup_values')
    .select('id, value')
    .eq('type', 'GROUP')
    .order('value')
  if (error) throw error
  return (data ?? []) as { id: string; value: string }[]
}

export async function fetchPhotoReportIds(reportIds: string[]) {
  if (!reportIds.length) return []
  const { data, error } = await supabase
    .from('lupg_activity_photos')
    .select('report_id')
    .in('report_id', reportIds)
  if (error) throw error
  return (data ?? []) as { report_id: string }[]
}

export async function fetchSensusSnapshotsBatch(reportIds: string[]) {
  if (!reportIds.length) return []
  const { data, error } = await supabase
    .from('lupg_sensus_snapshots')
    .select('*')
    .in('monthly_report_id', reportIds)
  if (error) throw error
  return (data ?? []) as SensusSnapshotRow[]
}

export async function fetchSensusMasterBatch(groupIds: string[]) {
  if (!groupIds.length) return []
  const { data, error } = await supabase
    .from('lupg_sensus')
    .select('*')
    .in('kelompok_id', groupIds)
    .order('category_code')
    .order('gender')
  if (error) throw error
  return (data ?? []) as SensusRow[]
}
