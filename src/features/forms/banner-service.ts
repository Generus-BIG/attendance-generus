import { z } from 'zod'
import { formBannerSchema } from '@/lib/schema'
import { supabase } from '@/lib/supabase'

const results = z.object({
  photos: z.array(
    z.object({
      banner: formBannerSchema,
      thumb: z.string().regex(/^https:\/\/images\.unsplash\.com\/\S+$/),
      alt: z.string(),
      location: z.string(),
    })
  ),
  more: z.boolean(),
})
export type Photo = z.infer<typeof results>['photos'][number]

async function request(body: Record<string, unknown>, signal?: AbortSignal) {
  const { data, error } = await supabase.functions.invoke('form-banners', {
    body,
    signal,
    timeout: 15000,
  })
  if (error) {
    const status = error.context?.status
    if (status === 429)
      throw new Error(
        'Unsplash has reached its request limit. Try again later.'
      )
    if (status === 503 || status === 404)
      throw new Error(
        'Unsplash is not set up. You can still use the illustrated banner.'
      )
    if (status === 401 || status === 403)
      throw new Error('Sign in as an admin to use Unsplash.')
    throw new Error('Could not reach Unsplash. Please try again.')
  }
  return data
}

export async function searchPhotos(
  query: string,
  page: number,
  signal: AbortSignal
) {
  const data = await request({ action: 'search', query, page }, signal)
  const parsed = results.safeParse(data)
  if (!parsed.success)
    throw new Error('Could not read the photo results. Please try again.')
  return parsed.data
}

export async function selectPhoto({ banner, location }: Photo) {
  // Confirm that the full-size hotlink works before recording its use.
  const image = new Image()
  image.src = banner.url
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Photo took too long to load. Try another one.')),
      12000
    )
    image
      .decode()
      .then(resolve, () =>
        reject(new Error('Photo unavailable. Try another one.'))
      )
      .finally(() => clearTimeout(timer))
  })
  const data = await request({ action: 'select', id: banner.id, location })
  if (!data?.ok)
    throw new Error('Could not apply this photo. Please try again.')
  return banner
}
