import { createApp } from '../src/app.js'

export function createTestApp() {
  return createApp()
}

export function devAuthHeaders(opts: { uid: string; email: string; name: string }) {
  return {
    'x-dev-firebase-uid': opts.uid,
    'x-dev-email': opts.email,
    'x-dev-name': opts.name,
  }
}
