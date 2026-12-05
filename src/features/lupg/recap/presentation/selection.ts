import { buildSlides, type PresentationData, type Slide } from './slides'

export function slideKeys(slide: Slide) {
  return slide.photos?.map((photo) => `photo:${photo.id}`) ?? [slide.key]
}

export function buildPrivateDeck(
  data: PresentationData | undefined,
  excluded: ReadonlySet<string>
) {
  const complete = data ? buildSlides(data) : []
  const allKeys = complete.flatMap(slideKeys)
  const selected = allKeys.filter((key) => !excluded.has(key))
  // If the only selected material disappeared, keep a private deck playable.
  if (!selected.length && complete.length)
    selected.push(...slideKeys(complete[0]))
  const visible = new Set(selected)
  const selectedData = data && { ...data, selectedSlideKeys: selected }
  const hasHidden = selected.length < allKeys.length
  const slides =
    hasHidden && selectedData ? buildSlides(selectedData) : complete
  const hiddenSlides =
    data && hasHidden
      ? buildSlides({
          ...data,
          selectedSlideKeys: allKeys.filter((key) => !visible.has(key)),
        })
      : []
  const order = new Map(allKeys.map((key, index) => [key, index]))
  const catalog = [...slides, ...hiddenSlides].sort(
    (a, b) =>
      (order.get(slideKeys(a)[0]) ?? 0) - (order.get(slideKeys(b)[0]) ?? 0)
  )
  return {
    catalog,
    slides,
    selected,
    selectedData,
    hasHidden,
    allKeys,
    totalSlides: complete.length,
  }
}
