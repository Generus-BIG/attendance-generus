import { useAuthStore } from '@/stores/auth-store'
import { ABSENSI_PLANNING_ROLES } from '@/lib/rbac'

export function usePlanningUserId() {
  return useAuthStore(({ auth }) =>
    ABSENSI_PLANNING_ROLES.includes(auth.role) ? auth.user?.id : undefined
  )
}
