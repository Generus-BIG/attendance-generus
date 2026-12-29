import type { ReactNode, SelectHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export function Pick({
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'h-11 max-w-full min-w-0 rounded-md border border-input bg-background px-2 text-base shadow-xs focus-visible:ring-2 sm:h-9 sm:text-sm',
        className
      )}
      {...rest}
    >
      {children}
    </select>
  )
}
export function Check({
  value,
  set,
  children,
  disabled = false,
}: {
  value: boolean
  set: (v: boolean) => void
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <label className='flex min-h-11 items-center gap-2 text-sm sm:min-h-9'>
      <Checkbox
        disabled={disabled}
        checked={value}
        onCheckedChange={(v) => set(v === true)}
      />
      {children}
    </label>
  )
}
export function Modal({
  title,
  desc,
  children,
  close,
}: {
  title: string
  desc?: string
  children: ReactNode
  close: () => void
}) {
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) close()
      }}
    >
      <DialogContent className='max-h-[90dvh] overflow-y-auto'>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{desc}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}
export function Hint({ children }: { children: ReactNode }) {
  return <p className='py-2 text-sm text-muted-foreground'>{children}</p>
}
export function Sync({ error, at }: { error: boolean; at: number }) {
  return (
    <span
      className={cn(
        'text-xs text-muted-foreground tabular-nums',
        error && 'text-destructive'
      )}
    >
      {error ? 'Offline. Last updated ' : 'Updated '}
      {new Date(at).toLocaleTimeString('en-GB')}
    </span>
  )
}
