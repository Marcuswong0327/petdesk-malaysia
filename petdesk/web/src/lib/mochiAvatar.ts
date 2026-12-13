export const MOCHI_VERSION = 'v1' as const

export type MochiEars = 'cat' | 'dog' | 'shiba' | 'bunny' | 'hamster' | 'bird'
export type MochiCoat =
  | 'oyen'
  | 'cream'
  | 'caramel'
  | 'cocoa'
  | 'mochi'
  | 'sesame'
  | 'mist'
  | 'peach'
  | 'matcha'
  | 'taro'
export type MochiPattern = 'solid' | 'tabby' | 'tuxedo' | 'calico' | 'spotted' | 'shiba'
export type MochiFace =
  | 'happy'
  | 'joy'
  | 'blep'
  | 'sleepy'
  | 'sparkle'
  | 'grumpy'
  | 'derp'
  | 'love'
export type MochiAccessory =
  | 'none'
  | 'bell'
  | 'bandana'
  | 'bowtie'
  | 'leaf'
  | 'flower'
  | 'star'
  | 'glasses'
export type MochiBackground =
  | 'cream'
  | 'tangerine'
  | 'mint'
  | 'sunny'
  | 'blush'
  | 'sky'
  | 'lavender'
  | 'espresso'

export interface MochiAvatarConfig {
  ears: MochiEars
  coat: MochiCoat
  pattern: MochiPattern
  face: MochiFace
  accessory: MochiAccessory
  bg: MochiBackground
}

export interface MochiCoatPalette {
  id: MochiCoat
  label: string
  main: string
  highlight: string
  shadow: string
  innerEar: string
  stripe: string
  cheek: string
}

export interface MochiBgPalette {
  id: MochiBackground
  label: string
  from: string
  to: string
  sparkle: string
  isDark?: boolean
}

export const MOCHI_EARS_OPTIONS: ReadonlyArray<{ id: MochiEars; label: string }> = [
  { id: 'cat', label: 'Cat' },
  { id: 'dog', label: 'Floppy Dog' },
  { id: 'shiba', label: 'Shiba / Corgi' },
  { id: 'bunny', label: 'Bunny' },
  { id: 'hamster', label: 'Hamster' },
  { id: 'bird', label: 'Birdie' },
]

export const MOCHI_COAT_PALETTES: ReadonlyArray<MochiCoatPalette> = [
  {
    id: 'oyen',
    label: 'Oyen',
    main: '#F7923E',
    highlight: '#FFB56B',
    shadow: '#DE7120',
    innerEar: '#FFD4B0',
    stripe: '#C95A12',
    cheek: '#F26B7A',
  },
  {
    id: 'cream',
    label: 'Milk Tea',
    main: '#F5DFC2',
    highlight: '#FFF2DF',
    shadow: '#DFC09A',
    innerEar: '#F8B9BE',
    stripe: '#C49A6C',
    cheek: '#F28B95',
  },
  {
    id: 'caramel',
    label: 'Biscuit',
    main: '#E1A466',
    highlight: '#F3C28A',
    shadow: '#C48142',
    innerEar: '#F7C6B9',
    stripe: '#9E6129',
    cheek: '#EE7B82',
  },
  {
    id: 'cocoa',
    label: 'Cocoa',
    main: '#9D7059',
    highlight: '#B78971',
    shadow: '#7D533E',
    innerEar: '#E9B5B0',
    stripe: '#603B29',
    cheek: '#EE868E',
  },
  {
    id: 'mochi',
    label: 'Snow Mochi',
    main: '#FFFDF8',
    highlight: '#FFFFFF',
    shadow: '#EAE1D5',
    innerEar: '#FBC2C8',
    stripe: '#C7BBB0',
    cheek: '#F793A2',
  },
  {
    id: 'sesame',
    label: 'Sesame',
    main: '#7C757A',
    highlight: '#989196',
    shadow: '#5D565B',
    innerEar: '#E2ABB4',
    stripe: '#453F43',
    cheek: '#F08B9A',
  },
  {
    id: 'mist',
    label: 'Silver',
    main: '#BAC3CC',
    highlight: '#D6DEE6',
    shadow: '#99A5B2',
    innerEar: '#F5BCC4',
    stripe: '#758291',
    cheek: '#F28F9E',
  },
  {
    id: 'peach',
    label: 'Sakura',
    main: '#FBBAC0',
    highlight: '#FFD7DB',
    shadow: '#E5929B',
    innerEar: '#FFE5E8',
    stripe: '#D26E7B',
    cheek: '#E85D75',
  },
  {
    id: 'matcha',
    label: 'Matcha',
    main: '#8ED6CC',
    highlight: '#B5EAE2',
    shadow: '#68B8AE',
    innerEar: '#FBE0D4',
    stripe: '#499990',
    cheek: '#F28B97',
  },
  {
    id: 'taro',
    label: 'Taro',
    main: '#CAB8E8',
    highlight: '#E2D6F7',
    shadow: '#A790CF',
    innerEar: '#FAD3DF',
    stripe: '#856CB3',
    cheek: '#F088A3',
  },
]

