import { useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  Camera,
  ImagePlus,
  MapPin,
  Send,
  Type,
} from 'lucide-react';
import type { LoreDistrict } from '../../types/club';
import { Sheet } from '../ui/CommsPrimitives';

const TEXT_BACKGROUNDS = [
  {
    id: 'emerald',
    label: 'زمردي',
    from: '#064E3B',
    to: '#08090C',
    css: 'linear-gradient(155deg, #064E3B 0%, #047857 42%, #08090C 100%)',
  },
  {
    id: 'obsidian',
    label: 'داكن',
    from: '#1A1E28',
    to: '#08090C',
    css: 'linear-gradient(155deg, #1A1E28 0%, #111318 52%, #08090C 100%)',
  },
  {
    id: 'gold',
    label: 'ذهبي',
    from: '#78350F',
    to: '#08090C',
    css: 'linear-gradient(155deg, #78350F 0%, #92400E 36%, #08090C 100%)',
  },
  {
    id: 'sky',
    label: 'سماوي',
    from: '#0C4A6E',
    to: '#08090C',
    css: 'linear-gradient(155deg, #0C4A6E 0%, #1D4ED8 38%, #08090C 100%)',
  },
] as const;

function renderTextMomentDataUrl(
  text: string,
  fromColor: string,
  toColor: string
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, 720, 1280);
  grad.addColorStop(0, fromColor);
  grad.addColorStop(1, toColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 720, 1280);

  // Subtle ambient glow
  const glow = ctx.createRadialGradient(360, 420, 40, 360, 420, 440);
  glow.addColorStop(0, 'rgba(255,255,255,0.12)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 720, 1280);

  // Wrapped centered Arabic text
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.font = '700 54px "IBM Plex Sans Arabic", "Cairo", sans-serif';

  const maxWidth = 580;
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  const lineHeight = 84;
  const startY = 640 - ((lines.length - 1) * lineHeight) / 2;
  lines.slice(0, 8).forEach((ln, i) => {
    ctx.fillText(ln, 360, startY + i * lineHeight);
  });

  return canvas.toDataURL('image/jpeg', 0.86);
}

export interface CreateMomentSheetProps {
  open: boolean;
  authorName: string;
  districts: LoreDistrict[];
  presetImages: { label: string; url: string }[];
  imageUrl: string;
  caption: string;
  district: string;
  uploading: boolean;
  uploadError: string | null;
  saveToMemories: boolean;
  onClose: () => void;
  onSelectPreset: (url: string) => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onCaptionChange: (value: string) => void;
  onDistrictChange: (value: string) => void;
  onSaveToMemoriesChange: (value: boolean) => void;
  onSubmitPhoto: (e: React.FormEvent) => void;
  onSubmitTextMoment: (input: {
    caption: string;
    imageUrl: string;
    districtName: string;
  }) => void;
}

