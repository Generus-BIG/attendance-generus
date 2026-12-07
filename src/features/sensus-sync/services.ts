import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

export interface SensusSyncRun {
  id: string
  mode: 'manual' | 'cron'
  row_count: number
  duplicate_count: number
  conflict_count: number
  status: 'staged' | 'failed'
  error: string | null
  created_at: string
}

export interface SensusSyncCandidate {
  id: string
  name: string
  kelompok: string
  gender: string
  birth_date: string | null
  category: string | null
  is_khusus: boolean
}

export interface SensusSyncItem {
  id: string
  run_id: string
  source_name: string
  source_kelompok: string
  source_gender: 'L' | 'P'
  source_birth_date: string | null
  source_kategori: string
  source_khusus: boolean
  matched_participant_id: string | null
  confidence: 'exact' | 'similar' | 'none'
  patch: {
    birth_date: string | null
    kategori: string
    khusus: boolean
    current?: {
      id: string
      name: string
      birth_date: string | null
      kategori: string | null
      khusus: boolean
    } | null
    candidates?: SensusSyncCandidate[]
  }
  status: 'pending' | 'applied' | 'rejected'
  error: string | null
}

export async function stageSensusSync(): Promise<{
  run_id: string
  staged: number
  auto_applied?: number
}> {
  const { data, error } = await supabase.functions.invoke('sensus-sync', {
    body: { action: 'stage' },
  })
  if (error instanceof FunctionsHttpError) {
    const body = (await error.context.json().catch(() => null)) as {
      error?: string
    } | null
    if (typeof body?.error === 'string') throw new Error(body.error)
  }
  if (error) throw error
  return data as { run_id: string; staged: number; auto_applied?: number }
}

export async function applySensusSyncItems(
  itemIds: string[]
): Promise<{ applied: number; failed: number }> {
  const { data, error } = await supabase.functions.invoke('sensus-sync', {
    body: { action: 'apply', item_ids: itemIds },
  })
  if (error) throw error
  return (data as { result: { applied: number; failed: number } }).result
}

export async function listSensusRuns(): Promise<SensusSyncRun[]> {
  const { data, error } = await supabase
    .from('sensus_sync_runs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return data as unknown as SensusSyncRun[]
}

export async function listCronSensusRuns(): Promise<SensusSyncRun[]> {
  const { data, error } = await supabase
    .from('sensus_sync_runs')
    .select('*')
    .eq('mode', 'cron')
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return data as unknown as SensusSyncRun[]
}

export async function deleteSensusRun(runId: string): Promise<void> {
  const { error } = await supabase
    .from('sensus_sync_runs')
    .delete()
    .eq('id', runId)
  if (error) throw error
}

export async function listSensusItems(
  runId: string
): Promise<SensusSyncItem[]> {
  const rows: SensusSyncItem[] = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('sensus_sync_items')
      .select('*')
      .eq('run_id', runId)
      .order('source_name')
      .order('id')
      .range(offset, offset + pageSize - 1)
    if (error) throw error
    const page = (data ?? []) as unknown as SensusSyncItem[]
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}

export interface SensusSyncRevert {
  archived: number
  restored: number
  reverted_at: string | null
}

export async function previewSensusSyncRevert(
  runId: string
): Promise<SensusSyncRevert> {
  const { data, error } = await supabase.rpc('preview_sensus_sync_revert', {
    p_run_id: runId,
  })
  if (error) throw new Error(error.message)
  return data as SensusSyncRevert
}

export async function revertSensusSyncRun(
  runId: string
): Promise<SensusSyncRevert> {
  const { data, error } = await supabase.rpc('revert_sensus_sync_run', {
    p_run_id: runId,
  })
  if (error) throw new Error(error.message)
  return data as SensusSyncRevert
}

export interface SensusSyncSettings {
  auto_apply_new: boolean
  cron_mode: SensusSyncCronMode
  cron_daily_time: string | null
  cron_expression: string | null
  updated_at: string
}

export type SensusSyncCronMode =
  | 'off'
  | 'daily'
  | 'every_3_days'
  | 'weekly'
  | 'every_2_weeks'
  | 'custom'

export async function getSensusSyncSettings(): Promise<SensusSyncSettings | null> {
  const { data, error } = await supabase
    .from('sensus_sync_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle()
  if (error) throw error
  return data as unknown as SensusSyncSettings | null
}

export async function setSensusSyncAutoApplyNew(
  enabled: boolean
): Promise<void> {
  const { error } = await supabase
    .from('sensus_sync_settings')
    .update({ auto_apply_new: enabled, updated_at: new Date().toISOString() })
    .eq('id', 1)
  if (error) throw error
}

export async function configureSensusSyncCron(
  mode: SensusSyncCronMode,
  time: string | null,
  expression: string | null
): Promise<{ cron_enabled: boolean; schedule?: string }> {
  const { data, error } = await supabase.rpc('sensus_sync_cron_configure', {
    p_mode: mode,
    p_time: time,
    p_expression: expression,
  })
  if (error) throw error
  return data as { cron_enabled: boolean; schedule?: string }
}
