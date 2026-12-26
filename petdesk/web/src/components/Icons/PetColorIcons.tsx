import { useId, type ComponentType } from 'react'

export interface PetColorIconProps {
  className?: string
  accentColor?: string
  'aria-hidden'?: boolean
}

export type PetColorIconComponent = ComponentType<PetColorIconProps>

/**
 * Derive a soft 2-stop candy linear gradient from a 6-digit hex color.
 * Falls back to the provided default stops if hex is missing or invalid.
 */
export function deriveCandyGradient(
  hex: string | undefined,
  fallback: readonly [string, string],
): readonly [string, string] {
  if (!hex) return fallback
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return fallback

  const num = parseInt(match[1], 16)
  const r = (num >> 16) & 255
  const g = (num >> 8) & 255
  const b = num & 255

  const toHex = (val: number) =>
    Math.max(0, Math.min(255, Math.round(val)))
      .toString(16)
      .padStart(2, '0')

  // Lift top-left stop toward pastel white; gently deepen bottom-right stop for candy depth
  const light = `#${toHex(r + (255 - r) * 0.34)}${toHex(g + (255 - g) * 0.34)}${toHex(b + (255 - b) * 0.34)}`
  const deep = `#${toHex(r * 0.88)}${toHex(g * 0.88)}${toHex(b * 0.88)}`
  return [light, deep] as const
}

function CandyGradientDef({
  id,
  accentColor,
  fallback,
}: {
  id: string
  accentColor?: string
  fallback: readonly [string, string]
}) {
  const [from, to] = deriveCandyGradient(accentColor, fallback)
  return (
    <defs>
      <linearGradient id={id} x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor={from} />
        <stop offset="100%" stopColor={to} />
      </linearGradient>
    </defs>
  )
}

/* ==========================================================================
   1. Built-in Care Log Icons (10)
   ========================================================================== */

/** Deworming (iconKey: 'shield-alert') — Peach-orange rounded shield with white capsule */
export function DewormingIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFB76B', '#F06B22']} />
      <path
        d="M16 3.5C12.2 5.4 8.2 6.3 5.5 6.8C4.9 6.9 4.5 7.4 4.5 8V15.4C4.5 22.1 9.5 26.8 15.3 28.8C15.8 29 16.2 29 16.7 28.8C22.5 26.8 27.5 22.1 27.5 15.4V8C27.5 7.4 27.1 6.9 26.5 6.8C23.8 6.3 19.8 5.4 16 3.5Z"
        fill={`url(#${id})`}
      />
      <path
        d="M12.5 19.5L19.5 12.5C20.7 11.3 20.7 9.4 19.5 8.2C18.3 7 16.4 7 15.2 8.2L8.2 15.2"
        stroke="white"
        strokeOpacity="0.22"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect
        x="11.2"
        y="12.6"
        width="9.6"
        height="5.4"
        rx="2.7"
        transform="rotate(-45 16 15.3)"
        fill="#FFFDFB"
      />
      <path
        d="M14.3 13.7L17.7 17.1"
        stroke="#F06B22"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Flea (iconKey: 'bug') — Warm tangerine rounded badge with cute white bug cutout */
export function FleaIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFA45B', '#E55A24']} />
      <rect x="3" y="3" width="26" height="26" rx="9" fill={`url(#${id})`} />
      <circle cx="16" cy="11.2" r="2.6" fill="#FFFDFB" />
      <ellipse cx="16" cy="18.2" rx="4.5" ry="5.2" fill="#FFFDFB" />
      <path
        d="M11.6 15.5L8.8 14M20.4 15.5L23.2 14M11.3 18.8L8.4 19.2M20.7 18.8L23.6 19.2M12.4 22L10 23.6M19.6 22L22 23.6"
        stroke="#FFFDFB"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path d="M16 14.5V22.8" stroke="#E55A24" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

