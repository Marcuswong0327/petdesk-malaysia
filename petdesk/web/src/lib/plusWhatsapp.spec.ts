import { describe, expect, it } from 'vitest'
import {
  buildPlusUpgradeWhatsAppMessage,
  buildPlusUpgradeWhatsAppUrl,
  DEFAULT_PLUS_WHATSAPP_PHONE,
} from './plusWhatsapp'

describe('plusWhatsapp helpers', () => {
  it('builds a wa.me URL targeting the PetDesk WhatsApp number with plan and account details', () => {
    const url = buildPlusUpgradeWhatsAppUrl({
      interval: 'YEARLY',
      language: 'en',
      displayName: 'Marcus Wong',
      email: 'marcus@example.com',
    })

    expect(url.startsWith(`https://wa.me/${DEFAULT_PLUS_WHATSAPP_PHONE}?text=`)).toBe(true)
    const decoded = decodeURIComponent(url.split('?text=')[1] ?? '')
    expect(decoded).not.toContain('DuitNow')
    expect(decoded).toContain('upgrading to PetDesk Plus')
    expect(decoded).toContain('Yearly Pass (RM 79 / year)')
    expect(decoded).toContain('Marcus Wong (marcus@example.com)')
  })

  it('uses renewal wording when the user already has Plus', () => {
    const msg = buildPlusUpgradeWhatsAppMessage({
      interval: 'MONTHLY',
      isRenewal: true,
      language: 'en',
      displayName: 'Aina',
      referralCode: 'AINA88',
    })

    expect(msg).toContain('extend my PetDesk Plus pass')
    expect(msg).toContain('Monthly Pass (RM 9.90 / month)')
    expect(msg).toContain('Aina (Code: AINA88)')
  })

  it('supports Chinese and Malay messages and falls back to userId when email is missing', () => {
    const zh = buildPlusUpgradeWhatsAppMessage({
      interval: 'YEARLY',
      language: 'zh',
      displayName: '小明',
      userId: 'usr_123',
    })
    expect(zh).toContain('升级 PetDesk Plus')
    expect(zh).toContain('RM 79')
    expect(zh).toContain('小明 (ID: usr_123)')

    const ms = buildPlusUpgradeWhatsAppMessage({
      interval: 'MONTHLY',
      language: 'ms',
      displayName: 'Siti',
      email: 'siti@example.com',
    })
    expect(ms).toContain('naik taraf awal ke PetDesk Plus')
    expect(ms).toContain('RM 9.90')
    expect(ms).toContain('Siti (siti@example.com)')
  })

  it('sanitizes custom phone numbers and ignores blank overrides', () => {
    const customUrl = buildPlusUpgradeWhatsAppUrl({
      interval: 'YEARLY',
      language: 'en',
      phone: '+60 11-1619 0327',
    })
    expect(customUrl.startsWith('https://wa.me/601116190327?text=')).toBe(true)

    const fallbackUrl = buildPlusUpgradeWhatsAppUrl({
      interval: 'YEARLY',
      language: 'en',
      phone: '   ',
    })
    expect(fallbackUrl.startsWith(`https://wa.me/${DEFAULT_PLUS_WHATSAPP_PHONE}?text=`)).toBe(true)
  })
})
