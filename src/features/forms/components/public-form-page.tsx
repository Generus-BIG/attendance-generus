import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PublicAttendanceForm } from '@/features/forms/components/PublicAttendanceForm'
import { getFormBySlug } from '@/features/forms/services'
import { LoadingForm } from './loading-form'
import { Twilight } from './twilight'

type PublicFormPageProps = {
  slug: string
}

export function FormsLandingFallback() {
  return (
    <div className='flex min-h-dvh w-full flex-col items-center justify-center gap-2 px-4 text-center'>
      <p className='text-xl font-semibold text-foreground'>
        Form tidak ditemukan
      </p>
      <p className='text-sm text-muted-foreground'>
        Masukkan link form yang valid
      </p>
    </div>
  )
}

export function PublicFormPage({ slug }: PublicFormPageProps) {
  const {
    data: formConfig,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['public_form', slug],
    queryFn: () => getFormBySlug(slug),
    // An admin can adjust eligible categories while the participant is away.
    staleTime: 0,
    enabled: Boolean(slug),
  })

  useEffect(() => {
    if (!formConfig) return

    const title = `Absensi Generus — ${formConfig.title}`
    const description = `Form kehadiran ${formConfig.title} — Absensi Generus`

    document.title = title

    const setMetaByName = (name: string, content: string) => {
      let element = document.querySelector<HTMLMetaElement>(
        `meta[name="${name}"]`
      )
      if (!element) {
        element = document.createElement('meta')
        element.setAttribute('name', name)
        document.head.appendChild(element)
      }
      element.setAttribute('content', content)
    }

    const setMetaByProperty = (property: string, content: string) => {
      let element = document.querySelector<HTMLMetaElement>(
        `meta[property="${property}"]`
      )
      if (!element) {
        element = document.createElement('meta')
        element.setAttribute('property', property)
        document.head.appendChild(element)
      }
      element.setAttribute('content', content)
    }

    setMetaByName('title', title)
    setMetaByName('description', description)
    setMetaByProperty('og:title', title)
    setMetaByProperty('og:description', description)
    setMetaByProperty('og:url', window.location.href)
    setMetaByProperty('twitter:title', title)
    setMetaByProperty('twitter:description', description)
    setMetaByProperty('twitter:url', window.location.href)
  }, [formConfig])

  return (
    <main className='roll-page' lang='id'>
      {isLoading ? (
        <LoadingForm />
      ) : error || !formConfig ? (
        <article className='roll-sheet'>
          <Twilight>
            <AlertCircle size={24} />
            <h1>Formulir Tidak Ditemukan</h1>
          </Twilight>
          <div className='roll-body space-y-6'>
            <p>
              Tautan yang Anda ikuti mungkin salah, atau formulir ini sudah
              tidak aktif lagi.
            </p>
            <Button
              onClick={() => refetch()}
              className='roll-repeat'
              variant='outline'
            >
              Coba Lagi
            </Button>
          </div>
        </article>
      ) : (
        <PublicAttendanceForm key={formConfig.id} formConfig={formConfig} />
      )}
      {formConfig && (
        <footer className='roll-footer'>
          &copy; {new Date().getFullYear()} Developed with{' '}
          <span aria-hidden='true'>💌</span>
        </footer>
      )}
    </main>
  )
}
