export interface LatestIntentCallbacks<TState, TResult, TBaseline> {
  captureBaseline: () => TBaseline
  onReconcile?: (result: TResult, finalState: TState) => void
  onError?: (error: unknown, failedState: TState, baseline: TBaseline) => void
}

interface KeySlot {
  inFlight: boolean
  hasPending: boolean
  pendingState: unknown
  pendingRun: ((state: unknown) => Promise<unknown>) | null
  baseline: unknown
  onReconcile?: (result: unknown, finalState: unknown) => void
  onError?: (error: unknown, failedState: unknown, baseline: unknown) => void
}

export interface LatestIntentQueue {
  enqueue: <TState, TResult, TBaseline>(
    key: string,
    desiredState: TState,
    run: (state: TState) => Promise<TResult>,
    callbacks: LatestIntentCallbacks<TState, TResult, TBaseline>,
  ) => void
  isPending: (key: string) => boolean
  clear: () => void
}

/**
 * Per-key serializer for rapid optimistic toggles.
 *
 * - At most one HTTP request is in flight per key at any time.
 * - Intermediate taps while a request is in flight update the UI immediately and
 *   overwrite `pendingState`.
 * - When the in-flight request completes:
 *   - If a newer `pendingState` differs from the state just sent, exactly ONE
 *     follow-up request runs for the latest desired state.
 *   - If `pendingState` matches the state already sent (e.g. Like -> Unlike -> Like),
 *     no redundant request is dispatched and `onReconcile` runs immediately.
 * - If any request fails, `onError` receives the pre-burst baseline snapshot so the
 *   caller can roll back cleanly.
 */
export function createLatestIntentQueue(): LatestIntentQueue {
  const slots = new Map<string, KeySlot>()

  const pump = async (key: string, slot: KeySlot, stateToSend: unknown) => {
    slot.inFlight = true
    const runner = slot.pendingRun
    if (!runner) {
      slot.inFlight = false
      slots.delete(key)
      return
    }

    try {
      const result = await runner(stateToSend)

      // Check if user tapped again while this request was in flight
      if (slot.hasPending) {
        const nextState = slot.pendingState
        slot.hasPending = false

        if (!Object.is(nextState, stateToSend)) {
          await pump(key, slot, nextState)
          return
        }
      }

      // Burst settled — reconcile with server response
      const reconcile = slot.onReconcile
      slot.inFlight = false
      slots.delete(key)
      reconcile?.(result, stateToSend)
    } catch (err) {
      const onError = slot.onError
      const baseline = slot.baseline
      slot.inFlight = false
      slot.hasPending = false
      slots.delete(key)
      onError?.(err, stateToSend, baseline)
    }
  }

  return {
    enqueue(key, desiredState, run, callbacks) {
      const existing = slots.get(key)
      if (existing && existing.inFlight) {
        existing.hasPending = true
        existing.pendingState = desiredState
        existing.pendingRun = run as (state: unknown) => Promise<unknown>
        existing.onReconcile = callbacks.onReconcile as
          | ((result: unknown, finalState: unknown) => void)
          | undefined
        existing.onError = callbacks.onError as
          | ((error: unknown, failedState: unknown, baseline: unknown) => void)
          | undefined
        return
      }

      const slot: KeySlot = {
        inFlight: true,
        hasPending: false,
        pendingState: desiredState,
        pendingRun: run as (state: unknown) => Promise<unknown>,
        baseline: callbacks.captureBaseline(),
        onReconcile: callbacks.onReconcile as
          | ((result: unknown, finalState: unknown) => void)
          | undefined,
        onError: callbacks.onError as
          | ((error: unknown, failedState: unknown, baseline: unknown) => void)
          | undefined,
      }
      slots.set(key, slot)
      void pump(key, slot, desiredState)
    },

    isPending(key) {
      return Boolean(slots.get(key)?.inFlight)
    },

    clear() {
      slots.clear()
    },
  }
}

export const sharedToggleQueue = createLatestIntentQueue()
