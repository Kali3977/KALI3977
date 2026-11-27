import React from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
  sectionLabel?: string;
  onNavigateHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  componentDidCatch(error: Error): void {
    console.error('[KALI3977 ErrorBoundary]', error);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="mx-auto max-w-2xl rounded-xl border border-rose-500/35 bg-white dark:bg-kali-surface p-6 space-y-4 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-kali-text">
              {this.props.sectionLabel
                ? `${this.props.sectionLabel} encountered an error`
                : 'Workspace view encountered an error'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-kali-muted break-words">
              {this.state.errorMessage}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry View
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-kali-text hover:bg-slate-100 dark:hover:bg-kali-elevated transition-colors"
          >
            Reload App
          </button>
          {this.props.onNavigateHome && (
            <button
              type="button"
              onClick={() => {
                this.handleReset();
                this.props.onNavigateHome?.();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-kali-border px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-kali-text hover:bg-slate-100 dark:hover:bg-kali-elevated transition-colors"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              Return Home
            </button>
          )}
        </div>
      </div>
    );
  }
}
