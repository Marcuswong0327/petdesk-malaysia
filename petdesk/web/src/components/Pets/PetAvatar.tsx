import { useId } from 'react'
import {
  getBgPalette,
  getCoatPalette,
  hasCustomPetAvatar,
  isHttpAvatarUrl,
  resolveMochiConfig,
  type MochiAccessory,
  type MochiAvatarConfig,
  type MochiCoatPalette,
  type MochiEars,
  type MochiFace,
  type MochiPattern,
} from '../../lib/mochiAvatar'
import { PetSpeciesEmoji } from '../Icons/PetEmoji'

export type PetAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl'

const SIZE_CLASSES: Record<PetAvatarSize, string> = {
  xs: 'h-5 w-5',
  sm: 'h-7 w-7',
  md: 'h-10 w-10',
  lg: 'h-14 w-14',
  xl: 'h-20 w-20',
  '2xl': 'h-28 w-28',
}

const SHAPE_CLASSES = {
  squircle: 'rounded-2xl',
  rounded: 'rounded-xl',
  circle: 'rounded-full',
} as const

const INK = '#2E2220'
const BODY_PATH =
  'M 50 29 C 68 29, 80 39, 82 56 C 84 73, 73 85, 50 85 C 27 85, 16 73, 18 56 C 20 39, 32 29, 50 29 Z'

function renderEars(ears: MochiEars, coat: MochiCoatPalette) {
  switch (ears) {
    case 'cat':
      return (
        <g>
          {/* Left cat ear */}
          <path
            d="M25 46 C19 28 23 17 32 20 C38 22 42 30 44 36 Z"
            fill={coat.main}
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M27.5 40 C24.5 30 27 24 32 26 C35.5 27.5 38 32 39.5 35.5 Z" fill={coat.innerEar} />
          {/* Right cat ear */}
          <path
            d="M75 46 C81 28 77 17 68 20 C62 22 58 30 56 36 Z"
            fill={coat.main}
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M72.5 40 C75.5 30 73 24 68 26 C64.5 27.5 62 32 60.5 35.5 Z" fill={coat.innerEar} />
        </g>
      )

    case 'dog':
      return (
        <g>
          {/* Left floppy dog ear */}
          <path
            d="M26 42 C13 43 9 59 12 70 C14.5 78 23 78 26 68 C28 61 28 50 28 44 Z"
            fill={coat.shadow}
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Right floppy dog ear */}
          <path
            d="M74 42 C87 43 91 59 88 70 C85.5 78 77 78 74 68 C72 61 72 50 72 44 Z"
            fill={coat.shadow}
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </g>
      )

    case 'shiba':
      return (
        <g>
          {/* Perky Shiba/Corgi ears */}
          <path
            d="M22 48 C15 29 21 15 33 21 C40 24.5 43 32 45 36 Z"
            fill={coat.main}
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M25.5 42 C21.5 31 25 23.5 32 26.5 C36 28.5 38.5 33 40 36 Z" fill="#FFF4E6" />
          <path
            d="M78 48 C85 29 79 15 67 21 C60 24.5 57 32 55 36 Z"
            fill={coat.main}
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M74.5 42 C78.5 31 75 23.5 68 26.5 C64 28.5 61.5 33 60 36 Z" fill="#FFF4E6" />
        </g>
      )

    case 'bunny':
      return (
        <g>
          {/* Tall left bunny ear */}
          <path
            d="M34 38 C27 21 30 7 38 9 C45 10.5 45 24 44 35 Z"
            fill={coat.main}
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M36 33 C32.5 22 34 14 38 15 C41.5 16 41.5 24 41 32 Z" fill={coat.innerEar} />
          {/* Slightly tilted right bunny ear */}
          <path
            d="M56 35 C58 21 67 9 75 13 C82 17 75 30 66 40 Z"
            fill={coat.main}
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M60 33 C62 23 68 16 72 18.5 C75.5 20.5 71 28 65 35 Z" fill={coat.innerEar} />
        </g>
      )

    case 'hamster':
      return (
        <g>
          {/* Chubby round hamster/teddy ears */}
          <circle cx="27" cy="34" r="10.5" fill={coat.main} stroke={INK} strokeWidth="2.4" />
          <circle cx="27.5" cy="34.5" r="5.5" fill={coat.innerEar} />
          <circle cx="73" cy="34" r="10.5" fill={coat.main} stroke={INK} strokeWidth="2.4" />
          <circle cx="72.5" cy="34.5" r="5.5" fill={coat.innerEar} />
        </g>
      )

    case 'bird':
      return (
        <g>
          {/* Cute twin head feather tuft */}
          <path
            d="M46 31 C42 19 49 13 53 21 C57 14 65 18 59 31 Z"
            fill={coat.main}
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Little puffy side wings */}
          <path
            d="M20 56 C10 56 9 67 16 72 C20 74.5 24 72 24 66 Z"
            fill={coat.shadow}
            stroke={INK}
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M80 56 C90 56 91 67 84 72 C80 74.5 76 72 76 66 Z"
            fill={coat.shadow}
            stroke={INK}
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
        </g>
      )
  }
}

