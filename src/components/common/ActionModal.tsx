import { useEffect } from 'react';
import { X } from 'lucide-react';

interface ActionModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function ActionModal({
  open,
  onClose,
  title,
  subtitle,
  children,
}: ActionModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#131822] border border-[#2F3B52] rounded-2xl shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#242D3F] pb-3">
          <div>
            <h3 className="text-base font-bold font-display text-[#EDF1F7]">{title}</h3>
            {subtitle && <p className="text-xs text-[#94A3B8] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label={`إغلاق ${title}`}
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#0B0E14] border border-[#242D3F] hover:border-[#E5A93C]/50 text-[#94A3B8] hover:text-[#EDF1F7] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