/** Food (iconKey: 'utensils') — Mint-teal cute rounded pet food bowl with white bone emblem */
export function FoodBowlIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#7CE3D8', '#2AA89E']} />
      {/* Cute kibble mound */}
      <circle cx="11.5" cy="12.5" r="3" fill="#FFD166" />
      <circle cx="16" cy="10.8" r="3.4" fill="#F6AE42" />
      <circle cx="20.5" cy="12.5" r="3" fill="#FFD166" />
      {/* Plump rounded bowl */}
      <path
        d="M5.5 14.5C5.5 13.4 6.4 12.5 7.5 12.5H24.5C25.6 12.5 26.5 13.4 26.5 14.5L28 22.8C28.3 24.8 26.8 26.5 24.8 26.5H7.2C5.2 26.5 3.7 24.8 4 22.8L5.5 14.5Z"
        fill={`url(#${id})`}
      />
      {/* White bone cutout on bowl front */}
      <path
        d="M12.5 19.5H19.5"
        stroke="#FFFDFB"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="11.8" cy="18.2" r="1.6" fill="#FFFDFB" />
      <circle cx="11.8" cy="20.8" r="1.6" fill="#FFFDFB" />
      <circle cx="20.2" cy="18.2" r="1.6" fill="#FFFDFB" />
      <circle cx="20.2" cy="20.8" r="1.6" fill="#FFFDFB" />
    </svg>
  )
}

/** Feces (iconKey: 'alert-triangle') — Sunny golden-caramel cute smiling swirl poop */
export function CutePoopIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFD86E', '#D8872A']} />
      {/* Top cute swirl tip */}
      <path
        d="M16.2 4.5C18.5 4.5 19.8 6.4 18.8 8.2C21.2 8.7 23 10.6 23 13C23 13.5 22.9 14 22.7 14.4C25.4 15.1 27.2 17.3 27.2 20C27.2 23.6 24.2 26.5 20.5 26.5H11.5C7.8 26.5 4.8 23.6 4.8 20C4.8 17.3 6.6 15.1 9.3 14.4C9.1 14 9 13.5 9 13C9 10.4 11 8.4 13.6 8.1C14.1 6 15 4.5 16.2 4.5Z"
        fill={`url(#${id})`}
      />
      {/* Cute kawaii eyes & smile */}
      <circle cx="12.5" cy="18.8" r="1.35" fill="#FFFDFB" />
      <circle cx="19.5" cy="18.8" r="1.35" fill="#FFFDFB" />
      <path
        d="M13.6 21.5C14.4 22.7 17.6 22.7 18.4 21.5"
        stroke="#FFFDFB"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Tick (iconKey: 'bug-off') — Coral-red rounded protection shield with crisp X cross */
export function TickShieldIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FF889C', '#DF3E59']} />
      <circle cx="16" cy="16" r="13" fill={`url(#${id})`} />
      <circle cx="16" cy="16" r="7.5" stroke="#FFFDFB" strokeWidth="2.2" />
      <path
        d="M10.8 10.8L21.2 21.2"
        stroke="#FFFDFB"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="2.2" fill="#FFFDFB" fillOpacity="0.85" />
    </svg>
  )
}

/** Vomit (iconKey: 'droplet') — Glossy apricot-coral plump teardrop with white sheen */
export function VomitDropIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFA27B', '#E8553A']} />
      <path
        d="M16 3.8C16 3.8 6.5 13.7 6.5 20.1C6.5 25.3 10.8 28.8 16 28.8C21.2 28.8 25.5 25.3 25.5 20.1C25.5 13.7 16 3.8 16 3.8Z"
        fill={`url(#${id})`}
      />
      <path
        d="M11.6 19.6C11.6 22.3 13.4 24.4 15.8 24.9"
        stroke="#FFFDFB"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeOpacity="0.92"
      />
      <circle cx="12.4" cy="15.8" r="1.2" fill="#FFFDFB" fillOpacity="0.8" />
    </svg>
  )
}

/** Urine (iconKey: 'droplets') — Warm lemon-gold twin glossy droplets */
export function UrineDropsIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFE26A', '#E09A14']} />
      <path
        d="M12.2 5.2C12.2 5.2 5.2 12.8 5.2 17.8C5.2 21.7 8.3 24.6 12.2 24.6C16.1 24.6 19.2 21.7 19.2 17.8C19.2 12.8 12.2 5.2 12.2 5.2Z"
        fill={`url(#${id})`}
      />
      <path
        d="M21.8 13C21.8 13 17 18.2 17 21.8C17 24.6 19.2 26.8 21.8 26.8C24.5 26.8 26.7 24.6 26.7 21.8C26.7 18.2 21.8 13 21.8 13Z"
        fill={`url(#${id})`}
        fillOpacity="0.86"
      />
      <path
        d="M9.4 17.4C9.4 19.3 10.6 20.8 12.2 21.2"
        stroke="#FFFDFB"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Grooming / General (iconKey: 'sparkles') — Rosy-peach plump sparkle star */
