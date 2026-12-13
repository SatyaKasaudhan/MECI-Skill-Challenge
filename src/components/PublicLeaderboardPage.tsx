import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Clock,
  Globe,
  Menu,
  Moon,
  Pause,
  Play,
  Presentation,
  RefreshCw,
  Search,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { Lang, PublicLeaderboardResponse, PublicSettings } from '../types';
import { DEFAULT_WEBSITE_URL, t } from '../i18n';
import { apiRequest, safeHttpUrl } from '../utils/api';
import { BrandLogo } from './BrandLogo';
import {
  AnimatedBronzeShield,
  AnimatedCrownTrophy,
  AnimatedKpiIcon,
  AnimatedRankIcon,
  AnimatedSilverMedal,
} from './LeaderboardAnimatedIcons';
import { LeaderboardQuickFilter, LeaderboardVisuals } from './LeaderboardVisuals';

interface ActiveEventSummary {
  event_id: string;
  event_name: string;
  institution_name: string;
  event_date: string;
  workshop_status: string;
  registration_status: string;
}

interface PublicLeaderboardPageProps {
  lang: Lang;
  setLang: (l: Lang) => void;
  darkMode: boolean;
  setDarkMode: (d: boolean) => void;
  settings: PublicSettings;
  activeEvents: ActiveEventSummary[];
  initialEventId: string; // '' or 'ALL' for global leaderboard, or specific event_id
  onSelectScope: (scopeEventId: string) => void;
  onStartParticipate: (eventId?: string) => void;
  onNavigate: (path: string) => void;
}

