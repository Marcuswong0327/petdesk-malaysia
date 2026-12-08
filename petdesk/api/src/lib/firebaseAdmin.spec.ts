import { afterEach, describe, expect, it, vi } from 'vitest'

const mockVerifyIdToken = vi.fn()
const mockInitializeApp = vi.fn(() => ({ name: '[DEFAULT]' }))
const mockCert = vi.fn((cfg: unknown) => ({ cert: cfg }))
const mockGetApps = vi.fn(() => [])

vi.mock('firebase-admin/app', () => ({
  cert: (...args: unknown[]) => mockCert(...args),
  getApps: () => mockGetApps(),
  initializeApp: (...args: unknown[]) => mockInitializeApp(...args),
}))

vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifyIdToken: (...args: unknown[]) => mockVerifyIdToken(...args),
  }),
}))

const originalEnv = { ...process.env }

describe('firebaseAdmin', () => {
  afterEach(() => {
    process.env = { ...originalEnv }
    vi.clearAllMocks()
    vi.resetModules()
  })

  it('treats template placeholders as unconfigured', async () => {
    process.env.FIREBASE_PROJECT_ID = 'your-firebase-project-id'
    process.env.FIREBASE_CLIENT_EMAIL =
      'firebase-adminsdk-xxxxx@your-firebase-project-id.iam.gserviceaccount.com'
    process.env.FIREBASE_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n'

    const mod = await import('./firebaseAdmin.js')
    expect(mod.isFirebaseAdminConfigured()).toBe(false)
    expect(mod.hasFirebaseServiceAccount()).toBe(false)
  })

  it('verifies tokens with projectId alone (checkRevoked=false) when service account is omitted', async () => {
    process.env.FIREBASE_PROJECT_ID = 'petdesk-86cc2'
    delete process.env.FIREBASE_CLIENT_EMAIL
    delete process.env.FIREBASE_PRIVATE_KEY

    mockVerifyIdToken.mockResolvedValueOnce({
      uid: 'uid-123',
      email: 'alice@example.com',
      name: 'Alice Tan',
      picture: 'https://lh3.googleusercontent.com/a/photo',
    })

    const mod = await import('./firebaseAdmin.js')
    expect(mod.isFirebaseAdminConfigured()).toBe(true)
    expect(mod.hasFirebaseServiceAccount()).toBe(false)

    const identity = await mod.verifyFirebaseIdToken('fake-jwt')
    expect(mockInitializeApp).toHaveBeenCalledWith({ projectId: 'petdesk-86cc2' })
    expect(mockVerifyIdToken).toHaveBeenCalledWith('fake-jwt', false)
    expect(identity).toEqual({
      firebaseUid: 'uid-123',
      email: 'alice@example.com',
      displayName: 'Alice Tan',
      avatarUrl: 'https://lh3.googleusercontent.com/a/photo',
    })
  })

  it('uses cert credentials and checkRevoked=true when full service account is configured', async () => {
    process.env.FIREBASE_PROJECT_ID = 'petdesk-86cc2'
    process.env.FIREBASE_CLIENT_EMAIL = 'firebase-adminsdk@petdesk-86cc2.iam.gserviceaccount.com'
    process.env.FIREBASE_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\\nREALKEY\\n-----END PRIVATE KEY-----\\n'

    mockVerifyIdToken.mockResolvedValueOnce({
      uid: 'uid-456',
      email: 'bob@example.com',
    })

    const mod = await import('./firebaseAdmin.js')
    expect(mod.isFirebaseAdminConfigured()).toBe(true)
    expect(mod.hasFirebaseServiceAccount()).toBe(true)

    const identity = await mod.verifyFirebaseIdToken('real-jwt')
    expect(mockCert).toHaveBeenCalledWith({
      projectId: 'petdesk-86cc2',
      clientEmail: 'firebase-adminsdk@petdesk-86cc2.iam.gserviceaccount.com',
      privateKey: '-----BEGIN PRIVATE KEY-----\nREALKEY\n-----END PRIVATE KEY-----\n',
    })
    expect(mockVerifyIdToken).toHaveBeenCalledWith('real-jwt', true)
    expect(identity).toEqual({
      firebaseUid: 'uid-456',
      email: 'bob@example.com',
      displayName: 'bob',
      avatarUrl: null,
    })
  })
})