function renderPattern(pattern: MochiPattern, coat: MochiCoatPalette) {
  switch (pattern) {
    case 'solid':
      return (
        <ellipse
          cx="50"
          cy="76"
          rx="22"
          ry="11"
          fill={coat.highlight}
          opacity="0.35"
        />
      )

    case 'tabby':
      return (
        <g fill={coat.stripe} opacity="0.72">
          {/* Forehead tabby stripes */}
          <rect x="47.5" y="27" width="5" height="13" rx="2.5" />
          <rect x="39.5" y="28.5" width="4.5" height="10.5" rx="2.25" transform="rotate(-10 41.5 34)" />
          <rect x="56" y="28.5" width="4.5" height="10.5" rx="2.25" transform="rotate(10 58 34)" />
          {/* Cheek tabby marks */}
          <rect x="16" y="54" width="10" height="3.2" rx="1.6" />
          <rect x="15.5" y="60.5" width="9" height="3" rx="1.5" />
          <rect x="74" y="54" width="10" height="3.2" rx="1.6" />
          <rect x="75.5" y="60.5" width="9" height="3" rx="1.5" />
        </g>
      )

    case 'tuxedo':
      return (
        <g>
          {/* Soft cream muzzle & belly bib */}
          <path
            d="M32 86 C32 68 41 62 50 62 C59 62 68 68 68 86 Z"
            fill="#FFFDF9"
            opacity="0.92"
          />
          <ellipse cx="50" cy="64" rx="12" ry="8.5" fill="#FFFDF9" opacity="0.92" />
        </g>
      )

    case 'calico':
      return (
        <g>
          {/* Warm tangerine patch top-left */}
          <ellipse cx="29" cy="38" rx="17" ry="13" fill="#F5842B" opacity="0.82" />
          {/* Deep espresso patch right cheek */}
          <ellipse cx="75" cy="63" rx="14" ry="12" fill="#5D4037" opacity="0.72" />
          {/* Soft cream muzzle */}
          <ellipse cx="50" cy="68" rx="15" ry="11" fill="#FFFBF4" opacity="0.62" />
        </g>
      )

    case 'spotted':
      return (
        <g fill={coat.stripe} opacity="0.65">
          <ellipse cx="32" cy="48" rx="10" ry="8.5" transform="rotate(-14 32 48)" />
          <circle cx="71" cy="44" r="7" />
          <ellipse cx="69" cy="72" rx="9" ry="6.5" transform="rotate(16 69 72)" />
          <circle cx="26" cy="70" r="5" />
        </g>
      )

    case 'shiba':
      return (
        <g>
          {/* Classic Shiba/Corgi cream cheeks & chin mask */}
          <path
            d="M17 64 C24 57 36 57 44 63 C47 60 53 60 56 63 C64 57 76 57 83 64 L83 87 L17 87 Z"
            fill="#FFF7EB"
            opacity="0.92"
          />
          {/* Iconic little Shiba eyebrow dots */}
          <ellipse cx="38" cy="45" rx="3.4" ry="2.2" fill="#FFF7EB" opacity="0.95" />
          <ellipse cx="62" cy="45" rx="3.4" ry="2.2" fill="#FFF7EB" opacity="0.95" />
        </g>
      )
  }
}

