import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { Lang, QuizQuestionClient } from '../types';
import { t } from '../i18n';
import { apiRequest, ApiError } from '../utils/api';
import {
  playOptionSelect,
  playQuestionSubmit,
  playQuizSubmitted,
  triggerHaptic,
  useSoundEnabled,
} from '../utils/soundHaptics';

interface QuizStartPayload {
  attemptId: string;
  serverNowMs: number;
  startedAtMs: number;
  deadlineAtMs: number;
  questionTimerSeconds: number;
  negativeMarking: number;
  questions: QuizQuestionClient[];
  savedAnswers: Record<string, string>;
  markedReview: string[];
}

interface QuizEngineProps {
  lang: Lang;
  setLang: (l: Lang) => void;
  studentToken: string;
  eventId: string;
  studentId: string;
  onSubmitted: () => void;
  onExit: () => void;
}

export function QuizEngine({
  lang,
  setLang,
  studentToken,
  eventId,
  studentId,
  onSubmitted,
  onExit,
}: QuizEngineProps) {
  const storageKey = `meci_quiz_draft_${eventId}_${studentId}`;
  const [payload, setPayload] = useState<QuizStartPayload | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [markedReview, setMarkedReview] = useState<string[]>([]);
  const [remainingTotalSec, setRemainingTotalSec] = useState(600);
  const [remainingQuestionSec, setRemainingQuestionSec] = useState(45);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [offlineNotice, setOfflineNotice] = useState(false);
  const [error, setError] = useState('');
  const [soundEnabled, setSoundEnabled] = useSoundEnabled();

  const clockOffsetRef = useRef(0);
  const idempotencyKeyRef = useRef(`sub-${eventId}-${studentId}-${Date.now()}`);
  const autoSubmittedRef = useRef(false);
  const answersRef = useRef<Record<string, string>>({});
  const markedRef = useRef<string[]>([]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    markedRef.current = markedReview;
  }, [markedReview]);

  // Start or resume attempt from server
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<QuizStartPayload>('/api/student/quiz/start', {
          method: 'POST',
          token: studentToken,
        });
        if (!active) return;
        clockOffsetRef.current = res.serverNowMs - Date.now();

        // Merge any offline draft saved locally if network dropped earlier
        let localDraft: { answers?: Record<string, string>; markedReview?: string[] } = {};
        try {
          const raw = localStorage.getItem(storageKey);
          if (raw) localDraft = JSON.parse(raw);
        } catch {
          // ignore corrupted draft
        }
        const mergedAnswers = { ...res.savedAnswers, ...(localDraft.answers || {}) };
        const mergedReview = Array.from(new Set([...res.markedReview, ...(localDraft.markedReview || [])]));

        setPayload(res);
        setAnswers(mergedAnswers);
        setMarkedReview(mergedReview);
        setRemainingQuestionSec(res.questionTimerSeconds || 45);
        const nowServer = Date.now() + clockOffsetRef.current;
        setRemainingTotalSec(Math.max(0, Math.floor((res.deadlineAtMs - nowServer) / 1000)));
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.data?.alreadySubmitted) {
          onSubmitted();
          return;
        }
        setError(err instanceof Error ? err.message : 'Unable to start quiz.');
      }
    })();
    return () => {
      active = false;
    };
  }, [studentToken, storageKey, onSubmitted]);

  // Persist locally & auto-save to server with graceful offline fallback
  const syncSave = useCallback(
    async (nextAnswers: Record<string, string>, nextMarked: string[]) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ answers: nextAnswers, markedReview: nextMarked }));
      } catch {
        // storage quota fallback
      }
      try {
        await apiRequest('/api/student/quiz/save', {
          method: 'POST',
          token: studentToken,
          body: { answers: nextAnswers, markedReview: nextMarked },
          retries: 1,
        });
        setOfflineNotice(false);
      } catch {
        setOfflineNotice(true);
      }
    },
    [storageKey, studentToken]
  );

  // Auto-reconnect sync when browser regains network
  useEffect(() => {
    const onOnline = () => {
      syncSave(answersRef.current, markedRef.current);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [syncSave]);

  const handleFinalSubmit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await apiRequest('/api/student/quiz/submit', {
        method: 'POST',
        token: studentToken,
        body: {
          answers: answersRef.current,
          idempotencyKey: idempotencyKeyRef.current,
        },
        retries: 3,
      });
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
      playQuizSubmitted();
      onSubmitted();
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} — Your answers remain safely saved on this device. Tap Submit again once reconnected.`
          : 'Network interruption during submission. Please retry.'
      );
      setSubmitting(false);
    }
  }, [submitting, studentToken, storageKey, onSubmitted]);

  // Authoritative Total Timer + Question Timer
  useEffect(() => {
    if (!payload) return;
    const interval = window.setInterval(() => {
      const serverNow = Date.now() + clockOffsetRef.current;
      const left = Math.max(0, Math.floor((payload.deadlineAtMs - serverNow) / 1000));
      setRemainingTotalSec(left);
      setRemainingQuestionSec((prev) => (prev > 0 ? prev - 1 : 0));

      if (left <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        handleFinalSubmit();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [payload, handleFinalSubmit]);

  // Reset per-question timer when navigating questions
  useEffect(() => {
    if (payload) {
      setRemainingQuestionSec(payload.questionTimerSeconds || 45);
    }
  }, [currentIndex, payload]);

  if (error && !payload) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#101014] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-[#DC2626] mx-auto" />
          <p className="text-sm font-medium">{error}</p>
          <button
            onClick={onExit}
            className="px-5 py-2.5 bg-[#101014] dark:bg-white text-white dark:text-[#101014] rounded-lg text-sm font-semibold"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#101014] flex items-center justify-center p-6">
        <p className="text-sm font-medium text-slate-600 dark:text-zinc-400">
          Preparing your bilingual quiz session...
        </p>
      </div>
    );
  }

  const currentQ = payload.questions[currentIndex];
  const totalQ = payload.questions.length;
  const attemptedCount = Object.keys(answers).length;
  const progressPct = Math.round(((currentIndex + 1) / totalQ) * 100);
  const isMarked = currentQ ? markedReview.includes(currentQ.questionId) : false;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const selectOption = (optKey: string) => {
    if (!currentQ) return;
    playOptionSelect();
    const next = { ...answers, [currentQ.questionId]: optKey };
    setAnswers(next);
    syncSave(next, markedReview);
  };

  const toggleMarkReview = () => {
    if (!currentQ) return;
    triggerHaptic(10);
    const next = isMarked
      ? markedReview.filter((id) => id !== currentQ.questionId)
      : [...markedReview, currentQ.questionId];
    setMarkedReview(next);
    syncSave(answers, next);
  };

  const handleNextQuestion = () => {
    if (currentQ && answers[currentQ.questionId]) {
      playQuestionSubmit();
    } else {
      triggerHaptic(8);
    }
    setCurrentIndex((i) => Math.min(totalQ - 1, i + 1));
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F8FAFC] dark:bg-[#101014] text-[#101014] dark:text-[#F8FAFC] pb-12">
      {/* Compact Sticky Exam Bar (under 15% mobile height) */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#16161B]/95 backdrop-blur border-b border-slate-200 dark:border-zinc-800">
        <div className="w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap">
            Q {currentIndex + 1} / {totalQ}
            <span className="text-slate-400 mx-1.5">·</span>
            <span className="text-emerald-700 dark:text-emerald-400">{attemptedCount} Answered</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div
              className={`px-2.5 py-1 rounded-md font-mono text-xs sm:text-sm font-bold tabular-nums inline-flex items-center gap-1.5 border transition-colors ${
                remainingTotalSec <= 60
                  ? 'border-[#DC2626] bg-red-50 dark:bg-red-950/50 text-[#DC2626]'
                  : 'border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]'
              }`}
              title="Total Quiz Timer"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatTimer(remainingTotalSec)}</span>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playOptionSelect();
              }}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              title={soundEnabled ? 'Sound Effects: ON' : 'Sound Effects: OFF'}
              className="p-2 rounded-md border border-slate-300 dark:border-zinc-700 min-h-[34px] hover:border-[#DC2626] transition-colors"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[#DC2626]" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            </button>

            <button
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="px-2.5 py-1 text-xs font-semibold rounded-md border border-slate-300 dark:border-zinc-700 min-h-[34px] whitespace-nowrap hover:border-[#DC2626] transition-colors"
            >
              {lang === 'en' ? 'हिंदी' : 'EN'}
            </button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                triggerHaptic(12);
                setShowConfirm(true);
              }}
              className="px-3.5 py-1.5 bg-[#DC2626] hover:bg-red-700 text-white text-xs sm:text-sm font-bold rounded-lg whitespace-nowrap min-h-[36px] transition-colors"
            >
              {t(lang, 'submitQuiz')}
            </motion.button>
          </div>
        </div>
        {/* Progress bar */}
        <div className="h-1 bg-slate-200 dark:bg-zinc-800 w-full overflow-hidden">
          <motion.div
            className="h-full bg-[#DC2626] origin-left"
            initial={false}
            animate={{ scaleX: progressPct / 100 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
      </header>

      <main className="w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-5">
        {offlineNotice && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Slow or interrupted network detected. Your answers are saved safely on this device and will sync automatically.</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-[#DC2626] dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question Area */}
          {currentQ && (
            <section className="lg:col-span-8 bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-7 shadow-sm space-y-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentQ.questionId}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -14 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400">
                    <div>
                      <span className="font-semibold text-[#DC2626]">{currentQ.category}</span>
                      <span className="mx-1.5">·</span>
                      <span>{currentQ.marks} Mark</span>
                      {payload.negativeMarking > 0 && (
                        <>
                          <span className="mx-1.5">·</span>
                          <span>-{payload.negativeMarking} Negative</span>
                        </>
                      )}
                    </div>
                    <span className="font-mono tabular-nums">
                      Question Timer: {formatTimer(remainingQuestionSec)}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h1 className="text-lg sm:text-xl font-bold leading-snug text-[#101014] dark:text-white">
                      {lang === 'hi' ? currentQ.questionHi : currentQ.questionEn}
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-zinc-400 leading-relaxed">
                      {lang === 'hi' ? currentQ.questionEn : currentQ.questionHi}
                    </p>
                  </div>

                  <div className="space-y-3">
                    {currentQ.options.map((opt, idx) => {
                      const displayLetter = ['A', 'B', 'C', 'D'][idx] || opt.key;
                      const isSelected = answers[currentQ.questionId] === opt.key;
                      return (
                        <motion.button
                          key={opt.key}
                          whileHover={{ x: 2 }}
                          whileTap={{ scale: 0.99 }}
                          type="button"
                          onClick={() => selectOption(opt.key)}
                          className={`w-full p-4 rounded-xl border text-left transition-colors flex items-start gap-3.5 min-h-[56px] ${
                            isSelected
                              ? 'border-[#DC2626] bg-red-50/80 dark:bg-red-950/40 text-[#101014] dark:text-white'
                              : 'border-slate-200 dark:border-zinc-700 hover:border-slate-400 bg-slate-50/50 dark:bg-[#131318]'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                              isSelected
                                ? 'bg-[#DC2626] text-white'
                                : 'bg-white dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-300'
                            }`}
                          >
                            {displayLetter}
                          </span>
                          <div className="space-y-0.5">
                            <p className="text-sm sm:text-base font-semibold leading-snug">
                              {lang === 'hi' ? opt.hi : opt.en}
                            </p>
                            {opt.en !== opt.hi && (
                              <p className="text-xs text-slate-500 dark:text-zinc-400">
                                {lang === 'hi' ? opt.en : opt.hi}
                              </p>
                            )}
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Navigation Controls */}
              <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={toggleMarkReview}
                  className={`px-3.5 py-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 min-h-[42px] transition-colors ${
                    isMarked
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                      : 'border-slate-300 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:border-amber-500'
                  }`}
                >
                  <Bookmark className="w-4 h-4" />
                  <span>{isMarked ? 'Marked for Review' : t(lang, 'markReview')}</span>
                </button>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 disabled:opacity-40 text-sm font-semibold inline-flex items-center gap-1 min-h-[44px] hover:border-slate-500 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>{t(lang, 'previous')}</span>
                  </button>

                  {currentIndex < totalQ - 1 ? (
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={handleNextQuestion}
                      className="px-5 py-2.5 rounded-lg bg-[#101014] dark:bg-white text-white dark:text-[#101014] text-sm font-bold inline-flex items-center gap-1 min-h-[44px]"
                    >
                      <span>{t(lang, 'next')}</span>
                      <ChevronRight className="w-4 h-4" />
                    </motion.button>
                  ) : (
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={() => {
                        if (currentQ && answers[currentQ.questionId]) playQuestionSubmit();
                        setShowConfirm(true);
                      }}
                      className="px-5 py-2.5 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-sm font-bold inline-flex items-center gap-1.5 min-h-[44px]"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t(lang, 'submitQuiz')}</span>
                    </motion.button>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Question Palette Sidebar */}
          <aside className="lg:col-span-4 bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-bold">{t(lang, 'questionPalette')}</h2>
            <div className="grid grid-cols-5 gap-2">
              {payload.questions.map((q, idx) => {
                const isAnswered = Boolean(answers[q.questionId]);
                const isReview = markedReview.includes(q.questionId);
                const isActive = idx === currentIndex;
                return (
                  <motion.button
                    key={q.questionId}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.94 }}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-10 rounded-lg font-mono text-xs font-bold tabular-nums border transition-colors ${
                      isActive
                        ? 'border-[#101014] dark:border-white ring-2 ring-[#DC2626]'
                        : 'border-slate-200 dark:border-zinc-700'
                    } ${
                      isReview
                        ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200'
                        : isAnswered
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 dark:bg-[#101014] text-slate-700 dark:text-zinc-300'
                    }`}
                  >
                    {idx + 1}
                  </motion.button>
                );
              })}
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 space-y-1.5 text-xs text-slate-600 dark:text-zinc-400">
              <div className="flex justify-between">
                <span>Answered</span>
                <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{attemptedCount}</strong>
              </div>
              <div className="flex justify-between">
                <span>Unanswered</span>
                <strong className="font-mono tabular-nums">{totalQ - attemptedCount}</strong>
              </div>
              <div className="flex justify-between">
                <span>Marked for Review</span>
                <strong className="font-mono tabular-nums text-amber-700 dark:text-amber-400">{markedReview.length}</strong>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Submission Confirmation Modal */}
      <AnimatePresence>
        {showConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 16 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-md w-full bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 shadow-xl space-y-4"
            >
              <h2 className="text-lg font-extrabold">Confirm Quiz Submission</h2>
              <p className="text-sm text-slate-600 dark:text-zinc-400">
                You have answered <strong>{attemptedCount}</strong> out of <strong>{totalQ}</strong> questions
                {totalQ - attemptedCount > 0 ? ` (${totalQ - attemptedCount} unattempted)` : ''}. Only one attempt is allowed per workshop.
              </p>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowConfirm(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 dark:border-zinc-700 text-sm font-semibold min-h-[44px]"
                >
                  Review Answers
                </button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  disabled={submitting}
                  onClick={handleFinalSubmit}
                  className="flex-1 py-3 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-sm font-bold min-h-[44px]"
                >
                  {submitting ? 'Scoring...' : 'Submit Final Quiz'}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
