import { createClient } from '@supabase/supabase-js'
import { handleBanners } from './handler.ts'

const runtime = (
  globalThis as typeof globalThis & {
    Deno: {
      env: { get(name: string): string | undefined }
      serve(handler: (request: Request) => Promise<Response>): void
    }
  }
).Deno

runtime.serve((request) =>
  handleBanners(request, {
    key: runtime.env.get('UNSPLASH_ACCESS_KEY'),
    async getRole(token) {
      const client = createClient(
        runtime.env.get('SUPABASE_URL')!,
        runtime.env.get('SUPABASE_ANON_KEY')!
      )
      const { data, error } = await client.auth.getUser(token)
      return error ? undefined : data.user?.app_metadata?.role
    },
    fetch,
  })
)
