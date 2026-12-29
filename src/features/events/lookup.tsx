import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { displayCode, modes, modeNames } from './model'
import { lookup } from './service'

export function GroupLookup({ token }: { token: string }) {
  const [name, set] = useState('')
  const query = useMutation({
    mutationFn: (value: string) => lookup(token, value),
    gcTime: 0,
    retry: false,
  })
  const row = query.data?.[0]
  return (
    <section className='mx-auto max-w-md space-y-5 pt-8'>
      <h2 className='text-2xl font-semibold tracking-tight'>Find your group</h2>
      <form
        className='grid gap-3'
        onSubmit={(x) => {
          x.preventDefault()
          if (name.trim()) query.mutate(name.trim())
        }}
      >
        <label className='space-y-2 text-sm font-medium'>
          Full name
          <Input
            required
            maxLength={200}
            autoComplete='name'
            className='h-11'
            placeholder='Use the name on your attendance form'
            value={name}
            onChange={(x) => {
              set(x.target.value)
              query.reset()
            }}
          />
        </label>
        <Button className='h-11' disabled={!name.trim() || query.isPending}>
          {query.isPending ? 'Searching…' : 'Find my group'}
        </Button>
      </form>
      <div role='status'>
        {query.isError
          ? 'Unable to search. Please retry.'
          : query.data === null
            ? 'This link has expired.'
            : query.data?.length === 0
              ? 'No published group found. Check your spelling or ask the registration team.'
              : query.data && query.data.length > 1
                ? 'More than one match. Ask the registration team to confirm your group.'
                : row &&
                  modes.map((m) => {
                    const pic = m === 'fgd' ? row.fgdPic : row.gamesPic
                    const code = pic || row[m]
                    return (
                      code && (
                        <div
                          className='flex items-center justify-between border-t py-4'
                          key={m}
                        >
                          <span>
                            {modeNames[m]} {pic ? 'PIC' : ''}
                          </span>
                          <strong className='text-3xl'>
                            {displayCode(m, code).replace('Games ', '')}
                          </strong>
                        </div>
                      )
                    )
                  })}
      </div>
    </section>
  )
}
