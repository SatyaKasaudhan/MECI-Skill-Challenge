import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Lock,
  LogOut,
  Play,
  RefreshCw,
  Sparkles,
  Vibrate,
  VibrateOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CertificateRecord, Lang, PublicSettings } from '../types';
import { t } from '../i18n';
import { apiRequest } from '../utils/api';
import { BrandLogo } from './BrandLogo';
import {
  playCorrectAnswer,
  playIncorrectAnswer,
  playOptionSelect,
  playQuestionSubmit,
  playQuizSubmitted,
  triggerHaptic,
  useHapticEnabled,
  useSoundEnabled,
} from '../utils/soundHaptics';

interface DashboardData {
  student: {
    studentId: string;
    fullName: string;
    institution: string;
    course: string;
    semester: string;
    mobileNumber: string;
    interestedCourse: string;
    registrationTime: string;
  };
  event: {
    eventId: string;
    eventName: string;
    institutionName: string;
    eventDate: string;
    duration: string;
    instructor: string;
    workshopStatus: string;
    quizStatus: 'LOCKED' | 'ACTIVE' | 'CLOSED';
    quizMode: 'INDEPENDENT' | 'INSTRUCTOR';
    certificateStatus: string;
    totalQuestions: number;
    quizDurationMinutes: number;
    reviewReleased: boolean;
    leaderboardFinalized: boolean;
    registeredCount: number;
  };
  hasSubmitted: boolean;
  submission: Record<string, unknown> | null;
  certificates: CertificateRecord[];
  activePoll: {
    pollId: string;
    question: string;
    options: string[];
    myVote: string | null;
  } | null;
  liveQuestion: {
    questionId: string;
    displayOrder: number;
    category: string;
    questionEn: string;
    questionHi: string;
    options: Record<string, { en: string; hi: string }>;
    mySelectedOption: string | null;
    revealed: boolean;
    correctOption: string | null;
    explanationEn: string | null;
    explanationHi: string | null;
  } | null;
  settings: PublicSettings;
}

interface ParticipantDashboardProps {
  lang: Lang;
  setLang: (l: Lang) => void;
  studentToken: string;
  onStartQuiz: () => void;
  onOpenResults: () => void;
  onSignOut: () => void;
}

