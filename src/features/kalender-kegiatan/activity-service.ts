import { type Database, type Tables } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'
import type {
  activityFields,
  ActivityScope,
  GenerusActivity,
  RepeatFrequency,
} from './activity-model'

type PlanningRpcArgs<Name extends keyof Database['public']['Functions']> =
  Database['public']['Functions'][Name]['Args']

type ActivityFields = ReturnType<typeof activityFields>
type AudienceChoice = Pick<Tables<'lookup_values'>, 'id' | 'type' | 'value'>

const pageSize = 500

export async function listGenerusActivities(
  from: string,
  through: string,
  signal: AbortSignal
) {
  const activities: GenerusActivity[] = []
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('generus_activities')
      .select('*')
      .overlaps('active_days', `[${from},${through})`)
      .order('starts_on')
      .order('start_time', { nullsFirst: true })
      .order('id')
      .range(offset, offset + pageSize - 1)
      .abortSignal(signal)

    if (error) throw error
    activities.push(...(data as GenerusActivity[]))
    if (data.length < pageSize) return activities
  }
}

export async function listActivityAudience(signal: AbortSignal) {
  const { data, error } = await supabase
    .from('lookup_values')
    .select('id, type, value')
    .in('type', ['GROUP', 'CATEGORY'])
    .order('value')
    .abortSignal(signal)
  if (error) throw error

  const choices = data as AudienceChoice[]
  return {
    kelompok: choices.filter((choice) => choice.type === 'GROUP'),
    categories: choices.filter((choice) => choice.type === 'CATEGORY'),
  }
}

type CreateActivity = {
  id: string
  fields: ActivityFields
  repeat: RepeatFrequency
  repeatUntil?: string
}

export async function createGenerusActivities({
  id,
  fields,
  repeat,
  repeatUntil,
}: CreateActivity) {
  const { error } = await supabase.rpc('create_generus_activities', {
    p_id: id,
    p_activity: fields,
    p_repeat: repeat,
    p_repeat_until: repeatUntil,
  } satisfies PlanningRpcArgs<'create_generus_activities'>)
  if (error) throw error
}

type ChangeActivity = {
  id: string
  revision: number
  scope: ActivityScope
}

export async function updateGenerusActivities({
  id,
  revision,
  scope,
  changes,
}: ChangeActivity & { changes: Partial<ActivityFields> }) {
  const { error } = await supabase.rpc('change_generus_activities', {
    p_id: id,
    p_expected_revision: revision,
    p_scope: scope,
    p_changes: changes,
  } satisfies PlanningRpcArgs<'change_generus_activities'>)
  if (error) throw error
}

export async function deleteGenerusActivities({
  id,
  revision,
  scope,
}: ChangeActivity) {
  const { error } = await supabase.rpc('change_generus_activities', {
    p_id: id,
    p_expected_revision: revision,
    p_scope: scope,
  } satisfies PlanningRpcArgs<'change_generus_activities'>)
  if (error) throw error
}
