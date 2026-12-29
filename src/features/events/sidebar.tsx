import { useQuery } from '@tanstack/react-query'
import { Link, useSearch } from '@tanstack/react-router'
import {
  CalendarDays,
  LayoutDashboard,
  Users,
  MessagesSquare,
  Gamepad2,
  Monitor,
  Gift,
  History,
  Settings,
} from 'lucide-react'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
  useSidebar,
} from '@/components/ui/sidebar'
import { labels, sections, type Tab } from './model'
import { readEvent } from './service'

const icons = {
  overview: LayoutDashboard,
  people: Users,
  fgd: MessagesSquare,
  games: Gamepad2,
  board: Monitor,
  wheel: Gift,
  history: History,
  settings: Settings,
}
export default function EventSidebar({ user }: { user: string }) {
  const { state, isMobile, setOpenMobile } = useSidebar()
  const search = useSearch({ from: '/admin/events', shouldThrow: false })
  const id = search?.event
  // The detail view owns fetching and polling. Subscribe to its cache only.
  const { data } = useQuery({
    queryKey: ['events', user, id],
    queryFn: () => readEvent(id!),
    enabled: false,
  })
  const visible = data && sections(data)
  const active = search?.tab && visible?.[search.tab] ? search.tab : 'overview'
  const close = () => setOpenMobile(false)
  const compact = state === 'collapsed' && !isMobile
  const Item = compact ? SidebarMenuItem : SidebarMenuSubItem
  const Button = compact ? SidebarMenuButton : SidebarMenuSubButton
  const links = (Object.keys(labels) as Tab[])
    .filter((k) => visible?.[k])
    .map((k) => {
      const Icon = icons[k]
      return (
        <Item key={k}>
          <Button asChild isActive={active === k} className='max-sm:min-h-11'>
            <Link
              title={labels[k]}
              aria-label={labels[k]}
              to='/admin/events'
              search={{ event: id, tab: k }}
              onClick={close}
              activeOptions={{ exact: true, includeSearch: true }}
            >
              <Icon />
              <span>{labels[k]}</span>
            </Link>
          </Button>
        </Item>
      )
    })
  return (
    <SidebarGroup>
      <SidebarGroupLabel>Events</SidebarGroupLabel>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton isActive={!id} tooltip='Event list' asChild>
            <Link
              to='/admin/events'
              search={{}}
              onClick={close}
              activeOptions={{ exact: true }}
            >
              <CalendarDays />
              <span>Event list</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
        {data &&
          (compact ? (
            links
          ) : (
            <SidebarMenuItem>
              <div
                className='truncate px-2 pt-4 pb-1 text-sm font-semibold'
                title={data.config.title}
              >
                {data.config.title}
              </div>
              <SidebarMenuSub aria-label='Event menu'>{links}</SidebarMenuSub>
            </SidebarMenuItem>
          ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}
