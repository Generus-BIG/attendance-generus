import { useEffect, useState } from 'react'

// An original pixel cat. Only the two pairs of paws, head and tail move.
function Tabby({ gray }: { gray: boolean }) {
  return (
    <svg
      aria-hidden='true'
      viewBox='0 0 32 22'
      width='44'
      height='31'
      shapeRendering='crispEdges'
      fill={gray ? '#bccada' : '#f5ab55'}
    >
      <ellipse cx='16' cy='20' rx='12' ry='1' fill='#071e29' opacity='.5' />
      <g className='tabby-tail'>
        <path d='M21 14H26V10H28V4H26V2H30V4H31V11H29V14H27V16H21Z' />
        <path
          d='M28 6H31V8H28ZM26 11H29V13H26Z'
          fill={gray ? '#63768d' : '#c96a37'}
        />
        <path
          d='M26 2H30V4H31V5H28V4H26Z'
          fill={gray ? '#f4f7fc' : '#fff0c9'}
        />
      </g>
      <path
        className='tabby-step-b'
        fill={gray ? '#8494ae' : '#cb7145'}
        d='M12 15H15V20H11V18H12ZM19 15H22V20H18V18H19Z'
      />
      <path d='M8 9H22V10H24V12H25V17H22V18H10V17H8Z' />
      <path
        fill={gray ? '#63768d' : '#d66d34'}
        d='M15 9H17V12H15ZM19 9H21V13H19ZM23 11H24V14H23Z'
      />
      <path
        fill={gray ? '#f4f7fc' : '#ffebc2'}
        d='M7 13H12V15H16V16H21V18H8Z'
      />
      <g className='tabby-step-a'>
        <path d='M8 15H11V20H7V18H8ZM22 15H25V20H21V18H22Z' />
        <path fill='#fff2d3' d='M7 18H11V20H7ZM21 18H25V20H21Z' />
      </g>
      {gray && <path fill='#ed7578' d='M10 13H12V17H10Z' />}
      <g className='tabby-head'>
        <path d='M3 4H5V5H6V6H10V5H11V4H14V8H15V14H13V15H4V14H2V9H3Z' />
        <path fill='#f18a64' d='M4 6H5V8H4ZM12 6H13V8H12Z' />
        <path
          fill={gray ? '#63768d' : '#d66d34'}
          d='M7 6H9V9H7ZM12 10H15V11H12Z'
        />
        <path fill='#fff2d3' d='M2 12H6V11H9V12H12V14H11V15H4V14H2Z' />
        <path
          className='tabby-eyes'
          fill='#192934'
          d='M4 10H6V12H4ZM9 10H11V12H9Z'
        />
        <path fill='#853c30' d='M7 12H8V13H7Z' />
        <path fill='#ff926b' d='M11 12H13V13H11Z' />
      </g>
    </svg>
  )
}

export function LedgeCat({
  resting,
  gray = false,
  bottom = false,
}: {
  resting: boolean
  gray?: boolean
  bottom?: boolean
}) {
  const [trips, walk] = useState(0)
  const [happy, pet] = useState(false)
  useEffect(() => {
    if (!happy) return
    const handle = setTimeout(() => pet(false), 2400)
    return () => clearTimeout(handle)
  }, [trips, happy])
  const reaction = happy ? ((trips - 1) % 3) + 1 : 0
  const direction = resting ? 'rest' : 'walk'
  const cat = (
    <span className='tabby'>
      <Tabby key={trips} gray={gray} />
    </span>
  )
  return (
    <div
      className='roll-ledge'
      data-bottom={bottom}
      data-direction={direction}
      data-gray={gray}
    >
      {resting ? (
        <span className='roll-cat'>{cat}</span>
      ) : (
        <button
          type='button'
          className='roll-cat'
          aria-label={
            bottom
              ? 'Elus kucing ungu'
              : gray
                ? 'Elus kucing abu-abu'
                : 'Elus kucing jingga'
          }
          data-reaction={reaction}
          aria-pressed={happy}
          onClick={() => {
            walk((n) => n + 1)
            pet(true)
          }}
        >
          {cat}
          {Array.from({ length: reaction }, (_, i) => (
            <svg
              key={trips + '-' + i}
              className='tabby-heart'
              width='14'
              height='12'
              viewBox='0 0 14 12'
              aria-hidden='true'
            >
              <path
                fill={gray ? '#9de6ff' : '#ff9988'}
                d='M0 2H2V0H5V2H9V0H12V2H14V6H12V8H10V10H8V12H6V10H4V8H2V6H0Z'
              />
            </svg>
          ))}
        </button>
      )}
    </div>
  )
}
