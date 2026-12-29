import { createFileRoute } from '@tanstack/react-router'
import { EventScreen } from '@/features/events/screen'

export const Route = createFileRoute('/share/events/$token')({
  component: PublicScreen,
})
function PublicScreen() {
  const { token } = Route.useParams()
  return <EventScreen key={token} token={token} />
}
