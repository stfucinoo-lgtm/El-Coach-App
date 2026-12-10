import { useState } from 'react';
import { BookOpen, Feather, Plus, Sparkles } from 'lucide-react';
import { calculateWordRating } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import { ActionModal } from '../common/ActionModal';
import { MemberAvatar } from '../common/MemberAvatar';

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
      {/* Monthly Golden Pen Banner */}
      <section className="clean-card border-[var(--accent-primary-border)] rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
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
            <div className="w-14 h-14 rounded-2xl bg-[var(--accent-primary-soft)] flex items-center justify-center">
              <Feather className="w-6 h-6 text-[var(--accent-primary)]" />
            </div>
          )}

          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-primary)]">
              <Feather className="w-3.5 h-3.5" />
              <span>شارة القلم الذهبي لشهر ديسمبر</span>
            </div>
            <h2 className="text-xl font-bold font-display text-[var(--text-primary)] mt-0.5">
              {goldenWinner
                ? `${goldenWinner.name} (${goldenWinner.loreTitle})`
                : 'بانتظار أول كلمة هذا الشهر'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              صاحب أكبر عدد من الكلمات المنشأة هذا الشهر ({goldenPenInfo.wordCount} كلمات)
              ويحصل تلقائياً على مكافأة +{scoringRules.goldenPenMonthlyBonus} نقاط في الدوري.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 border-t md:border-t-0 pt-3 md:pt-0 border-[var(--border-subtle)] text-xs font-mono-nums">
          {members.map((m) => (
            <div key={m.id} className="text-center px-2">
              <div className="text-[var(--text-muted)]">{m.name.split(' ')[0]}</div>
              <div className="text-lg font-bold text-[var(--text-primary)]">
                {goldenPenInfo.countsByMember[m.id] ?? 0}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Lexicon History Header + Side Action Button */}
      <section className="space-y-4">
        <div className="clean-card rounded-3xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-[var(--accent-primary)]" />
            <div>
              <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
                سجل كلمات المعجم ({words.length})
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                80–100 (+{scoringRules.wordTierHighPoints} نقاط) · 50–79 (+{scoringRules.wordTierMidPoints} نقاط) · أقل من 50 (+{scoringRules.wordTierLowPoints} نقطة)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddWordModal(true)}
            className="btn-cta-emerald min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة كلمة جديدة</span>
          </button>
        </div>

        {/* Lexicon Words History First (0-100 Rating) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {words.length === 0 ? (
            <div className="lg:col-span-2 bg-[var(--bg-surface-soft)] border border-dashed border-[var(--border-strong)] rounded-2xl p-8 text-center text-xs text-[var(--text-muted)]">
              المعجم فارغ حالياً — أضف أول كلمة ليقيّمها الأعضاء الثلاثة.
            </div>
          ) : words.map((word) => {
            const author = members.find((m) => m.id === word.authorId);
            const ratingInfo = calculateWordRating(word.ratings, scoringRules);
            const myCurrentRating = word.ratings[activeMember.id] ?? 75;

            return (
              <article
                key={word.id}
                className="clean-card-interactive rounded-3xl p-5 space-y-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span className="text-[var(--accent-primary)] font-semibold">{author?.name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{word.createdAt}</span>
                      <span aria-hidden="true">·</span>
                      <span>{word.loreContext}</span>
                    </div>
                    <h4 className="text-xl font-bold font-display text-[var(--text-primary)]">
                      {word.term}
                    </h4>
                  </div>

                  <div className="text-left bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-2xl px-3.5 py-2">
                    <div className="text-xs text-[var(--text-muted)]">المتوسط من 100</div>
                    <div className="text-xl font-bold font-mono-nums text-[var(--accent-primary)]">
                      {ratingInfo.average}{' '}
                      <span className="text-xs text-emerald-700 dark:text-emerald-400 font-normal">
                        (+{ratingInfo.leaguePoints} نقاط)
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{word.meaning}</p>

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
                          {word.ratings[m.id] !== undefined ? `${word.ratings[m.id]}/100` : '—'}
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
                      onChange={(e) => rateWord(word.id, activeMember.id, Number(e.target.value))}
                      className="w-24 accent-[var(--accent-primary)] cursor-pointer"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      aria-label={`قيمة تقييم ${word.term} من 100`}
                      value={word.ratings[activeMember.id] ?? ''}
                      placeholder="0-100"
                      onChange={(e) => rateWord(word.id, activeMember.id, Number(e.target.value))}
                      className="w-16 min-h-[36px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-2 text-xs text-center font-mono-nums text-[var(--text-primary)]"
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Pop-up Modal: Publish New Word */}
      <ActionModal
        open={showAddWordModal}
        onClose={() => setShowAddWordModal(false)}
        title="إضافة كلمة جديدة في المعجم"
        subtitle={`النشر باسم: ${activeMember.name}`}
      >
        <form onSubmit={handlePublish} className="space-y-3.5">
          <div>
            <label htmlFor="word-term" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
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
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
            />
          </div>

          <div>
            <label htmlFor="word-meaning" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              المعنى المقصود
            </label>
            <textarea
              id="word-meaning"
              required
              rows={2}
              value={meaning}
              onChange={(e) => setMeaning(e.target.value)}
              placeholder="شرح واضح ومختصر للكلمة..."
              className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
            />
          </div>

          <div>
            <label htmlFor="word-example" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              مثال استخدام
            </label>
            <input
              id="word-example"
              type="text"
              value={example}
              onChange={(e) => setExample(e.target.value)}
              placeholder="جملة توضح استخدام الكلمة بينكم..."
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
            />
          </div>

          <div>
            <label htmlFor="word-lore" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              سياق الـ Lore (اختياري)
            </label>
            <input
              id="word-lore"
              type="text"
              value={loreContext}
              onChange={(e) => setLoreContext(e.target.value)}
              placeholder="مرتبطة بمنطقة أو موقف في عالمكم..."
              className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="btn-cta-emerald flex-1 min-h-[44px] rounded-lg text-sm font-bold flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>نشر الكلمة</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddWordModal(false)}
              className="btn-surface-pill min-h-[44px] px-4 rounded-lg text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </div>
  );
}