function formatTimeTaken(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

function performanceTextClass(perf?: string): string {
  switch (perf) {
    case 'Outstanding':
      return 'text-emerald-700 dark:text-emerald-400 font-semibold';
    case 'Excellent':
      return 'text-blue-700 dark:text-blue-400 font-semibold';
    case 'Very Good':
      return 'text-amber-700 dark:text-amber-400 font-semibold';
    default:
      return 'text-slate-600 dark:text-zinc-400 font-medium';
  }
}

export function PublicLeaderboardPage({
  lang,
  setLang,
  darkMode,
  setDarkMode,
  settings,
  activeEvents,
  initialEventId,
  onSelectScope,
  onStartParticipate,
  onNavigate,
}: PublicLeaderboardPageProps) {
  const scopeId = initialEventId && initialEventId.toUpperCase() !== 'ALL' ? initialEventId : 'ALL';

  const [data, setData] = useState<PublicLeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState<LeaderboardQuickFilter>('ALL');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const fetchLeaderboard = useCallback(
    async (isBackground = false) => {
      if (isBackground) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        const endpoint =
          scopeId === 'ALL'
            ? '/api/public/leaderboard'
            : `/api/public/leaderboard/${encodeURIComponent(scopeId)}`;
        const res = await apiRequest<PublicLeaderboardResponse>(endpoint);
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load live leaderboard right now.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [scopeId]
  );

  useEffect(() => {
    setQuickFilter('ALL');
    fetchLeaderboard(false);
  }, [fetchLeaderboard]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      fetchLeaderboard(true);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, fetchLeaderboard]);

  const entries = data?.entries ?? data?.top10 ?? [];

  const fastestSecondsInView = useMemo(() => {
    if (entries.length === 0) return null;
    return entries.reduce(
      (min, row) => (row.timeTakenSeconds > 0 && row.timeTakenSeconds < min ? row.timeTakenSeconds : min),
      Infinity
    );
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((row) => {
      if (quickFilter === 'TOP3' && row.rank > 3) return false;
      if (quickFilter === 'EXCELLENCE' && row.percentage < 80) return false;
      if (quickFilter === 'OUTSTANDING' && row.percentage < 90) return false;
      if (!q) return true;
      return [row.alias, row.participantCode, row.institutionName, row.eventId, row.performance]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q));
    });
  }, [entries, searchQuery, quickFilter]);

  const podiumTop3 = entries.slice(0, 3);
  const selectedEventObj = activeEvents.find((ev) => ev.event_id === scopeId) || null;
  const targetParticipateEventId = selectedEventObj?.event_id || activeEvents[0]?.event_id;

  const submissionRatePct =
    data && data.totalParticipants > 0
      ? Math.min(100, Math.round((data.totalSubmissions / data.totalParticipants) * 100))
      : 0;

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F8FAFC] dark:bg-[#101014] text-[#101014] dark:text-[#F8FAFC]">
      {/* Strict 3-Zone Top Bar Contract + Animated Mobile Drawer */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#101014]/95 backdrop-blur-md border-b border-slate-200 dark:border-zinc-800">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#DC2626] rounded min-w-0"
          >
            <BrandLogo logoDataUrl={settings.logoDataUrl} size="sm" />
            <span className="font-bold text-sm sm:text-lg tracking-tight text-[#101014] dark:text-white whitespace-nowrap shrink-0">
              {t(lang, 'brandTitle')}
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-sm font-medium text-slate-600 dark:text-zinc-300">
            <button
              onClick={() => onNavigate('/')}
              className="hover:text-[#DC2626] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'navWorkshop')}
            </button>
            <button
              onClick={() => onNavigate('/leaderboard')}
              aria-current="page"
              className="text-[#DC2626] dark:text-red-400 font-semibold border-b-2 border-[#DC2626] py-1 whitespace-nowrap shrink-0"
            >
              {t(lang, 'navLeaderboard')}
            </button>
            <button
              onClick={() => onNavigate('/verify')}
              className="hover:text-[#DC2626] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'navVerify')}
            </button>
            <button
              onClick={() => onNavigate('/admin')}
              className="hover:text-[#DC2626] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'navAdmin')}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onStartParticipate(targetParticipateEventId)}
              className="px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#DC2626] hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {t(lang, 'participateNow')}
            </motion.button>
            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((p) => !p)}
              className="md:hidden h-10 w-10 rounded-lg border border-slate-200 dark:border-zinc-700 inline-flex items-center justify-center"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.nav
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              className="md:hidden overflow-hidden border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#14141A]"
            >
              <div className="px-4 py-3 flex flex-col gap-1 text-sm font-semibold">
                <button
                  onClick={() => { setMobileMenuOpen(false); onNavigate('/'); }}
                  className="py-2.5 px-3 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  {t(lang, 'navWorkshop')}
                </button>
                <button
                  onClick={() => { setMobileMenuOpen(false); onNavigate('/verify'); }}
                  className="py-2.5 px-3 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  {t(lang, 'navVerify')}
                </button>
                <button
                  onClick={() => { setMobileMenuOpen(false); onNavigate('/admin'); }}
                  className="py-2.5 px-3 rounded-lg text-left text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  {t(lang, 'navAdmin')}
                </button>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      {/* Utility Control Strip: Workshop Filter, Auto-Refresh, Language & Theme */}
      <div className="border-b border-slate-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#16161B]">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="leaderboard-scope" className="font-semibold text-slate-600 dark:text-zinc-400 whitespace-nowrap">
              {lang === 'hi' ? 'वर्कशॉप चुनें:' : 'Workshop:'}
            </label>
            <select
              id="leaderboard-scope"
              value={scopeId}
              onChange={(e) => onSelectScope(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs font-semibold text-[#101014] dark:text-zinc-100 max-w-[290px]"
            >
              <option value="ALL">
                {lang === 'hi' ? 'सभी संस्थान (ओवरऑल टॉप 25)' : 'All Institutions (Overall Top 25)'}
              </option>
              {activeEvents.map((ev) => (
                <option key={ev.event_id} value={ev.event_id}>
                  {ev.event_id} — {ev.institution_name}
                </option>
              ))}
            </select>

            {scopeId !== 'ALL' && (
              <button
                onClick={() => onNavigate(`/presenter/${encodeURIComponent(scopeId)}`)}
                className="h-9 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Presentation className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'प्रोजेक्टर स्क्रीन' : 'Projector View'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                autoRefresh
                  ? 'border-emerald-600/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'border-slate-300 dark:border-zinc-700 text-slate-600 dark:text-zinc-400'
              }`}
            >
              {autoRefresh ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>
                {autoRefresh
                  ? lang === 'hi'
                    ? 'ऑटो-रिफ्रेश: चालू (10s)'
                    : 'Auto-Refresh: 10s'
                  : lang === 'hi'
                  ? 'ऑटो-रिफ्रेश: रुका'
                  : 'Auto-Refresh: Paused'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => fetchLeaderboard(true)}
              disabled={refreshing}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{lang === 'hi' ? 'ताज़ा करें' : 'Refresh'}</span>
            </button>

            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#DC2626]" />
              <span>{lang === 'en' ? 'हिंदी' : 'English'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              aria-label="Toggle light and dark theme"
              className="h-9 w-9 rounded-lg border border-slate-300 dark:border-zinc-700 flex items-center justify-center"
            >
              {darkMode ? <Sun className="w-4 h-4 text-[#D4AF37]" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>
          </div>
        </div>
      </div>

      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10 space-y-10">
        {/* Heading & Clean Unboxed Metadata */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
            <span className="font-semibold text-[#DC2626]">
              {data?.leaderboardFinalized
                ? lang === 'hi'
                  ? 'अंतिम परिणाम घोषित'
                  : 'Finalized Official Standings'
                : lang === 'hi'
                ? 'लाइव क्विज रैंकिंग'
                : 'Live Standings'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{data?.institutionName || settings.instituteName}</span>
            {data?.eventDate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{data.eventDate}</span>
              </>
            )}
            {data?.updatedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {lang === 'hi' ? 'अपडेट:' : 'Updated'} {data.updatedAt}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-balance text-[#101014] dark:text-white">
                {scopeId === 'ALL'
                  ? t(lang, 'leaderboardHeadingAll')
                  : data?.eventName || t(lang, 'leaderboardHeadingEvent')}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 leading-relaxed">
                {t(lang, 'leaderboardSub')}
              </p>
            </div>
          </div>

          {/* 4-Column Quantitative KPI Strip with Animated Custom SVG Icons */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
            {[
              {
                key: 'participants',
                variant: 'participants' as const,
                label: t(lang, 'registeredParticipants'),
                value: data ? String(data.totalParticipants) : '—',
                sub:
                  scopeId === 'ALL'
                    ? `${activeEvents.length} ${lang === 'hi' ? 'सक्रिय वर्कशॉप' : 'active workshops'}`
                    : data?.eventId || '',
                valueClass: 'text-[#101014] dark:text-white',
              },
              {
                key: 'submissions',
                variant: 'submissions' as const,
                label: lang === 'hi' ? 'क्विज सबमिशन' : 'Scored Submissions',
                value: data ? String(data.totalSubmissions) : '—',
                sub:
                  data && data.totalParticipants > 0
                    ? `${submissionRatePct}% ${lang === 'hi' ? 'पूर्णता दर' : 'completion rate'}`
                    : '',
                valueClass: 'text-[#101014] dark:text-white',
              },
              {
                key: 'accuracy',
                variant: 'accuracy' as const,
                label: lang === 'hi' ? 'औसत सटीकता' : 'Average Accuracy',
                value: data && data.totalSubmissions > 0 ? `${data.averagePercentage}%` : '—',
                sub: lang === 'hi' ? 'समूह बेंचमार्क' : 'Cohort benchmark',
                valueClass: 'text-[#101014] dark:text-white',
              },
              {
                key: 'peak',
                variant: 'peak' as const,
                label: lang === 'hi' ? 'उच्चतम स्कोर' : 'Top Accuracy',
                value: data && data.totalSubmissions > 0 ? `${data.highestPercentage}%` : '—',
                sub:
                  data?.fastestTimeSeconds
                    ? `${lang === 'hi' ? 'सबसे तेज़' : 'Fastest'} ${formatTimeTaken(data.fastestTimeSeconds)}`
                    : '',
                valueClass: 'text-[#DC2626] dark:text-red-400',
              },
            ].map((kpi, i) => (
              <motion.div
                key={kpi.key}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
                className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500 dark:text-zinc-400 truncate">
                    {kpi.label}
                  </p>
                  <p className={`text-2xl sm:text-3xl font-extrabold font-mono tabular-nums mt-1 ${kpi.valueClass}`}>
                    {kpi.value}
                  </p>
                  {kpi.sub && (
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400 mt-1 truncate">
                      {kpi.sub}
                    </p>
                  )}
                </div>
                <AnimatedKpiIcon variant={kpi.variant} />
              </motion.div>
            ))}
          </div>
        </section>

        {/* Error State */}
        {error && (
          <div
            role="alert"
            className="p-5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex flex-wrap items-center justify-between gap-4"
          >
            <p className="text-sm font-medium text-[#DC2626] dark:text-red-300">{error}</p>
            <button
              type="button"
              onClick={() => fetchLeaderboard(false)}
              className="px-4 py-2 bg-[#DC2626] hover:bg-red-700 text-white rounded-lg text-xs font-bold min-h-[40px]"
            >
              {lang === 'hi' ? 'पुनः प्रयास करें' : 'Retry'}
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && !data && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-52 rounded-2xl bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 animate-pulse"
              />
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && data && entries.length === 0 && (
          <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-10 text-center space-y-4">
            <div className="flex justify-center">
              <AnimatedCrownTrophy className="w-16 h-16" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="text-lg font-bold">
                {lang === 'hi' ? 'अभी कोई क्विज स्कोर दर्ज नहीं हुआ है' : 'No Quiz Submissions Recorded Yet'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-zinc-400">
                {lang === 'hi'
                  ? 'जैसे ही प्रतिभागी अपना क्विज सबमिट करेंगे, लाइव स्कोर और रैंकिंग यहाँ तुरंत दिखाई देंगी।'
                  : 'Rankings, charts, and SmartArt milestones appear here automatically the moment participants submit their workshop quiz.'}
              </p>
            </div>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onStartParticipate(targetParticipateEventId)}
                className="px-5 py-2.5 bg-[#DC2626] hover:bg-red-700 text-white rounded-lg text-sm font-semibold min-h-[42px]"
              >
                {t(lang, 'participateNow')}
              </button>
              {scopeId !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => onSelectScope('ALL')}
                  className="px-5 py-2.5 border border-slate-300 dark:border-zinc-700 rounded-lg text-sm font-semibold min-h-[42px]"
                >
                  {lang === 'hi' ? 'सभी संस्थानों का लीडरबोर्ड देखें' : 'View All Institutions'}
                </button>
              )}
            </div>
          </section>
        )}

        {/* Top 3 Champions Stepped Podium Stage with Animated Trophies & Accuracy Rings */}
        {!loading && podiumTop3.length > 0 && (
          <section aria-label="Top 3 Scorers" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                {lang === 'hi' ? 'शीर्ष 3 चैंपियन पोडियम' : 'Top 3 Champions Podium'}
              </h2>
              <span className="text-xs text-slate-500 dark:text-zinc-400">
                {lang === 'hi'
                  ? 'उच्चतम अंक · कम समय टाई-ब्रेकर'
                  : 'Ranked by score · fastest finish tie-breaker'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-end pt-2">
              {[1, 0, 2].map((idx) => {
                const entry = podiumTop3[idx];
                if (!entry) return null;
                const isFirst = entry.rank === 1;
                const isSecond = entry.rank === 2;
                const mobileOrder = isFirst ? 'order-1 md:order-2' : isSecond ? 'order-2 md:order-1' : 'order-3';

                const ringR = 24;
                const ringCirc = 2 * Math.PI * ringR;
                const ringStrokeColor = isFirst ? '#D4AF37' : isSecond ? '#64748B' : '#D97706';

                return (
                  <motion.article
                    key={`${entry.eventId || scopeId}-${entry.participantCode || entry.rank}`}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -4 }}
                    transition={{
                      duration: 0.4,
                      delay: isFirst ? 0.05 : isSecond ? 0.14 : 0.22,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className={`${mobileOrder} relative overflow-hidden rounded-2xl bg-white dark:bg-[#18181E] border ${
                      isFirst
                        ? 'border-[#D4AF37] p-6 sm:p-7 md:-mt-5 shadow-md'
                        : 'border-slate-200 dark:border-zinc-800 p-5 sm:p-6'
                    } flex flex-col justify-between gap-5`}
                  >
                    {/* Top Championship Accent Bar */}
                    <div
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-1.5 ${
                        isFirst
                          ? 'bg-gradient-to-r from-[#B48A1E] via-[#FDE68A] to-[#D4AF37]'
                          : isSecond
                          ? 'bg-gradient-to-r from-slate-400 via-slate-200 to-slate-400 dark:from-zinc-600 dark:via-zinc-400 dark:to-zinc-600'
                          : 'bg-gradient-to-r from-amber-700 via-amber-400 to-amber-700'
                      }`}
                    />

                    <div className="flex items-start justify-between gap-3 pt-1">
                      <div className="flex items-center gap-3 min-w-0">
                        {isFirst ? (
                          <AnimatedCrownTrophy className="w-14 h-14 shrink-0" />
                        ) : isSecond ? (
                          <AnimatedSilverMedal className="w-12 h-12 shrink-0" />
                        ) : (
                          <AnimatedBronzeShield className="w-12 h-12 shrink-0" />
                        )}

                        <div className="min-w-0">
                          <p
                            className={`text-xs font-mono font-bold uppercase tracking-wide ${
                              isFirst
                                ? 'text-[#B48A1E] dark:text-[#D4AF37]'
                                : isSecond
                                ? 'text-slate-600 dark:text-zinc-300'
                                : 'text-amber-700 dark:text-amber-500'
                            }`}
                          >
                            #{entry.rank} ·{' '}
                            {isFirst
                              ? lang === 'hi'
                                ? 'प्रथम स्थान'
                                : 'Champion'
                              : isSecond
                              ? lang === 'hi'
                                ? 'द्वितीय स्थान'
                                : 'Runner-Up'
                              : lang === 'hi'
                              ? 'तृतीय स्थान'
                              : '3rd Place'}
                          </p>
                          <h3 className="text-xl font-extrabold text-[#101014] dark:text-white truncate mt-0.5">
                            {entry.alias}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                            {entry.participantCode ? `ID ···${entry.participantCode}` : ''}
                            {entry.participantCode && entry.institutionName ? ' · ' : ''}
                            {entry.institutionName || ''}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Score + Animated Circular Accuracy Ring */}
                    <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-xs text-slate-500 dark:text-zinc-400">
                          {lang === 'hi' ? 'अंक एवं समय' : 'Score & Time'}
                        </p>
                        <p className="text-2xl font-extrabold font-mono tabular-nums text-[#DC2626] dark:text-red-400 leading-none">
                          {entry.score}/{entry.totalMarks}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{formatTimeTaken(entry.timeTakenSeconds)}</span>
                        </p>
                      </div>

                      {/* Mini Animated SVG Percentage Ring */}
                      <div className="relative w-16 h-16 shrink-0">
                        <svg viewBox="0 0 60 60" className="w-full h-full -rotate-90" aria-hidden="true">
                          <circle
                            cx="30"
                            cy="30"
                            r={ringR}
                            fill="none"
                            strokeWidth="5"
                            className="stroke-slate-100 dark:stroke-zinc-800"
                          />
                          <motion.circle
                            cx="30"
                            cy="30"
                            r={ringR}
                            fill="none"
                            stroke={ringStrokeColor}
                            strokeWidth="5"
                            strokeLinecap="round"
                            strokeDasharray={ringCirc}
                            initial={{ strokeDashoffset: ringCirc }}
                            animate={{
                              strokeDashoffset: ringCirc - (Math.min(100, entry.percentage) / 100) * ringCirc,
                            }}
                            transition={{ duration: 0.85, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                          />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="font-mono text-xs font-extrabold tabular-nums text-[#101014] dark:text-white">
                            {Math.round(entry.percentage)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </section>
        )}

        {/* Interactive Graphs, Charts & SmartArt Visuals */}
        {!loading && data && entries.length > 0 && (
          <LeaderboardVisuals
            lang={lang}
            darkMode={darkMode}
            scopeId={scopeId}
            data={data}
            entries={entries}
            activeFilter={quickFilter}
            onSelectFilter={setQuickFilter}
          />
        )}

        {/* Full Live Standings Table (Top 25) */}
        {!loading && entries.length > 0 && (
          <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-base sm:text-lg font-bold">
                  {lang === 'hi'
                    ? `शीर्ष ${entries.length} प्रतिभागी रैंकिंग`
                    : `Top ${entries.length} Live Rankings`}
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  {lang === 'hi'
                    ? 'गोपनीयता हेतु सार्वजनिक लीडरबोर्ड पर छात्रों के नाम संक्षिप्त रूप में दिखाए जाते हैं।'
                    : 'Student names are privacy-masked on the public leaderboard; verify your rank using your Participant ID suffix.'}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                {/* Interactive Segmented Tier Filter */}
                <div
                  role="group"
                  aria-label="Filter rankings by tier"
                  className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800"
                >
                  {(
                    [
                      { key: 'ALL', label: lang === 'hi' ? 'सभी' : 'All' },
                      { key: 'TOP3', label: lang === 'hi' ? 'टॉप 3' : 'Top 3' },
                      { key: 'EXCELLENCE', label: '80%+' },
                      { key: 'OUTSTANDING', label: '90%+' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setQuickFilter(tab.key)}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        quickFilter === tab.key
                          ? 'bg-white dark:bg-zinc-800 text-[#101014] dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-zinc-400 hover:text-[#101014] dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      lang === 'hi'
                        ? 'नाम, कोड या संस्थान खोजें...'
                        : 'Filter by name, ID, or college...'
                    }
                    aria-label="Filter leaderboard entries"
                    className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm focus-visible:outline-2 focus-visible:outline-[#DC2626]"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-[#131318] border-b border-slate-200 dark:border-zinc-800 text-xs font-semibold text-slate-500 dark:text-zinc-400">
                  <tr>
                    <th className="py-3.5 pl-5 pr-3 w-24">{lang === 'hi' ? 'रैंक' : 'Rank'}</th>
                    <th className="py-3.5 px-3">{lang === 'hi' ? 'प्रतिभागी' : 'Participant'}</th>
                    {scopeId === 'ALL' && (
                      <th className="py-3.5 px-3">{lang === 'hi' ? 'संस्थान' : 'Institution'}</th>
                    )}
                    <th className="py-3.5 px-3 text-right">{lang === 'hi' ? 'अंक' : 'Score'}</th>
                    <th className="py-3.5 px-3 w-40">{lang === 'hi' ? 'सटीकता' : 'Accuracy'}</th>
                    <th className="py-3.5 px-3 text-right">{lang === 'hi' ? 'समय' : 'Time'}</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">{lang === 'hi' ? 'स्तर' : 'Standing'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {filteredEntries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={scopeId === 'ALL' ? 7 : 6}
                        className="py-10 text-center text-sm text-slate-500 dark:text-zinc-400"
                      >
                        {lang === 'hi'
                          ? 'इस खोज से मेल खाने वाला कोई प्रतिभागी नहीं मिला।'
                          : 'No leaderboard entries match your search or tier filter.'}
                      </td>
                    </tr>
                  ) : (
                    filteredEntries.map((row) => {
                      const isFastest =
                        fastestSecondsInView !== null &&
                        fastestSecondsInView !== Infinity &&
                        row.timeTakenSeconds === fastestSecondsInView;
                      return (
                        <tr
                          key={`${row.eventId || scopeId}-${row.rank}-${row.participantCode || row.alias}`}
                          className="hover:bg-slate-50/80 dark:hover:bg-zinc-900/50 transition-colors"
                        >
                          <td className="py-3.5 pl-5 pr-3 font-mono tabular-nums font-bold whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <AnimatedRankIcon rank={row.rank} />
                              <span
                                className={
                                  row.rank === 1
                                    ? 'text-[#B48A1E] dark:text-[#D4AF37]'
                                    : row.rank <= 3
                                    ? 'text-[#DC2626] dark:text-red-400'
                                    : 'text-slate-600 dark:text-zinc-400'
                                }
                              >
                                #{row.rank}
                              </span>
                            </span>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="font-semibold text-[#101014] dark:text-white">{row.alias}</div>
                            {row.participantCode && (
                              <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                                ID ···{row.participantCode}
                                {scopeId === 'ALL' && row.eventId ? ` · ${row.eventId}` : ''}
                              </div>
                            )}
                          </td>
                          {scopeId === 'ALL' && (
                            <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-zinc-300 max-w-[230px] truncate">
                              {row.institutionName || '—'}
                            </td>
                          )}
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums font-bold text-[#101014] dark:text-white whitespace-nowrap">
                            {row.score}/{row.totalMarks}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2.5">
                              <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden min-w-[64px]">
                                <motion.div
                                  initial={{ scaleX: 0 }}
                                  animate={{ scaleX: Math.min(1, Math.max(0, row.percentage / 100)) }}
                                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                                  style={{ transformOrigin: 'left' }}
                                  className={`h-full w-full ${
                                    row.rank === 1
                                      ? 'bg-[#D4AF37]'
                                      : row.percentage >= 80
                                      ? 'bg-emerald-600'
                                      : row.percentage >= 60
                                      ? 'bg-[#DC2626]'
                                      : 'bg-slate-400'
                                  }`}
                                />
                              </div>
                              <span className="font-mono tabular-nums text-xs font-bold text-[#101014] dark:text-white w-11 text-right">
                                {row.percentage}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                            <span className="inline-flex items-center justify-end gap-1">
                              {isFastest && (
                                <Zap
                                  className="w-3.5 h-3.5 text-[#D4AF37]"
                                  aria-label="Fastest completion time"
                                />
                              )}
                              <span>{formatTimeTaken(row.timeTakenSeconds)}</span>
                            </span>
                          </td>
                          <td className={`py-3.5 pl-3 pr-5 text-right text-xs whitespace-nowrap ${performanceTextClass(row.performance)}`}>
                            {row.performance || '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Certificate Recognition Callout */}
        <section className="border-t border-slate-200 dark:border-zinc-800 pt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Award className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-[#101014] dark:text-white">
                {lang === 'hi'
                  ? 'प्रत्येक प्रतिभागी को QR-सत्यापित डिजिटल प्रमाणपत्र'
                  : 'QR-Verified Digital Certificates for Every Participant'}
              </p>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                {lang === 'hi'
                  ? '80%+ स्कोर पर एक्सीलेंस प्रमाणपत्र और प्रत्येक वर्कशॉप के शीर्ष 3 विजेताओं को अचीवमेंट सम्मान।'
                  : 'Earn a Certificate of Excellence at 80%+ accuracy and a Top-3 Certificate of Achievement when workshop rankings finalize.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/verify')}
            className="px-4 py-2.5 border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] rounded-lg text-xs font-semibold whitespace-nowrap min-h-[40px] self-start sm:self-auto"
          >
            {t(lang, 'verifyHeading')}
          </button>
        </section>
      </main>

      {/* Clean Footer matching LandingPage */}
      <footer className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141419] py-10">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo logoDataUrl={settings.logoDataUrl} size="sm" />
            <div>
              <p className="font-bold text-sm text-[#101014] dark:text-white">{settings.instituteName}</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{settings.location}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600 dark:text-zinc-400">
            <a
              href={safeHttpUrl(settings.websiteUrl, DEFAULT_WEBSITE_URL)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#DC2626] hover:underline"
            >
              Official MECI Website
            </a>
            <button onClick={() => onNavigate('/')} className="hover:text-[#DC2626]">
              Workshop Home
            </button>
            <button onClick={() => onNavigate('/verify')} className="hover:text-[#DC2626]">
              Certificate Verification
            </button>
            <button onClick={() => onNavigate('/admin')} className="hover:text-[#DC2626]">
              Instructor Admin
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
