import { ArrowRight, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '../../contexts/LanguageContext'

interface PlusUpgradeButtonProps {
  /** Optional callback invoked right before navigating (e.g., to close an open bottom sheet). */
  onNavigate?: () => void
  className?: string
  compact?: boolean
}

export function PlusUpgradeButton({
  onNavigate,
  className = '',
  compact = false,
}: PlusUpgradeButtonProps) {
  const navigate = useNavigate()
  const { t } = useLanguage()

  return (
    <button
      type="button"
      onClick={() => {
        onNavigate?.()
        navigate('/plus')
      }}
      className={`motion-press petdesk-pill inline-flex items-center gap-1.5 bg-gradient-to-r from-[#F5842B] to-[#E56817] font-bold text-white shadow-xs hover:brightness-105 cursor-pointer ${
        compact ? 'px-3 py-1 text-[11px]' : 'mt-2 px-3.5 py-1.5 text-xs'
      } ${className}`}
    >
      <Sparkles className="h-3.5 w-3.5 shrink-0" />
      <span>{t('plus.upgradeCtaShort')}</span>
      <ArrowRight className="h-3 w-3 shrink-0" />
    </button>
  )
}