export function ParticipantDashboard({
  lang,
  setLang,
  studentToken,
  onStartQuiz,
  onOpenResults,
  onSignOut,
}: ParticipantDashboardProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  const [voting, setVoting] = useState(false);
  const [submittingLive, setSubmittingLive] = useState(false);
  const [finishingLiveMode, setFinishingLiveMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useSoundEnabled();
  const [hapticEnabled, setHapticEnabled] = useHapticEnabled();
  const revealedCuePlayedRef = useRef<Set<string>>(new Set());

  // Exponential backoff polling (5s -> 8s -> 12s -> 18s cap; resets on status change or manual refresh)
  const delayRef = useRef(5000);
  const timerRef = useRef<number | null>(null);

  const loadDashboard = useCallback(async (manual = false) => {
    try {
      const res = await apiRequest<DashboardData>('/api/student/dashboard', {
        token: studentToken,
        retries: 1,
      });
      setData((prev) => {
        if (
          manual ||
          !prev ||
          prev.event.quizStatus !== res.event.quizStatus ||
          prev.activePoll?.pollId !== res.activePoll?.pollId ||
          prev.liveQuestion?.questionId !== res.liveQuestion?.questionId ||
          prev.liveQuestion?.revealed !== res.liveQuestion?.revealed
        ) {
          delayRef.current = 5000;
        } else {
          delayRef.current = Math.min(18000, Math.round(delayRef.current * 1.35));
        }
        return res;
      });
      setError('');
    } catch (err) {
      delayRef.current = Math.min(25000, Math.round(delayRef.current * 1.5));
      setError(err instanceof Error ? err.message : 'Unable to refresh dashboard.');
    }
  }, [studentToken]);

  useEffect(() => {
    let active = true;
    const tick = async () => {
      await loadDashboard(false);
      if (!active) return;
      timerRef.current = window.setTimeout(tick, delayRef.current);
    };
    tick();
    return () => {
      active = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [loadDashboard]);

  // Trigger celebratory audio & haptic cue once when an instructor reveals the live question answer
  useEffect(() => {
    const lq = data?.liveQuestion;
    if (!lq || !lq.revealed || !lq.correctOption) return;
    if (revealedCuePlayedRef.current.has(lq.questionId)) return;
    revealedCuePlayedRef.current.add(lq.questionId);

    if (lq.mySelectedOption && lq.mySelectedOption === lq.correctOption) {
      playCorrectAnswer();
    } else if (lq.mySelectedOption) {
      playIncorrectAnswer();
    }
  }, [data?.liveQuestion]);

  const handlePollVote = async (pollId: string, option: string) => {
    setVoting(true);
    try {
      playOptionSelect();
      await apiRequest('/api/student/poll-vote', {
        method: 'POST',
        token: studentToken,
        body: { pollId, selectedOption: option },
      });
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit vote.');
    } finally {
      setVoting(false);
    }
  };

  const handleLiveQuestionAnswer = async (questionId: string, optionKey: string) => {
    setSubmittingLive(true);
    try {
      await apiRequest('/api/student/live-answer', {
        method: 'POST',
        token: studentToken,
        body: { questionId, selectedOption: optionKey },
      });
      playQuestionSubmit();
      await loadDashboard(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save answer.');
    } finally {
      setSubmittingLive(false);
    }
  };

  const handleFinalizeLiveQuiz = async () => {
    setFinishingLiveMode(true);
    try {
      await apiRequest('/api/student/quiz/submit', {
        method: 'POST',
        token: studentToken,
        body: { idempotencyKey: `live-${Date.now()}` },
      });
      playQuizSubmitted();
      onOpenResults();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not finalize results.');
    } finally {
      setFinishingLiveMode(false);
    }
  };

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#101014] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="text-sm font-medium text-slate-600 dark:text-zinc-400">
            {error || 'Loading your participant dashboard...'}
          </p>
          {error && (
            <button
              onClick={onSignOut}
              className="px-4 py-2 text-xs font-semibold bg-[#DC2626] text-white rounded-lg"
            >
              Return Home
            </button>
          )}
        </div>
      </div>
    );
  }

  const { student, event, hasSubmitted, certificates, activePoll, liveQuestion, settings } = data;

  const steps = [
    { label: lang === 'hi' ? 'पंजीकरण पूर्ण' : 'Registration Completed', done: true },
    { label: lang === 'hi' ? 'वर्कशॉप जारी' : 'Workshop in Progress', done: event.workshopStatus === 'LIVE' || event.workshopStatus === 'ENDED' || event.quizStatus !== 'LOCKED' },
    { label: lang === 'hi' ? 'क्विज उपलब्ध' : 'Quiz Available', done: event.quizStatus === 'ACTIVE' || hasSubmitted },
    { label: lang === 'hi' ? 'क्विज सबमिट' : 'Quiz Submitted', done: hasSubmitted },
    { label: lang === 'hi' ? 'प्रमाणपत्र तैयार' : 'Certificate Generated', done: certificates.length > 0 },
  ];

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F8FAFC] dark:bg-[#101014] text-[#101014] dark:text-[#F8FAFC] pb-16">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#16161B]/95 backdrop-blur border-b border-slate-200 dark:border-zinc-800">
        <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BrandLogo logoDataUrl={settings.logoDataUrl} size="sm" />
            <span className="font-bold text-sm sm:text-base whitespace-nowrap">{t(lang, 'brandTitle')}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playOptionSelect();
              }}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              title={soundEnabled ? 'Sound Effects: ON' : 'Sound Effects: OFF'}
              className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[#DC2626]" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
              <span className="hidden md:inline">{soundEnabled ? 'Audio' : 'Muted'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !hapticEnabled;
                setHapticEnabled(next);
                if (next) triggerHaptic(22, true);
              }}
              aria-label={hapticEnabled ? 'Disable haptic vibration' : 'Enable haptic vibration'}
              title={hapticEnabled ? 'Haptic Vibration: ON' : 'Haptic Vibration: OFF'}
              className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              {hapticEnabled ? <Vibrate className="w-4 h-4 text-[#DC2626]" /> : <VibrateOff className="w-4 h-4 text-slate-400" />}
              <span className="hidden md:inline">{hapticEnabled ? 'Haptics' : 'No Vib'}</span>
            </button>
            <button
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="px-3 min-h-[44px] text-xs font-semibold rounded-xl border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] transition-colors whitespace-nowrap"
            >
              {lang === 'en' ? 'हिंदी' : 'English'}
            </button>
            <button
              onClick={() => loadDashboard(true)}
              aria-label="Refresh status"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] inline-flex items-center justify-center transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={onSignOut}
              className="px-3 min-h-[44px] text-xs font-semibold rounded-xl border border-slate-300 dark:border-zinc-700 inline-flex items-center gap-1 hover:border-[#DC2626] transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Exit</span>
            </button>
          </div>
        </div>
      </header>

      <main className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-6">
        {error && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-800 dark:text-amber-200">
            {error}
          </div>
        )}

        {/* Participant Header Card */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-mono text-[#DC2626] font-semibold tabular-nums">
                {t(lang, 'participantId')}: {student.studentId}
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
                {t(lang, 'welcome')}, {student.fullName}
              </h1>
              <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1">
                {event.eventName} · {event.institutionName}
                {event.duration && event.duration.trim() ? ` · ${event.duration}` : ''}
              </p>
            </div>
            <div className="text-left sm:text-right text-xs text-slate-500 dark:text-zinc-400 space-y-1">
              <p>Registration: <strong className="text-emerald-700 dark:text-emerald-400">Confirmed</strong></p>
              <p>Quiz Status: <strong className="text-[#101014] dark:text-white">{hasSubmitted ? 'SUBMITTED' : event.quizStatus}</strong></p>
              <p>Certificate: <strong className="text-[#101014] dark:text-white">{certificates.length > 0 ? `${certificates.length} Ready` : 'Pending Quiz'}</strong></p>
            </div>
          </div>

          {/* 5-Stage Progress Workflow */}
          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-5 gap-3">
            {steps.map((s, idx) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.05 }}
                className="flex sm:flex-col items-center sm:items-start gap-2.5"
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                    s.done
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {s.done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                </div>
                <span className={`text-xs font-medium ${s.done ? 'text-[#101014] dark:text-white' : 'text-slate-500 dark:text-zinc-500'}`}>
                  {s.label}
                </span>
              </motion.div>
            ))}
          </div>
        </motion.section>

        {/* Live Workshop Poll Card (appears automatically when instructor launches a poll) */}
        <AnimatePresence>
          {activePoll && (
            <motion.section
              key={activePoll.pollId}
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white dark:bg-[#18181E] border-2 border-[#D4AF37] rounded-2xl p-6 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[#D4AF37]" />
                  {t(lang, 'livePollTitle')}
                </h2>
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Live Now</span>
              </div>
              <p className="text-base font-semibold">{activePoll.question}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activePoll.options.map((opt) => {
                  const selected = activePoll.myVote === opt;
                  return (
                    <motion.button
                      key={opt}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                      disabled={voting}
                      onClick={() => handlePollVote(activePoll.pollId, opt)}
                      className={`p-4 rounded-2xl border-2 text-left text-sm sm:text-base font-medium transition-colors min-h-[56px] touch-manipulation ${
                        selected
                          ? 'border-[#DC2626] bg-red-50 dark:bg-red-950/40 text-[#DC2626] dark:text-red-200 font-bold'
                          : 'border-slate-200 dark:border-zinc-700 hover:border-slate-400'
                      }`}
                    >
                      {opt}
                    </motion.button>
                  );
                })}
              </div>
              {activePoll.myVote && (
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {t(lang, 'voteRecorded')} ({activePoll.myVote})
                </p>
              )}
            </motion.section>
          )}
        </AnimatePresence>

        {/* Mode 1: Instructor-Controlled Single Question Live Feed */}
        <AnimatePresence mode="wait">
          {event.quizMode === 'INSTRUCTOR' && event.quizStatus === 'ACTIVE' && !hasSubmitted && liveQuestion && (
            <motion.section
              key={liveQuestion.questionId}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white dark:bg-[#18181E] border-2 border-[#DC2626] rounded-2xl p-6 shadow-sm space-y-5"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                <span className="font-semibold text-[#DC2626]">
                  Live Question #{liveQuestion.displayOrder} · {liveQuestion.category}
                </span>
                <span>Instructor-Controlled Mode</span>
              </div>

              <div>
                <h2 className="text-lg sm:text-xl font-bold leading-snug">
                  {lang === 'hi' ? liveQuestion.questionHi : liveQuestion.questionEn}
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  {lang === 'hi' ? liveQuestion.questionEn : liveQuestion.questionHi}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['A', 'B', 'C', 'D'] as const).map((key) => {
                  const opt = liveQuestion.options[key];
                  const isMine = liveQuestion.mySelectedOption === key;
                  const isRight = liveQuestion.revealed && liveQuestion.correctOption === key;
                  return (
                    <motion.button
                      key={key}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                      disabled={submittingLive || liveQuestion.revealed}
                      onClick={() => handleLiveQuestionAnswer(liveQuestion.questionId, key)}
                      className={`p-4 sm:p-5 rounded-2xl border-2 text-left transition-colors min-h-[64px] flex items-center gap-3 touch-manipulation ${
                        isRight
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40'
                          : isMine
                          ? 'border-[#DC2626] bg-red-50 dark:bg-red-950/30'
                          : 'border-slate-200 dark:border-zinc-700 hover:border-slate-400'
                      }`}
                    >
                      <span
                        className={`w-10 h-10 rounded-xl font-mono font-extrabold text-sm flex items-center justify-center shrink-0 ${
                          isRight
                            ? 'bg-emerald-600 text-white'
                            : isMine
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200'
                        }`}
                      >
                        {key}
                      </span>
                      <span className="text-sm sm:text-base font-semibold leading-snug">
                        {lang === 'hi' ? opt.hi : opt.en}
                      </span>
                    </motion.button>
                  );
                })}
              </div>

              {liveQuestion.revealed && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-sm space-y-1.5"
                >
                  {liveQuestion.mySelectedOption === liveQuestion.correctOption && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                      <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                      <span>{lang === 'hi' ? 'शाबाश! आपका उत्तर बिल्कुल सही है!' : 'Spot On! Your Answer is Correct!'}</span>
                    </div>
                  )}
                  <p className="font-bold text-emerald-800 dark:text-emerald-300">
                    Correct Answer: Option {liveQuestion.correctOption}
                  </p>
                  <p className="text-xs text-emerald-900 dark:text-emerald-200">
                    {lang === 'hi' ? liveQuestion.explanationHi : liveQuestion.explanationEn}
                  </p>
                </motion.div>
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Wait for the instructor to release the next question, or finalize once all questions finish.
                </p>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleFinalizeLiveQuiz}
                  disabled={finishingLiveMode}
                  className="px-4 py-2 text-xs font-bold bg-[#101014] dark:bg-white text-white dark:text-[#101014] rounded-lg whitespace-nowrap"
                >
                  {finishingLiveMode ? 'Calculating...' : 'Finish & Generate Result'}
                </motion.button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Primary Action Card: Locked vs Active Independent Quiz vs Submitted */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 shadow-sm"
        >
          {hasSubmitted ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-sm">
                  <Award className="w-5 h-5" />
                  <span>Quiz Completed &amp; Scored</span>
                </div>
                <h2 className="text-xl font-extrabold">Your Result &amp; Certificate Are Ready</h2>
                <p className="text-sm text-slate-600 dark:text-zinc-400">
                  View your detailed score breakdown, download your verifiable A4 PDF certificate, and check the live leaderboard.
                </p>
              </div>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={onOpenResults}
                className="px-6 py-4 bg-[#DC2626] hover:bg-red-700 text-white font-bold text-sm rounded-xl whitespace-nowrap min-h-[52px] transition-colors"
              >
                {t(lang, 'viewResultsBtn')}
              </motion.button>
            </div>
          ) : event.quizStatus === 'ACTIVE' && event.quizMode === 'INDEPENDENT' ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-2">
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  QUIZ UNLOCKED BY INSTRUCTOR
                </p>
                <h2 className="text-xl sm:text-2xl font-extrabold">Ready to Take the Workshop Quiz</h2>
                <p className="text-sm text-slate-600 dark:text-zinc-400">
                  {event.totalQuestions} bilingual MCQ questions · {event.quizDurationMinutes} minutes · Single attempt · Automatic answer saving.
                </p>
              </div>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={onStartQuiz}
                className="px-7 py-4 bg-[#DC2626] hover:bg-red-700 text-white font-bold text-base rounded-xl inline-flex items-center justify-center gap-2 whitespace-nowrap min-h-[52px] transition-colors"
              >
                <Play className="w-5 h-5" />
                <span>{t(lang, 'startQuizBtn')}</span>
              </motion.button>
            </div>
          ) : event.quizStatus === 'CLOSED' ? (
            <div className="text-center py-4 space-y-2">
              <Lock className="w-8 h-8 text-slate-400 mx-auto" />
              <h2 className="text-lg font-bold">Workshop Quiz Has Ended</h2>
              <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-md mx-auto">
                The instructor has closed the quiz window for this workshop. Please speak with the workshop coordinator if you need assistance.
              </p>
            </div>
          ) : (
            <div className="text-center py-6 space-y-3">
              <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 flex items-center justify-center mx-auto animate-meci-float">
                <Clock className="w-6 h-6 text-[#DC2626]" />
              </div>
              <h2 className="text-xl font-bold">
                {lang === 'hi' ? 'क्विज अभी लॉक है' : 'Waiting for Instructor to Start Quiz'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-lg mx-auto leading-relaxed">
                {t(lang, 'quizLockedMsg')}
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-500">
                This screen updates automatically as soon as the instructor activates the quiz or launches a live poll.
              </p>
            </div>
          )}
        </motion.section>
      </main>
    </div>
  );
}