export function CreateMomentSheet({
  open,
  authorName,
  districts,
  presetImages,
  imageUrl,
  caption,
  district,
  uploading,
  uploadError,
  saveToMemories,
  onClose,
  onSelectPreset,
  onFileUpload,
  onCaptionChange,
  onDistrictChange,
  onSaveToMemoriesChange,
  onSubmitPhoto,
  onSubmitTextMoment,
}: CreateMomentSheetProps) {
  const [mode, setMode] = useState<'photo' | 'text'>('photo');
  const [bgIndex, setBgIndex] = useState(0);
  const [storyText, setStoryText] = useState('');

  const selectedBg = TEXT_BACKGROUNDS[bgIndex] ?? TEXT_BACKGROUNDS[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'text') {
      const trimmed = storyText.trim();
      if (!trimmed) return;
      const dataUrl = renderTextMomentDataUrl(trimmed, selectedBg.from, selectedBg.to);
      if (!dataUrl) return;
      onSubmitTextMoment({
        caption: trimmed,
        imageUrl: dataUrl,
        districtName: district,
      });
      setStoryText('');
      return;
    }
    onSubmitPhoto(e);
  };

  const canSubmit =
    !uploading &&
    (mode === 'text' ? storyText.trim().length > 0 : caption.trim().length > 0);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      fullScreen
      darkStage
      title="إرسال لحظة جديدة"
      subtitle={`باسم ${authorName} · تختفي بعد 24 ساعة`}
      footer={
        <div className="max-w-lg mx-auto space-y-3">
          {/* Save to Memories Toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={saveToMemories}
            onClick={() => onSaveToMemoriesChange(!saveToMemories)}
            className="w-full min-h-[44px] px-4 rounded-full bg-white/8 hover:bg-white/12 flex items-center justify-between gap-3 text-sm transition-colors"
          >
            <span className="inline-flex items-center gap-2 text-white font-medium">
              <BookmarkCheck
                className={`w-4 h-4 ${
                  saveToMemories ? 'text-[var(--gold)]' : 'text-white/60'
                }`}
                strokeWidth={2}
              />
              <span>حفظ تلقائياً في أرشيف الذكريات</span>
            </span>
            <span
              className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                saveToMemories ? 'bg-[var(--accent-primary)] justify-end' : 'bg-white/20 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
            </span>
          </button>

          {/* Big Primary Send Button */}
          <button
            type="submit"
            form="create-moment-form"
            disabled={!canSubmit}
            className="w-full min-h-[52px] rounded-full btn-cta-emerald text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:pointer-events-none transition-all active:scale-[0.97]"
          >
            <Send className="w-5 h-5 rtl:-scale-x-100" strokeWidth={2} />
            <span>{uploading ? 'جاري تجهيز اللحظة...' : 'إرسال اللحظة للثلاثي'}</span>
          </button>
        </div>
      }
    >
      <form
        id="create-moment-form"
        onSubmit={handleSubmit}
        className="max-w-lg mx-auto px-4 py-4 space-y-4"
      >
        {/* Mode Switcher: Photo vs Text-only */}
        <div
          role="tablist"
          aria-label="نوع اللحظة"
          className="grid grid-cols-2 gap-1 p-1 rounded-full bg-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'photo'}
            onClick={() => setMode('photo')}
            className={`min-h-[44px] rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
              mode === 'photo'
                ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)] font-bold'
                : 'text-white/80 hover:text-white'
            }`}
          >
            <Camera className="w-4 h-4" strokeWidth={2} />
            <span>صورة / كاميرا</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'text'}
            onClick={() => setMode('text')}
            className={`min-h-[44px] rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
              mode === 'text'
                ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)] font-bold'
                : 'text-white/80 hover:text-white'
            }`}
          >
            <Type className="w-4 h-4" strokeWidth={2} />
            <span>لحظة نصية</span>
          </button>
        </div>

        {/* Visual Stage Preview */}
        {mode === 'photo' ? (
          <div className="space-y-3">
            <div className="relative aspect-[4/5] max-h-[48dvh] mx-auto rounded-[24px] overflow-hidden bg-[var(--call-tile-bg)]">
              {uploading ? (
                <div className="w-full h-full animate-skeleton bg-white/10 flex items-center justify-center text-sm text-white/75">
                  جاري تجهيز الصورة...
                </div>
              ) : (
                <img
                  src={imageUrl}
                  alt="معاينة اللحظة"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20 pointer-events-none" />
              {caption.trim() && (
                <p className="absolute bottom-4 inset-x-4 text-sm sm:text-base font-semibold text-white text-center drop-shadow">
                  {caption}
                </p>
              )}
            </div>

            {/* Camera Capture + Gallery Pick */}
            <div className="grid grid-cols-2 gap-2.5">
              <label className="min-h-[46px] px-4 rounded-full bg-white/12 hover:bg-white/18 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors">
                <Camera className="w-4 h-4 text-[var(--accent-primary)]" strokeWidth={2} />
                <span>التقاط بالكاميرا</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploading}
                  onChange={onFileUpload}
                  className="sr-only"
                />
              </label>
              <label className="min-h-[46px] px-4 rounded-full bg-white/12 hover:bg-white/18 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors">
                <ImagePlus className="w-4 h-4 text-[var(--accent-primary)]" strokeWidth={2} />
                <span>من المعرض</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  onChange={onFileUpload}
                  className="sr-only"
                />
              </label>
            </div>

            {/* Preset quick images */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {presetImages.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => onSelectPreset(preset.url)}
                  className={`min-h-[38px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                    imageUrl === preset.url
                      ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] font-semibold'
                      : 'bg-white/8 text-white/80 hover:bg-white/15'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {uploadError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-[14px] bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3.5 py-2.5 text-xs text-white"
              >
                <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            <input
              type="text"
              required
              aria-label="تعليق اللحظة الفورية"
              value={caption}
              onChange={(e) => onCaptionChange(e.target.value)}
              placeholder="أضف تعليقاً قصيراً للحظة..."
              className="w-full min-h-[46px] rounded-[16px] bg-white/10 border border-white/15 focus:border-[var(--accent-primary)] px-4 text-sm text-white placeholder:text-white/55 outline-none"
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div
              className="relative aspect-[4/5] max-h-[48dvh] mx-auto rounded-[24px] p-6 flex items-center justify-center overflow-hidden transition-all duration-200"
              style={{ background: selectedBg.css }}
            >
              <textarea
                rows={4}
                required
                aria-label="نص اللحظة"
                value={storyText}
                onChange={(e) => setStoryText(e.target.value)}
                placeholder="اكتب لحظتك هنا..."
                className="w-full bg-transparent text-center text-[22px] sm:text-[26px] font-bold font-display text-white placeholder:text-white/55 leading-[1.45] outline-none resize-none"
              />
            </div>

            {/* Existing-Palette Background Swatches */}
            <div className="flex items-center justify-center gap-3">
              {TEXT_BACKGROUNDS.map((bg, idx) => {
                const active = idx === bgIndex;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    aria-label={`خلفية ${bg.label}`}
                    aria-pressed={active}
                    onClick={() => setBgIndex(idx)}
                    className={`w-11 h-11 rounded-full transition-transform active:scale-[0.95] ${
                      active ? 'ring-2 ring-white ring-offset-2 ring-offset-[var(--call-stage)]' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ background: bg.css }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Oran District Selector */}
        <div className="flex items-center gap-2 rounded-[16px] bg-white/10 border border-white/15 px-3.5 min-h-[46px]">
          <MapPin className="w-4 h-4 text-[var(--accent-primary)] shrink-0" strokeWidth={1.9} />
          <select
            aria-label="المنطقة"
            value={district}
            onChange={(e) => onDistrictChange(e.target.value)}
            className="flex-1 bg-transparent text-sm text-white outline-none min-h-[44px]"
          >
            {districts.length === 0 ? (
              <option value="ولاية وهران" className="bg-[#111318] text-white">
                ولاية وهران
              </option>
            ) : (
              districts.map((d) => (
                <option
                  key={d.id}
                  value={d.loreName}
                  className="bg-[#111318] text-white"
                >
                  {d.loreName}
                </option>
              ))
            )}
          </select>
        </div>
      </form>
    </Sheet>
  );
}
