import { useState } from 'react';
import { Download, Share, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { ActionModal } from './ActionModal';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="تثبيت التطبيق على الهاتف أو الجهاز"
        className={`min-h-[38px] rounded-xl border border-[#E5A93C]/50 bg-[#1A2130] hover:bg-[#232C40] text-[#E5A93C] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1' : 'px-3 py-1.5'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>تثبيت التطبيق</span>
      </button>

      <ActionModal
        open={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        title="تثبيت El Coach App كتطبيق على جهازك"
        subtitle="سيظهر التطبيق بأيقونة القطرة المدرب على الشاشة الرئيسية"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3.5 bg-[#0B0E14] border border-[#242D3F] rounded-xl p-3.5">
            <img
              src="/pwa-192x192.png"
              alt="أيقونة تطبيق El Coach App"
              className="w-14 h-14 rounded-2xl object-cover border border-[#2F3B52] shrink-0"
            />
            <div className="min-w-0 space-y-0.5">
              <div dir="ltr" className="text-sm font-extrabold font-display text-[#EDF1F7] text-right">
                El Coach App
              </div>
              <p className="text-xs text-[#94A3B8]">
                يعمل كتطبيق مستقل بملء الشاشة مع دعم العمل دون إنترنت.
              </p>
            </div>
          </div>

          {isIOS ? (
            <div className="bg-[#0B0E14] border border-[#242D3F] rounded-xl p-4 space-y-2.5 text-xs text-[#CBD5E1] leading-relaxed">
              <div className="font-bold text-[#E5A93C] flex items-center gap-1.5">
                <Share className="w-4 h-4" />
                <span>لأجهزة الآيفون (Safari)</span>
              </div>
              <p>1. افتح رابط التطبيق في متصفح <strong>Safari</strong>.</p>
              <p>2. اضغط على زر <strong>المشاركة (Share)</strong> في أسفل الشاشة.</p>
              <p>3. اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong> ثم اضغط <strong>إضافة</strong>.</p>
            </div>
          ) : (
            <div className="bg-[#0B0E14] border border-[#242D3F] rounded-xl p-4 space-y-2.5 text-xs text-[#CBD5E1] leading-relaxed">
              <div className="font-bold text-[#E5A93C] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>لأجهزة الأندرويد والكمبيوتر (Chrome / Edge)</span>
              </div>
              <p>1. افتح رابط التطبيق مباشرة في متصفح <strong>Chrome</strong> أو <strong>Safari</strong> (خارج نافذة المعاينة).</p>
              <p>2. اضغط على زر <strong>تثبيت التطبيق</strong> أو من قائمة المتصفح (⋮) اختر <strong>إضافة إلى الشاشة الرئيسية / Install App</strong>.</p>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowGuideModal(false)}
            className="w-full min-h-[40px] rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold transition-colors"
          >
            فهمت
          </button>
        </div>
      </ActionModal>
    </>
  );
}
