import { type Database } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'
import {
  type CardMove,
  type KanbanCard,
  type KanbanCardForm,
  type KanbanStatus,
} from './kanban-model'

const pageSize = 500

export async function listKanbanCards(signal: AbortSignal) {
  const cards: KanbanCard[] = []
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('absensi_kanban_cards')
      .select('*')
      .order('status')
      .order('position')
      .range(offset, offset + pageSize - 1)
      .abortSignal(signal)

    if (error) throw error
    cards.push(...(data as KanbanCard[]))
    if (data.length < pageSize) return cards
  }
}

type PlanningRpcArgs<Name extends keyof Database['public']['Functions']> =
  Database['public']['Functions'][Name]['Args']

type CardSave = {
  id: string
  status: KanbanStatus
  revision?: number
  values: KanbanCardForm
}

export async function saveKanbanCard({
  id,
  status,
  revision,
  values,
}: CardSave) {
  const { error } = await supabase.rpc('save_absensi_kanban_card', {
    p_id: id,
    p_status: status,
    p_expected_revision: revision,
    p_card: {
      ...values,
      notes: values.notes || null,
      priority: values.priority === 'none' ? null : values.priority,
      due_on: values.due_on || null,
      reference_url: values.reference_url
        ? new URL(values.reference_url).href
        : null,
    },
  } satisfies PlanningRpcArgs<'save_absensi_kanban_card'>)
  if (error) throw error
}

export async function moveKanbanCard({
  id,
  status,
  beforeId,
  revision,
}: CardMove) {
  const { error } = await supabase.rpc('move_absensi_kanban_card', {
    p_id: id,
    p_status: status,
    p_before_id: beforeId,
    p_expected_revision: revision,
  } satisfies PlanningRpcArgs<'move_absensi_kanban_card'>)
  if (error) throw error
}

export async function deleteKanbanCard({
  id,
  revision,
}: Pick<KanbanCard, 'id' | 'revision'>) {
  const { error } = await supabase.rpc('delete_absensi_kanban_card', {
    p_id: id,
    p_expected_revision: revision,
  } satisfies PlanningRpcArgs<'delete_absensi_kanban_card'>)
  if (error) throw error
}
