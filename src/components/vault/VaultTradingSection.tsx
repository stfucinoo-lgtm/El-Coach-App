import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CandlestickChart,
  Edit3,
  Landmark,
  Plus,
  Wallet,
} from 'lucide-react';
import { calculateDepositPoints } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type { TradeUpdate } from '../../types/club';
import { ActionModal } from '../common/ActionModal';
import { FinancialGoalsPanel } from '../common/FinancialGoalsPanel';
import { MemberAvatar } from '../common/MemberAvatar';
import { SparklineCurve } from '../common/TelemetryCharts';

export function VaultTradingSection() {
  const {
    members,
    activeMember,
    sharedWalletBalance,
    transactions,
    tradingBalance,
    trades,
    scoringRules,
    depositToSharedWallet,
    setSharedWalletBalance,
    setTradingAccountBalance,
    setPersonalWalletBalance,
    addPersonalTransaction,
    addTradeUpdate,
  } = useClub();

  const [showSharedModal, setShowSharedModal] = useState(false);
  const [depositAmount, setDepositAmount] = useState('200');
  const [depositNote, setDepositNote] = useState('');

  const [showEditSharedModal, setShowEditSharedModal] = useState(false);
  const [editSharedValue, setEditSharedValue] = useState('');
  const [editSharedNote, setEditSharedNote] = useState('');

  const [showEditTradingModal, setShowEditTradingModal] = useState(false);
  const [editTradingValue, setEditTradingValue] = useState('');
  const [editTradingNote, setEditTradingNote] = useState('');

  const [showEditPersonalModal, setShowEditPersonalModal] = useState(false);
  const [editPersonalValue, setEditPersonalValue] = useState('');
  const [editPersonalNote, setEditPersonalNote] = useState('');

  const [showPersonalModal, setShowPersonalModal] = useState(false);
  const [personalDir, setPersonalDir] = useState<'in' | 'out'>('in');
  const [personalAmount, setPersonalAmount] = useState('');
  const [personalNote, setPersonalNote] = useState('');

  const [showTradeModal, setShowTradeModal] = useState(false);
  const [tradeAsset, setTradeAsset] = useState('');
  const [tradeSide, setTradeSide] = useState<TradeUpdate['side']>('long');
  const [tradePnl, setTradePnl] = useState('');
  const [tradeSummary, setTradeSummary] = useState('');

  const sharedTxs = transactions.filter((t) => t.walletType === 'shared');
  const personalTxs = transactions.filter((t) => t.walletType === 'personal');

  const previewPoints = calculateDepositPoints(Number(depositAmount) || 0, scoringRules);
  const netTradesPnl = trades.reduce((sum, t) => sum + t.pnlChange, 0);

  // Build chronological cumulative curve for Shared Vault Sparkline
  const sharedCurve = (() => {
    if (sharedTxs.length === 0) return [0, 0];
    let running = 0;
    const pts = [0];
    for (const tx of [...sharedTxs].reverse().slice(-10)) {
      running = Math.max(0, running + (tx.direction === 'in' ? tx.amount : -tx.amount));
      pts.push(running);
    }
    return pts;
  })();

  // Build chronological cumulative curve for Trading Balance Sparkline
  const tradingCurve = (() => {
    if (trades.length === 0) return [tradingBalance, tradingBalance];
    const recent = trades.slice(0, 10);
    const pts: number[] = [tradingBalance];
    let back = tradingBalance;
    for (const tr of recent) {
      back = Math.max(0, back - tr.pnlChange);
      pts.unshift(back);
    }
    return pts;
  })();

  const handleSharedDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(depositAmount);
    if (!amt || amt <= 0) return;
    depositToSharedWallet(activeMember.id, amt, depositNote.trim());
    setDepositNote('');
    setShowSharedModal(false);
  };

  const handlePersonalTx = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(personalAmount);
    if (!amt || amt <= 0) return;
    addPersonalTransaction(activeMember.id, personalDir, amt, personalNote.trim());
    setPersonalAmount('');
    setPersonalNote('');
    setShowPersonalModal(false);
  };

  const handleTradeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tradeAsset.trim() || !tradeSummary.trim()) return;
    addTradeUpdate({
      asset: tradeAsset.trim(),
      side: tradeSide,
      pnlChange: Number(tradePnl) || 0,
      summary: tradeSummary.trim(),
    });
    setTradeAsset('');
    setTradePnl('');
    setTradeSummary('');
    setShowTradeModal(false);
  };

  const handleOpenEditShared = () => {
    setEditSharedValue(String(sharedWalletBalance));
    setEditSharedNote('');
    setShowEditSharedModal(true);
  };

  const handleSaveSharedBalance = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(editSharedValue);
    if (Number.isNaN(val) || val < 0) return;
    setSharedWalletBalance(val, editSharedNote);
    setShowEditSharedModal(false);
  };

  const handleOpenEditTrading = () => {
    setEditTradingValue(String(tradingBalance));
    setEditTradingNote('');
    setShowEditTradingModal(true);
  };

  const handleSaveTradingBalance = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(editTradingValue);
    if (Number.isNaN(val) || val < 0) return;
    setTradingAccountBalance(val, editTradingNote);
    setShowEditTradingModal(false);
  };

  const handleOpenEditPersonal = () => {
    setEditPersonalValue(String(activeMember.personalBalance));
    setEditPersonalNote('');
    setShowEditPersonalModal(true);
  };

  const handleSavePersonalBalance = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(editPersonalValue);
    if (Number.isNaN(val) || val < 0) return;
    setPersonalWalletBalance(activeMember.id, val, editPersonalNote);
    setShowEditPersonalModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Shared Wallet + Trading Hub Top Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* صندوق النقد الدولي — Telemetry Card + Sparkline + Side Action Buttons */}
        <section className="xl:col-span-6 clean-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-primary)]">
                <Landmark className="w-4 h-4" />
                <span>صندوق النقد الدولي للثلاثة</span>
              </div>
              <p className="mt-2 text-3xl sm:text-4xl font-extrabold font-mono-nums text-[var(--text-primary)] tracking-tight">
                {sharedWalletBalance.toLocaleString('en-US')}{' '}
                <span className="text-sm font-normal text-[var(--text-muted)]">DA</span>
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                كل {scoringRules.depositUnitAmount} DA إيداع تمنح +{scoringRules.depositPointsPerUnit} نقطة في الدوري.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenEditShared}
                aria-label="تعديل رصيد صندوق النقد الدولي"
                className="btn-surface-pill min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>تعديل الرصيد</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSharedModal(true)}
                className="btn-cta-emerald min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>إيداع مساهمة</span>
              </button>
            </div>
          </div>

          <SparklineCurve values={sharedCurve} color="#059669" height={40} className="w-full" />

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <h3 className="text-xs font-semibold text-[var(--text-muted)]">
              سجل حركات صندوق النقد الدولي ({sharedTxs.length})
            </h3>
            <div className="divide-y divide-[var(--border-subtle)] max-h-72 overflow-y-auto">
              {sharedTxs.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-faint)]">
                  لا توجد مساهمات أو تعديلات بعد — الرصيد الحالي 0 DA.
                </p>
              ) : sharedTxs.map((tx) => {
                const member = members.find((m) => m.id === tx.memberId);
                const pts = tx.direction === 'in' ? calculateDepositPoints(tx.amount, scoringRules) : 0;
                return (
                  <div
                    key={tx.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--text-primary)] truncate">
                        {member?.name} · {tx.note}
                      </div>
                      <div className="text-[var(--text-muted)] mt-0.5">{tx.createdAt}</div>
                    </div>
                    <div className="text-left shrink-0 font-mono-nums">
                      <div
                        className={`font-bold ${
                          tx.direction === 'in'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {tx.direction === 'in' ? '+' : '-'}
                        {tx.amount.toLocaleString('en-US')} DA
                      </div>
                      {pts > 0 && (
                        <div className="text-[11px] font-semibold text-[var(--accent-primary)]">
                          +{pts} نقطة
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Trading Hub — Telemetry Card + Sparkline + Edit Balance Button */}
        <section className="xl:col-span-6 clean-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-400">
                <CandlestickChart className="w-4 h-4" />
                <span>غرفة وحساب التداول المشترك</span>
              </div>
              <p className="mt-2 text-3xl sm:text-4xl font-extrabold font-mono-nums text-[var(--text-primary)] tracking-tight">
                ${tradingBalance.toLocaleString('en-US')}
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1 font-mono-nums">
                صافي نتائج السجل الحالي:{' '}
                <span
                  className={`font-bold ${
                    netTradesPnl >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {netTradesPnl >= 0 ? `↑ +$${netTradesPnl}` : `↓ -$${Math.abs(netTradesPnl)}`}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenEditTrading}
                aria-label="تعديل رصيد حساب التداول المشترك"
                className="btn-surface-pill min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>تعديل الرصيد</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTradeModal(true)}
                className="min-h-[40px] px-4 py-1.5 rounded-full bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>تحديث صفقة</span>
              </button>
            </div>
          </div>

          <SparklineCurve values={tradingCurve} color="#0284C7" height={40} className="w-full" />

          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
            <h3 className="text-xs font-semibold text-[var(--text-muted)]">
              سجل الصفقات والملاحظات ({trades.length})
            </h3>
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {trades.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-faint)]">
                  لا توجد صفقات مسجلة بعد.
                </p>
              ) : trades.map((tr) => {
                const author = members.find((m) => m.id === tr.authorId);
                return (
                  <article
                    key={tr.id}
                    className="bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-xl p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-[var(--text-primary)] font-mono-nums">
                          {tr.asset}
                        </span>
                        <span className="text-[var(--text-muted)]">· {author?.name}</span>
                        <span className="text-[var(--text-faint)]">· {tr.createdAt}</span>
                      </div>
                      <span
                        dir="ltr"
                        className={`text-xs font-bold font-mono-nums inline-block ${
                          tr.pnlChange > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : tr.pnlChange < 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {tr.pnlChange > 0
                          ? `+$${tr.pnlChange}`
                          : tr.pnlChange < 0
                            ? `-$${Math.abs(tr.pnlChange)}`
                            : 'ملاحظة'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{tr.summary}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* 3 Individual Wallets + Personal Ledger History */}
      <section className="clean-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Wallet className="w-5 h-5 text-[var(--accent-primary)]" />
            <div>
              <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
                المحافظ الفردية الثلاث
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                أرصدة الأعضاء وسجل الإيداعات والسحوبات الخاصة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowPersonalModal(true)}
            className="btn-cta-solid min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إيداع / سحب شخصي</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {members.map((m) => {
            const isOwner = m.id === activeMember.id;
            return (
              <div
                key={m.id}
                className={`clean-card-interactive rounded-2xl p-4 space-y-2 ${
                  isOwner ? 'border-[var(--accent-primary-border)] ring-1 ring-[var(--accent-primary)]/15' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <MemberAvatar
                      name={m.name}
                      avatarUrl={m.avatarUrl}
                      accentColor={m.accentColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[var(--text-primary)] truncate">{m.name}</div>
                      <div className="text-xs text-[var(--text-muted)] truncate">{m.loreTitle}</div>
                    </div>
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={handleOpenEditPersonal}
                      aria-label={`تعديل رصيد محفظة ${m.name}`}
                      className="btn-surface-pill min-h-[32px] px-2.5 rounded-full text-[11px] font-semibold text-[var(--accent-primary)] flex items-center gap-1 shrink-0"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>تعديل</span>
                    </button>
                  )}
                </div>
                <div className="pt-2 text-2xl font-bold font-mono-nums text-[var(--text-primary)]">
                  {m.personalBalance.toLocaleString('en-US')}{' '}
                  <span className="text-xs font-normal text-[var(--text-muted)]">DA</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
          <h4 className="text-xs font-semibold text-[var(--text-muted)]">
            سجل الحركات الشخصية ({personalTxs.length})
          </h4>
          <div className="divide-y divide-[var(--border-subtle)] max-h-64 overflow-y-auto">
            {personalTxs.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-faint)]">
                لا توجد حركات شخصية مسجلة بعد.
              </p>
            ) : personalTxs.map((tx) => {
              const m = members.find((item) => item.id === tx.memberId);
              return (
                <div key={tx.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                    {tx.direction === 'in' ? (
                      <ArrowDownLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    )}
                    <span>
                      {m?.name} · {tx.note}
                    </span>
                    <span className="text-[var(--text-faint)]">· {tx.createdAt}</span>
                  </div>
                  <span
                    className={`font-mono-nums font-bold ${
                      tx.direction === 'in'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {tx.direction === 'in' ? '+' : '-'}
                    {tx.amount.toLocaleString('en-US')} DA
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Shared Financial Goals with Progress Bar & Per-Member Contribution % */}
      <FinancialGoalsPanel financeOnly />

      {/* Pop-up Modal: Shared Wallet Deposit */}
      <ActionModal
        open={showSharedModal}
        onClose={() => setShowSharedModal(false)}
        title="إيداع مساهمة في صندوق النقد الدولي"
        subtitle={`باسم: ${activeMember.name} · مكافأة متوقعة: +${previewPoints} نقاط دوري`}
      >
        <form onSubmit={handleSharedDeposit} className="space-y-3.5">
          <div>
            <label htmlFor="shared-amt" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              المبلغ (DA)
            </label>
            <input
              id="shared-amt"
              type="number"
              min={10}
              required
              autoFocus
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] font-mono-nums"
            />
          </div>
          <div>
            <label htmlFor="shared-note" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              ملاحظة المساهمة
            </label>
            <input
              id="shared-note"
              type="text"
              value={depositNote}
              onChange={(e) => setDepositNote(e.target.value)}
              placeholder="مثال: مساهمة جولة ديسمبر"
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="btn-cta-emerald flex-1 min-h-[42px] rounded-lg text-sm font-bold"
            >
              تأكيد الإيداع واحتساب النقاط
            </button>
            <button
              type="button"
              onClick={() => setShowSharedModal(false)}
              className="btn-surface-pill min-h-[42px] px-4 rounded-lg text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Pop-up Modal: Personal Wallet Deposit / Withdrawal */}
      <ActionModal
        open={showPersonalModal}
        onClose={() => setShowPersonalModal(false)}
        title="إيداع أو سحب في المحفظة الخاصة"
        subtitle={`حساب: ${activeMember.name} · الرصيد الحالي: ${activeMember.personalBalance.toLocaleString('en-US')} DA`}
      >
        <form onSubmit={handlePersonalTx} className="space-y-3.5">
          <div>
            <label htmlFor="personal-dir" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              نوع العملية
            </label>
            <select
              id="personal-dir"
              aria-label="نوع الحركة الشخصية"
              value={personalDir}
              onChange={(e) => setPersonalDir(e.target.value as 'in' | 'out')}
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="in">إيداع شخصي (+)</option>
              <option value="out">سحب / مصروف (-)</option>
            </select>
          </div>
          <div>
            <label htmlFor="personal-amt" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              المبلغ (DA)
            </label>
            <input
              id="personal-amt"
              type="number"
              min={1}
              required
              autoFocus
              aria-label="المبلغ الشخصي"
              value={personalAmount}
              onChange={(e) => setPersonalAmount(e.target.value)}
              placeholder="المبلغ"
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] font-mono-nums"
            />
          </div>
          <div>
            <label htmlFor="personal-note" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              وصف الحركة
            </label>
            <input
              id="personal-note"
              type="text"
              aria-label="وصف الحركة"
              value={personalNote}
              onChange={(e) => setPersonalNote(e.target.value)}
              placeholder="مثال: سحب مصاريف أو تحويل أرباح..."
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="btn-cta-emerald flex-1 min-h-[42px] rounded-lg text-sm font-bold"
            >
              تسجيل الحركة
            </button>
            <button
              type="button"
              onClick={() => setShowPersonalModal(false)}
              className="btn-surface-pill min-h-[42px] px-4 rounded-lg text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Pop-up Modal: Trading Update */}
      <ActionModal
        open={showTradeModal}
        onClose={() => setShowTradeModal(false)}
        title="نشر تحديث صفقة أو ملاحظة سوق"
        subtitle={`باسم: ${activeMember.name}`}
      >
        <form onSubmit={handleTradeSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              autoFocus
              aria-label="الأصل أو الرمز"
              value={tradeAsset}
              onChange={(e) => setTradeAsset(e.target.value)}
              placeholder="الرمز (مثل XAUUSD)"
              className="min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
            />
            <select
              aria-label="نوع التحديث"
              value={tradeSide}
              onChange={(e) => setTradeSide(e.target.value as TradeUpdate['side'])}
              className="min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="long">شراء (Long)</option>
              <option value="short">بيع (Short)</option>
              <option value="note">ملاحظة تحليلية</option>
            </select>
            <input
              type="number"
              aria-label="التغير بالدولار"
              value={tradePnl}
              onChange={(e) => setTradePnl(e.target.value)}
              placeholder="النتيجة ($)"
              className="min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] font-mono-nums placeholder:text-[var(--text-faint)]"
            />
          </div>

          <textarea
            rows={3}
            required
            aria-label="ملخص الصفقة"
            value={tradeSummary}
            onChange={(e) => setTradeSummary(e.target.value)}
            placeholder="سبب الدخول/الخروج ومستوى المخاطرة..."
            className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
          />

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[42px] rounded-lg bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 text-sm font-bold"
            >
              تحديث السجل
            </button>
            <button
              type="button"
              onClick={() => setShowTradeModal(false)}
              className="btn-surface-pill min-h-[42px] px-4 rounded-lg text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Pop-up Modal: Edit Shared Fund Balance Directly */}
      <ActionModal
        open={showEditSharedModal}
        onClose={() => setShowEditSharedModal(false)}
        title="تعديل رصيد صندوق النقد الدولي"
        subtitle={`الرصيد الحالي: ${sharedWalletBalance.toLocaleString('en-US')} DA`}
      >
        <form onSubmit={handleSaveSharedBalance} className="space-y-3.5">
          <div>
            <label htmlFor="edit-shared-balance" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              الرصيد الجديد (DA)
            </label>
            <input
              id="edit-shared-balance"
              type="number"
              min={0}
              required
              autoFocus
              value={editSharedValue}
              onChange={(e) => setEditSharedValue(e.target.value)}
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] font-mono-nums"
            />
          </div>
          <div>
            <label htmlFor="edit-shared-note" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              سبب التعديل (اختياري)
            </label>
            <input
              id="edit-shared-note"
              type="text"
              value={editSharedNote}
              onChange={(e) => setEditSharedNote(e.target.value)}
              placeholder="مثال: مطابقة الرصيد الفعلي في الصندوق..."
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="btn-cta-emerald flex-1 min-h-[42px] rounded-lg text-sm font-bold"
            >
              حفظ الرصيد الجديد
            </button>
            <button
              type="button"
              onClick={() => setShowEditSharedModal(false)}
              className="btn-surface-pill min-h-[42px] px-4 rounded-lg text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Pop-up Modal: Edit Shared Trading Account Balance Directly */}
      <ActionModal
        open={showEditTradingModal}
        onClose={() => setShowEditTradingModal(false)}
        title="تعديل رصيد حساب التداول المشترك"
        subtitle={`الرصيد الحالي: $${tradingBalance.toLocaleString('en-US')}`}
      >
        <form onSubmit={handleSaveTradingBalance} className="space-y-3.5">
          <div>
            <label htmlFor="edit-trading-balance" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              الرصيد الجديد ($)
            </label>
            <input
              id="edit-trading-balance"
              type="number"
              step="any"
              min={0}
              required
              autoFocus
              value={editTradingValue}
              onChange={(e) => setEditTradingValue(e.target.value)}
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] font-mono-nums"
            />
          </div>
          <div>
            <label htmlFor="edit-trading-note" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              سبب التعديل (اختياري)
            </label>
            <input
              id="edit-trading-note"
              type="text"
              value={editTradingNote}
              onChange={(e) => setEditTradingNote(e.target.value)}
              placeholder="مثال: مطابقة الرصيد الفعلي في منصة التداول..."
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[44px] rounded-xl bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 text-sm font-bold"
            >
              حفظ رصيد التداول
            </button>
            <button
              type="button"
              onClick={() => setShowEditTradingModal(false)}
              className="btn-surface-pill min-h-[44px] px-4 rounded-xl text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Pop-up Modal: Edit Own Personal Wallet Balance Directly */}
      <ActionModal
        open={showEditPersonalModal}
        onClose={() => setShowEditPersonalModal(false)}
        title={`تعديل رصيد محفظة ${activeMember.name}`}
        subtitle={`الرصيد الحالي: ${activeMember.personalBalance.toLocaleString('en-US')} DA`}
      >
        <form onSubmit={handleSavePersonalBalance} className="space-y-3.5">
          <div>
            <label htmlFor="edit-personal-balance" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              رصيدك الجديد (DA)
            </label>
            <input
              id="edit-personal-balance"
              type="number"
              min={0}
              required
              autoFocus
              value={editPersonalValue}
              onChange={(e) => setEditPersonalValue(e.target.value)}
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] font-mono-nums"
            />
          </div>
          <div>
            <label htmlFor="edit-personal-note" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              ملاحظة التعديل (اختياري)
            </label>
            <input
              id="edit-personal-note"
              type="text"
              value={editPersonalNote}
              onChange={(e) => setEditPersonalNote(e.target.value)}
              placeholder="مثال: تحديث الرصيد الشخصي الفعلي..."
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="btn-cta-emerald flex-1 min-h-[42px] rounded-lg text-sm font-bold"
            >
              حفظ رصيدي الجديد
            </button>
            <button
              type="button"
              onClick={() => setShowEditPersonalModal(false)}
              className="btn-surface-pill min-h-[42px] px-4 rounded-lg text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </div>
  );
}
