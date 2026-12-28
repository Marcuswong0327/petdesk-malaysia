import cors from 'cors'
import express, { type NextFunction, type Request, type Response } from 'express'
import helmet from 'helmet'
import { HttpError } from './lib/errors.js'
import { healthRouter } from './routes/health.js'
import { authRouter } from './routes/auth.js'
import { usersRouter } from './routes/users.js'
import { uploadsRouter, LOCAL_UPLOADS_DIR } from './routes/uploads.js'
import { postsRouter } from './routes/posts.js'
import { commentsRouter } from './routes/comments.js'
import { petsRouter } from './routes/pets.js'
import { careLogsRouter } from './routes/careLogs.js'
import { remindersRouter } from './routes/reminders.js'
import { calendarRouter } from './routes/calendar.js'
import { galleryRouter } from './routes/gallery.js'
import { vetSummaryRouter } from './routes/vetSummary.js'
import { vaultRouter } from './routes/vault.js'
import { messagesRouter } from './routes/messages.js'
import { notificationsRouter } from './routes/notifications.js'
import { adminBroadcastsRouter } from './routes/adminBroadcasts.js'
import { referralsRouter } from './routes/referrals.js'
import { adminReferralsRouter } from './routes/adminReferrals.js'
import { rewardsRouter } from './routes/rewards.js'
import { adminRewardsRouter } from './routes/adminRewards.js'
import { feedbackRouter } from './routes/feedback.js'
import { adminFeedbackRouter } from './routes/adminFeedback.js'
import { billingRouter } from './routes/billing.js'

interface RawBodyRequest extends Request {
  rawBody?: Buffer
}

export function createApp() {
  const app = express()

  const allowedOrigins = (process.env.WEB_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
  const isDevLike = process.env.NODE_ENV !== 'production'
  const localOriginPattern = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  )
  app.use(
    cors({
      origin: (origin, callback) => {
        if (
          !origin ||
          allowedOrigins.includes('*') ||
          allowedOrigins.includes(origin) ||
          (isDevLike && localOriginPattern.test(origin))
        ) {
          callback(null, true)
          return
        }
        callback(null, false)
      },
      credentials: true,
    }),
  )
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        ;(req as RawBodyRequest).rawBody = buf
      },
    }),
  )
  app.use(
    '/api/billing/hitpay/webhook',
    express.urlencoded({
      extended: false,
      verify: (req, _res, buf) => {
        ;(req as RawBodyRequest).rawBody = buf
      },
    }),
  )
  app.use('/uploads', express.static(LOCAL_UPLOADS_DIR))

  app.use('/api/health', healthRouter)
  app.use('/api/auth', authRouter)
  app.use('/api/users', usersRouter)
  app.use('/api/uploads', uploadsRouter)
  app.use('/api/posts', postsRouter)
  app.use('/api/pets', petsRouter)
  app.use('/api/care-logs', careLogsRouter)
  app.use('/api/reminders', remindersRouter)
  app.use('/api/calendar', calendarRouter)
  app.use('/api/gallery', galleryRouter)
  app.use('/api/vet-summary', vetSummaryRouter)
  app.use('/api/vault', vaultRouter)
  app.use('/api/messages', messagesRouter)
  app.use('/api/notifications', notificationsRouter)
  app.use('/api/referrals', referralsRouter)
  app.use('/api/rewards', rewardsRouter)
  app.use('/api/billing', billingRouter)
  app.use('/api/feedback', feedbackRouter)
  app.use('/api/admin', adminBroadcastsRouter)
  app.use('/api/admin', adminReferralsRouter)
  app.use('/api/admin', adminRewardsRouter)
  app.use('/api/admin', adminFeedbackRouter)
  app.use('/api', commentsRouter)

  app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found', code: 'NOT_FOUND' })
  })

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message, code: err.code })
      return
    }
    console.error('[petdesk-api] unhandled error:', err)
    res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' })
  })

  return app
}
