import type { BillingInterval } from './api'
import type { LanguageCode } from './i18n'

/** Matches WHATSAPP_ADMIN_PHONE in petdesk/api/src/lib/rewardRules.ts */
export const DEFAULT_PLUS_WHATSAPP_PHONE = '601116190327'

export interface PlusWhatsAppMessageInput {
  interval: BillingInterval
  isRenewal?: boolean
  language: LanguageCode
  displayName?: string | null
  email?: string | null
  userId?: string | null
  referralCode?: string | null
  phone?: string | null
}

function formatAccountLine(input: PlusWhatsAppMessageInput): string | null {
  const name = input.displayName?.trim()
  const email = input.email?.trim()
  const code = input.referralCode?.trim()
  const userId = input.userId?.trim()

  const detail = email || (code ? `Code: ${code}` : userId ? `ID: ${userId}` : null)
  if (name && detail) return `${name} (${detail})`
  return name || detail || null
}

export function buildPlusUpgradeWhatsAppMessage(input: PlusWhatsAppMessageInput): string {
  const isYearly = input.interval === 'YEARLY'
  const account = formatAccountLine(input)

  if (input.language === 'zh') {
    const planLabel = isYearly ? '年付通行证 (RM 79 / 年)' : '月付通行证 (RM 9.90 / 月)'
    const greeting = input.isRenewal
      ? '你好 PetDesk，我已通过 DuitNow QR 付款续费 PetDesk Plus。'
      : '你好 PetDesk，我已通过 DuitNow QR 付款升级 PetDesk Plus。'
    const lines = [greeting, '', `方案：${planLabel}`]
    if (account) lines.push(`账号：${account}`)
    lines.push('', '以下是我的付款收据，请帮忙开通，谢谢！')
    return lines.join('\n')
  }

  if (input.language === 'ms') {
    const planLabel = isYearly ? 'Pas Tahunan (RM 79 / tahun)' : 'Pas Bulanan (RM 9.90 / bulan)'
    const greeting = input.isRenewal
      ? 'Hai PetDesk, saya telah bayar melalui DuitNow QR untuk menyambung PetDesk Plus.'
      : 'Hai PetDesk, saya telah bayar melalui DuitNow QR untuk naik taraf ke PetDesk Plus.'
    const lines = [greeting, '', `Pelan: ${planLabel}`]
    if (account) lines.push(`Akaun: ${account}`)
    lines.push('', 'Saya lampirkan resit bayaran di bawah. Terima kasih!')
    return lines.join('\n')
  }

  const planLabel = isYearly ? 'Yearly Pass (RM 79 / year)' : 'Monthly Pass (RM 9.90 / month)'
  const greeting = input.isRenewal
    ? "Hi PetDesk, I've paid via DuitNow QR to extend PetDesk Plus."
    : "Hi PetDesk, I've paid via DuitNow QR to upgrade to PetDesk Plus."
  const lines = [greeting, '', `Plan: ${planLabel}`]
  if (account) lines.push(`Account: ${account}`)
  lines.push('', 'Attaching my payment receipt below.')
  return lines.join('\n')
}

export function buildPlusUpgradeWhatsAppUrl(input: PlusWhatsAppMessageInput): string {
  const digitsOnly = (input.phone ?? '').replace(/\D/g, '')
  const phone = digitsOnly || DEFAULT_PLUS_WHATSAPP_PHONE
  const message = buildPlusUpgradeWhatsAppMessage(input)
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
}
