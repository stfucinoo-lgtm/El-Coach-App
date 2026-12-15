import { useMemo, useState } from 'react';
import { BookmarkCheck, Calendar, MapPin, Maximize2, Trash2 } from 'lucide-react';
import { formatArabicMonthLabel } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type { SavedMemory } from '../../types/club';
import { ActionModal } from './ActionModal';
import { ImageLightboxModal } from './ImageLightboxModal';

interface SavedMemoriesModalProps {
  open: boolean;
  onClose: () => void;
}

export function SavedMemoriesModal({ open, onClose }: SavedMemoriesModalProps) {
  const {
    savedMemories,
    members,
    activeMemberId,
    isCloudOwnerOrAdmin,
    deleteSavedMemory,
  } = useClub();

  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [zoomMemory, setZoomMemory] = useState<SavedMemory | null>(null);

  const monthKeys = useMemo(() => {
    const keys = Array.from(new Set(savedMemories.map((m) => m.monthKey))).sort((a, b) =>
      b.localeCompare(a)
    );
    return keys;
  }, [savedMemories]);

  const filtered = useMemo(() => {
    const list =
      selectedMonth === 'all'
        ? savedMemories
        : savedMemories.filter((m) => m.monthKey === selectedMonth);
    return [...list].sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  }, [savedMemories, selectedMonth]);

  const zoomSender = zoomMemory
    ? members.find((m) => m.id === zoomMemory.senderId)
    : undefined;

  return (
    <>
      <ActionModal
        open={open}
        onClose={onClose}
        title="أرشيف اللحظات المميزة"
        subtitle="صور محفوظة دائماً في ألبوم شهري لا يُحذف بعد 24 ساعة"
      >
        <div className="space-y-4">
          {monthKeys.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedMonth('all')}
                className={`min-h-[36px] px-3 rounded-full text-xs font-semibold border transition-colors ${
                  selectedMonth === 'all'
                    ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                    : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                الكل ({savedMemories.length})
              </button>
              {monthKeys.map((mk) => (
                <button
                  key={mk}
                  type="button"
                  onClick={() => setSelectedMonth(mk)}
                  className={`min-h-[36px] px-3 rounded-full text-xs font-semibold border transition-colors ${
                    selectedMonth === mk
                      ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                      : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {formatArabicMonthLabel(mk)}
                </button>
              ))}
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-soft)] p-6 text-center space-y-2">
              <BookmarkCheck className="w-8 h-8 mx-auto text-[var(--text-faint)]" />
              <div className="text-sm font-bold text-[var(--text-primary)]">
                الأرشيف فارغ حالياً
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                افتح أي لحظة فورية واضغط على &ldquo;حفظ في الذكريات&rdquo; لتوثيقها هنا للأبد.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[55vh] overflow-y-auto pr-0.5">
              {filtered.map((mem) => {
                const sender = members.find((m) => m.id === mem.senderId);
                const canDelete = mem.savedBy === activeMemberId || isCloudOwnerOrAdmin;
                return (
                  <div
                    key={mem.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-soft)] overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-[4/3] bg-black/20">
                      <button
                        type="button"
                        onClick={() => setZoomMemory(mem)}
                        aria-label={`عرض ذكرى: ${mem.caption}`}
                        className="block w-full h-full cursor-zoom-in"
                      >
                        <img
                          src={mem.imageUrl}
                          alt={mem.caption}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="absolute top-2 left-2 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setZoomMemory(mem)}
                          aria-label={`تكبير ذكرى ${mem.caption}`}
                          className="w-8 h-8 rounded-full bg-black/60 border border-white/20 text-white flex items-center justify-center hover:bg-black/80"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => deleteSavedMemory(mem.id)}
                            aria-label={`حذف ذكرى ${mem.caption}`}
                            className="w-8 h-8 rounded-full bg-black/60 border border-white/20 text-rose-300 flex items-center justify-center hover:bg-rose-600 hover:text-white transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                      <p className="text-xs font-semibold text-[var(--text-primary)] line-clamp-2 leading-relaxed">
                        {mem.caption || 'لحظة موثقة للثلاثي'}
                      </p>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                        <span className="font-semibold text-[var(--text-secondary)] truncate">
                          {sender?.name ?? mem.senderId}
                        </span>
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 shrink-0" />
                          {mem.districtName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-[var(--text-faint)] font-mono-nums">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>{formatArabicMonthLabel(mem.monthKey)}</span>
                        <span>· {mem.createdAt}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ActionModal>

      <ImageLightboxModal
        open={Boolean(zoomMemory)}
        onClose={() => setZoomMemory(null)}
        imageUrl={zoomMemory?.imageUrl ?? ''}
        mediaId={zoomMemory?.mediaId}
        title={zoomMemory?.caption || 'ذكرى محفوظة'}
        subtitle={
          zoomMemory
            ? `${zoomSender?.name ?? zoomMemory.senderId} · ${zoomMemory.districtName} · ${formatArabicMonthLabel(zoomMemory.monthKey)}`
            : undefined
        }
      />
    </>
  );
}
