const activeTasks = new Set<Promise<void>>()

export function getPendingBackgroundTaskCount(): number {
  return activeTasks.size
}

/**
 * Runs a non-critical post-commit side effect (cache invalidation, notifications, FCM push).
 *
 * - In `NODE_ENV === 'test'`, awaits inline so Supertest integration suites observe
 *   notifications and cache invalidations deterministically without sleeps or race conditions.
 * - In development/production, defers execution via `setImmediate` so Express flushes
 *   `res.json(...)` to the socket immediately while the side effect runs asynchronously.
 * - All active tasks are tracked so `drainBackgroundTasks()` can flush them on shutdown.
 */
export function runPostResponseTask(
  label: string,
  fn: () => Promise<void>,
  options?: { forceAsync?: boolean },
): Promise<void> {
  const execute = async () => {
    try {
      await fn()
    } catch (err) {
      if (process.env.NODE_ENV !== 'test' || options?.forceAsync) {
        console.warn(`[petdesk-api] background task failed (${label}):`, err)
      }
    }
  }

  if (process.env.NODE_ENV === 'test' && !options?.forceAsync) {
    return execute()
  }

  let tracked!: Promise<void>
  tracked = new Promise<void>((resolve) => {
    setImmediate(() => {
      void execute().finally(() => {
        activeTasks.delete(tracked)
        resolve()
      })
    })
  })
  activeTasks.add(tracked)

  return Promise.resolve()
}

export async function drainBackgroundTasks(timeoutMs = 5000): Promise<void> {
  if (activeTasks.size === 0) return

  const allDone = Promise.allSettled(Array.from(activeTasks)).then(() => undefined)
  if (timeoutMs <= 0) {
    await allDone
    return
  }

  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, timeoutMs)
    timer.unref?.()
    void allDone.finally(() => {
      clearTimeout(timer)
      resolve()
    })
  })
}
