import { useRef } from 'react'

export function useSheetFocus() {
  const returnTarget = useRef<HTMLElement | null>(null)

  function remember(element = document.activeElement) {
    returnTarget.current = element instanceof HTMLElement ? element : null
  }

  function restore(event: Event) {
    const target = returnTarget.current
    if (target?.isConnected) {
      event.preventDefault()
      target.focus({ preventScroll: true })
    }
  }

  return { remember, restore }
}
