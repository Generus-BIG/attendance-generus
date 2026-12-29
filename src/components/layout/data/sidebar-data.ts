import { type LinkProps } from '@tanstack/react-router'
import {
  CalendarDays,
  Command,
  GalleryVerticalEnd,
  Tickets,
} from 'lucide-react'
import { type Workspace } from '@/stores/workspace-store'
import { EVENTS_ROLES, type Role } from '@/lib/rbac'
import { type SidebarData, type WorkspaceTeam } from '../types'
import { getAbsensiNavGroups } from './sidebar-data-absensi'
import { getLupgNavGroups } from './sidebar-data-lupg'

interface SidebarUserInfo {
  name: string
  email: string
  avatar: string
  role: string
}

export const WORKSPACE_TEAMS: WorkspaceTeam[] = [
  {
    key: 'absensi',
    name: 'Absensi Generus',
    logo: Command,
    plan: 'Dashboard Absensi',
  },
  {
    key: 'lupg',
    name: 'LUPG',
    logo: GalleryVerticalEnd,
    plan: 'Laporan Bulanan',
  },
  { key: 'events', name: 'Events', logo: Tickets, plan: 'Event management' },
]

export const WORKSPACE_DEFAULT_PATH: Record<Workspace, LinkProps['to']> = {
  absensi: '/admin/dashboard',
  lupg: '/admin/lupg/reports',
  events: '/admin/events',
}

export function getWorkspaceDefaultPath(
  workspace: Workspace,
  role: Role
): LinkProps['to'] | (string & {}) {
  if (role === 'mt') return '/admin/lupg/phq/summary'
  if (workspace === 'events' && !EVENTS_ROLES.includes(role))
    return WORKSPACE_DEFAULT_PATH.absensi
  return WORKSPACE_DEFAULT_PATH[workspace]
}

export function getSidebarData(
  role: Role,
  _kelompok: string | null,
  user: SidebarUserInfo,
  workspace: Workspace
): SidebarData {
  const events = EVENTS_ROLES.includes(role)
  const navGroups =
    workspace === 'events' && events
      ? [
          {
            title: 'Events',
            items: [
              {
                title: 'Event list',
                url: '/admin/events',
                icon: CalendarDays,
              },
            ],
          },
        ]
      : workspace === 'lupg' || role === 'mt'
        ? getLupgNavGroups(role)
        : getAbsensiNavGroups(role)

  return {
    user,
    teams: WORKSPACE_TEAMS.filter((team) => team.key !== 'events' || events),
    navGroups,
  }
}
