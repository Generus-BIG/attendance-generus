import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'

export async function saveUserSettings(metadata: Record<string, unknown>) {
  try {
    const { error } = await supabase.auth.updateUser({ data: metadata })
    if (error) throw error
    toast.success('Settings saved.')
  } catch {
    toast.error('Could not save settings. Please try again.')
  }
}
