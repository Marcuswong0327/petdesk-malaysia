import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './contexts/AuthContext'
import { LanguageProvider } from './contexts/LanguageContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { QuickActionProvider } from './contexts/QuickActionContext'
import { FeedbackProvider } from './contexts/FeedbackContext'
import { NotificationProvider } from './contexts/NotificationContext'
import { ToastProvider } from './contexts/ToastContext'
import { UploadQueueProvider } from './contexts/UploadQueueContext'
import { AppErrorBoundary } from './components/Common/AppErrorBoundary'
import { registerPetDeskServiceWorker } from './lib/pushNotifications'
import App from './App'
import './index.css'

if (import.meta.env.PROD && typeof window !== 'undefined') {
  window.addEventListener(
    'load',
    () => {
      void registerPetDeskServiceWorker().catch(() => {})
    },
    { once: true },
  )
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      staleTime: 15_000,
      retry: 1,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <LanguageProvider>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <ToastProvider>
              <AuthProvider>
                <UploadQueueProvider>
                  <NotificationProvider>
                    <QuickActionProvider>
                      <FeedbackProvider>
                        <AppErrorBoundary>
                          <App />
                        </AppErrorBoundary>
                      </FeedbackProvider>
                    </QuickActionProvider>
                  </NotificationProvider>
                </UploadQueueProvider>
              </AuthProvider>
            </ToastProvider>
          </BrowserRouter>
        </QueryClientProvider>
      </LanguageProvider>
    </ThemeProvider>
  </StrictMode>,
)