function renderFace(face: MochiFace, isBird: boolean) {
  const nose = isBird ? (
    <path
      d="M46.5 60 L53.5 60 L50 65.5 Z"
      fill="#F59E0B"
      stroke={INK}
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  ) : (
    <ellipse cx="50" cy="60.5" rx="2.6" ry="1.8" fill={INK} />
  )

  switch (face) {
    case 'happy':
      return (
        <g>
          {/* Glossy cute eyes */}
          <circle cx="38" cy="54.5" r="4.1" fill={INK} />
          <circle cx="39.4" cy="53" r="1.5" fill="#FFFFFF" />
          <circle cx="36.6" cy="56" r="0.7" fill="#FFFFFF" />
          <circle cx="62" cy="54.5" r="4.1" fill={INK} />
          <circle cx="63.4" cy="53" r="1.5" fill="#FFFFFF" />
          <circle cx="60.6" cy="56" r="0.7" fill="#FFFFFF" />
          {nose}
          {/* Cute :3 smile */}
          <path
            d="M43.5 63.5 Q46.8 67.5 50 63.5 Q53.2 67.5 56.5 63.5"
            fill="none"
            stroke={INK}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )

    case 'joy':
      return (
        <g>
          {/* Happy ^ ^ curved eyes */}
          <path
            d="M33.5 55.5 Q38 49.5 42.5 55.5"
            fill="none"
            stroke={INK}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M57.5 55.5 Q62 49.5 66.5 55.5"
            fill="none"
            stroke={INK}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {nose}
          {/* Big open happy mouth */}
          <path
            d="M44 63 Q50 64.5 56 63 C56 69.5 44 69.5 44 63 Z"
            fill="#E85D75"
            stroke={INK}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        </g>
      )

    case 'blep':
      return (
        <g>
          <circle cx="38" cy="54" r="4.1" fill={INK} />
          <circle cx="39.4" cy="52.6" r="1.5" fill="#FFFFFF" />
          <circle cx="62" cy="54" r="4.1" fill={INK} />
          <circle cx="63.4" cy="52.6" r="1.5" fill="#FFFFFF" />
          {nose}
          {/* Playful tongue blep */}
          <path
            d="M47 64.2 C47 71.5 53 71.5 53 64.2 Z"
            fill="#F4728D"
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M43.5 63.2 Q46.8 66.8 50 63.2 Q53.2 66.8 56.5 63.2"
            fill="none"
            stroke={INK}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </g>
      )

    case 'sleepy':
      return (
        <g>
          {/* Cozy closed u u eyes */}
          <path
            d="M33.5 54 Q38 59 42.5 54"
            fill="none"
            stroke={INK}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M57.5 54 Q62 59 66.5 54"
            fill="none"
            stroke={INK}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {nose}
          <path
            d="M46.5 64.5 Q50 67.2 53.5 64.5"
            fill="none"
            stroke={INK}
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Subtle sleep bubble */}
          <circle cx="69" cy="64" r="3" fill="#E0F2FE" stroke="#7DD3FC" strokeWidth="1.2" opacity="0.9" />
        </g>
      )

    case 'sparkle':
      return (
        <g>
          {/* Big shiny starry eyes */}
          <circle cx="38" cy="54" r="4.8" fill={INK} />
          <path d="M38 50.6 L38.9 53.1 L41.4 54 L38.9 54.9 L38 57.4 L37.1 54.9 L34.6 54 L37.1 53.1 Z" fill="#FFFFFF" />
          <circle cx="62" cy="54" r="4.8" fill={INK} />
          <path d="M62 50.6 L62.9 53.1 L65.4 54 L62.9 54.9 L62 57.4 L61.1 54.9 L58.6 54 L61.1 53.1 Z" fill="#FFFFFF" />
          {nose}
          <path
            d="M44.5 63.5 Q50 68.5 55.5 63.5"
            fill="none"
            stroke={INK}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>
      )

    case 'grumpy':
      return (
        <g>
          {/* Cute furrowed brows + pouty mouth */}
          <path
            d="M33.5 51.5 L42.5 54"
            stroke={INK}
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M66.5 51.5 L57.5 54"
            stroke={INK}
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <circle cx="38.2" cy="56.2" r="3.2" fill={INK} />
          <circle cx="39.2" cy="55.1" r="1.1" fill="#FFFFFF" />
          <circle cx="61.8" cy="56.2" r="3.2" fill={INK} />
          <circle cx="62.8" cy="55.1" r="1.1" fill="#FFFFFF" />
          {nose}
          <path
            d="M46 66 Q50 63.2 54 66"
            fill="none"
            stroke={INK}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </g>
      )

    case 'derp':
      return (
        <g>
          {/* Googly wide white eyes looking playfully */}
          <circle cx="38" cy="54" r="5.3" fill="#FFFFFF" stroke={INK} strokeWidth="2" />
          <circle cx="39.8" cy="53.6" r="2.3" fill={INK} />
          <circle cx="62" cy="54" r="5.3" fill="#FFFFFF" stroke={INK} strokeWidth="2" />
          <circle cx="60.4" cy="54.8" r="2.3" fill={INK} />
          {nose}
          <path
            d="M45 64.5 Q50 67.5 55 64.5"
            fill="none"
            stroke={INK}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </g>
      )

    case 'love':
      return (
        <g>
          {/* Coral heart eyes */}
          <path
            d="M38 58.2 C38 58.2 32.8 55 32.8 52.1 C32.8 50.3 34.2 49.2 35.8 49.2 C36.9 49.2 37.6 49.8 38 50.6 C38.4 49.8 39.1 49.2 40.2 49.2 C41.8 49.2 43.2 50.3 43.2 52.1 C43.2 55 38 58.2 38 58.2 Z"
            fill="#E85D75"
            stroke={INK}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M62 58.2 C62 58.2 56.8 55 56.8 52.1 C56.8 50.3 58.2 49.2 59.8 49.2 C60.9 49.2 61.6 49.8 62 50.6 C62.4 49.8 63.1 49.2 64.2 49.2 C65.8 49.2 67.2 50.3 67.2 52.1 C67.2 55 62 58.2 62 58.2 Z"
            fill="#E85D75"
            stroke={INK}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {nose}
          <path
            d="M44 63.8 Q47 67.5 50 63.8 Q53 67.5 56 63.8"
            fill="none"
            stroke={INK}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </g>
      )
  }
}

