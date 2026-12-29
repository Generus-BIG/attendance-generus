import type { Database, Json } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'
import { eventMessage } from './messages'
import type { Action, EventData, Screen, Summary, Row } from './model'

type Rpc = Database['public']['Functions']
async function rpc<T>(name: string, args: object) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(eventMessage(error.message))
  return data as T
}
export const listEvents = () => rpc<Summary[]>('events_read', {})
export function copyEvent(
  source: string,
  config: object,
  request: string,
  prizes: boolean,
  staff: boolean
) {
  return rpc<string>('events_duplicate', {
    p_source: source,
    p_config: config as Json,
    p_request: request,
    p_prizes: prizes,
    p_staff: staff,
  } satisfies Rpc['events_duplicate']['Args'])
}
export const readEvent = (id: string) =>
  rpc<EventData>('events_read', {
    p_event: id,
  } satisfies Rpc['events_read']['Args'])
export const showScreen = (token: string, pin: string) =>
  rpc<Screen | null>('events_screen', {
    p_token: token,
    p_pin: pin,
  } satisfies Rpc['events_screen']['Args'])
export function apply(
  event: Summary | undefined,
  action: Action,
  data: object,
  request: string
) {
  const params: Omit<Rpc['events_apply']['Args'], 'p_event'> & {
    p_event: string | null
  } = {
    p_event: event?.id ?? null,
    p_revision: event?.revision ?? 0,
    p_action: action,
    p_request: request,
    p_data: data as Json,
  }
  return rpc<string>('events_apply', params)
}
export async function directory(search: string) {
  const { data, error } = await supabase
    .from('participants')
    .select('id,name,origin:group_id(value),category:category_id(value)')
    .eq('status_active', true)
    .is('sensus_sync_reverted_at', null)
    .ilike('name', '%' + search + '%')
    .order('name')
    .limit(50)
  if (error) throw error
  return data as unknown as {
    id: string
    name: string
    origin: { value: string } | null
    category: { value: string } | null
  }[]
}
export async function sources() {
  const [forms, calendar] = await Promise.all([
    supabase
      .from('attendance_forms')
      .select('id,title,date,allowed_categories')
      .order('date', { ascending: false }),
    supabase.rpc('events_calendar'),
  ])
  if (forms.error) throw forms.error
  if (calendar.error) throw calendar.error
  return {
    forms: forms.data as Pick<
      Database['public']['Tables']['attendance_forms']['Row'],
      'id' | 'title' | 'date' | 'allowed_categories'
    >[],
    calendar: (calendar.data ?? []) as Rpc['events_calendar']['Returns'],
  }
}

export const saveMaterial = (params: Rpc['events_save_material']['Args']) =>
  rpc<void>('events_save_material', params)

export const lookup = (token: string, name: string) =>
  rpc<Pick<Row, 'fgd' | 'games' | 'fgdPic' | 'gamesPic'>[] | null>(
    'events_lookup',
    { p_token: token, p_name: name } satisfies Rpc['events_lookup']['Args']
  )