export function GroomingSparkleIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFB07A', '#F46275']} />
      <path
        d="M14.5 4.2C15 2.9 16.8 2.9 17.3 4.2L19.6 10.6C19.9 11.4 20.5 12 21.3 12.3L27.7 14.6C29 15.1 29 16.9 27.7 17.4L21.3 19.7C20.5 20 19.9 20.6 19.6 21.4L17.3 27.8C16.8 29.1 15 29.1 14.5 27.8L12.2 21.4C11.9 20.6 11.3 20 10.5 19.7L4.1 17.4C2.8 16.9 2.8 15.1 4.1 14.6L10.5 12.3C11.3 12 11.9 11.4 12.2 10.6L14.5 4.2Z"
        fill={`url(#${id})`}
      />
      <circle cx="15.9" cy="16" r="2.6" fill="#FFFDFB" />
      <circle cx="25.2" cy="7.2" r="2" fill="#FFD166" />
      <circle cx="7.2" cy="24.8" r="1.6" fill="#FFD166" />
    </svg>
  )
}

/** Walk (iconKey: 'footprints') — Plump mint-aqua cute paw print */
export function PawWalkIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#7CE6DC', '#2EA9A0']} />
      {/* 4 cute soft toe beans */}
      <ellipse cx="7.5" cy="13.5" rx="2.7" ry="3.6" transform="rotate(-16 7.5 13.5)" fill={`url(#${id})`} />
      <ellipse cx="13" cy="8.8" rx="2.7" ry="3.7" transform="rotate(-5 13 8.8)" fill={`url(#${id})`} />
      <ellipse cx="19" cy="8.8" rx="2.7" ry="3.7" transform="rotate(5 19 8.8)" fill={`url(#${id})`} />
      <ellipse cx="24.5" cy="13.5" rx="2.7" ry="3.6" transform="rotate(16 24.5 13.5)" fill={`url(#${id})`} />
      {/* Main plump paw pad */}
      <path
        d="M16 14.2C11.6 14.2 8.2 18.2 8.2 21.8C8.2 24.8 10.6 26.8 13.3 26.5C14.6 26.3 15.2 25.9 16 25.9C16.8 25.9 17.4 26.3 18.7 26.5C21.4 26.8 23.8 24.8 23.8 21.8C23.8 18.2 20.4 14.2 16 14.2Z"
        fill={`url(#${id})`}
      />
      <path
        d="M12.2 21.5C12.5 23.1 13.8 23.9 15.3 23.8"
        stroke="#FFFDFB"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeOpacity="0.88"
      />
    </svg>
  )
}

/** Nails (iconKey: 'scissors') — Soft lavender-plum rounded badge with grooming scissors cutout */
export function NailsClipperIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#C4A6FF', '#8057F2']} />
      <rect x="3" y="3" width="26" height="26" rx="9" fill={`url(#${id})`} />
      <circle cx="11.2" cy="11.2" r="2.7" stroke="#FFFDFB" strokeWidth="2.1" />
      <circle cx="11.2" cy="20.8" r="2.7" stroke="#FFFDFB" strokeWidth="2.1" />
      <path
        d="M13.5 12.8L22.5 19.6M13.5 19.2L22.5 12.4"
        stroke="#FFFDFB"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

/* ==========================================================================
   2. Custom Care & Health Icons (6)
   ========================================================================== */

/** Supplement / Medication (iconKey: 'pill') — Sunny buttercup-gold capsule */
export function PillIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFE066', '#F59F00']} />
      <g transform="rotate(-45 16 16)">
        <rect x="4.5" y="10" width="23" height="12" rx="6" fill={`url(#${id})`} />
        <path
          d="M16 10H21.5C24.8 10 27.5 12.7 27.5 16C27.5 19.3 24.8 22 21.5 22H16V10Z"
          fill="#FFFDFB"
          fillOpacity="0.88"
        />
        <path
          d="M9.2 13.5H13.5"
          stroke="#FFFDFB"
          strokeWidth="2"
          strokeLinecap="round"
          strokeOpacity="0.85"
        />
      </g>
    </svg>
  )
}

