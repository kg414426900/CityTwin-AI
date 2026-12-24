import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('CityTwin AI render error:', error, info);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-obsidian-950 p-6">
          <div className="cmd-panel max-w-md rounded-xl p-6 text-slate-200">
            <div className="mb-3 flex items-center gap-2.5 text-amber-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2 className="text-sm font-semibold tracking-wide uppercase">
                3D Viewport Unavailable
              </h2>
            </div>
            <p className="mb-2 text-xs leading-relaxed text-slate-400">
              The interactive 3D intersection failed to initialize. Verify that hardware
              acceleration and WebGL are enabled in your browser.
            </p>
            <p className="mb-4 rounded-md border border-slate-700/70 bg-obsidian-950/70 px-3 py-2 font-mono text-[11px] text-rose-300">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry 3D Render
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
