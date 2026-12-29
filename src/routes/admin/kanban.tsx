import { createFileRoute } from '@tanstack/react-router'
import { KanbanPage } from '@/features/kanban/kanban-page'

export const Route = createFileRoute('/admin/kanban')({
  component: KanbanPage,
})
