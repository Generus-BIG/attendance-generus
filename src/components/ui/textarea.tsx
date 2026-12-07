import * as React from 'react'
import { cn } from '@/lib/utils'
import { editTextareaList } from './textarea-list'

function Textarea({
  className,
  indentLists = false,
  onKeyDown,
  ref,
  ...props
}: React.ComponentProps<'textarea'> & { indentLists?: boolean }) {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)
  const skipListEdit = React.useRef(false)
  React.useImperativeHandle(ref, () => textareaRef.current!, [])

  React.useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return

    const handleBeforeInput = (event: InputEvent) => {
      const skip = skipListEdit.current
      skipListEdit.current = false
      if (
        skip ||
        event.defaultPrevented ||
        !event.cancelable ||
        event.isComposing
      ) {
        return
      }

      const { inputType, data } = event
      if (inputType === 'insertLineBreak' || inputType === 'insertParagraph') {
        if (editTextareaList(textarea, 'Enter')) event.preventDefault()
      } else if (inputType === 'insertText' && data === ' ') {
        if (editTextareaList(textarea, ' ')) event.preventDefault()
      }
    }

    textarea.addEventListener('beforeinput', handleBeforeInput)
    return () => textarea.removeEventListener('beforeinput', handleBeforeInput)
  }, [])

  const handleKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> = (
    event
  ) => {
    onKeyDown?.(event)
    const { key, currentTarget, shiftKey } = event
    const skip =
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      (key === 'Enter' && shiftKey)
    skipListEdit.current = skip
    if (skip) return

    if (key === 'Enter' || key === ' ') {
      if (editTextareaList(currentTarget, key)) event.preventDefault()
    } else if (key === 'Tab' && indentLists) {
      if (editTextareaList(currentTarget, key, shiftKey ? -1 : 1)) {
        event.preventDefault()
      }
    }
  }

  return (
    <textarea
      data-slot='textarea'
      className={cn(
        'flex field-sizing-content min-h-16 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:aria-invalid:ring-destructive/40',
        className
      )}
      {...props}
      ref={textareaRef}
      onKeyDown={handleKeyDown}
    />
  )
}

export { Textarea }