/** Bath (iconKey: 'bath') — Sky-blue glossy rounded bath & soap bubbles */
export function BathBubbleIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#78CEFF', '#2986E8']} />
      {/* Floating soap bubbles */}
      <circle cx="11.5" cy="9.2" r="2.6" fill="#99DCFF" />
      <circle cx="17.2" cy="7.2" r="3.4" fill={`url(#${id})`} />
      <circle cx="22.8" cy="10.2" r="2.1" fill="#99DCFF" />
      <circle cx="16.2" cy="6.2" r="1" fill="#FFFDFB" />
      {/* Plump rounded tub */}
      <path
        d="M5 15.5C5 14.4 5.9 13.5 7 13.5H25C26.1 13.5 27 14.4 27 15.5V19C27 23.4 23.4 27 19 27H13C8.6 27 5 23.4 5 19V15.5Z"
        fill={`url(#${id})`}
      />
      <path
        d="M9.5 18.8H22.5"
        stroke="#FFFDFB"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeOpacity="0.9"
      />
    </svg>
  )
}

/** Care / Bandage (iconKey: 'bandage') — Candy rose-pink diagonal plaster */
export function BandageIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFA4BE', '#EA4E79']} />
      <g transform="rotate(-45 16 16)">
        <rect x="4" y="10.2" width="24" height="11.6" rx="5.8" fill={`url(#${id})`} />
        <rect x="11.8" y="11.8" width="8.4" height="8.4" rx="2.4" fill="#FFFDFB" fillOpacity="0.92" />
        <circle cx="14.5" cy="14.5" r="0.9" fill="#EA4E79" />
        <circle cx="17.5" cy="14.5" r="0.9" fill="#EA4E79" />
        <circle cx="14.5" cy="17.5" r="0.9" fill="#EA4E79" />
        <circle cx="17.5" cy="17.5" r="0.9" fill="#EA4E79" />
      </g>
    </svg>
  )
}

/** Activity (iconKey: 'activity') — Emerald-mint rounded squircle with crisp white pulse */
export function ActivityIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#6EE7B7', '#10B981']} />
      <rect x="3" y="3" width="26" height="26" rx="9" fill={`url(#${id})`} />
      <path
        d="M7.5 16.5H11.5L13.8 11.2L17.6 21.2L20.2 16.5H24.5"
        stroke="#FFFDFB"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Health / Heart (iconKey: 'heart') — Candy-pink plump heart with white mini paw cutout */
export function PawHeartIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FF8DB3', '#F0427A']} />
      <path
        d="M16 27.6C15.5 27.6 15 27.4 14.6 27.1C9.5 23.1 4.2 18.6 4.2 12.4C4.2 8.2 7.5 5 11.4 5C13.6 5 15.2 6.1 16 7.4C16.8 6.1 18.4 5 20.6 5C24.5 5 27.8 8.2 27.8 12.4C27.8 18.6 22.5 23.1 17.4 27.1C17 27.4 16.5 27.6 16 27.6Z"
        fill={`url(#${id})`}
      />
      {/* Cute white mini paw inside heart */}
      <circle cx="13.2" cy="13.8" r="1.25" fill="#FFFDFB" />
      <circle cx="16" cy="12.6" r="1.25" fill="#FFFDFB" />
      <circle cx="18.8" cy="13.8" r="1.25" fill="#FFFDFB" />
      <ellipse cx="16" cy="17.2" rx="3" ry="2.2" fill="#FFFDFB" />
    </svg>
  )
}

/** Checkup (iconKey: 'stethoscope') — Sky-azure rounded vet medical kit with white cross */
export function StethoscopeIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#74C9FF', '#2884E5']} />
      {/* Handle */}
      <path
        d="M12 10.5V8.5C12 7.1 13.1 6 14.5 6H17.5C18.9 6 20 7.1 20 8.5V10.5"
        stroke="#4EA8F5"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* Kit body */}
      <rect x="4" y="9.5" width="24" height="17.5" rx="6" fill={`url(#${id})`} />
      {/* Crisp white cross */}
      <rect x="14.4" y="13.6" width="3.2" height="9.4" rx="1.6" fill="#FFFDFB" />
      <rect x="11.3" y="16.7" width="9.4" height="3.2" rx="1.6" fill="#FFFDFB" />
    </svg>
  )
}

/* ==========================================================================
   3. Reminder Category Icons (3 new + PillIcon reused)
   ========================================================================== */

