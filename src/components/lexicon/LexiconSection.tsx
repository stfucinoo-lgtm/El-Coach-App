import { useState } from 'react';
import { BookOpen, Feather, Plus, Sparkles } from 'lucide-react';
import { calculateWordRating } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import { ActionModal } from '../common/ActionModal';
import { MemberAvatar } from '../common/MemberAvatar';
import { EmptyState, PageHeader } from '../ui/StudioPrimitives';

export function LexiconSection() {
  const {
    members,
    activeMember,
    words,
    goldenPenInfo,
    scoringRules,
    publishWord,
    rateWord,
  } = useClub();

  const [showAddWordModal, setShowAddWordModal] = useState(false);
  const [term, setTerm] = useState('');
  const [meaning, setMeaning] = useState('');
  const [example, setExample] = useState('');
  const [loreContext, setLoreContext] = useState('');

  const goldenWinner = members.find((m) => m.id === goldenPenInfo.winnerId);

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!term.trim() || !meaning.trim()) return;
    publishWord({
      term: term.trim(),
      meaning: meaning.trim(),
      example: example.trim() || 'مثال ميداني في محادثاتنا.',
      loreContext: loreContext.trim() || 'مصطلح من قطاع الثلاثة.',
    });
    setTerm('');
    setMeaning('');
    setExample('');
    setLoreContext('');
    setShowAddWordModal(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="المعجم الخاص للثلاثي"
        subtitle={`80–100 (+${scoringRules.wordTierHighPoints} نقاط) · 50–79 (+${scoringRules.wordTierMidPoints} نقاط) · أقل من 50 (+${scoringRules.wordTierLowPoints} نقطة)`}
        action={
          <button
            type="button"
            onClick={() => setShowAddWordModal(true)}
            className="btn-cta-emerald min-h-[44px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة كلمة جديدة</span>
          </button>
        }
      />

      {/* Monthly Golden Pen Banner (high-contrast gold spotlight) */}
      <section className="rounded-[20px] p-5 sm:p-6 bg-[var(--gold-soft)] border border-[var(--gold-border)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {goldenWinner ? (
            <MemberAvatar
              name={goldenWinner.name}
              avatarUrl={goldenWinner.avatarUrl}
              accentColor={goldenWinner.accentColor}
              size="lg"
              hasGoldenPen
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-[var(--bg-surface)] border border-[var(--gold-border)] flex items-center justify-center shrink-0">
              <Feather className="w-6 h-6 text-[var(--gold)]" />
            </div>
          )}

          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--gold)]">
              <Feather className="w-4 h-4" />
              <span>شارة القلم الذهبي لشهر ديسمبر</span>
            </div>
            <h2 className="text-xl font-bold font-display text-[var(--text-primary)]">
              {goldenWinner
                ? `${goldenWinner.name} · ${goldenWinner.loreTitle}`
                : 'بانتظار أول كلمة هذا الشهر'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              صاحب أكبر عدد من الكلمات ({goldenPenInfo.wordCount} كلمات) ويحصل على +
              {scoringRules.goldenPenMonthlyBonus} نقاط في الدوري.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 border-t md:border-t-0 pt-3 md:pt-0 border-[var(--gold-border)] text-xs font-mono-nums">
          {members.map((m) => (
            <div key={m.id} className="text-center px-2">
              <div className="text-[var(--text-secondary)]">
                {m.name.split(' ')[0]}
              </div>
              <div className="text-lg font-bold text-[var(--text-primary)]">
                {goldenPenInfo.countsByMember[m.id] ?? 0}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Lexicon Words Grid */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[var(--accent-primary)]" />
          <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
            سجل كلمات المعجم ({words.length})
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {words.length === 0 ? (
            <div className="lg:col-span-2">
              <EmptyState
                icon={BookOpen}
                title="المعجم فارغ حالياً"
                description="أضف أول كلمة أو مصطلح متداول ليقيّمه الأعضاء الثلاثة من 0 إلى 100."
                action={
                  <button
                    type="button"
                    onClick={() => setShowAddWordModal(true)}
                    className="btn-cta-emerald min-h-[44px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة أول كلمة</span>
                  </button>
                }
              />
            </div>
          ) : (
            words.map((word) => {
              const author = members.find((m) => m.id === word.authorId);
              const ratingInfo = calculateWordRating(word.ratings, scoringRules);
              const myCurrentRating = word.ratings[activeMember.id] ?? 75;
              const barColor =
                ratingInfo.average >= 80
                  ? 'var(--gold)'
                  : ratingInfo.average >= 50
                    ? 'var(--accent-primary)'
                    : 'var(--text-muted)';

              return (
                <article
                  key={word.id}
                  className="clean-card-interactive rounded-[20px] p-5 space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span className="text-[var(--accent-primary)] font-semibold">
                          {author?.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{word.createdAt}</span>
                        <span aria-hidden="true">·</span>
                        <span>{word.loreContext}</span>
                      </div>
                      <h4 className="text-xl font-bold font-display text-[var(--text-primary)]">
                        {word.term}
                      </h4>
                    </div>

                    {/* Segmented Rating Meter */}
                    <div className="min-w-[120px] bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-2xl px-3.5 py-2 space-y-1.5 shrink-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xl font-bold font-mono-nums text-[var(--text-primary)]">
                          {ratingInfo.average}
                        </span>
                        <span className="text-xs font-mono-nums font-semibold text-[var(--success)]">
                          +{ratingInfo.leaguePoints} ن
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--bg-chip)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(0, ratingInfo.average))}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {word.meaning}
                  </p>

                  <div className="text-xs text-[var(--text-muted)] bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-xl px-3 py-2">
                    مثال: «{word.example}»
                  </div>

                  {/* Member Ratings Display + Interactive 0-100 Rating Control */}
                  <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono-nums text-[var(--text-muted)]">
                      {members.map((m) => (
                        <span key={m.id}>
                          {m.name.split(' ')[0]}:{' '}
                          <strong className="text-[var(--text-primary)]">
                            {word.ratings[m.id] !== undefined
                              ? `${word.ratings[m.id]}/100`
                              : '—'}
                          </strong>
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <label
                        htmlFor={`rate-${word.id}`}
                        className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap"
                      >
                        تقييم {activeMember.name.split(' ')[0]}:
                      </label>
                      <input
                        id={`rate-${word.id}`}
                        type="range"
                        min={0}
                        max={100}
                        value={myCurrentRating}
                        onChange={(e) =>
                          rateWord(word.id, activeMember.id, Number(e.target.value))
                        }
                        className="w-24 min-h-[44px] accent-[var(--accent-primary)] cursor-pointer"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label={`قيمة تقييم ${word.term} من 100`}
                        value={word.ratings[activeMember.id] ?? ''}
                        placeholder="0-100"
                        onChange={(e) =>
                          rateWord(word.id, activeMember.id, Number(e.target.value))
                        }
                        className="w-16 min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-2 text-xs text-center font-mono-nums text-[var(--text-primary)] outline-none"
                      />
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* Pop-up Modal: Publish New Word */}
      <ActionModal
        open={showAddWordModal}
        onClose={() => setShowAddWordModal(false)}
        title="إضافة كلمة جديدة في المعجم"
        subtitle={`النشر باسم: ${activeMember.name}`}
      >
        <form onSubmit={handlePublish} className="space-y-4">
          <div>
            <label
              htmlFor="word-term"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              الكلمة أو المصطلح
            </label>
            <input
              id="word-term"
              type="text"
              required
              autoFocus
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="مثال: وميض"
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="word-meaning"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              المعنى المقصود
            </label>
            <textarea
              id="word-meaning"
              required
              rows={2}
              value={meaning}
              onChange={(e) => setMeaning(e.target.value)}
              placeholder="شرح واضح ومختصر للكلمة..."
              className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl p-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="word-example"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              مثال استخدام
            </label>
            <input
              id="word-example"
              type="text"
              value={example}
              onChange={(e) => setExample(e.target.value)}
              placeholder="جملة توضح استخدام الكلمة بينكم..."
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="word-lore"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              سياق الـ Lore (اختياري)
            </label>
            <input
              id="word-lore"
              type="text"
              value={loreContext}
              onChange={(e) => setLoreContext(e.target.value)}
              placeholder="مرتبطة بمنطقة أو موقف في عالمكم..."
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="btn-cta-emerald flex-1 min-h-[44px] rounded-xl text-sm font-bold flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>نشر الكلمة</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddWordModal(false)}
              className="btn-surface-pill min-h-[44px] px-4 rounded-xl text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </div>
  );
}
