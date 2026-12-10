import 'dotenv/config'
import { createApp } from './app.js'
import { env } from './config/env.js'
import { prisma } from './lib/prisma.js'
import { drainBackgroundTasks } from './lib/backgroundTasks.js'
import { startReminderScheduler } from './services/notificationService.js'

const app = createApp()

const stopReminderScheduler =
  env.NODE_ENV !== 'test' && env.ENABLE_REMINDER_SCHEDULER
    ? startReminderScheduler(env.REMINDER_POLL_INTERVAL_MS)
    : () => {}

const server = app.listen(env.PORT, () => {
  console.log(`[petdesk-api] listening on http://localhost:${env.PORT} (${env.NODE_ENV})`)
})

async function shutdown(signal: string) {
  console.log(`[petdesk-api] received ${signal}, shutting down gracefully...`)
  stopReminderScheduler()
  server.close(async () => {
    await drainBackgroundTasks(5000)
    await prisma.$disconnect()
    process.exit(0)
  })
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