/** Weight (iconKey: 'scale') — Lavender-violet rounded scale with white dial */
export function WeightScaleIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#D39EFF', '#8B4CF6']} />
      <rect x="3.5" y="4" width="25" height="24" rx="8" fill={`url(#${id})`} />
      <path
        d="M9.8 14.2C9.8 10.8 12.6 8 16 8C19.4 8 22.2 10.8 22.2 14.2C22.2 15.1 21.5 15.8 20.6 15.8H11.4C10.5 15.8 9.8 15.1 9.8 14.2Z"
        fill="#FFFDFB"
      />
      <path
        d="M16 14.5L18.4 10.8"
        stroke="#8B4CF6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="16" cy="14.5" r="1.4" fill="#8B4CF6" />
      <rect x="11" y="20.5" width="10" height="2.4" rx="1.2" fill="#FFFDFB" fillOpacity="0.65" />
    </svg>
  )
}

/** Vaccine (iconKey: 'syringe') — Aqua-teal rounded badge with crisp white syringe cutout */
export function SyringeIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#6AE3D9', '#20A39E']} />
      <rect x="3" y="3" width="26" height="26" rx="9" fill={`url(#${id})`} />
      <g transform="rotate(-45 16 16)">
        <rect x="10.5" y="13" width="10.5" height="6" rx="2" fill="#FFFDFB" />
        <path
          d="M21 16H24.5M24.5 13.8V18.2M10.5 16H7"
          stroke="#FFFDFB"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M14 13.5V15.4M17 13.5V15.4"
          stroke="#20A39E"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}

/** Vet Appointment (iconKey: 'calendar-clock') — Coral-orange rounded calendar with clock/dot */
export function VetCalendarIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFA95A', '#F26419']} />
      <rect x="4" y="6.5" width="24" height="21.5" rx="7" fill={`url(#${id})`} />
      <rect x="9.5" y="3.5" width="3" height="6" rx="1.5" fill="#FFBE7B" />
      <rect x="19.5" y="3.5" width="3" height="6" rx="1.5" fill="#FFBE7B" />
      <circle cx="16" cy="18.2" r="5.5" fill="#FFFDFB" />
      <path
        d="M16 15.5V18.4L18.1 19.6"
        stroke="#F26419"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/* ==========================================================================
   4. Profile, Settings & Notification Candy Icons
   ========================================================================== */

/** Appearance Palette */
export function PaletteColorIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FF9E7D', '#F25270']} />
      <path
        d="M16 4C9.4 4 4 9.2 4 15.6C4 22 9.4 27.5 16 27.5C17.8 27.5 19.2 26.2 19.2 24.5C19.2 23.7 18.9 23 18.4 22.4C17.9 21.8 17.6 21.2 17.6 20.5C17.6 19.1 18.7 18 20.1 18H22.8C25.7 18 28 15.7 28 12.8C28 7.9 22.6 4 16 4Z"
        fill={`url(#${id})`}
      />
      <circle cx="10.5" cy="14.5" r="2" fill="#FFFDFB" />
      <circle cx="14.5" cy="9.8" r="2" fill="#FFE066" />
      <circle cx="20.5" cy="10.8" r="2" fill="#7CE3D8" />
      <circle cx="11.8" cy="20.5" r="1.8" fill="#FFFDFB" fillOpacity="0.85" />
    </svg>
  )
}

/** Notifications & Reminders Bell */
export function BellColorIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFC35E', '#F57224']} />
      <circle cx="16" cy="25.5" r="3" fill="#F57224" />
      <path
        d="M16 4.5C11.1 4.5 7.5 8.3 7.5 13.2V17.4L5.5 20.2C4.9 21.1 5.5 22.4 6.7 22.4H25.3C26.5 22.4 27.1 21.1 26.5 20.2L24.5 17.4V13.2C24.5 8.3 20.9 4.5 16 4.5Z"
        fill={`url(#${id})`}
      />
      <path
        d="M11.6 12.8C11.6 10.5 13 8.8 14.8 8.3"
        stroke="#FFFDFB"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeOpacity="0.9"
      />
    </svg>
  )
}

/** Gift Box Notification */
export function GiftColorIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FF88B6', '#E63D7C']} />
      <path
        d="M12.2 10.5C9.8 10.5 8.5 8.9 9 7.2C9.5 5.4 11.8 5 13.6 6.6L16 9L18.4 6.6C20.2 5 22.5 5.4 23 7.2C23.5 8.9 22.2 10.5 19.8 10.5"
        stroke="#FF88B6"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="4.5" y="10" width="23" height="6.2" rx="3" fill={`url(#${id})`} />
      <rect x="6.5" y="15.5" width="19" height="12" rx="4" fill={`url(#${id})`} />
      <rect x="14.4" y="10" width="3.2" height="17.5" rx="1" fill="#FFFDFB" fillOpacity="0.92" />
    </svg>
  )
}