function renderAccessory(accessory: MochiAccessory) {
  switch (accessory) {
    case 'none':
      return null

    case 'bell':
      return (
        <g>
          {/* Red collar + golden jingle bell */}
          <path
            d="M32 79.5 Q50 86.5 68 79.5"
            fill="none"
            stroke="#E85D75"
            strokeWidth="4.4"
            strokeLinecap="round"
          />
          <path
            d="M32 79.5 Q50 86.5 68 79.5"
            fill="none"
            stroke={INK}
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.28"
          />
          <circle cx="50" cy="84.5" r="4.8" fill="#F6CE5B" stroke={INK} strokeWidth="1.8" />
          <circle cx="48.5" cy="83" r="1.2" fill="#FFFBEB" />
          <line x1="47.2" y1="86" x2="52.8" y2="86" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
        </g>
      )

    case 'bandana':
      return (
        <g>
          {/* PetDesk mint bandana */}
          <path
            d="M34 78.5 Q50 84 66 78.5 L50 93.5 Z"
            fill="#66C5BD"
            stroke={INK}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="85.5" r="2" fill="#FFFFFF" opacity="0.85" />
          <circle cx="44" cy="83" r="1.3" fill="#FFFFFF" opacity="0.7" />
          <circle cx="56" cy="83" r="1.3" fill="#FFFFFF" opacity="0.7" />
        </g>
      )

    case 'bowtie':
      return (
        <g>
          <path
            d="M49 83 L39 78.5 L39 87.5 Z"
            fill="#F5842B"
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M51 83 L61 78.5 L61 87.5 Z"
            fill="#F5842B"
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="83" r="3" fill="#F6CE5B" stroke={INK} strokeWidth="1.8" />
        </g>
      )

    case 'leaf':
      return (
        <g>
          {/* Cute sprout leaf on top of head */}
          <path d="M50 30 Q50 22 52 17" fill="none" stroke="#3F8F5B" strokeWidth="2.2" strokeLinecap="round" />
          <path
            d="M51 22 C43 22 39 16 44 13 C48 11 52 15 51 22 Z"
            fill="#6BCB77"
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M52 20 C59 19 63 13 58 10 C54 8.5 51 13 52 20 Z"
            fill="#88DF8E"
            stroke={INK}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </g>
      )

    case 'flower':
      return (
        <g transform="translate(69 34)">
          <circle cx="0" cy="-5.2" r="3.6" fill="#FFFDF9" stroke={INK} strokeWidth="1.3" />
          <circle cx="5" cy="-1.6" r="3.6" fill="#FFFDF9" stroke={INK} strokeWidth="1.3" />
          <circle cx="3.1" cy="4.2" r="3.6" fill="#FFFDF9" stroke={INK} strokeWidth="1.3" />
          <circle cx="-3.1" cy="4.2" r="3.6" fill="#FFFDF9" stroke={INK} strokeWidth="1.3" />
          <circle cx="-5" cy="-1.6" r="3.6" fill="#FFFDF9" stroke={INK} strokeWidth="1.3" />
          <circle cx="0" cy="0" r="3.3" fill="#F6CE5B" stroke={INK} strokeWidth="1.3" />
        </g>
      )

    case 'star':
      return (
        <path
          d="M30 27 L32.1 31.3 L36.9 32 L33.4 35.3 L34.2 40 L30 37.8 L25.8 40 L26.6 35.3 L23.1 32 L27.9 31.3 Z"
          fill="#F6CE5B"
          stroke={INK}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      )

    case 'glasses':
      return (
        <g>
          <circle
            cx="38"
            cy="54.5"
            r="9.2"
            fill="#FFFFFF"
            fillOpacity="0.16"
            stroke="#5C4033"
            strokeWidth="2.3"
          />
          <circle
            cx="62"
            cy="54.5"
            r="9.2"
            fill="#FFFFFF"
            fillOpacity="0.16"
            stroke="#5C4033"
            strokeWidth="2.3"
          />
          <path d="M47.2 54.5 Q50 52.5 52.8 54.5" fill="none" stroke="#5C4033" strokeWidth="2.3" />
          <line x1="28.8" y1="53.5" x2="21.5" y2="51.5" stroke="#5C4033" strokeWidth="2" strokeLinecap="round" />
          <line x1="71.2" y1="53.5" x2="78.5" y2="51.5" stroke="#5C4033" strokeWidth="2" strokeLinecap="round" />
        </g>
      )
  }
}

