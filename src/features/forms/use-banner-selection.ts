import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import type { FormBanner } from '@/lib/schema'
import { selectPhoto, type Photo } from './banner-service'

export function useBannerSelection(initial?: FormBanner | null) {
  const [banner, setBanner] = useState(initial ?? undefined)
  const selection = useMutation({
    mutationFn: selectPhoto,
    retry: false,
    onSuccess: setBanner,
    onError: () => {
      // The picker displays the error inline.
    },
  })
  return {
    banner: selection.isPending ? selection.variables.banner : banner,
    pending: selection.isPending,
    error: selection.error,
    onSelect(photo: Photo | null) {
      if (photo) selection.mutate(photo)
      else {
        selection.reset()
        setBanner(undefined)
      }
    },
  }
}
