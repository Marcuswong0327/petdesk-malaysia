import { describe, expect, it } from 'vitest'
import {
  isValidMochiAvatarUri,
  isValidPetAvatarUrl,
  petAvatarUrlSchema,
} from './petAvatar.js'

describe('petAvatar validation', () => {
  it('accepts valid mochi:v1 URIs across supported traits', () => {
    expect(isValidMochiAvatarUri('mochi:v1:cat:oyen:tabby:happy:bell:cream')).toBe(true)
    expect(isValidMochiAvatarUri('mochi:v1:bunny:mochi:solid:sleepy:flower:lavender')).toBe(true)
    expect(isValidMochiAvatarUri('mochi:v1:shiba:caramel:shiba:blep:bandana:espresso')).toBe(true)
    expect(isValidPetAvatarUrl('mochi:v1:bird:matcha:spotted:sparkle:leaf:sky')).toBe(true)
  })

  it('rejects malformed or unknown mochi trait tokens', () => {
    expect(isValidMochiAvatarUri('mochi:v2:cat:oyen:tabby:happy:bell:cream')).toBe(false)
    expect(isValidMochiAvatarUri('mochi:v1:dragon:oyen:tabby:happy:bell:cream')).toBe(false)
    expect(isValidMochiAvatarUri('mochi:v1:cat:neon:tabby:happy:bell:cream')).toBe(false)
    expect(isValidMochiAvatarUri('mochi:v1:cat:oyen:stripes:happy:bell:cream')).toBe(false)
    expect(isValidMochiAvatarUri('mochi:v1:cat:oyen:tabby:angry:bell:cream')).toBe(false)
    expect(isValidMochiAvatarUri('mochi:v1:cat:oyen:tabby:happy:crown:cream')).toBe(false)
    expect(isValidMochiAvatarUri('mochi:v1:cat:oyen:tabby:happy:bell:black')).toBe(false)
    expect(isValidMochiAvatarUri('mochi:v1:cat:oyen:tabby')).toBe(false)
  })

  it('accepts https URLs and rejects unsafe schemes', () => {
    expect(isValidPetAvatarUrl('https://cdn.petdesk.my/pets/oyen.webp')).toBe(true)
    expect(isValidPetAvatarUrl('javascript:alert(1)')).toBe(false)
    expect(isValidPetAvatarUrl('data:image/svg+xml,<svg/>')).toBe(false)
    expect(isValidPetAvatarUrl('not-a-valid-avatar')).toBe(false)
  })

  it('validates nullable/optional inputs cleanly with Zod schema', () => {
    const ok = petAvatarUrlSchema.safeParse('  mochi:v1:dog:cream:tuxedo:joy:bowtie:mint  ')
    expect(ok.success).toBe(true)
    if (ok.success) {
      expect(ok.data).toBe('mochi:v1:dog:cream:tuxedo:joy:bowtie:mint')
    }

    const bad = petAvatarUrlSchema.safeParse('mochi:v1:invalid:oyen:solid:happy:none:cream')
    expect(bad.success).toBe(false)
  })
})