export const MOCHI_PATTERN_OPTIONS: ReadonlyArray<{ id: MochiPattern; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'tabby', label: 'Tabby' },
  { id: 'tuxedo', label: 'Tuxedo' },
  { id: 'calico', label: 'Calico' },
  { id: 'spotted', label: 'Spotted' },
  { id: 'shiba', label: 'Shiba Mask' },
]

export const MOCHI_FACE_OPTIONS: ReadonlyArray<{ id: MochiFace; label: string }> = [
  { id: 'happy', label: 'Happy' },
  { id: 'joy', label: 'Joyful' },
  { id: 'blep', label: 'Blep' },
  { id: 'sleepy', label: 'Sleepy' },
  { id: 'sparkle', label: 'Sparkle' },
  { id: 'grumpy', label: 'Grumpy' },
  { id: 'derp', label: 'Goofy' },
  { id: 'love', label: 'Heart Eyes' },
]

export const MOCHI_ACCESSORY_OPTIONS: ReadonlyArray<{ id: MochiAccessory; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'bell', label: 'Bell Collar' },
  { id: 'bandana', label: 'Bandana' },
  { id: 'bowtie', label: 'Bowtie' },
  { id: 'leaf', label: 'Sprout' },
  { id: 'flower', label: 'Blossom' },
  { id: 'star', label: 'Star Clip' },
  { id: 'glasses', label: 'Glasses' },
]

export const MOCHI_BG_PALETTES: ReadonlyArray<MochiBgPalette> = [
  { id: 'cream', label: 'Cream', from: '#FFF6EB', to: '#F4E0C8', sparkle: '#E9B98A' },
  { id: 'tangerine', label: 'Apricot', from: '#FFF0E0', to: '#FFD7B2', sparkle: '#F59F56' },
  { id: 'mint', label: 'Mint', from: '#E6F9F6', to: '#C1ECE6', sparkle: '#66C5BD' },
  { id: 'sunny', label: 'Sunny', from: '#FFFBEB', to: '#FDE69A', sparkle: '#E5B22C' },
  { id: 'blush', label: 'Blush', from: '#FFF0F5', to: '#FAD0DF', sparkle: '#EC82A2' },
  { id: 'sky', label: 'Sky', from: '#ECF8FF', to: '#C4E6FD', sparkle: '#6EB5EA' },
  { id: 'lavender', label: 'Lilac', from: '#F5F0FF', to: '#DDD0FA', sparkle: '#A587E5' },
  {
    id: 'espresso',
    label: 'Night',
    from: '#382E29',
    to: '#211B18',
    sparkle: '#F6CE5B',
    isDark: true,
  },
]

const COAT_MAP = new Map(MOCHI_COAT_PALETTES.map((c) => [c.id, c]))
const BG_MAP = new Map(MOCHI_BG_PALETTES.map((b) => [b.id, b]))
const EARS_SET = new Set<string>(MOCHI_EARS_OPTIONS.map((o) => o.id))
const PATTERN_SET = new Set<string>(MOCHI_PATTERN_OPTIONS.map((o) => o.id))
const FACE_SET = new Set<string>(MOCHI_FACE_OPTIONS.map((o) => o.id))
const ACCESSORY_SET = new Set<string>(MOCHI_ACCESSORY_OPTIONS.map((o) => o.id))

export function getCoatPalette(coat: MochiCoat): MochiCoatPalette {
  return COAT_MAP.get(coat) ?? MOCHI_COAT_PALETTES[0]
}

export function getBgPalette(bg: MochiBackground): MochiBgPalette {
  return BG_MAP.get(bg) ?? MOCHI_BG_PALETTES[0]
}

export function serializeMochiAvatar(config: MochiAvatarConfig): string {
  return `mochi:${MOCHI_VERSION}:${config.ears}:${config.coat}:${config.pattern}:${config.face}:${config.accessory}:${config.bg}`
}

export function parseMochiAvatar(value?: string | null): MochiAvatarConfig | null {
  if (!value) return null
  const parts = value.trim().split(':')
  if (parts.length !== 8) return null
  const [prefix, version, ears, coat, pattern, face, accessory, bg] = parts
  if (prefix !== 'mochi' || version !== MOCHI_VERSION) return null
  if (
    !EARS_SET.has(ears) ||
    !COAT_MAP.has(coat as MochiCoat) ||
    !PATTERN_SET.has(pattern) ||
    !FACE_SET.has(face) ||
    !ACCESSORY_SET.has(accessory) ||
    !BG_MAP.has(bg as MochiBackground)
  ) {
    return null
  }
  return {
    ears: ears as MochiEars,
    coat: coat as MochiCoat,
    pattern: pattern as MochiPattern,
    face: face as MochiFace,
    accessory: accessory as MochiAccessory,
    bg: bg as MochiBackground,
  }
}

export function isHttpAvatarUrl(value?: string | null): boolean {
  if (!value) return false
  return /^https?:\/\//i.test(value.trim())
}

