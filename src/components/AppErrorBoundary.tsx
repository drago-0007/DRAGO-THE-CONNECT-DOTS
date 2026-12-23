import { Component, type ErrorInfo, type ReactNode } from 'react';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Production crash shield for React rendering errors inside Android WebView & browsers.
 * Renders nothing extra during normal execution; if an unexpected exception occurs,
 * displays a recoverable paper-aesthetic screen instead of a blank WebView.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  public state: AppErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected display error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('AppErrorBoundary caught runtime error:', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#FBF6EC] text-[#1E242B] flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-2xl border-2 border-[#1E242B] bg-[#FFFDF9] p-6 shadow-[4px_5px_0px_rgba(30,36,43,0.16)] space-y-4 text-center">
          <h1 className="font-display text-2xl font-bold text-[#1E242B]">
            Something went wrong
          </h1>
          <p className="text-sm text-[#4F5965] leading-relaxed">
            THE CONNECT DOTS hit an unexpected error. Your saved offline progress and settings remain intact.
          </p>
          {this.state.errorMessage && (
            <p className="text-xs font-mono text-[#BE123C] bg-[#FCE7F3]/70 border border-[#BE123C]/30 rounded-lg px-3 py-2 break-words">
              {this.state.errorMessage}
            </p>
          )}
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="paper-btn px-4 py-2.5 bg-[#1D63B8] hover:bg-[#175197] text-[#FFFDF9] text-sm font-semibold cursor-pointer min-h-[44px]"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="paper-btn px-4 py-2.5 bg-[#FFFDF9] hover:bg-[#F7F0E1] text-[#1E242B] text-sm font-semibold cursor-pointer min-h-[44px]"
            >
              Reload App
            </button>
          </div>
        </div>
      </div>
    );
  }
}
