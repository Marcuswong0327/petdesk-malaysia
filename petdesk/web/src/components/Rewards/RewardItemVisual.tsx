import { Gift, Wallet } from 'lucide-react'

const DEFAULT_REWARD_IMAGE_BY_SLUG: Readonly<Record<string, string>> = {
  'ciao-churu-4pack': '/rewards/ciao-churu-4pack.jpg',
  'dog-dental-chews': '/rewards/dog-dental-chews.jpg',
  'catnip-feather-toy': '/rewards/catnip-feather-toy.jpg',
  'pet-grooming-brush': '/rewards/pet-grooming-brush.jpg',
  'poop-bag-box': '/rewards/poop-bag-box.jpg',
}

export function resolveRewardImageUrl(slug: string, imageUrl?: string | null): string | null {
  if (imageUrl && imageUrl.trim().length > 0) return imageUrl.trim()
  return DEFAULT_REWARD_IMAGE_BY_SLUG[slug] ?? null
}

interface RewardItemVisualProps {
  slug: string
  title: string
  imageUrl?: string | null
  size?: 'card' | 'sheet' | 'thumb'
}

export function RewardItemVisual({
  slug,
  title,
  imageUrl,
  size = 'card',
}: RewardItemVisualProps) {
  const resolvedSrc = resolveRewardImageUrl(slug, imageUrl)

  const containerClass =
    size === 'thumb'
      ? 'h-14 w-14 rounded-xl'
      : size === 'sheet'
        ? 'h-36 w-full rounded-2xl'
        : 'h-48 sm:h-52 w-full rounded-2xl'

  if (resolvedSrc) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden border border-[var(--color-divider)] bg-[#ffffff] dark:border-[var(--color-border)] ${containerClass}`}
      >
        <img
          src={resolvedSrc}
          alt={title}
          decoding="async"
          className={`h-full w-full object-contain ${size === 'thumb' ? 'p-1' : 'p-2'}`}
        />
      </div>
    )
  }

  if (slug === 'rm15-tng-evoucher') {
    if (size === 'thumb') {
      return (
        <div
          className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#005ABF] to-[#0095FF] text-white ${containerClass}`}
        >
          <span className="font-heading text-xs font-extrabold leading-none">RM15</span>
          <span className="mt-0.5 text-[9px] font-bold opacity-90">TnG</span>
        </div>
      )
    }
    return (
      <div
        className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#004A9F] via-[#0063CC] to-[#0096FF] px-4 text-center text-white shadow-inner ${containerClass}`}
      >
        <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-8 -left-6 h-24 w-24 rounded-full bg-[#FFD200]/20" />
        <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
          <Wallet className="h-3 w-3" />
          Touch &apos;n Go eWallet
        </span>
        <p className="mt-1.5 font-heading text-3xl font-extrabold tracking-tight text-[#FFE047] drop-shadow-xs">
          RM 15
        </p>
        <p className="mt-0.5 text-[11px] font-bold text-white/90">
          Reload PIN e-Voucher · Sent via WhatsApp
        </p>
      </div>
    )
  }

  return (
    <div
      className={`flex items-center justify-center border border-[var(--color-divider)] bg-[var(--color-cream-soft)] text-[var(--color-primary)] ${containerClass}`}
    >
      <Gift className={size === 'thumb' ? 'h-5 w-5' : 'h-9 w-9'} />
    </div>
  )
}