export function hasCustomPetAvatar(avatarUrl?: string | null): boolean {
  return Boolean(parseMochiAvatar(avatarUrl) || isHttpAvatarUrl(avatarUrl))
}

function hashSeed(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function defaultEarsForSpecies(species?: string | null, seedHash = 0): MochiEars {
  const normalized = (species ?? '').trim().toLowerCase()
  if (normalized === 'cat') return 'cat'
  if (normalized === 'rabbit') return 'bunny'
  if (normalized === 'bird') return 'bird'
  if (normalized === 'dog') return seedHash % 2 === 0 ? 'dog' : 'shiba'
  return 'hamster'
}

function pickHarmoniousBg(coat: MochiCoat, index: number): MochiBackground {
  const pool: MochiBackground[] =
    coat === 'mochi' || coat === 'cream'
      ? ['mint', 'sky', 'blush', 'lavender', 'tangerine', 'espresso']
      : coat === 'oyen' || coat === 'caramel'
        ? ['cream', 'mint', 'sky', 'sunny', 'lavender']
        : coat === 'peach'
          ? ['cream', 'mint', 'sky', 'sunny', 'espresso']
          : coat === 'matcha'
            ? ['cream', 'sunny', 'blush', 'tangerine', 'espresso']
            : coat === 'taro'
              ? ['cream', 'sunny', 'mint', 'blush', 'espresso']
              : ['cream', 'mint', 'sunny', 'tangerine', 'blush', 'sky']

  return pool[index % pool.length]
}

export function defaultMochiForPet(pet: {
  id?: string | null
  name?: string | null
  species?: string | null
}): MochiAvatarConfig {
  const nameRaw = (pet.name ?? '').trim().toLowerCase()
  const seed = `${pet.id ?? ''}:${nameRaw}:${(pet.species ?? 'dog').toLowerCase()}`
  const h = hashSeed(seed)

  const ears = defaultEarsForSpecies(pet.species, h)

  // Fun Malaysian & classic pet-name easter eggs
  let coat: MochiCoat = MOCHI_COAT_PALETTES[h % MOCHI_COAT_PALETTES.length].id
  let pattern: MochiPattern =
    ears === 'shiba'
      ? 'shiba'
      : ears === 'cat'
        ? (['tabby', 'calico', 'tuxedo', 'solid'] as const)[(h >>> 4) % 4]
        : (['solid', 'spotted', 'tuxedo'] as const)[(h >>> 4) % 3]

  if (/\b(oyen|ginger|orange|marmalade|garfield)\b/.test(nameRaw)) {
    coat = 'oyen'
    pattern = 'tabby'
  } else if (/\b(mochi|snow|snowy|milk|tofu|cloud|marshmallow)\b/.test(nameRaw)) {
    coat = 'mochi'
    pattern = 'solid'
  } else if (/\b(choco|chocolate|cocoa|brownie|mocha|kopi|milo)\b/.test(nameRaw)) {
    coat = 'cocoa'
    pattern = 'tuxedo'
  } else if (/\b(oreo|panda|sesame|shadow|blackie|luna)\b/.test(nameRaw)) {
    coat = 'sesame'
    pattern = 'tuxedo'
  } else if (/\b(matcha|kiwi|mint)\b/.test(nameRaw)) {
    coat = 'matcha'
    pattern = 'solid'
  }

  const facePool: MochiFace[] = ['happy', 'joy', 'blep', 'sparkle', 'sleepy']
  const face = facePool[(h >>> 8) % facePool.length]
  const accessoryPool: MochiAccessory[] = ['none', 'bell', 'bandana', 'bowtie', 'leaf', 'star']
  const accessory = accessoryPool[(h >>> 12) % accessoryPool.length]
  const bg = pickHarmoniousBg(coat, h >>> 16)

  return { ears, coat, pattern, face, accessory, bg }
}

export function resolveMochiConfig(pet: {
  id?: string | null
  name?: string | null
  species?: string | null
  avatarUrl?: string | null
}): MochiAvatarConfig {
  return parseMochiAvatar(pet.avatarUrl) ?? defaultMochiForPet(pet)
}

export function randomizeMochiAvatar(species?: string | null): MochiAvatarConfig {
  const rand = (max: number) => Math.floor(Math.random() * max)
  const ears = species
    ? defaultEarsForSpecies(species, rand(4))
    : MOCHI_EARS_OPTIONS[rand(MOCHI_EARS_OPTIONS.length)].id
  const coat = MOCHI_COAT_PALETTES[rand(MOCHI_COAT_PALETTES.length)].id
  const pattern = MOCHI_PATTERN_OPTIONS[rand(MOCHI_PATTERN_OPTIONS.length)].id
  const face = MOCHI_FACE_OPTIONS[rand(MOCHI_FACE_OPTIONS.length)].id
  const accessory = MOCHI_ACCESSORY_OPTIONS[rand(MOCHI_ACCESSORY_OPTIONS.length)].id
  const bg = pickHarmoniousBg(coat, rand(24))

  return { ears, coat, pattern, face, accessory, bg }
}
