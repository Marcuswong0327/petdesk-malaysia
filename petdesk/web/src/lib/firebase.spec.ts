import { describe, expect, it } from 'vitest'
import { formatFirebaseAuthError } from './firebase'

describe('formatFirebaseAuthError', () => {
  it('maps email/password and credential error codes to friendly messages', () => {
    expect(formatFirebaseAuthError({ code: 'auth/invalid-credential' })).toBe(
      'Incorrect email or password.',
    )
    expect(formatFirebaseAuthError({ code: 'auth/wrong-password' })).toBe(
      'Incorrect email or password.',
    )
    expect(formatFirebaseAuthError({ code: 'auth/user-not-found' })).toBe(
      'Incorrect email or password.',
    )
    expect(formatFirebaseAuthError({ code: 'auth/invalid-email' })).toBe(
      'Enter a valid email address.',
    )
    expect(formatFirebaseAuthError({ code: 'auth/email-already-in-use' })).toBe(
      'This email is already registered. Sign in with your password or Google instead.',
    )
    expect(formatFirebaseAuthError({ code: 'auth/weak-password' })).toBe(
      'Password must be at least 6 characters.',
    )
    expect(formatFirebaseAuthError({ code: 'auth/too-many-requests' })).toBe(
      'Too many attempts. Wait a moment and try again.',
    )
    expect(
      formatFirebaseAuthError({ code: 'auth/account-exists-with-different-credential' }),
    ).toBe('An account already exists with this email. Sign in with your existing method.')
  })

  it('falls back to error message or default text for unknown errors', () => {
    expect(formatFirebaseAuthError(new Error('Custom auth issue'))).toBe('Custom auth issue')
    expect(formatFirebaseAuthError(null)).toBe('Sign-in failed. Try again.')
  })
})
