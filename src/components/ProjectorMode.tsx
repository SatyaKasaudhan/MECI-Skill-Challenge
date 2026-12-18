import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { Award, Maximize2, Minimize2, Trophy, Users, Volume2, VolumeX } from 'lucide-react';
import { LeaderboardEntry, PublicSettings } from '../types';
import { apiRequest } from '../utils/api';
import { buildPublicAppUrl } from '../utils/routing';
import { BrandLogo } from './BrandLogo';
import {
  playCelebrationFanfare,
  playCorrectAnswer,
  playOptionSelect,
  useSoundEnabled,
} from '../utils/soundHaptics';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

interface PresenterData {
  settings: PublicSettings;
  event: {
    eventId: string;
    eventName: string;
    institutionName: string;
    eventDate: string;
    duration: string;
    instructor: string;
    workshopStatus: string;
    quizStatus: string;
    quizMode: string;
    presenterSlide: string;
    countdownEndIso?: string | null;
    leaderboardFinalized: boolean;
  };
  counts: {
    registeredCount: number;
    submittedCount: number;
  };
  poll: {
    pollId: string;
    question: string;
    status: string;
    options: Array<{ label: string; count: number }>;
    totalVotes: number;
  } | null;
  liveQuestion: {
    questionId: string;
    displayOrder: number;
    category: string;
    questionEn: string;
    questionHi: string;
    options: Record<string, { en: string; hi: string }>;
    stats: Record<string, number>;
    totalResponses: number;
    revealed: boolean;
    correctOption: string | null;
    explanationEn: string | null;
    explanationHi: string | null;
  } | null;
  leaderboard: LeaderboardEntry[];
}

interface ProjectorModeProps {
  eventId: string;
  onExit: () => void;
}

