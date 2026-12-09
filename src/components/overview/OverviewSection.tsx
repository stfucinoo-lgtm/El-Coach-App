import { useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  Feather,
  LocateFixed,
  MapPin,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { PRESENCE_META } from '../../data/seedData';
import { useClub } from '../../store/ClubContext';
import type { PresenceCode } from '../../types/club';
import { ActionModal } from '../common/ActionModal';
import { BadgesGrid } from '../common/BadgesGrid';
import { MemberAvatar } from '../common/MemberAvatar';
import { MonthlyWrappedCard } from './MonthlyWrappedCard';

const PRESENCE_OPTIONS: PresenceCode[] = [
  'available',
  'busy',
  'mission',
  'trading',
  'enroute',
];

export function OverviewSection() {
  const {
    members,
    activeMember,
    leaderboard,
    badgesByMember,
    monthlyWrapped,
    sharedWalletBalance,
    tradingBalance,
    goldenPenInfo,
    updateMemberPresence,
    updateMemberGpsLocation,
    setActiveSection,
    openMemberProfile,
    resetDemoData,
  } = useClub();

  const [showStatusModal, setShowStatusModal] = useState(false);
  const [draftPresence, setDraftPresence] = useState<PresenceCode>(activeMember.presence);
  const [customInput, setCustomInput] = useState(activeMember.customStatus);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);

  useEffect(() => {
    setDraftPresence(activeMember.presence);
    setCustomInput(activeMember.customStatus);
  }, [activeMember.id, activeMember.presence, activeMember.customStatus]);

  const otherMembers = members.filter((m) => m.id !== activeMember.id);
  const goldenWinnerName =
    members.find((m) => m.id === goldenPenInfo.winnerId)?.name ?? 'غير محدد';

  const handleOpenStatusModal = () => {
    setDraftPresence(activeMember.presence);
    setCustomInput(activeMember.customStatus);
    setShowStatusModal(true);
  };

  const handleStatusSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMemberPresence(activeMember.id, draftPresence, customInput.trim());
    setShowStatusModal(false);
  };

  const handleRequestGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsFeedback('يمكنك تعيين الموقع يدوياً من الخريطة.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updateMemberGpsLocation(activeMember.id, pos.coords.latitude, pos.coords.longitude);
        setGpsFeedback('تم تحديث الموقع بنجاح.');
      },
      () => {
        setGpsFeedback('تم تعذر GPS — استخدم التثبيت اليدوي على الخريطة.');
      },
      { enableHighAccuracy: false, timeout: 5000 }
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. Other Two Friends Status First + Side Button for Updating Own Status */}
      <section aria-label="حالة العضوين الآخرين" className="space-y-4">
        <div className="bg-[#131822] border border-[#242D3F] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#E5A93C]" />
            <div>
              <h2 className="text-base font-bold font-display text-[#EDF1F7]">
                حالة العضوين الآن
              </h2>
              <p className="text-xs text-[#94A3B8]">
                حالتك:{' '}
                <span className={PRESENCE_META[activeMember.presence].colorClass}>
                  {PRESENCE_META[activeMember.presence].label}
                </span>
                {activeMember.customStatus ? ` · «${activeMember.customStatus}»` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRequestGps}
              className="min-h-[38px] px-3 rounded-lg bg-[#0B0E14] border border-[#242D3F] hover:border-[#E5A93C]/50 text-xs text-[#CBD5E1] flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <LocateFixed className="w-3.5 h-3.5 text-[#E5A93C]" />
              <span>تحديث الموقع</span>
            </button>

            <button
              type="button"
              onClick={handleOpenStatusModal}
              className="min-h-[38px] px-4 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>تحديث حالتي</span>
            </button>

            <button
              type="button"
              onClick={resetDemoData}
              className="min-h-[38px] px-2 text-xs text-[#64748B] hover:text-[#CBD5E1] transition-colors"
            >
              إعادة ضبط
            </button>
          </div>
        </div>

        {gpsFeedback && (
          <p className="text-xs text-amber-300 px-1">{gpsFeedback}</p>
        )}

        {/* Strictly the other two members only */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {otherMembers.map((member) => {
            const standing = leaderboard.find((s) => s.memberId === member.id);
            const presenceMeta = PRESENCE_META[member.presence];
            const rank = leaderboard.findIndex((s) => s.memberId === member.id) + 1;

            return (
              <article
                key={member.id}
                className="bg-[#131822] border border-[#242D3F] rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3.5">
                    <MemberAvatar
                      name={member.name}
                      avatarUrl={member.avatarUrl}
                      accentColor={member.accentColor}
                      size="lg"
                      hasGoldenPen={standing?.hasGoldenPen}
                    />
                    <div className="min-w-0">
                      <h3 className="text-base font-bold font-display text-[#EDF1F7] truncate">
                        {member.name}
                      </h3>
                      <div className="text-xs text-[#94A3B8] mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className={presenceMeta.colorClass}>{presenceMeta.label}</span>
                        {member.loreTitle && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#E5A93C] truncate">{member.loreTitle}</span>
                          </>
                        )}
                        {member.deviceLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate text-[#64748B]">{member.deviceLabel}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {member.bio && (
                    <p className="text-xs text-[#94A3B8] leading-relaxed line-clamp-2">
                      {member.bio}
                    </p>
                  )}

                  {member.customStatus && (
                    <p className="text-xs text-[#CBD5E1] leading-relaxed">
                      «{member.customStatus}»
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#1E2636] space-y-2 text-xs">
                  <div className="flex items-center justify-between text-[#CBD5E1] font-mono-nums">
                    <span className="flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5 text-[#E5A93C]" />
                      <span>{standing?.totalPoints ?? 0} نقطة (المركز {rank})</span>
                    </span>
                    <span className="text-[#94A3B8]">
                      {member.personalBalance.toLocaleString('en-US')} DA
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[#94A3B8] truncate">
                    <MapPin className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
                    <span className="truncate">{member.location.lorePlaceName}</span>
                  </div>

                  <div className="pt-1 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <BadgesGrid badges={badgesByMember[member.id] ?? []} compact />
                    </div>
                    <button
                      type="button"
                      onClick={() => openMemberProfile(member.id)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-[#0B0E14] border border-[#242D3F] hover:border-[#E5A93C]/50 text-[11px] font-semibold text-[#E5A93C] whitespace-nowrap shrink-0 transition-colors"
                    >
                      ملف {member.name.split(' ')[0]}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 2. Clean Quick Summary Row (Without Map Areas Counter) */}
      <section
        aria-label="ملخص سريع"
        className="grid grid-cols-1 sm:grid-cols-3 gap-3"
      >
        <button
          type="button"
          onClick={() => setActiveSection('vault')}
          className="text-right bg-[#131822] hover:bg-[#171E2B] border border-[#242D3F] rounded-xl p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>صندوق النقد الدولي</span>
            <Wallet className="w-4 h-4 text-[#E5A93C]" />
          </div>
          <p className="mt-1.5 text-lg font-bold font-mono-nums text-[#EDF1F7]">
            {sharedWalletBalance.toLocaleString('en-US')} DA
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('vault')}
          className="text-right bg-[#131822] hover:bg-[#171E2B] border border-[#242D3F] rounded-xl p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>حساب التداول</span>
            <Trophy className="w-4 h-4 text-sky-400" />
          </div>
          <p className="mt-1.5 text-lg font-bold font-mono-nums text-[#EDF1F7]">
            ${tradingBalance.toLocaleString('en-US')}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('lexicon')}
          className="text-right bg-[#131822] hover:bg-[#171E2B] border border-[#242D3F] rounded-xl p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>القلم الذهبي</span>
            <Feather className="w-4 h-4 text-[#E5A93C]" />
          </div>
          <p className="mt-1.5 text-lg font-bold font-display text-[#E5A93C] truncate">
            {goldenWinnerName}
          </p>
        </button>
      </section>

      {/* 3. Monthly Wrapped Summary */}
      <MonthlyWrappedCard
        wrapped={monthlyWrapped}
        onNavigate={(sec) => setActiveSection(sec)}
      />

      {/* Pop-up Modal: Update Own Presence & Short Note */}
      <ActionModal
        open={showStatusModal}
        onClose={() => setShowStatusModal(false)}
        title="تحديث حالتك وملاحظتك"
        subtitle={`الحساب النشط: ${activeMember.name}`}
      >
        <form onSubmit={handleStatusSubmit} className="space-y-4">
          <div className="space-y-2">
            <span className="block text-xs text-[#CBD5E1]">اختر حالتك الآن</span>
            <div className="flex flex-wrap gap-2">
              {PRESENCE_OPTIONS.map((code) => {
                const meta = PRESENCE_META[code];
                const isSelected = draftPresence === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setDraftPresence(code)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap ${
                      isSelected
                        ? `${meta.badgeBg} ${meta.colorClass}`
                        : 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8] hover:text-[#EDF1F7]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: meta.dotColor }}
                      aria-hidden="true"
                    />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="custom-status-input" className="block text-xs text-[#CBD5E1] mb-1">
              رسالة حالة قصيرة
            </label>
            <input
              id="custom-status-input"
              type="text"
              maxLength={60}
              autoFocus
              aria-label="رسالة حالة قصيرة"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="أضف ملاحظة قصيرة لحالتك..."
              className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3.5 text-sm text-[#EDF1F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#E5A93C]"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[42px] px-4 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>حفظ الحالة</span>
            </button>
            <button
              type="button"
              onClick={() => setShowStatusModal(false)}
              className="min-h-[42px] px-4 rounded-lg bg-[#1A2130] text-xs text-[#CBD5E1]"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </div>
  );
}