/** Deal / Promo Tag */
export function DealTagColorIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFD85E', '#F08C14']} />
      <path
        d="M5.5 7.5C5.5 5.8 6.8 4.5 8.5 4.5H15.6C16.4 4.5 17.2 4.8 17.8 5.4L26.8 14.4C28 15.6 28 17.5 26.8 18.7L18.7 26.8C17.5 28 15.6 28 14.4 26.8L5.4 17.8C4.8 17.2 4.5 16.4 4.5 15.6V8.5C4.5 7.9 5.5 7.5 5.5 7.5Z"
        fill={`url(#${id})`}
      />
      <circle cx="11.2" cy="11.2" r="2.3" fill="#FFFDFB" />
      <path
        d="M14.5 18.5L18.5 14.5"
        stroke="#FFFDFB"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeOpacity="0.88"
      />
    </svg>
  )
}

/** Broadcast / News Megaphone */
export function MegaphoneColorIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFA16B', '#F0533A']} />
      <rect x="8.5" y="17.5" width="4" height="8" rx="2" transform="rotate(-12 8.5 17.5)" fill="#F0533A" />
      <path
        d="M6.5 12.2C5.1 12.6 4.2 13.8 4.2 15.3C4.2 16.8 5.1 18 6.5 18.4L21.5 23.2C23.1 23.7 24.8 22.5 24.8 20.8V9.8C24.8 8.1 23.1 6.9 21.5 7.4L6.5 12.2Z"
        fill={`url(#${id})`}
      />
      <path
        d="M27.2 12.8C28.1 14.2 28.1 16.4 27.2 17.8"
        stroke="#FFA16B"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M11 14.2L18.5 11.8"
        stroke="#FFFDFB"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
    </svg>
  )
}

/** Saved Collections Star */
export function StarCollectionIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFE26A', '#F59E0B']} />
      <path
        d="M14.7 4.4C15.2 3.3 16.8 3.3 17.3 4.4L20.1 10.2C20.3 10.6 20.7 10.9 21.2 11L27.5 11.9C28.7 12.1 29.2 13.6 28.3 14.4L23.8 18.8C23.4 19.2 23.3 19.7 23.4 20.1L24.4 26.4C24.6 27.6 23.3 28.5 22.3 28L16.7 25C16.2 24.8 15.8 24.8 15.3 25L9.7 28C8.7 28.5 7.4 27.6 7.6 26.4L8.6 20.1C8.7 19.7 8.6 19.2 8.2 18.8L3.7 14.4C2.8 13.6 3.3 12.1 4.5 11.9L10.8 11C11.3 10.9 11.7 10.6 11.9 10.2L14.7 4.4Z"
        fill={`url(#${id})`}
      />
      <circle cx="14.5" cy="13.5" r="1.6" fill="#FFFDFB" fillOpacity="0.85" />
    </svg>
  )
}

/** My Posts Diary Card */
export function PostNoteColorIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFBE6B', '#F57A2B']} />
      <rect x="5.5" y="4" width="21" height="24" rx="6" fill={`url(#${id})`} />
      <rect x="10" y="10.5" width="12" height="2.4" rx="1.2" fill="#FFFDFB" />
      <rect x="10" y="15.2" width="12" height="2.4" rx="1.2" fill="#FFFDFB" fillOpacity="0.9" />
      <rect x="10" y="19.9" width="7.5" height="2.4" rx="1.2" fill="#FFFDFB" fillOpacity="0.82" />
    </svg>
  )
}

/** Birthday Cake Pill Icon */
export function BirthdayCakeColorIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FF92BA', '#EC487F']} />
      {/* Candle flame */}
      <path d="M16 4C16 4 13.8 6.4 13.8 8C13.8 9.2 14.8 10.2 16 10.2C17.2 10.2 18.2 9.2 18.2 8C18.2 6.4 16 4 16 4Z" fill="#FFD166" />
      <rect x="14.9" y="9.8" width="2.2" height="3.8" rx="1" fill="#FFFDFB" />
      {/* Cake body */}
      <rect x="5" y="13" width="22" height="14" rx="5" fill={`url(#${id})`} />
      {/* Frosting wave */}
      <path
        d="M5 17.2C7 17.2 7.5 19.2 9.5 19.2C11.5 19.2 12 17.2 14 17.2C16 17.2 16.5 19.2 18.5 19.2C20.5 19.2 21 17.2 23 17.2C25 17.2 25.5 19.2 27 19.2"
        stroke="#FFFDFB"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Comment / Reply Chat Bubble */
