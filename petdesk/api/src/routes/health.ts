import { Router } from 'express'
import { prisma } from '../lib/prisma.js'
import { cache } from '../lib/cache.js'
import { isR2Configured } from '../lib/r2.js'
import { isFirebaseAdminConfigured } from '../lib/firebaseAdmin.js'

export const healthRouter = Router()

healthRouter.get('/', async (_req, res) => {
  let dbStatus: 'connected' | 'disconnected' = 'disconnected'
  try {
    await prisma.$queryRaw`SELECT 1`
    dbStatus = 'connected'
  } catch {
    dbStatus = 'disconnected'
  }

  res.status(dbStatus === 'connected' ? 200 : 503).json({
    ok: dbStatus === 'connected',
    service: 'petdesk-api',
    database: dbStatus,
    cache: cache.provider,
    storage: isR2Configured() ? 'cloudflare-r2' : 'local-dev',
    firebaseAdmin: isFirebaseAdminConfigured(),
  })
})
