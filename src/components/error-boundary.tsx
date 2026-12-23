import { Component, type ReactNode } from 'react'
import { reportError } from '@/lib/observability'

interface Props {
  children: ReactNode
}

interface State {
  failed: boolean
}

/**
 * App-wide error boundary with an honest fallback. Copy is intentionally
 * plain English (the i18n provider itself may be what failed) and offers a
 * reload instead of a blank screen.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error) {
    reportError(error, { source: 'error-boundary' })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main
        id='content'
        className='mx-auto flex min-h-svh w-full max-w-xl flex-col items-center justify-center gap-4 p-6 text-center'
      >
        <h1 className='text-2xl font-semibold'>Something went wrong</h1>
        <p className='text-muted-foreground'>
          This page hit an unexpected error. Nothing was charged or booked.
          Reload the page, and if it keeps happening, email help@abqi.et.
        </p>
        <button
          type='button'
          className='rounded-full bg-primary px-5 py-2.5 font-medium text-primary-foreground'
          onClick={() => window.location.reload()}
        >
          Reload page
        </button>
      </main>
    )
  }
}
