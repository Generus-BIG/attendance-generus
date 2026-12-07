import { type Slide } from './slides'

type SlidePosition = {
  key: string
  index: number
  photoId?: string
}

export function privatePresentationPositionKey(
  userId: string | undefined,
  monthKey: string,
  kelompokId?: string
) {
  return userId
    ? `lupg:presentation:position:${JSON.stringify([userId, monthKey, kelompokId ?? 'desa'])}`
    : undefined
}

export function readSlidePosition(
  storageKey?: string
): SlidePosition | undefined {
  if (!storageKey) return
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (
      typeof value?.key === 'string' &&
      Number.isSafeInteger(value.index) &&
      value.index >= 0
    ) {
      return {
        key: value.key,
        index: value.index,
        ...(typeof value.photoId === 'string' && { photoId: value.photoId }),
      }
    }
  } catch {
    // Unavailable storage or an invalid saved position starts at the cover.
  }
}

export function writeSlidePosition(
  storageKey?: string,
  position?: SlidePosition
) {
  if (!storageKey) return
  try {
    if (position) sessionStorage.setItem(storageKey, JSON.stringify(position))
    else sessionStorage.removeItem(storageKey)
  } catch {
    // The player still works when the browser blocks session storage.
  }
}

export function positionForSlide(slide: Slide, index: number): SlidePosition {
  return { key: slide.key, index, photoId: slide.photos?.[0]?.id }
}

export function resolveSlidePosition(
  slides: Slide[],
  position: SlidePosition | undefined
): SlidePosition | undefined {
  if (!slides.length) return

  const photoIndex = position?.photoId
    ? slides.findIndex((slide) =>
        slide.photos?.some((photo) => photo.id === position.photoId)
      )
    : -1
  const matchingIndex =
    photoIndex >= 0
      ? photoIndex
      : slides.findIndex((slide) => slide.key === position?.key)
  const index =
    matchingIndex >= 0
      ? matchingIndex
      : Math.min(position?.index ?? 0, slides.length - 1)
  const slide = slides[index]
  const resolved = positionForSlide(slide, index)
  if (photoIndex >= 0) resolved.photoId = position?.photoId
  return resolved
}
