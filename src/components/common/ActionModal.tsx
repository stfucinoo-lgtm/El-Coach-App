import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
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
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const root = dialogRef.current;
      if (!root) return;
      if (document.activeElement && root.contains(document.activeElement)) return;
      const autoEl = root.querySelector<HTMLElement>('[autofocus], input, textarea, button');
      if (autoEl) autoEl.focus();
    }, 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      const prevEl = previousFocusRef.current;
      if (prevEl && prevEl.isConnected) {
        prevEl.focus?.();
      }
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 dark:bg-black/80"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[88svh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--glass-border)] shadow-2xl rounded-t-[28px] sm:rounded-[24px] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 text-[var(--text-primary)]"
      >
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto -mt-1 mb-1"
        />
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            aria-label={`إغلاق ${title}`}
            onClick={onClose}
            className="w-11 h-11 sm:w-9 sm:h-9 rounded-full btn-surface-pill flex items-center justify-center shrink-0 hover:rotate-90"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {children}
      </div>
    </div>,
    document.body
  );
}

interface FloatingTextEditorModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  maxLength?: number;
  draftSavedLabel?: string;
  onConfirm?: () => void;
  confirmLabel?: string;
}

export function FloatingTextEditorModal({
  open,
  onClose,
  title,
  value,
  onChange,
  placeholder = 'اكتب نصك هنا بكل راحة...',
  maxLength = 1500,
  draftSavedLabel,
  onConfirm,
  confirmLabel = 'اعتماد النص',
}: FloatingTextEditorModalProps) {
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/65 dark:bg-black/80"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl bg-[var(--bg-surface)] border border-[var(--glass-border)] shadow-2xl rounded-t-[26px] sm:rounded-[24px] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3 text-[var(--text-primary)]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
          <div>
            <h3 className="text-sm font-bold font-display text-[var(--text-primary)]">{title}</h3>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              {draftSavedLabel || 'محرر مريح — تُحفظ المسودة تلقائياً أثناء الكتابة'}
            </p>
          </div>
          <button
            type="button"
            aria-label={`إغلاق ${title}`}
            onClick={onClose}
            className="w-10 h-10 rounded-full btn-surface-pill flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <textarea
          autoFocus
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={maxLength}
          rows={7}
          placeholder={placeholder}
          className="w-full rounded-2xl bg-[var(--bg-muted)] border border-[var(--border-strong)] px-3.5 py-3 text-sm leading-relaxed text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] resize-y min-h-[160px]"
        />

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono text-[var(--text-muted)]">
            {value.length}/{maxLength}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] min-h-[40px]"
            >
              متابعة في النموذج
            </button>
            {onConfirm && (
              <button
                type="button"
                onClick={onConfirm}
                className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-bold hover:opacity-95 min-h-[40px]"
              >
                {confirmLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
