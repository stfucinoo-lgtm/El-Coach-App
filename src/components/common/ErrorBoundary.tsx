import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'حدث خطأ غير متوقع في التطبيق.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'تعذر إتمام العملية أو هناك مشكلة في صلاحيات قاعدة البيانات.';
      try {
        const parsed = JSON.parse(this.state.errorMessage) as {
          error?: string;
          operationType?: string;
        };
        if (parsed.error?.includes('Quota exceeded')) {
          friendly = 'تم بلوغ الحد اليومي المجاني لقاعدة البيانات السحابية، سيتم إعادة التعيين غداً.';
        } else if (parsed.error) {
          friendly = `خطأ في المزامنة السحابية (${parsed.operationType ?? 'db'}): ${parsed.error}`;
        }
      } catch {
        // Keep friendly Arabic fallback
      }

      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#0B0E14] text-[#EDF1F7] flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full bg-[#131822] border border-rose-500/40 rounded-2xl p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold">تنبيه النظام السحابي</h2>
            <p className="text-xs text-[#94A3B8] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.reload();
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#E5A93C] text-[#0B0E14] text-sm font-bold flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة تحميل التطبيق</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