export interface MochiAvatarSvgProps {
  config: MochiAvatarConfig
  className?: string
  title?: string
}

export function MochiAvatarSvg({ config, className = 'h-full w-full', title }: MochiAvatarSvgProps) {
  const uid = useId().replace(/:/g, '')
  const bgGradId = `mochi-bg-${uid}`
  const bodyGradId = `mochi-body-${uid}`
  const bodyClipId = `mochi-clip-${uid}`

  const coat = getCoatPalette(config.coat)
  const bg = getBgPalette(config.bg)

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        <linearGradient id={bgGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={bg.from} />
          <stop offset="100%" stopColor={bg.to} />
        </linearGradient>
        <radialGradient id={bodyGradId} cx="42%" cy="34%" r="68%">
          <stop offset="0%" stopColor={coat.highlight} />
          <stop offset="58%" stopColor={coat.main} />
          <stop offset="100%" stopColor={coat.shadow} />
        </radialGradient>
        <clipPath id={bodyClipId}>
          <path d={BODY_PATH} />
        </clipPath>
      </defs>

      {/* Soft Gradient Backdrop */}
      <rect width="100" height="100" fill={`url(#${bgGradId})`} />

      {/* Subtle ambient background dots */}
      <circle cx="15" cy="18" r="2.2" fill={bg.sparkle} opacity={bg.isDark ? 0.55 : 0.45} />
      <circle cx="86" cy="22" r="2.8" fill={bg.sparkle} opacity={bg.isDark ? 0.5 : 0.4} />
      <circle cx="14" cy="82" r="1.8" fill={bg.sparkle} opacity={bg.isDark ? 0.4 : 0.35} />
      <circle cx="87" cy="79" r="2" fill={bg.sparkle} opacity={bg.isDark ? 0.45 : 0.35} />

      {/* Ground shadow */}
      <ellipse
        cx="50"
        cy="88"
        rx="25"
        ry="4.5"
        fill={bg.isDark ? '#000000' : '#3B2F2F'}
        opacity={bg.isDark ? 0.36 : 0.1}
      />

      {/* Back Ears Layer */}
      {renderEars(config.ears, coat)}

      {/* Plump Mochi Body */}
      <path d={BODY_PATH} fill={`url(#${bodyGradId})`} />

      {/* Clipped Coat Pattern Layer */}
      <g clipPath={`url(#${bodyClipId})`}>{renderPattern(config.pattern, coat)}</g>

      {/* Soft Glossy Mochi Highlight */}
      <ellipse
        cx="38"
        cy="39"
        rx="9.5"
        ry="4"
        transform="rotate(-18 38 39)"
        fill="#FFFFFF"
        opacity="0.28"
      />

      {/* Crisp Outer Mochi Contour */}
      <path
        d={BODY_PATH}
        fill="none"
        stroke={INK}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Rosy Cheeks */}
      <ellipse cx="29.5" cy="61.5" rx="5.2" ry="3" fill={coat.cheek} opacity="0.52" />
      <ellipse cx="70.5" cy="61.5" rx="5.2" ry="3" fill={coat.cheek} opacity="0.52" />

      {/* Expression Layer */}
      {renderFace(config.face, config.ears === 'bird')}

      {/* Accessory Layer */}
      {renderAccessory(config.accessory)}
    </svg>
  )
}

