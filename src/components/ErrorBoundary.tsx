import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { formatReadableError } from '../firebase/config';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatReadableError(error, 'An unexpected error occurred.'),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Uncaught UI error:', error, info.componentStack);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen flex items-center justify-center px-gutter-md py-gutter-xl bg-surface">
          <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg flex flex-col items-center text-center gap-gutter-md">
            <div className="w-12 h-12 rounded-md bg-error-container text-error flex items-center justify-center">
              <AlertTriangle size={24} aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-sm text-on-surface">
                Something went wrong
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">
                {this.state.message}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-brand-blue-hover font-label text-label-lg transition-colors duration-state-change"
            >
              <RefreshCw size={18} aria-hidden="true" />
              <span>Reload Workspace</span>
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
