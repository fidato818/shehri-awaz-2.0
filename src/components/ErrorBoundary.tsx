import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: Error): State {
    return { hasError: true, message: err.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#f2f5f4] dark:bg-[#071110] text-[#0f1f1d] dark:text-[#ecf5f3]">
          <div className="max-w-md w-full rounded-3xl p-6 bg-white dark:bg-[#0f201e] border border-[#dce4e2] dark:border-[#1e3d39] shadow-lg">
            <h2 className="text-xl font-extrabold mb-2">Something went wrong</h2>
            <p className="text-sm text-[#5b6e6b] dark:text-[#93aba7] mb-4">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-3 rounded-xl font-bold bg-[#0d1b1a] text-white dark:bg-[#14b8a6] dark:text-[#062321]"
            >
              Reload Shehri Awaz
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
