import { describe, expect, it } from 'vitest'
import {
  defaultMochiForPet,
  hasCustomPetAvatar,
  isHttpAvatarUrl,
  parseMochiAvatar,
  randomizeMochiAvatar,
  resolveMochiConfig,
  serializeMochiAvatar,
  type MochiAvatarConfig,
} from './mochiAvatar'

describe('mochiAvatar serialization & defaults', () => {
  it('round-trips a MochiAvatarConfig cleanly', () => {
    const config: MochiAvatarConfig = {
      ears: 'cat',
      coat: 'oyen',
      pattern: 'tabby',
      face: 'blep',
      accessory: 'bell',
      bg: 'mint',
    }
    const serialized = serializeMochiAvatar(config)
    expect(serialized).toBe('mochi:v1:cat:oyen:tabby:blep:bell:mint')
    expect(parseMochiAvatar(serialized)).toEqual(config)
  })

  it('returns null for invalid or non-mochi avatar URLs', () => {
    expect(parseMochiAvatar(null)).toBeNull()
    expect(parseMochiAvatar('')).toBeNull()
    expect(parseMochiAvatar('https://cdn.petdesk.my/cat.jpg')).toBeNull()
    expect(parseMochiAvatar('mochi:v1:dragon:oyen:tabby:happy:none:cream')).toBeNull()
    expect(parseMochiAvatar('mochi:v1:cat:oyen')).toBeNull()
  })

  it('detects HTTP(S) photo URLs and custom pet avatars cleanly', () => {
    expect(isHttpAvatarUrl('https://cdn.petdesk.my/pet.webp')).toBe(true)
    expect(isHttpAvatarUrl('mochi:v1:cat:oyen:tabby:happy:none:cream')).toBe(false)
    expect(isHttpAvatarUrl(null)).toBe(false)

    expect(hasCustomPetAvatar('mochi:v1:cat:oyen:tabby:happy:none:cream')).toBe(true)
    expect(hasCustomPetAvatar('https://cdn.petdesk.my/pet.webp')).toBe(true)
    expect(hasCustomPetAvatar(null)).toBe(false)
    expect(hasCustomPetAvatar('')).toBe(false)
    expect(hasCustomPetAvatar('invalid-value')).toBe(false)
  })

  it('produces deterministic species-aware defaults and fun name easter eggs', () => {
    const oyen1 = defaultMochiForPet({ id: 'pet-1', name: 'Oyen', species: 'Cat' })
    const oyen2 = defaultMochiForPet({ id: 'pet-1', name: 'Oyen', species: 'Cat' })
    expect(oyen1).toEqual(oyen2)
    expect(oyen1.ears).toBe('cat')
    expect(oyen1.coat).toBe('oyen')
    expect(oyen1.pattern).toBe('tabby')

    const mochi = defaultMochiForPet({ id: 'pet-2', name: 'Mochi', species: 'Rabbit' })
    expect(mochi.ears).toBe('bunny')
    expect(mochi.coat).toBe('mochi')

    const bird = defaultMochiForPet({ id: 'pet-3', name: 'Kiwi', species: 'Bird' })
    expect(bird.ears).toBe('bird')
    expect(bird.coat).toBe('matcha')
  })

  it('resolves saved Mochi URL over deterministic fallback', () => {
    const saved = 'mochi:v1:shiba:caramel:shiba:love:bandana:espresso'
    expect(
      resolveMochiConfig({ id: 'pet-9', name: 'Oyen', species: 'Cat', avatarUrl: saved }),
    ).toEqual({
      ears: 'shiba',
      coat: 'caramel',
      pattern: 'shiba',
      face: 'love',
      accessory: 'bandana',
      bg: 'espresso',
    })
  })

  it('randomizes into valid serializable configs', () => {
    for (let i = 0; i < 15; i += 1) {
      const cfg = randomizeMochiAvatar('Cat')
      expect(cfg.ears).toBe('cat')
      expect(parseMochiAvatar(serializeMochiAvatar(cfg))).toEqual(cfg)
    }
  })
})