const EMOJI_INNER_CLASSES: Record<PetAvatarSize, string> = {
  xs: 'h-4 w-4',
  sm: 'h-5 w-5',
  md: 'h-6 w-6',
  lg: 'h-8 w-8',
  xl: 'h-11 w-11',
  '2xl': 'h-14 w-14',
}

export interface PetAvatarProps {
  pet?: {
    id?: string | null
    name?: string | null
    species?: string | null
    avatarUrl?: string | null
  } | null
  config?: MochiAvatarConfig
  size?: PetAvatarSize
  shape?: keyof typeof SHAPE_CLASSES
  fallback?: 'mochi' | 'emoji'
  className?: string
  ring?: boolean
}

export function PetAvatar({
  pet,
  config,
  size = 'md',
  shape = 'squircle',
  fallback = 'mochi',
  className = '',
  ring = false,
}: PetAvatarProps) {
  const sizeClass = SIZE_CLASSES[size]
  const shapeClass = SHAPE_CLASSES[shape]
  const ringClass = ring
    ? 'ring-2 ring-[var(--color-surface)] dark:ring-[var(--color-border)] shadow-xs'
    : ''

  if (!config && isHttpAvatarUrl(pet?.avatarUrl)) {
    return (
      <img
        src={pet!.avatarUrl!}
        alt={pet?.name ?? 'Pet avatar'}
        className={`${sizeClass} ${shapeClass} ${ringClass} shrink-0 object-cover ${className}`}
      />
    )
  }

  if (!config && fallback === 'emoji' && !hasCustomPetAvatar(pet?.avatarUrl)) {
    return (
      <span
        className={`${sizeClass} ${shapeClass} inline-flex shrink-0 items-center justify-center bg-[var(--color-cream-soft)] ${className}`}
      >
        <PetSpeciesEmoji species={pet?.species} className={`${EMOJI_INNER_CLASSES[size]} shrink-0`} />
      </span>
    )
  }

  const resolved = config ?? resolveMochiConfig(pet ?? {})

  return (
    <span
      className={`${sizeClass} ${shapeClass} ${ringClass} inline-flex shrink-0 overflow-hidden ${className}`}
    >
      <MochiAvatarSvg
        config={resolved}
        title={pet?.name ? `${pet.name} avatar` : undefined}
      />
    </span>
  )
}
