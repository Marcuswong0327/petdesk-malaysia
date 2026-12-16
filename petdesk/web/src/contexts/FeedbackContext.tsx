import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

interface FeedbackContextValue {
  isOpen: boolean
  sessionKey: number
  openFeedback: () => void
  closeFeedback: () => void
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null)

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const [sessionKey, setSessionKey] = useState(0)

  const openFeedback = useCallback(() => {
    setSessionKey((k) => k + 1)
    setIsOpen(true)
  }, [])

  const closeFeedback = useCallback(() => {
    setIsOpen(false)
  }, [])

  return (
    <FeedbackContext.Provider value={{ isOpen, sessionKey, openFeedback, closeFeedback }}>
      {children}
    </FeedbackContext.Provider>
  )
}

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext)
  if (!ctx) throw new Error('useFeedback must be used inside FeedbackProvider')
  return ctx
}