export function ProjectorMode({ eventId, onExit }: ProjectorModeProps) {
  const [data, setData] = useState<PresenterData | null>(null);
  const [qrUrl, setQrUrl] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [countdownLeft, setCountdownLeft] = useState(0);
  const [soundEnabled, setSoundEnabled] = useSoundEnabled();
  const revealedPlayedRef = useRef<Set<string>>(new Set());
  const lastSlideRef = useRef<string>('');

  const registrationUrl = buildPublicAppUrl(
    `/event/${encodeURIComponent(eventId)}`,
    data?.settings?.gasWebhookUrl
  );

  useEffect(() => {
    QRCode.toDataURL(registrationUrl, {
      width: 440,
      margin: 2,
      color: { dark: '#101014', light: '#FFFFFF' },
    }).then(setQrUrl);
  }, [registrationUrl]);

  useEffect(() => {
    let active = true;
    const fetchState = async () => {
      try {
        const res = await apiRequest<PresenterData>(`/api/public/presenter/${encodeURIComponent(eventId)}`);
        if (active) setData(res);
      } catch {
        // retry next poll
      }
    };
    fetchState();
    const id = window.setInterval(fetchState, 4000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [eventId]);

  useEffect(() => {
    if (!data?.event.countdownEndIso) {
      setCountdownLeft(0);
      return;
    }
    const targetMs = new Date(data.event.countdownEndIso).getTime();
    const update = () => {
      setCountdownLeft(Math.max(0, Math.floor((targetMs - Date.now()) / 1000)));
    };
    update();
    const tId = window.setInterval(update, 500);
    return () => clearInterval(tId);
  }, [data?.event.countdownEndIso]);

  useEffect(() => {
    const lq = data?.liveQuestion;
    if (lq && lq.revealed && !revealedPlayedRef.current.has(lq.questionId)) {
      revealedPlayedRef.current.add(lq.questionId);
      playCorrectAnswer();
    }
  }, [data?.liveQuestion]);

  useEffect(() => {
    const slideNow = data?.event.presenterSlide || '';
    if (!slideNow || lastSlideRef.current === slideNow) return;
    const prev = lastSlideRef.current;
    lastSlideRef.current = slideNow;
    if (prev && (slideNow === 'LEADERBOARD' || slideNow === 'CERTIFICATES')) {
      playCelebrationFanfare();
    }
  }, [data?.event.presenterSlide]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  if (!data) {
    return (
      <div className="min-h-screen bg-[#101014] text-white flex items-center justify-center">
        <p className="text-lg font-medium text-zinc-400">Connecting to Projector Display...</p>
      </div>
    );
  }

  const { settings, event, counts, poll, liveQuestion, leaderboard } = data;
  const slide = event.presenterSlide || 'WELCOME';
  const oneTimeFee = Number(settings.featuredCourseOneTimeFee || 6400);
  const monthlyFee = Number(settings.featuredCourseMonthlyFee || 800);
  const months = Number(settings.featuredCourseMonths || 12);
  let featuredBenefits: string[] = [];
  try { featuredBenefits = JSON.parse(settings.featuredCourseBenefitsJson || '[]'); } catch {}

  const fmtTimer = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#101014] text-white flex flex-col justify-between p-4 sm:p-8 lg:p-10 select-none">
      {/* Top Institutional Bar (Public only — zero admin controls!) */}
      <header className="flex flex-wrap items-center justify-between gap-4 sm:gap-6 border-b border-zinc-800 pb-4">
        <div className="flex items-center gap-4">
          <BrandLogo logoDataUrl={settings.logoDataUrl} size="lg" />
          <div>
            <p className="text-xs sm:text-sm font-bold tracking-[0.16em] text-[#D4AF37]">
              {settings.instituteName.toUpperCase()}
            </p>
            <h1 className="text-lg sm:text-2xl font-extrabold text-white mt-0.5">
              {event.eventName}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400">{event.institutionName}</p>
          </div>
        </div>

        <div className="flex items-center gap-4 sm:gap-5">
          <div className="text-right">
            <p className="text-xs text-zinc-400 flex items-center justify-end gap-1.5">
              <Users className="w-4 h-4 text-[#DC2626]" />
              Registered Live
            </p>
            <p className="font-mono text-3xl sm:text-4xl font-extrabold text-[#D4AF37] tabular-nums">
              {counts.registeredCount}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) playOptionSelect();
            }}
            title={soundEnabled ? 'Projector Sound: ON' : 'Projector Sound: OFF'}
            aria-label={soundEnabled ? 'Mute projector sound' : 'Enable projector sound'}
            className="p-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:text-white hover:border-zinc-500 transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-5 h-5 text-[#D4AF37]" /> : <VolumeX className="w-5 h-5 text-zinc-500" />}
          </button>
          <button
            onClick={toggleFullscreen}
            title="Toggle Full Screen"
            className="p-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:text-white hover:border-zinc-500 transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </button>
          <button
            onClick={onExit}
            className="px-3 py-2 text-xs font-semibold rounded-lg border border-zinc-700 text-zinc-300 hover:text-white transition-colors"
          >
            Exit
          </button>
        </div>
      </header>

      {/* Main 16:9 Slide Viewport controlled remotely from Admin Dashboard */}
      <main className="flex-1 flex items-center justify-center py-6">
        <AnimatePresence mode="wait">
        <motion.div
          key={`${slide}-${liveQuestion?.questionId || ''}-${poll?.pollId || ''}`}
          initial={{ opacity: 0, y: 18, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -14, scale: 0.985 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="w-full flex items-center justify-center"
        >
        {slide === 'WELCOME' && (
          <div className="w-full max-w-[1360px] grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-base font-bold text-[#DC2626] tracking-wide">
                MECI SKILL CHALLENGE · {settings.tagline}
              </p>
              <h2 className="text-4xl sm:text-6xl font-extrabold leading-[1.08] [text-wrap:balance]">
                Scan the QR Code &amp; Join Live
              </h2>
              <p className="text-lg sm:text-2xl text-zinc-300 leading-relaxed">
                Register on your phone, participate in interactive polls &amp; quiz, and download your instant verified certificate.
              </p>
              <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 inline-block max-w-full">
                <p className="text-xs text-zinc-400">Direct Workshop Link</p>
                <p className="font-mono text-sm sm:text-lg text-[#D4AF37] break-all mt-0.5">
                  {registrationUrl}
                </p>
              </div>
            </div>
            <div className="lg:col-span-5 flex flex-col items-center">
              <motion.div
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.12, duration: 0.4 }}
                className="p-5 bg-white rounded-2xl shadow-2xl border-4 border-[#D4AF37]"
              >
                {qrUrl && <img src={qrUrl} alt="Workshop Registration QR Code" className="w-64 h-64 sm:w-80 sm:h-80" />}
              </motion.div>
              <p className="mt-4 text-sm font-mono text-zinc-400">
                Event ID: {event.eventId}
                {event.duration && event.duration.trim() ? ` · ${event.duration}` : ''}
              </p>
            </div>
          </div>
        )}

        {slide === 'COUNTDOWN' && (
          <div className="text-center space-y-6">
            <p className="text-xl font-bold text-[#D4AF37] tracking-widest">QUIZ COUNTDOWN</p>
            <div className="font-mono text-[6rem] sm:text-[10rem] font-extrabold tracking-tight text-white tabular-nums leading-none">
              {fmtTimer(countdownLeft)}
            </div>
            <p className="text-xl text-zinc-300">
              {counts.registeredCount} Participants Registered · {counts.submittedCount} Submitted
            </p>
          </div>
        )}

        {slide === 'POLL' && (
          <div className="w-full max-w-5xl space-y-6">
            {poll ? (
              <>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-[#D4AF37] tracking-widest">LIVE AUDIENCE POLL</p>
                  <p className="font-mono text-lg text-zinc-300 tabular-nums">{poll.totalVotes} Responses</p>
                </div>
                <h2 className="text-3xl sm:text-4xl font-extrabold">{poll.question}</h2>
                <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-6 h-80">
                  <Bar
                    data={{
                      labels: poll.options.map((o) => o.label),
                      datasets: [
                        {
                          label: 'Votes',
                          data: poll.options.map((o) => o.count),
                          backgroundColor: ['#DC2626', '#D4AF37', '#2563EB', '#16A34A', '#9333EA'],
                          borderRadius: 8,
                        },
                      ],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                      scales: {
                        x: { ticks: { color: '#F8FAFC', font: { size: 15 } }, grid: { display: false } },
                        y: { ticks: { color: '#94A3B8', stepSize: 1 }, grid: { color: '#27272A' } },
                      },
                    }}
                  />
                </div>
              </>
            ) : (
              <p className="text-center text-2xl text-zinc-400">Waiting for instructor to launch a live poll...</p>
            )}
          </div>
        )}

        {slide === 'QUIZ' && (
          <div className="w-full max-w-6xl space-y-6">
            {liveQuestion ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-5">
                  <p className="text-sm font-bold text-[#D4AF37]">
                    QUESTION #{liveQuestion.displayOrder} · {liveQuestion.category}
                  </p>
                  <h2 className="text-2xl sm:text-4xl font-extrabold leading-tight">
                    {liveQuestion.questionEn}
                  </h2>
                  <p className="text-lg sm:text-2xl text-zinc-300">{liveQuestion.questionHi}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    {(['A', 'B', 'C', 'D'] as const).map((k) => {
                      const isCorrect = liveQuestion.revealed && liveQuestion.correctOption === k;
                      return (
                        <div
                          key={k}
                          className={`p-4 rounded-xl border ${
                            isCorrect
                              ? 'border-emerald-500 bg-emerald-950/60'
                              : 'border-zinc-800 bg-zinc-900'
                          }`}
                        >
                          <span className="font-mono font-bold text-[#D4AF37] mr-2">{k}.</span>
                          <span className="font-semibold text-base">{liveQuestion.options[k].en}</span>
                          <p className="text-xs text-zinc-400 mt-0.5">{liveQuestion.options[k].hi}</p>
                        </div>
                      );
                    })}
                  </div>
                  {liveQuestion.revealed && (
                    <div className="p-4 rounded-xl bg-emerald-950/50 border border-emerald-700 text-sm">
                      <p className="font-bold text-emerald-300">
                        Correct Answer: Option {liveQuestion.correctOption}
                      </p>
                      <p className="text-emerald-100 mt-1">{liveQuestion.explanationEn}</p>
                      <p className="text-emerald-200/80 text-xs mt-1">{liveQuestion.explanationHi}</p>
                    </div>
                  )}
                </div>
                <div className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-6 h-80 flex flex-col">
                  <p className="text-xs font-mono text-zinc-400 mb-3 tabular-nums">
                    LIVE ANONYMOUS RESPONSES ({liveQuestion.totalResponses})
                  </p>
                  <div className="flex-1">
                    <Bar
                      data={{
                        labels: ['Option A', 'Option B', 'Option C', 'Option D'],
                        datasets: [
                          {
                            label: 'Students',
                            data: [
                              liveQuestion.stats.A || 0,
                              liveQuestion.stats.B || 0,
                              liveQuestion.stats.C || 0,
                              liveQuestion.stats.D || 0,
                            ],
                            backgroundColor: ['A', 'B', 'C', 'D'].map((k) =>
                              liveQuestion.revealed && liveQuestion.correctOption === k ? '#16A34A' : '#DC2626'
                            ),
                            borderRadius: 6,
                          },
                        ],
                      }}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                          x: { ticks: { color: '#F8FAFC' }, grid: { display: false } },
                          y: { ticks: { color: '#94A3B8', stepSize: 1 }, grid: { color: '#27272A' } },
                        },
                      }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center space-y-4">
                <p className="text-sm font-bold text-[#D4AF37] tracking-widest">QUIZ IN PROGRESS</p>
                <h2 className="text-4xl sm:text-5xl font-extrabold">
                  {event.quizStatus === 'ACTIVE' ? 'Quiz is Live on Your Phones!' : 'Waiting for Quiz Activation'}
                </h2>
                <p className="text-xl text-zinc-400 font-mono tabular-nums">
                  {counts.submittedCount} / {counts.registeredCount} Participants Completed
                </p>
              </div>
            )}
          </div>
        )}

        {slide === 'LEADERBOARD' && (
          <div className="w-full max-w-5xl space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Trophy className="w-9 h-9 text-[#D4AF37]" />
                <div>
                  <h2 className="text-3xl sm:text-4xl font-extrabold">
                    {event.leaderboardFinalized ? 'Final Top 10 Leaderboard' : 'Live Top 10 Leaderboard'}
                  </h2>
                  <p className="text-sm text-zinc-400">
                    Ranked by Score · Fastest Completion Time · Earliest Submission (Privacy-Masked)
                  </p>
                </div>
              </div>
              <p className="font-mono text-lg text-zinc-300 tabular-nums">
                {counts.submittedCount} / {counts.registeredCount} Completed
              </p>
            </div>

            {leaderboard.length === 0 ? (
              <p className="text-center text-xl text-zinc-400 py-12">Waiting for quiz submissions...</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {leaderboard.map((entry) => {
                  const medalColor =
                    entry.rank === 1
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15'
                      : entry.rank === 2
                      ? 'border-slate-300 bg-slate-300/10'
                      : entry.rank === 3
                      ? 'border-amber-700 bg-amber-900/20'
                      : 'border-zinc-800 bg-zinc-900/80';
                  return (
                    <div
                      key={entry.rank}
                      className={`p-4 rounded-xl border ${medalColor} flex items-center justify-between gap-4`}
                    >
                      <div className="flex items-center gap-3.5">
                        <span className="w-10 h-10 rounded-lg bg-[#101014] font-mono text-lg font-extrabold flex items-center justify-center text-[#D4AF37] tabular-nums">
                          #{entry.rank}
                        </span>
                        <div>
                          <p className="text-lg font-bold">{entry.alias}</p>
                          <p className="text-xs text-zinc-400 font-mono tabular-nums">
                            Accuracy {entry.percentage}% · {entry.timeTakenSeconds}s
                          </p>
                        </div>
                      </div>
                      <p className="font-mono text-2xl font-extrabold text-white tabular-nums">
                        {entry.score}/{entry.totalMarks}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {slide === 'CERTIFICATES' && (
          <div className="text-center max-w-4xl space-y-6">
            <Award className="w-20 h-20 text-[#D4AF37] mx-auto" />
            <h2 className="text-4xl sm:text-6xl font-extrabold">
              Download Your Digital Certificate Now!
            </h2>
            <p className="text-xl sm:text-2xl text-zinc-300">
              Open your Result page to download your print-ready A4 PDF Certificate of Participation, Excellence (80%+), or Top 3 Achievement.
            </p>
            <p className="font-mono text-base text-[#D4AF37]">
              Every certificate carries a unique verification QR code · {settings.instituteName}
            </p>
          </div>
        )}

        {slide === 'ADMISSION' && (
          <div className="w-full max-w-5xl bg-zinc-900 border-2 border-[#D4AF37] rounded-3xl p-8 sm:p-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-[#D4AF37]">MARVELLOUS EDUCATION COMPUTER INSTITUTE</p>
                <h2 className="text-3xl sm:text-5xl font-extrabold mt-1">{settings.featuredCourseName}</h2>
                <p className="text-zinc-400 mt-1">{settings.location}</p>
              </div>
              <div className="flex gap-4">
                <div className="p-4 rounded-xl bg-[#101014] border border-[#D4AF37] text-center">
                  <p className="text-xs text-zinc-400">One-Time</p>
                  <p className="font-mono text-3xl font-extrabold text-[#D4AF37] tabular-nums">
                    ₹{oneTimeFee.toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#101014] border border-zinc-700 text-center">
                  <p className="text-xs text-zinc-400">Monthly Plan</p>
                  <p className="font-mono text-3xl font-extrabold text-white tabular-nums">
                    ₹{monthlyFee.toLocaleString('en-IN')}/mo
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    {months} mo · Total ₹{(monthlyFee * months).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 text-sm sm:text-base text-zinc-200">
              {featuredBenefits.map((b) => (
                <div key={b} className="p-3 rounded-lg bg-[#101014] border border-zinc-800 font-medium">
                  ✓ {b}
                </div>
              ))}
            </div>
            <p className="text-sm text-zinc-400 pt-2">
              Book a Free Practical Demo Class directly from your workshop result screen · Contact: {settings.phone}
            </p>
          </div>
        )}
        </motion.div>
        </AnimatePresence>
      </main>

      {/* Quiet Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 border-t border-zinc-800 pt-3">
        <span>{settings.instituteName} · {settings.location}</span>
        <span>Slide: {slide} · Auto-synced</span>
      </footer>
    </div>
  );
}
