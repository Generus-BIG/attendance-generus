import { createServer } from 'vite'
import assert from 'node:assert/strict'
import test from 'node:test'

test('published membership follows photo identity and applies before capture expansion', async () => {
  const vite = await createServer({
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
  })
  try {
    const { buildSlides } = await vite.ssrLoadModule(
      '/src/features/lupg/recap/presentation/slides.tsx'
    )
    const data = {
      monthKey: '2026-10',
      kelompokList: [],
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
      activityPhotos: ['new', 'one', 'two'].map((id) => ({
        id,
        signedUrl: '',
        caption: id,
      })),
      selectedSlideKeys: ['sensus', 'photo:two'],
    }
    const slides = buildSlides(data)
    assert.deepEqual(
      slides.map((s) => s.key),
      ['sensus', 'dokumentasi-two']
    )
    assert.equal(slides[0].render().props.totalSlides, 2)
    assert.deepEqual(
      buildSlides(data, { capture: true }).map((s) => s.key),
      ['sensus-data', 'sensus-analysis', 'dokumentasi-two']
    )
    assert.deepEqual(
      buildSlides({ ...data, selectedSlideKeys: ['photo:deleted'] }),
      []
    )
    const { buildPrivateDeck } = await vite.ssrLoadModule(
      '/src/features/lupg/recap/presentation/selection.ts'
    )
    const privateData = { ...data, selectedSlideKeys: undefined }
    const choices = new Set(['photo:one', 'photo:two', 'shodaqoh'])
    const privateDeck = buildPrivateDeck(privateData, choices)
    assert.ok(privateDeck.selected.includes('photo:new'))
    assert.ok(privateDeck.selected.includes('sensus'))
    assert.ok(!privateDeck.selected.includes('shodaqoh'))
    assert.deepEqual(
      privateDeck.slides.flatMap(
        (s) => s.photos?.map((photo) => `photo:${photo.id}`) ?? []
      ),
      ['photo:new']
    )
    assert.deepEqual(
      privateDeck.catalog
        .flatMap((s) => s.photos?.map((photo) => `photo:${photo.id}`) ?? [])
        .sort(),
      ['photo:new', 'photo:one', 'photo:two']
    )
    assert.equal(privateDeck.totalSlides, buildSlides(privateData).length)
    const emptyAfterDeletion = buildPrivateDeck(
      privateData,
      new Set(privateDeck.allKeys)
    )
    assert.deepEqual(emptyAfterDeletion.selected, ['cover'])
  } finally {
    await vite.close()
  }
})
