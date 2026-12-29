import { useState } from 'react'
import { Copy, Maximize } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Hint, Pick } from './controls'
import { displayCode, hasGpn, type Row, type Panel, type Share } from './model'

const audiences = {
  lookup: 'Participant QR code',
  materials: 'GPN material editor with PIN',
  board: 'Group projector',
  staff: 'Facilitator view with PIN',
  wheel: 'Prize projector',
}
export function Sharing({ event: e, run }: Panel) {
  const [kind, set] = useState<Share['kind']>(
    e.status === 'prep'
      ? 'materials'
      : e.config.fgd || e.config.games
        ? 'board'
        : 'wheel'
  )
  const [hours, duration] = useState(8)
  const [pin, type] = useState('')
  return (
    <>
      <Pick
        aria-label='Share type'
        value={kind}
        onChange={(x) => set(x.target.value as Share['kind'])}
      >
        {Object.entries(audiences)
          .filter(([k]) =>
            k === 'materials'
              ? hasGpn(e)
              : e.status !== 'open'
                ? false
                : k === 'wheel'
                  ? e.config.wheel
                  : e.config.fgd || e.config.games
          )
          .map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
      </Pick>
      <label>
        Expires in (hours)
        <Input
          type='number'
          min='1'
          max='72'
          value={hours}
          onChange={(x) => duration(Number(x.target.value))}
        />
      </label>
      {kind === 'materials' && (
        <Hint>
          Anyone with this link and PIN can edit all GPN materials. Send the PIN
          separately.
        </Hint>
      )}
      {kind === 'staff' || kind === 'materials' ? (
        <label>
          {kind === 'staff' ? 'Facilitator' : 'Committee'} PIN (6–10 digits)
          <Input
            type='password'
            autoComplete='new-password'
            inputMode='numeric'
            value={pin}
            onChange={(x) => type(x.target.value)}
          />
        </label>
      ) : (
        <Hint>
          {kind === 'lookup'
            ? 'Scan to find published groups by full name. The attendance list stays private.'
            : kind === 'wheel'
              ? 'Shows participant names or random numbers, prizes and results.'
              : 'Shows first names, group codes and PICs.'}
        </Hint>
      )}
      <Button
        onClick={async () => {
          if (
            await run(
              'share',
              { kind, hours, pin },
              e.shares.some((s) => s.kind === kind)
                ? 'Replace this link? The previous one will stop working.'
                : undefined
            )
          )
            type('')
        }}
      >
        Create link
      </Button>
      {e.shares.map((s) => {
        const url =
          location.origin +
          '/share/events/' +
          s.token +
          (s.kind === 'staff' || s.kind === 'materials' ? '?pin=1' : '')
        return (
          <section key={s.token} className='space-y-2 border-t pt-3'>
            <b>{audiences[s.kind]}</b>
            {s.kind === 'lookup' &&
              (Date.parse(s.expires) > e.serverTime ? (
                <div className='grid justify-items-center gap-2 py-2'>
                  <QRCodeSVG
                    size={192}
                    value={url}
                    marginSize={4}
                    level='M'
                    title='Find your group'
                  />
                  <Button
                    variant='outline'
                    onClick={(x) => {
                      const svg =
                        x.currentTarget.parentElement?.querySelector('svg')
                      if (!svg) return
                      const file = new Blob(
                        [new XMLSerializer().serializeToString(svg)],
                        { type: 'image/svg+xml' }
                      )
                      const a = document.createElement('a')
                      a.href = URL.createObjectURL(file)
                      a.download = 'group-lookup.svg'
                      a.click()
                      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
                    }}
                  >
                    Download QR
                  </Button>
                  {['localhost', '127.0.0.1'].includes(location.hostname) && (
                    <Hint>
                      Use the hosted dashboard to share a QR code that works on
                      other devices.
                    </Hint>
                  )}
                </div>
              ) : (
                <Hint>Expired. Create a new link.</Hint>
              ))}
            <Hint>Expires {new Date(s.expires).toLocaleString('en-GB')}</Hint>
            <div className='flex flex-wrap gap-2'>
              <Button asChild variant='outline'>
                <a href={url} target='_blank' rel='noreferrer'>
                  Open
                </a>
              </Button>
              <Button
                variant='outline'
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url)
                    toast.success('Link copied')
                  } catch {
                    toast.error('Open the page to copy its link.')
                  }
                }}
              >
                <Copy />
                Copy
              </Button>
              <Button
                variant='ghost'
                onClick={() =>
                  run('revoke', { kind: s.kind }, 'Revoke access to this page?')
                }
              >
                Revoke
              </Button>
            </div>
          </section>
        )
      })}
    </>
  )
}
export function Fullscreen() {
  return (
    <Button
      size='icon'
      variant='outline'
      aria-label='Full screen'
      onClick={() => {
        if (document.fullscreenElement) void document.exitFullscreen()
        else
          document.documentElement
            .requestFullscreen?.()
            .catch(() => toast.error('Full screen is unavailable.'))
      }}
    >
      <Maximize />
    </Button>
  )
}
export function BoardView({
  rows: source,
  fgd,
  games,
  project = false,
}: {
  rows: Row[]
  fgd: boolean
  games: boolean
  project?: boolean
}) {
  const [q, search] = useState('')
  const [filter, choose] = useState('')
  const rows = source.map((r) => ({
    ...r,
    games: r.games && displayCode('games', r.games),
    gamesPic: r.gamesPic && displayCode('games', r.gamesPic),
  }))
  const sizes = new Map<string, number>()
  const pics = new Map<string, string[]>()
  for (const row of rows) {
    for (const code of [row.fgd, row.games])
      if (code) sizes.set(code, (sizes.get(code) ?? 0) + 1)
    for (const code of [row.fgdPic, row.gamesPic])
      if (code) pics.set(code, [...(pics.get(code) ?? []), row.name])
  }
  const filtered = rows.filter(
    (r) =>
      r.name.toLowerCase().includes(q.toLowerCase()) &&
      (!filter ||
        (filter === 'none'
          ? !r.fgdPic && !r.gamesPic && ((fgd && !r.fgd) || (games && !r.games))
          : [r.fgd, r.games, r.fgdPic, r.gamesPic].some(
              (c) =>
                c?.startsWith(filter) &&
                !(filter === 'G' && c.startsWith('Games '))
            )))
  )
  return (
    <div className='space-y-4'>
      <div className='flex flex-wrap gap-2'>
        <Input
          className='min-w-32 flex-1 sm:max-w-md'
          type='search'
          placeholder='Search participants or PICs'
          aria-label='Search participants or PICs'
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <Pick
          aria-label='Filter groups'
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          <option value=''>All groups</option>
          {fgd && <option value='A'>APR and AR</option>}
          {fgd && <option value='G'>GPN A and GPN B</option>}
          {games && <option value='Games '>Games</option>}
          {!project && <option value='none'>Unassigned</option>}
        </Pick>
      </div>
      {project ? (
        <div className='grid gap-6 sm:grid-cols-2 xl:grid-cols-3'>
          {[
            ...new Set(
              filtered
                .flatMap((r) => [r.fgd, r.games, r.fgdPic, r.gamesPic])
                .filter(
                  (c) =>
                    c &&
                    c.startsWith(filter) &&
                    !(filter === 'G' && c.startsWith('Games '))
                )
            ),
          ]
            .sort()
            .map((code) => {
              const members = rows.filter(
                (r) => r.fgd === code || r.games === code
              )
              return (
                <section key={code} className='border-t py-4'>
                  <h2 className='text-4xl font-bold'>
                    {code?.startsWith('Games ') ? code : 'FGD ' + code}{' '}
                    <span className='text-xl font-normal'>
                      ({members.length})
                    </span>
                  </h2>
                  <p className='py-2 text-xl font-semibold'>
                    PIC{' '}
                    {rows
                      .filter((r) => r.fgdPic === code || r.gamesPic === code)
                      .map((r) => r.name)
                      .join(', ') || '—'}
                  </p>
                  <p className='text-2xl leading-relaxed'>
                    {members.map((r) => r.name).join(', ')}
                  </p>
                </section>
              )
            })}
        </div>
      ) : (
        <div className='divide-y'>
          <div className='grid grid-cols-[2fr_1fr_1fr] gap-2 pb-3 text-sm text-muted-foreground'>
            <span>Name ({filtered.length})</span>
            {fgd && <span>FGD</span>}
            {games && <span>Games</span>}
          </div>
          {filtered.map((r, i) => (
            <div
              key={i}
              className='grid grid-cols-[2fr_1fr_1fr] items-center gap-2 py-3'
            >
              <div className='min-w-0 break-words'>
                {r.name}
                <div className='text-sm text-muted-foreground'>
                  {r.category} · {r.origin}
                </div>
              </div>
              {(['fgd', 'games'] as const)
                .filter((k) => (k === 'fgd' ? fgd : games))
                .map((k) => {
                  const pic = r[k === 'fgd' ? 'fgdPic' : 'gamesPic']
                  return (
                    <div key={k}>
                      <strong className='text-lg tabular-nums'>
                        {(pic ? 'PIC ' + pic : r[k] || '—').replace(
                          'Games ',
                          ''
                        )}
                      </strong>
                      {r[k] && (
                        <div className='text-xs text-muted-foreground'>
                          {sizes.get(r[k])} members
                          <div>PIC {pics.get(r[k])?.join(', ') || '—'}</div>
                        </div>
                      )}
                    </div>
                  )
                })}
            </div>
          ))}
        </div>
      )}
      {!filtered.length && <Hint>No matching groups.</Hint>}
    </div>
  )
}
