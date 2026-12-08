interface AvatarProps {
  name: string
  src?: string | null
  size?: 'sm' | 'md' | 'lg'
}

const SIZE_CLASSES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
} as const

export function Avatar({ name, src, size = 'md' }: AvatarProps) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'P'

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded-full object-cover ring-2 ring-white`}
      />
    )
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} flex shrink-0 items-center justify-center rounded-full bg-[var(--color-primary-soft)] font-heading font-bold text-[var(--color-primary)] ring-2 ring-white`}
      aria-label={name}
    >
      {initials}
    </div>
  )
}
