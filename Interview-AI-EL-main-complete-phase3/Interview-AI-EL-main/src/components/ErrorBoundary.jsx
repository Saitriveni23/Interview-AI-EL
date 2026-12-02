import React from 'react';

/**
 * Catches render errors in a page so one broken component can never blank the whole app
 * (the "black screen"). Resets automatically when `resetKey` changes, e.g. on navigation.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Console only: never send page contents anywhere.
    console.error('[ErrorBoundary]', error, info?.componentStack);
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { onHome, label = 'This page' } = this.props;
    return (
      <div className="flex-1 flex items-center justify-center p-8" role="alert">
        <div className="max-w-md w-full bg-slate-900 border border-red-500/30 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400 text-xl font-bold">!</div>
          <h2 className="text-lg font-bold text-white">{label} hit a problem</h2>
          <p className="text-sm text-slate-400">
            Something went wrong while drawing this screen. Your saved progress is safe.
          </p>
          <p className="text-[11px] text-slate-600 font-mono break-words">{String(this.state.error?.message || this.state.error).slice(0, 200)}</p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl transition"
            >
              Try again
            </button>
            {onHome && (
              <button
                type="button"
                onClick={() => { this.setState({ error: null }); onHome(); }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl transition"
              >
                Go to Home
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
