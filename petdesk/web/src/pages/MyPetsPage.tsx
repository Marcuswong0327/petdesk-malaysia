import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { AppShell } from '../components/Layout/AppShell'
import { MyPetsCard } from '../components/Profile/MyPetsCard'
import { GallerySection } from '../components/Gallery/GallerySection'
import { useLanguage } from '../contexts/LanguageContext'
import { navigateBackOrFallback } from '../lib/navigation'

export function MyPetsPage() {
  const navigate = useNavigate()
  const { t } = useLanguage()

  return (
    <AppShell>
      {/* Top Bar */}
      <header className="sticky top-0 z-20 -mx-3 mb-4 flex items-center justify-between gap-2 bg-[var(--color-bg)]/95 px-3 py-2.5 backdrop-blur sm:-mx-6 sm:px-6">
        <button
          type="button"
          onClick={() => navigateBackOrFallback(navigate, '/profile')}
          aria-label={t('common.back')}
          className="motion-press flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-text)] shadow-xs hover:text-[var(--color-primary)] cursor-pointer"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <h1 className="font-heading text-lg font-extrabold text-[var(--color-text)]">
          {t('pets.title')}
        </h1>

        <span className="h-10 w-10" aria-hidden="true" />
      </header>

      {/* My Pets Card */}
      <MyPetsCard className="mt-0" />

      {/* Growth / Photo Gallery */}
      <GallerySection className="mt-4" />
    </AppShell>
  )
}
