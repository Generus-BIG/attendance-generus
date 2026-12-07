import { createElement } from 'react'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createViteTestServer } from '../../../../../scripts/vite-test-server.mjs'

const mustinRenderer = readFileSync(
  new URL('./slide-renderers/render-mustin.tsx', import.meta.url),
  'utf8'
)
const player = readFileSync(new URL('./player.tsx', import.meta.url), 'utf8')

test('auto-scroll accumulates fractional movement at 15 px/s', () => {
  assert.match(mustinRenderer, /scrollTopRef\.current \+=/)
  assert.doesNotMatch(
    mustinRenderer,
    /container\.scrollTop \+ \(AUTO_SCROLL_SPEED/
  )
})

test('auto-scroll exposes speed controls and follows manual scroll position', () => {
  assert.match(mustinRenderer, /min='5'/)
  assert.match(mustinRenderer, /max='60'/)
  assert.match(mustinRenderer, /onScroll=\{\(event\) => \{/)
  assert.match(mustinRenderer, /scrollTopRef\.current = scrollTop/)
  assert.match(mustinRenderer, /lastAutoScrollTopRef\.current/)
  assert.match(mustinRenderer, /group\/controls/)
  assert.match(mustinRenderer, /focus-within:opacity-100/)
  assert.match(mustinRenderer, /flex h-full min-h-0 items-center gap-3/)
  assert.match(player, /isMustinSlide/)
  assert.match(player, /lupg:mustin-toggle-autoscroll/)
})

test('Resume Mustin creates one slide for every selected kelompok', async () => {
  const vite = await createViteTestServer()

  try {
    const { buildSlides } = await vite.ssrLoadModule(
      '/src/features/lupg/recap/presentation/slides.tsx'
    )
    const slides = buildSlides({
      monthKey: '2026-09',
      kelompokList: [
        { id: 'kelompok-a', value: 'Kelompok A' },
        { id: 'kelompok-b', value: 'Kelompok B' },
      ],
      reports: [],
      programs: [],
      metrics: [],
      sarprasItems: [],
      sensusCells: [],
      programReports: [],
      metricReports: [],
      sarprasReports: [],
      shodaqohRows: [],
      mustinRows: [],
      mustinTemplates: [],
    })

    assert.deepEqual(
      slides
        .filter((slide) => slide.key.startsWith('mustin-'))
        .map((slide) => slide.key),
      ['mustin-kelompok-a', 'mustin-kelompok-b']
    )
  } finally {
    await vite.close()
  }
})

test('Resume Mustin shows only filled notes in presentation and PPTX capture', async () => {
  const vite = await createViteTestServer()

  try {
    const root = '/src/features/lupg/recap/presentation'
    const { renderMustinSlide } = await vite.ssrLoadModule(
      `${root}/slide-renderers/render-mustin.tsx`
    )
    const { CaptureContext } = await vite.ssrLoadModule(
      `${root}/context/capture-context.ts`
    )
    const { AnimationProvider } = await vite.ssrLoadModule(
      `${root}/context/animation-context.tsx`
    )
    const notes = [
      ['Template tanpa keputusan', null, 'inactive-template'],
      ['Template dengan keputusan', 'Tambah empat generus', 'template'],
      ['Template dengan spasi', ' \n\t ', 'template'],
      ['Template dengan string kosong', '', 'template'],
      ['Template dengan placeholder', ' (Kosong) ', 'template'],
      ['Template dengan teks null', 'NULL', 'template'],
      ['Topik manual', ' null ', null],
      ['(kosong)', 'Rencana tanpa judul', null],
      ['(kosong)', null, null],
      ['', '', null],
    ]
    const slide = renderMustinSlide({
      kelompok: { id: 'a', value: 'Kelompok A' },
      reports: [
        {
          id: 'report-a',
          kelompok_id: 'a',
          mustin_attendance_kk: 55,
          mustin_sensus_kk: 55,
          mustin_attendance_percent: 100,
        },
      ],
      mustinRows: notes.map(([topic, decision, code], index) => ({
        id: `note-${index}`,
        monthly_report_id: 'report-a',
        pokok_masalah: topic,
        keputusan_rencana: decision,
        template_code: code,
        sort_order: index,
      })),
      mustinTemplates: [{ code: 'template', sort_order: 0 }],
      slideNumber: 1,
      totalSlides: 1,
    })

    for (const capture of [null, { view: 'data' }]) {
      const markup = renderToStaticMarkup(
        createElement(
          CaptureContext.Provider,
          { value: capture },
          createElement(AnimationProvider, null, slide.render())
        )
      )
      assert.doesNotMatch(
        markup,
        /Template tanpa keputusan|Template dengan spasi|Template dengan string kosong|Template dengan placeholder|Template dengan teks null|\(kosong\)|>\s*null\s*</i
      )
      assert.match(
        markup,
        /Template dengan keputusan.*Tambah empat generus.*Topik manual.*Rencana tanpa judul/s
      )
      assert.match(
        markup,
        /<dl class="[^"]*grid-cols-3[^>]*>.*Kehadiran.*55 KK.*Sensus.*55 KK.*Persentase.*100%.*<\/dl>/s
      )
      assert.equal((markup.match(/data-mustin-number=/g) ?? []).length, 3)
      assert.equal((markup.match(/data-mustin-topic=/g) ?? []).length, 2)
      assert.equal((markup.match(/data-mustin-decision=/g) ?? []).length, 2)
    }
  } finally {
    await vite.close()
  }
})
