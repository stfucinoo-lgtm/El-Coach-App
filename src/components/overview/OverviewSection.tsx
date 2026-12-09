import { useEffect, useState } from 'react';
import {
  ArrowUpLeft,
  Check,
  Compass,
  Edit3,
  Feather,
  LocateFixed,
  MapPin,
  RotateCcw,
  Target,
  Trophy,
  Wallet,
} from 'lucide-react';
import { PRESENCE_META } from '../../data/seedData';
import { computeFinancialGoalBreakdown } from '../../logic/tacticalRules';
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
    goals,
    districts,
    markers,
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
  const orderedPulseMembers = [activeMember, ...otherMembers];
  const goldenWinnerName =
    members.find((m) => m.id === goldenPenInfo.winnerId)?.name ?? 'غير محدد';

  const topFinancialGoal =
    goals.find((g) => g.category === 'finance' || g.category === 'trading') ??
    goals[0];
  const topGoalBreakdown = topFinancialGoal
    ? computeFinancialGoalBreakdown(topFinancialGoal, members)
    : null;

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
        setGpsFeedback('تعذر GPS — استخدم التثبيت اليدوي على الخريطة.');
      },
      { enableHighAccuracy: false, timeout: 5000 }
    );
  };

  return (
    <div className="space-y-5">
      {/* 1. Live Stories / Status Pulse Strip + Quick Controls */}
      <section
        aria-label="النبض الحي للثلاثي"
        className="rounded-3xl bg-[#121724]/82 backdrop-blur-xl border border-white/10 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-4 sm:gap-6 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
          {orderedPulseMembers.map((m) => {
            const isSelf = m.id === activeMember.id;
            const pMeta = PRESENCE_META[m.presence];
            const firstName = m.name.split(' ')[0];
            const noteText = m.customStatus ? m.customStatus : pMeta.label;

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  if (isSelf) {
                    handleOpenStatusModal();
                  } else {
                    openMemberProfile(m.id);
                  }
                }}
                aria-label={
                  isSelf
                    ? `تحديث حالتك (${firstName})`
                    : `فتح ملف ${firstName}`
                }
                className="group flex flex-col items-center gap-1.5 min-w-[74px] shrink-0 text-center"
              >
                <span className="max-w-[104px] truncate rounded-full bg-white/[0.07] border border-white/12 px-2.5 py-0.5 text-[10px] text-[#CBD5E1] group-hover:border-[#E5A93C]/50 transition-colors">
                  {noteText}
                </span>
                <div
                  className="p-[2.5px] rounded-full transition-transform duration-150 group-hover:scale-105"
                  style={{
                    boxShadow: `0 0 0 2px ${pMeta.dotColor}`,
                  }}
                >
                  <MemberAvatar
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    accentColor={m.accentColor}
                    size="md"
                    rounded="full"
                  />
                </div>
                <span className="text-xs font-bold text-[#EDF1F7]">
                  {isSelf ? `أنت (${firstName})` : firstName}
                </span>
                <span className={`text-[10px] ${pMeta.colorClass}`}>
                  {pMeta.label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 border-t lg:border-t-0 border-white/8 pt-3 lg:pt-0">
          <button
            type="button"
            onClick={handleRequestGps}
            className="min-h-[40px] px-3.5 rounded-full bg-white/[0.05] hover:bg-white/[0.09] border border-white/12 text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <LocateFixed className="w-3.5 h-3.5 text-[#E5A93C]" />
            <span>تحديث الموقع</span>
          </button>

          <button
            type="button"
            onClick={handleOpenStatusModal}
            className="min-h-[40px] px-4 rounded-full bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>تحديث حالتي</span>
          </button>

          <button
            type="button"
            onClick={resetDemoData}
            aria-label="إعادة ضبط"
            title="إعادة ضبط البيانات"
            className="min-h-[40px] px-3 rounded-full text-xs text-[#64748B] hover:text-[#CBD5E1] hover:bg-white/[0.04] flex items-center gap-1 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة ضبط</span>
          </button>
        </div>
      </section>

      {gpsFeedback && (
        <p className="text-xs text-amber-300 px-2">{gpsFeedback}</p>
      )}

      {/* 2. Bento Cockpit Grid: 2 Friends + Live Oran Mini-Map + Revolut Vault & Goal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Friends Bento Column */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {otherMembers.map((member) => {
            const standing = leaderboard.find((s) => s.memberId === member.id);
            const presenceMeta = PRESENCE_META[member.presence];
            const rank = leaderboard.findIndex((s) => s.memberId === member.id) + 1;

            return (
              <article
                key={member.id}
                className="flex-1 rounded-3xl bg-[#121724]/82 backdrop-blur-xl border border-white/10 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <MemberAvatar
                        name={member.name}
                        avatarUrl={member.avatarUrl}
                        accentColor={member.accentColor}
                        size="lg"
                        rounded="full"
                        hasGoldenPen={standing?.hasGoldenPen}
                      />
                      <div className="min-w-0">
                        <h2 className="text-lg font-extrabold font-display text-[#EDF1F7] truncate">
                          {member.name}
                        </h2>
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

                    <button
                      type="button"
                      onClick={() => openMemberProfile(member.id)}
                      className="min-h-[36px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-[#E5A93C]/50 text-xs font-semibold text-[#E5A93C] whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors"
                    >
                      <span>ملف {member.name.split(' ')[0]}</span>
                      <ArrowUpLeft className="w-3.5 h-3.5" />
                    </button>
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

                <div className="pt-3 border-t border-white/10 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[#CBD5E1] font-mono-nums">
                    <span className="flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5 text-[#E5A93C]" />
                      <span>
                        {standing?.totalPoints ?? 0} نقطة · المركز {rank}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 text-[#94A3B8]">
                      <MapPin className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
                      <span className="truncate max-w-[190px]">{member.location.lorePlaceName}</span>
                    </span>
                    <span className="text-[#EDF1F7] font-semibold">
                      {member.personalBalance.toLocaleString('en-US')} DA
                    </span>
                  </div>

                  <BadgesGrid badges={badgesByMember[member.id] ?? []} compact />
                </div>
              </article>
            );
          })}
        </div>

        {/* Right Bento Stack: Live Oran Mini-Map + Revolut Vault + Golden Pen */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Interactive Oran Live Mini-Map Bento */}
          <button
            type="button"
            onClick={() => setActiveSection('map')}
            className="group relative rounded-3xl bg-[#0D131F] border border-white/12 hover:border-[#E5A93C]/50 overflow-hidden min-h-[205px] p-4 flex flex-col justify-between text-right transition-colors"
          >
            {/* Tactical Oran Radar & Coastline SVG Backdrop */}
            <svg
              aria-hidden="true"
              viewBox="0 0 320 180"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
            >
              <defs>
                <linearGradient id="oranCoastGlow" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#1E293B" stopOpacity="0.6" />
                  <stop offset="100%" stopColor="#0B0E14" stopOpacity="0.95" />
                </linearGradient>
              </defs>
              <rect width="320" height="180" fill="url(#oranCoastGlow)" />
              <path
                d="M0 44 Q 65 26, 128 48 T 250 35 T 320 52 L 320 0 L 0 0 Z"
                fill="#0F2942"
                fillOpacity="0.55"
              />
              <path
                d="M0 44 Q 65 26, 128 48 T 250 35 T 320 52"
                fill="none"
                stroke="#38BDF8"
                strokeOpacity="0.35"
                strokeWidth="1.5"
              />
              <g stroke="#ffffff" strokeOpacity="0.06" strokeWidth="1">
                <line x1="64" y1="0" x2="64" y2="180" />
                <line x1="128" y1="0" x2="128" y2="180" />
                <line x1="192" y1="0" x2="192" y2="180" />
                <line x1="256" y1="0" x2="256" y2="180" />
                <line x1="0" y1="60" x2="320" y2="60" />
                <line x1="0" y1="120" x2="320" y2="120" />
              </g>
            </svg>

            {/* Live Member Pins inside Mini-Map */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              {members.map((m) => {
                const left = Math.max(12, Math.min(88, m.location.mapX));
                const top = Math.max(22, Math.min(76, m.location.mapY));
                return (
                  <div
                    key={m.id}
                    style={{ left: `${left}%`, top: `${top}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5"
                  >
                    <span
                      className="w-4 h-4 rounded-full border-2 border-[#0B0E14] shadow-lg"
                      style={{ backgroundColor: m.accentColor }}
                    />
                    <span className="px-1.5 py-0.5 rounded bg-[#0B0E14]/85 text-[9px] font-bold text-[#EDF1F7] whitespace-nowrap">
                      {m.name.split(' ')[0]}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="relative z-10 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#EDF1F7]">
                <Compass className="w-4 h-4 text-[#E5A93C]" />
                <span>خريطة وهران الحية</span>
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-[#E5A93C] flex items-center gap-1 group-hover:bg-[#E5A93C] group-hover:text-[#0B0E14] transition-colors">
                <span>فتح</span>
                <ArrowUpLeft className="w-3 h-3" />
              </span>
            </div>

            <div className="relative z-10 pt-10 flex items-center justify-between text-[11px] text-[#CBD5E1]">
              <span className="truncate">{activeMember.location.lorePlaceName}</span>
              <span className="font-mono-nums text-[#94A3B8] shrink-0">
                {markers.length} أماكن · {districts.length} مناطق
              </span>
            </div>
          </button>

          {/* Revolut-Style Shared Vault + Goal Progress Bento Card */}
          <button
            type="button"
            onClick={() => setActiveSection('vault')}
            className="text-right rounded-3xl bg-[#121724]/82 backdrop-blur-xl border border-white/10 hover:border-[#E5A93C]/45 p-5 space-y-4 transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                  <Wallet className="w-3.5 h-3.5 text-[#E5A93C]" />
                  <span>صندوق النقد المشترك</span>
                </div>
                <p className="mt-1.5 text-2xl sm:text-3xl font-extrabold font-mono-nums text-[#EDF1F7] tracking-tight">
                  {sharedWalletBalance.toLocaleString('en-US')}{' '}
                  <span className="text-xs font-semibold text-[#94A3B8]">DA</span>
                </p>
              </div>

              <div className="text-left">
                <div className="text-[11px] text-[#94A3B8]">التداول</div>
                <div className="text-base font-bold font-mono-nums text-sky-400 mt-0.5">
                  ${tradingBalance.toLocaleString('en-US')}
                </div>
              </div>
            </div>

            {topFinancialGoal && topGoalBreakdown ? (
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#CBD5E1] flex items-center gap-1.5 truncate">
                    <Target className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
                    <span className="truncate">{topFinancialGoal.title}</span>
                  </span>
                  <span className="font-mono-nums font-bold text-[#E5A93C] shrink-0">
                    {topGoalBreakdown.completionPercent}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-[#E5A93C] to-emerald-400 transition-all duration-300"
                    style={{ width: `${topGoalBreakdown.completionPercent}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="pt-3 border-t border-white/10 text-xs text-[#94A3B8]">
                افتح المحافظ لإضافة هدف مالي مشترك للثلاثي.
              </div>
            )}
          </button>

          {/* Golden Pen Spotlight Row */}
          <button
            type="button"
            onClick={() => setActiveSection('lexicon')}
            className="text-right rounded-3xl bg-[#121724]/82 backdrop-blur-xl border border-white/10 hover:border-[#E5A93C]/45 px-5 py-4 flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#E5A93C]/15 border border-[#E5A93C]/35 flex items-center justify-center shrink-0">
                <Feather className="w-4 h-4 text-[#E5A93C]" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-[#94A3B8]">حامل القلم الذهبي</div>
                <div className="text-base font-bold font-display text-[#E5A93C] truncate">
                  {goldenWinnerName}
                </div>
              </div>
            </div>
            <ArrowUpLeft className="w-4 h-4 text-[#94A3B8] shrink-0" />
          </button>
        </div>
      </div>

      {/* 3. Monthly Wrapped Summary */}
      <MonthlyWrappedCard
        wrapped={monthlyWrapped}
        onNavigate={(sec) => setActiveSection(sec)}
      />

      {/* Bottom Sheet / Modal: Update Own Presence & Short Note */}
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
                    className={`min-h-[42px] px-3.5 py-1.5 rounded-full border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap ${
                      isSelected
                        ? `${meta.badgeBg} ${meta.colorClass}`
                        : 'bg-[#0B0E14] border-white/12 text-[#94A3B8] hover:text-[#EDF1F7]'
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
              className="w-full min-h-[44px] bg-[#0B0E14] border border-white/12 rounded-xl px-3.5 text-sm text-[#EDF1F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#E5A93C]"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>حفظ الحالة</span>
            </button>
            <button
              type="button"
              onClick={() => setShowStatusModal(false)}
              className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] text-xs text-[#CBD5E1]"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </div>
  );
}
