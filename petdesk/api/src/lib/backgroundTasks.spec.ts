import { describe, expect, it, vi } from 'vitest'
import {
  drainBackgroundTasks,
  getPendingBackgroundTaskCount,
  runPostResponseTask,
} from './backgroundTasks.js'

describe('backgroundTasks', () => {
  it('awaits inline when NODE_ENV is test', async () => {
    let finished = false
    await runPostResponseTask('inline-test', async () => {
      await new Promise((r) => setTimeout(r, 10))
      finished = true
    })
    expect(finished).toBe(true)
    expect(getPendingBackgroundTaskCount()).toBe(0)
  })

  it('defers execution when forceAsync is enabled and drains cleanly', async () => {
    let finished = false
    await runPostResponseTask(
      'deferred-test',
      async () => {
        await new Promise((r) => setTimeout(r, 25))
        finished = true
      },
      { forceAsync: true },
    )

    // Returned immediately before the deferred task completed
    expect(finished).toBe(false)
    expect(getPendingBackgroundTaskCount()).toBeGreaterThanOrEqual(1)

    await drainBackgroundTasks(2000)
    expect(finished).toBe(true)
    expect(getPendingBackgroundTaskCount()).toBe(0)
  })

  it('catches and logs rejections without unhandled promise rejections', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await runPostResponseTask(
      'failing-task',
      async () => {
        throw new Error('boom')
      },
      { forceAsync: true },
    )

    await drainBackgroundTasks(2000)
    expect(warnSpy).toHaveBeenCalled()
    expect(getPendingBackgroundTaskCount()).toBe(0)
    warnSpy.mockRestore()
  })

  it('respects timeout in drainBackgroundTasks when a task hangs', async () => {
    let release!: () => void
    const blocker = new Promise<void>((r) => {
      release = r
    })

    await runPostResponseTask('slow-task', () => blocker, { forceAsync: true })
    const start = Date.now()
    await drainBackgroundTasks(30)
    const elapsed = Date.now() - start

    expect(elapsed).toBeGreaterThanOrEqual(20)
    expect(elapsed).toBeLessThan(500)

    release()
    await drainBackgroundTasks(1000)
    expect(getPendingBackgroundTaskCount()).toBe(0)
  })
})