export function CommentBubbleColorIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#73E3D8', '#24A69A']} />
      <path
        d="M16 4.5C9.4 4.5 4 9.1 4 14.8C4 17.6 5.3 20.1 7.4 22L6.2 26.5C6 27.3 6.8 27.9 7.5 27.5L12.1 24.9C13.3 25.2 14.6 25.4 16 25.4C22.6 25.4 28 20.8 28 14.8C28 9.1 22.6 4.5 16 4.5Z"
        fill={`url(#${id})`}
      />
      <circle cx="11.2" cy="15" r="1.6" fill="#FFFDFB" />
      <circle cx="16" cy="15" r="1.6" fill="#FFFDFB" />
      <circle cx="20.8" cy="15" r="1.6" fill="#FFFDFB" />
    </svg>
  )
}

/** New Follower Pet-Friend Icon */
export function FollowerColorIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#FFA95E', '#F06A22']} />
      <circle cx="16" cy="16" r="13" fill={`url(#${id})`} />
      <circle cx="14.5" cy="12.5" r="3.4" fill="#FFFDFB" />
      <path
        d="M9.2 21.8C9.8 18.9 11.9 17.5 14.5 17.5C17.1 17.5 19.2 18.9 19.8 21.8"
        fill="#FFFDFB"
      />
      <path
        d="M21.8 12.2V16.8M19.5 14.5H24.1"
        stroke="#FFFDFB"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  )
}

/* ==========================================================================
   5. Active Filled Navigation Icons (PetDesk Warm Orange-Coral Gradient)
   ========================================================================== */

const ACTIVE_NAV_GRADIENT = ['#FFA84C', '#F26B21'] as const

/** Active Community Tab — Filled rounded chat bubble with white heart */
export function NavCommunityActiveIcon({
  className = 'h-5 w-5',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={ACTIVE_NAV_GRADIENT} />
      <path
        d="M16 4C9.2 4 3.8 8.8 3.8 14.8C3.8 17.7 5.1 20.3 7.2 22.2L6.1 26.8C5.9 27.6 6.7 28.2 7.5 27.8L12.2 25.1C13.4 25.4 14.7 25.6 16 25.6C22.8 25.6 28.2 20.8 28.2 14.8C28.2 8.8 22.8 4 16 4Z"
        fill={`url(#${id})`}
      />
      <path
        d="M16 20.2C15.8 20.2 15.5 20.1 15.3 19.9C13 18.1 10.8 16.2 10.8 13.7C10.8 12 12.1 10.8 13.7 10.8C14.7 10.8 15.5 11.3 16 12C16.5 11.3 17.3 10.8 18.3 10.8C19.9 10.8 21.2 12 21.2 13.7C21.2 16.2 19 18.1 16.7 19.9C16.5 20.1 16.2 20.2 16 20.2Z"
        fill="#FFFDFB"
      />
    </svg>
  )
}

/** Active Calendar Tab — Filled rounded calendar displaying today's day number */
export function NavCalendarActiveIcon({
  className = 'h-5 w-5',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  const dayNumber = new Date().getDate()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={ACTIVE_NAV_GRADIENT} />
      <rect x="9.2" y="3.2" width="3" height="5.5" rx="1.5" fill="#FFBE73" />
      <rect x="19.8" y="3.2" width="3" height="5.5" rx="1.5" fill="#FFBE73" />
      <rect x="4" y="6" width="24" height="22" rx="7" fill={`url(#${id})`} />
      <text
        x="16"
        y="21.5"
        textAnchor="middle"
        fill="#FFFDFB"
        fontSize="12.5"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {dayNumber}
      </text>
    </svg>
  )
}

