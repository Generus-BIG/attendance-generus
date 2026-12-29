import { z } from 'zod'
import { type Tables } from '@/lib/database.types'

export const kanbanStatus = z.enum(['inbox', 'todo', 'in_progress', 'done'])
export type KanbanStatus = z.infer<typeof kanbanStatus>

export const kanbanColumns = [
  { id: 'inbox', title: 'Inbox' },
  { id: 'todo', title: 'To Do' },
  { id: 'in_progress', title: 'In Progress' },
  { id: 'done', title: 'Done' },
] as const satisfies { id: KanbanStatus; title: string }[]

const labelSchema = z.enum(['idea', 'development', 'bug', 'internal_note'])
export type KanbanLabelKey = z.infer<typeof labelSchema>
export const kanbanLabels: Record<KanbanLabelKey, string> = {
  idea: 'Idea',
  development: 'Development',
  bug: 'Bug',
  internal_note: 'Internal Note',
}

const prioritySchema = z.enum(['low', 'medium', 'high', 'urgent'])
type CardPriority = z.infer<typeof prioritySchema>
export const kanbanPriorities: Record<CardPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}

export type KanbanCard = Omit<
  Tables<'absensi_kanban_cards'>,
  'status' | 'labels' | 'priority'
> & {
  status: KanbanStatus
  labels: KanbanLabelKey[]
  priority: CardPriority | null
}

export const kanbanCardForm = z.object({
  title: z.string().trim().min(1, 'Enter a title.'),
  notes: z.string().trim(),
  labels: z.array(labelSchema),
  priority: prioritySchema.or(z.literal('none')),
  due_on: z.iso.date('Enter a valid due date.').or(z.literal('')),
  reference_url: z
    .string()
    .trim()
    .refine((value) => {
      if (value === '') return true
      const url = URL.parse(value)
      return url?.protocol === 'https:' || url?.protocol === 'http:'
    }, 'Enter a web address that starts with https:// or http://.'),
})

export type KanbanCardForm = z.infer<typeof kanbanCardForm>

export type CardMove = {
  id: string
  revision: number
  status: KanbanStatus
  beforeId?: string
}

export function placeKanbanCard(
  cards: readonly KanbanCard[],
  { id, status, beforeId }: CardMove
): readonly KanbanCard[] {
  const card = cards.find((item) => item.id === id)
  if (!card) return cards

  const remaining = cards.filter((item) => item.id !== id)
  const beforeIndex = beforeId
    ? remaining.findIndex(
        (item) => item.id === beforeId && item.status === status
      )
    : remaining.length
  if (beforeIndex < 0) return cards

  remaining.splice(beforeIndex, 0, { ...card, status })
  return remaining
}
