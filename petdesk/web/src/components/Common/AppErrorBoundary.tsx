import { Component, type ErrorInfo, type ReactNode } from 'react'
import { readStoredLanguage } from '../../lib/i18n'
import { dismissBootSplash } from '../../lib/loadingTips'
import { translate } from '../../i18n'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    dismissBootSplash()
    console.error('[PetDesk] Uncaught UI error:', error, info.componentStack)
  }

  handleReload = () => {
    window.location.assign('/feed')
  }

  render() {
    if (this.state.hasError) {
      const lang = readStoredLanguage()
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] px-6 text-[var(--color-text)]">
          <div className="petdesk-card w-full max-w-sm p-6 text-center">
            <img
              src="/icons/icon-192.png"
              alt="PetDesk"
              className="mx-auto h-14 w-14 rounded-2xl shadow-sm"
            />
            <h1 className="mt-4 font-heading text-lg font-extrabold text-[var(--color-text)]">
              {translate(lang, 'errorBoundary.title')}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-soft)]">
              {translate(lang, 'errorBoundary.body')}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="petdesk-pill motion-press mt-5 w-full bg-[var(--color-primary)] px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              {translate(lang, 'errorBoundary.reload')}
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