/** Active Growth Gallery Tab — Filled rounded photo card with sun & hills */
export function NavGalleryActiveIcon({
  className = 'h-5 w-5',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={ACTIVE_NAV_GRADIENT} />
      <rect x="3.5" y="5" width="25" height="22" rx="7" fill={`url(#${id})`} />
      <circle cx="11.5" cy="12" r="2.5" fill="#FFFDFB" />
      <path
        d="M7.8 22.8L13.2 16.8C13.9 16 15.1 16 15.8 16.8L18.4 19.7L20.5 17.5C21.2 16.8 22.3 16.8 23 17.5L25.4 20.2C25.8 21.8 24.5 23.2 22.8 23.2H9.2C8.4 23.2 7.8 23 7.8 22.8Z"
        fill="#FFFDFB"
        fillOpacity="0.94"
      />
    </svg>
  )
}

/** Active Messages Tab — Filled rounded speech bubble with 3 soft message dots */
export function NavMessagesActiveIcon({
  className = 'h-5 w-5',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={ACTIVE_NAV_GRADIENT} />
      <path
        d="M16 4C9.2 4 3.8 8.8 3.8 14.8C3.8 17.7 5.1 20.3 7.2 22.2L6.1 26.8C5.9 27.6 6.7 28.2 7.5 27.8L12.2 25.1C13.4 25.4 14.7 25.6 16 25.6C22.8 25.6 28.2 20.8 28.2 14.8C28.2 8.8 22.8 4 16 4Z"
        fill={`url(#${id})`}
      />
      <circle cx="11" cy="14.8" r="1.75" fill="#FFFDFB" />
      <circle cx="16" cy="14.8" r="1.75" fill="#FFFDFB" />
      <circle cx="21" cy="14.8" r="1.75" fill="#FFFDFB" />
    </svg>
  )
}

/** Active My Pets Tab — Filled rounded warm paw badge */
export function NavMyPetsActiveIcon({
  className = 'h-5 w-5',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={ACTIVE_NAV_GRADIENT} />
      <rect x="3.5" y="3.5" width="25" height="25" rx="8" fill={`url(#${id})`} />
      <circle cx="11.4" cy="12.6" r="2.1" fill="#FFFDFB" />
      <circle cx="16" cy="10.4" r="2.2" fill="#FFFDFB" />
      <circle cx="20.6" cy="12.6" r="2.1" fill="#FFFDFB" />
      <path
        d="M16 14.8C13.1 14.8 10.6 17.2 10.6 19.8C10.6 21.5 12 22.6 13.7 22.6C14.7 22.6 15.3 22.1 16 22.1C16.7 22.1 17.3 22.6 18.3 22.6C20 22.6 21.4 21.5 21.4 19.8C21.4 17.2 18.9 14.8 16 14.8Z"
        fill="#FFFDFB"
      />
    </svg>
  )
}

/** Active Profile Tab — Filled rounded cute pet-ear profile badge */
export function NavProfileActiveIcon({
  className = 'h-5 w-5',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={ACTIVE_NAV_GRADIENT} />
      {/* Subtle cute pet-eared circular badge */}
      <circle cx="9.2" cy="8.8" r="4.2" fill={`url(#${id})`} />
      <circle cx="22.8" cy="8.8" r="4.2" fill={`url(#${id})`} />
      <circle cx="16" cy="17.2" r="11.5" fill={`url(#${id})`} />
      <circle cx="16" cy="14.2" r="3.4" fill="#FFFDFB" />
      <path
        d="M10.4 23.2C11.1 20.2 13.3 18.8 16 18.8C18.7 18.8 20.9 20.2 21.6 23.2C20 24.5 18.1 25.2 16 25.2C13.9 25.2 12 24.5 10.4 23.2Z"
        fill="#FFFDFB"
      />
    </svg>
  )
}

/** Language Globe (Profile Language Settings) — Mint-teal candy globe with crisp latitude/longitude arcs */
export function GlobeColorIcon({
  className = 'h-6 w-6',
  accentColor,
  'aria-hidden': ariaHidden = true,
}: PetColorIconProps) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <CandyGradientDef id={id} accentColor={accentColor} fallback={['#78DDD4', '#2AA89E']} />
      <circle cx="16" cy="16" r="12" fill={`url(#${id})`} />
      <ellipse cx="16" cy="16" rx="5.5" ry="11.4" stroke="#FFFDFB" strokeWidth="1.9" strokeOpacity="0.92" />
      <path d="M5.2 12.2H26.8" stroke="#FFFDFB" strokeWidth="1.9" strokeLinecap="round" strokeOpacity="0.92" />
      <path d="M5.2 19.8H26.8" stroke="#FFFDFB" strokeWidth="1.9" strokeLinecap="round" strokeOpacity="0.92" />
    </svg>
  )
}
