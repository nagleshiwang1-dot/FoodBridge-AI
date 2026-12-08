import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected application error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) {
        readable = `${parsed.error} (Operation: ${parsed.operationType} on ${parsed.path || 'record'})`;
      }
    } catch {
      // plain error string
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F8F3] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#202A26]/10 rounded-2xl p-8 space-y-5 shadow-sm">
            <div className="flex items-center gap-3 text-red-700">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="font-display text-xl font-semibold text-[#202A26]">Something went wrong</h2>
            </div>
            <p className="text-sm text-[#52605A] leading-relaxed break-words">{this.state.message}</p>
            <button
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#123D32] text-white text-sm font-medium rounded-xl hover:bg-[#16866A] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Return to workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
