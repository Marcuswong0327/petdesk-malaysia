import { describe, expect, it, vi } from 'vitest'
import { createLatestIntentQueue } from './latestIntentQueue'

function createDeferred<T>() {
  let resolve!: (val: T) => void
  let reject!: (err: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('createLatestIntentQueue', () => {
  it('runs a single toggle and reconciles with server result', async () => {
    const queue = createLatestIntentQueue()
    const onReconcile = vi.fn()
    const run = vi.fn(async (liked: boolean) => ({ liked, count: liked ? 1 : 0 }))

    queue.enqueue('post:1:like', true, run, {
      captureBaseline: () => 'snap-0',
      onReconcile,
    })

    await vi.waitFor(() => expect(onReconcile).toHaveBeenCalledTimes(1))
    expect(run).toHaveBeenCalledTimes(1)
    expect(onReconcile).toHaveBeenCalledWith({ liked: true, count: 1 }, true)
    expect(queue.isPending('post:1:like')).toBe(false)
  })

  it('coalesces rapid true -> false -> true into a single request when final intent matches in-flight', async () => {
    const queue = createLatestIntentQueue()
    const d1 = createDeferred<{ liked: boolean }>()
    const calls: boolean[] = []
    const onReconcile = vi.fn()

    const run = (state: boolean) => {
      calls.push(state)
      return d1.promise
    }

    queue.enqueue('post:1:like', true, run, {
      captureBaseline: () => 'baseline',
      onReconcile,
    })
    queue.enqueue('post:1:like', false, run, {
      captureBaseline: () => 'should-not-overwrite',
      onReconcile,
    })
    queue.enqueue('post:1:like', true, run, {
      captureBaseline: () => 'should-not-overwrite-2',
      onReconcile,
    })

    d1.resolve({ liked: true })
    await vi.waitFor(() => expect(onReconcile).toHaveBeenCalledTimes(1))

    expect(calls).toEqual([true])
    expect(onReconcile).toHaveBeenCalledWith({ liked: true }, true)
  })

  it('sends one follow-up request when rapid taps settle on opposite intent', async () => {
    const queue = createLatestIntentQueue()
    const d1 = createDeferred<string>()
    const d2 = createDeferred<string>()
    const calls: boolean[] = []
    const onReconcile = vi.fn()

    const run = (state: boolean) => {
      calls.push(state)
      return calls.length === 1 ? d1.promise : d2.promise
    }

    queue.enqueue('post:2:like', true, run, {
      captureBaseline: () => 'snap',
      onReconcile,
    })
    queue.enqueue('post:2:like', false, run, {
      captureBaseline: () => 'snap-2',
      onReconcile,
    })

    d1.resolve('res-1')
    await vi.waitFor(() => expect(calls).toEqual([true, false]))
    expect(onReconcile).not.toHaveBeenCalled()

    d2.resolve('res-2')
    await vi.waitFor(() => expect(onReconcile).toHaveBeenCalledTimes(1))
    expect(onReconcile).toHaveBeenCalledWith('res-2', false)
  })

  it('passes the pre-burst baseline snapshot to onError on failure', async () => {
    const queue = createLatestIntentQueue()
    const d1 = createDeferred<string>()
    const onError = vi.fn()

    queue.enqueue('post:3:like', true, () => d1.promise, {
      captureBaseline: () => 'initial-baseline',
      onError,
    })
    queue.enqueue('post:3:like', false, () => d1.promise, {
      captureBaseline: () => 'mid-burst-baseline',
      onError,
    })

    d1.reject(new Error('network down'))
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1))

    expect(onError).toHaveBeenCalledWith(expect.any(Error), true, 'initial-baseline')
    expect(queue.isPending('post:3:like')).toBe(false)
  })

  it('runs independent keys concurrently', async () => {
    const queue = createLatestIntentQueue()
    const d1 = createDeferred<number>()
    const d2 = createDeferred<number>()
    const r1 = vi.fn()
    const r2 = vi.fn()

    queue.enqueue('post:a:like', true, () => d1.promise, {
      captureBaseline: () => null,
      onReconcile: r1,
    })
    queue.enqueue('post:b:like', true, () => d2.promise, {
      captureBaseline: () => null,
      onReconcile: r2,
    })

    expect(queue.isPending('post:a:like')).toBe(true)
    expect(queue.isPending('post:b:like')).toBe(true)

    d2.resolve(2)
    await vi.waitFor(() => expect(r2).toHaveBeenCalledWith(2, true))
    expect(r1).not.toHaveBeenCalled()

    d1.resolve(1)
    await vi.waitFor(() => expect(r1).toHaveBeenCalledWith(1, true))
  })
})
