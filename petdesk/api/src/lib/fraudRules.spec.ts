import { describe, expect, it } from 'vitest'
import { extractEmailDomain, isDisposableEmail } from './fraudRules.js'

describe('fraudRules', () => {
  it('extracts normalized domains safely', () => {
    expect(extractEmailDomain('  Alice@Gmail.COM ')).toBe('gmail.com')
    expect(extractEmailDomain('not-an-email')).toBeNull()
    expect(extractEmailDomain('@mailinator.com')).toBeNull()
    expect(extractEmailDomain(null)).toBeNull()
  })

  it('detects known disposable email domains and subdomains', () => {
    expect(isDisposableEmail('fake123@mailinator.com')).toBe(true)
    expect(isDisposableEmail('FARMER@YOPMAIL.FR')).toBe(true)
    expect(isDisposableEmail('test@sub.10minutemail.com')).toBe(true)
    expect(isDisposableEmail('catlover@guerrillamail.com')).toBe(true)
  })

  it('does not flag legitimate email providers', () => {
    expect(isDisposableEmail('sarah@gmail.com')).toBe(false)
    expect(isDisposableEmail('marcus@outlook.my')).toBe(false)
    expect(isDisposableEmail('owner@petdesk.com.my')).toBe(false)
    expect(isDisposableEmail(undefined)).toBe(false)
  })
})
