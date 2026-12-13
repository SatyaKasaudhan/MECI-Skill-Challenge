import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Clock,
  Globe,
  Menu,
  Moon,
  Presentation,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Lang, PublicSettings, WorkshopEvent } from '../types';
import {
  DEFAULT_DIRECTOR_PHOTO_URL,
  DEFAULT_HERO_URL,
  DEFAULT_SIGNATURE_URL,
  DEFAULT_WEBSITE_URL,
  t,
} from '../i18n';
import { BrandLogo } from './BrandLogo';
import { apiRequest, safeHttpUrl } from '../utils/api';

interface LandingPageProps {
  lang: Lang;
  setLang: (l: Lang) => void;
  darkMode: boolean;
  setDarkMode: (d: boolean) => void;
  settings: PublicSettings;
  event: WorkshopEvent | null;
  activeEvents: Array<{
    event_id: string;
    event_name: string;
    institution_name: string;
    event_date: string;
    workshop_status: string;
    registration_status: string;
  }>;
  onSelectEvent: (eventId: string) => void;
  onStartRegister: () => void;
  onResumeSuccess: (payload: { studentId: string; eventId: string; fullName: string; token: string }) => void;
  onNavigate: (path: string) => void;
}

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function LandingPage({
  lang,
  setLang,
  darkMode,
  setDarkMode,
  settings,
  event,
  activeEvents,
  onSelectEvent,
  onStartRegister,
  onResumeSuccess,
  onNavigate,
}: LandingPageProps) {
  const [heroImgErr, setHeroImgErr] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showResume, setShowResume] = useState(false);
  const [resumeId, setResumeId] = useState('');
  const [resumeMobile, setResumeMobile] = useState('');
  const [resumeSecret, setResumeSecret] = useState('');
  const [resumeError, setResumeError] = useState('');
  const [resumeLoading, setResumeLoading] = useState(false);

  const handleResume = async (e: React.FormEvent) => {
    e.preventDefault();
    setResumeError('');
    setResumeLoading(true);
    try {
      const isCode = /^\d{6}$/.test(resumeSecret.trim());
      const res = await apiRequest<{
        studentId: string;
        eventId: string;
        fullName: string;
        token: string;
      }>('/api/public/recover', {
        method: 'POST',
        body: {
          studentId: resumeId.trim(),
          mobileNumber: resumeMobile.trim(),
          recoveryCode: isCode ? resumeSecret.trim() : '',
          fullName: !isCode ? resumeSecret.trim() : '',
        },
      });
      onResumeSuccess(res);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : 'Unable to resume session.');
    } finally {
      setResumeLoading(false);
    }
  };

  const hasDuration = Boolean(event?.duration && event.duration.trim().length > 0);

  const benefits = [
    {
      num: '01',
      title: t(lang, 'benefit1'),
      desc:
        lang === 'hi'
          ? 'विद्यार्थियों के लिए पूर्णतः निःशुल्क एवं व्यावहारिक डिजिटल कौशल कार्यशाला।'
          : 'Zero-fee practical technology awareness session tailored to each host institution.',
    },
    {
      num: '02',
      title: t(lang, 'benefit2'),
      desc:
        lang === 'hi'
          ? 'आधुनिक AI टूल्स और डिजिटल कौशल का सीधा प्रैक्टिकल प्रदर्शन।'
          : 'Hands-on walkthrough of AI tools, Excel workflows, and cyber safety.',
    },
    {
      num: '03',
      title: t(lang, 'benefit3'),
      desc:
        lang === 'hi'
          ? 'हिंदी और अंग्रेजी दोनों भाषाओं में लाइव मोबाइल क्विज प्रतियोगिता।'
          : 'Live mobile-first bilingual MCQ competition with instant scoring.',
    },
    {
      num: '04',
      title: t(lang, 'benefit4'),
      desc:
        lang === 'hi'
          ? 'क्विज के तुरंत बाद QR कोड सत्यापित A4 PDF प्रमाणपत्र डाउनलोड करें।'
          : 'Download a print-ready A4 PDF certificate with QR verification.',
    },
    {
      num: '05',
      title: t(lang, 'benefit5'),
      desc:
        lang === 'hi'
          ? 'कॉलेज के बाद सरकारी व प्राइवेट डिजिटल करियर का सही मार्गदर्शन।'
          : 'Actionable roadmaps for office, accounting, AI, and web careers.',
    },
    {
      num: '06',
      title: t(lang, 'benefit6'),
      desc:
        lang === 'hi'
          ? '80%+ स्कोर पर एक्सीलेंस और शीर्ष 3 को अचीवमेंट प्रमाणपत्र।'
          : 'Certificate of Excellence for 80%+ and Top-3 Achievement honours.',
    },
  ];

  const isRegOpen = Boolean(event && event.registration_status === 'OPEN');

  const navigateAndClose = (path: string) => {
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F8FAFC] dark:bg-[#101014] text-[#101014] dark:text-[#F8FAFC]">
      {/* Strict 3-Zone Top Bar Contract (Desktop) + Animated Mobile Drawer */}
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
            <a href="#workshop" className="hover:text-[#DC2626] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t(lang, 'navWorkshop')}
            </a>
            <button
              onClick={() => onNavigate(event ? `/leaderboard/${encodeURIComponent(event.event_id)}` : '/leaderboard')}
              className="hover:text-[#DC2626] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'navLeaderboard')}
            </button>
            <a href="#certificate" className="hover:text-[#DC2626] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t(lang, 'navCertificate')}
            </a>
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
              whileHover={{ scale: isRegOpen ? 1.02 : 1 }}
              whileTap={{ scale: isRegOpen ? 0.98 : 1 }}
              onClick={event ? onStartRegister : () => onNavigate('/admin')}
              disabled={Boolean(event) && !isRegOpen}
              className="px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {event ? t(lang, 'participateNow') : lang === 'hi' ? 'एडमिन पैनल' : 'Admin Console'}
            </motion.button>
            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden h-10 w-10 rounded-lg border border-slate-200 dark:border-zinc-700 inline-flex items-center justify-center text-slate-700 dark:text-zinc-200"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Animated Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.nav
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="md:hidden overflow-hidden border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#14141A]"
            >
              <div className="px-4 py-3 flex flex-col gap-1 text-sm font-semibold">
                <a
                  href="#workshop"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  {t(lang, 'navWorkshop')}
                </a>
                <button
                  onClick={() => navigateAndClose(event ? `/leaderboard/${encodeURIComponent(event.event_id)}` : '/leaderboard')}
                  className="py-2.5 px-3 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  {t(lang, 'navLeaderboard')}
                </button>
                <a
                  href="#certificate"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  {t(lang, 'navCertificate')}
                </a>
                <button
                  onClick={() => navigateAndClose('/verify')}
                  className="py-2.5 px-3 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  {t(lang, 'navVerify')}
                </button>
                {event && (
                  <button
                    onClick={() => navigateAndClose(`/presenter/${event.event_id}`)}
                    className="py-2.5 px-3 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-zinc-800"
                  >
                    Projector View
                  </button>
                )}
                <button
                  onClick={() => navigateAndClose('/admin')}
                  className="py-2.5 px-3 rounded-lg text-left text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  {t(lang, 'navAdmin')}
                </button>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      {/* Utility Toolbar below header: Language, Theme, Event Switcher & Projector Link */}
      <div className="border-b border-slate-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#16161B]">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600 dark:text-zinc-400 min-w-0">
            <span className="font-semibold text-[#101014] dark:text-white">{settings.instituteName}</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">{settings.location}</span>
            <span aria-hidden="true">·</span>
            <a
              href={safeHttpUrl(settings.websiteUrl, DEFAULT_WEBSITE_URL)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#DC2626] hover:underline"
            >
              marvellous-eucation.odoo.com
            </a>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {activeEvents.length > 1 && event && (
              <select
                aria-label="Select active workshop"
                value={event.event_id}
                onChange={(e) => onSelectEvent(e.target.value)}
                className="h-9 px-2.5 rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#101014] text-xs font-medium text-slate-800 dark:text-zinc-200 max-w-[260px]"
              >
                {activeEvents.map((ev) => (
                  <option key={ev.event_id} value={ev.event_id}>
                    {ev.event_id} — {ev.institution_name}
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-zinc-700 p-0.5 bg-slate-100 dark:bg-zinc-900">
              <button
                onClick={() => setLang('en')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-white dark:bg-zinc-800 text-[#101014] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                EN
              </button>
              <button
                onClick={() => setLang('hi')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  lang === 'hi'
                    ? 'bg-white dark:bg-zinc-800 text-[#101014] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                हिंदी
              </button>
            </div>

            <button
              onClick={() => setDarkMode(!darkMode)}
              aria-label="Toggle light and dark theme"
              className="h-9 px-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:border-slate-400 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{darkMode ? 'Light' : 'Dark'}</span>
            </button>

            <button
              onClick={() => onNavigate(event ? `/leaderboard/${encodeURIComponent(event.event_id)}` : '/leaderboard')}
              className="h-9 px-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:border-[#DC2626] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Trophy className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{t(lang, 'navLeaderboard')}</span>
            </button>

            {event && (
              <button
                onClick={() => onNavigate(`/presenter/${event.event_id}`)}
                className="h-9 px-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:border-[#DC2626] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Presentation className="w-3.5 h-3.5" />
                <span>Projector</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Hero Split */}
      <section id="workshop" className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-8 sm:pt-12 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
            className="lg:col-span-7 flex flex-col justify-between space-y-6 min-w-0"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-zinc-400">
                <span className="font-semibold text-[#DC2626]">{settings.tagline}</span>
                {event?.institution_name && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{event.institution_name}</span>
                  </>
                )}
                {event?.event_id && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{event.event_id}</span>
                  </>
                )}
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[3.1rem] font-extrabold tracking-tight leading-[1.1] text-[#101014] dark:text-white [text-wrap:balance]">
                {event?.event_name || (lang === 'hi' ? 'MECI स्किल चैलेंज — लाइव वर्कशॉप प्लेटफॉर्म' : 'MECI Skill Challenge — Live Workshop Platform')}
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-zinc-300 leading-relaxed max-w-2xl">
                {event
                  ? `${t(lang, 'heroHeadline')} ${t(lang, 'heroSub')}`
                  : lang === 'hi'
                  ? 'अभी कोई सक्रिय वर्कशॉप लाइव नहीं है। नया वर्कशॉप इवेंट बनाने या Google Sheets से लाइव डेटा लाने के लिए एडमिन पैनल खोलें।'
                  : 'No active workshop is scheduled right now. Create a workshop event in the Admin Console or pull live workshop data directly from Google Sheets.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              {event ? (
                <motion.button
                  whileHover={{ scale: isRegOpen ? 1.02 : 1, y: isRegOpen ? -1 : 0 }}
                  whileTap={{ scale: isRegOpen ? 0.98 : 1 }}
                  onClick={onStartRegister}
                  disabled={!isRegOpen}
                  className="px-7 py-4 bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 text-white font-bold text-base rounded-xl transition-colors inline-flex items-center justify-center gap-2.5 min-h-[52px] whitespace-nowrap shadow-sm"
                >
                  <span>{isRegOpen ? t(lang, 'participateNow').toUpperCase() : 'REGISTRATION CLOSED'}</span>
                  <ArrowRight className="w-5 h-5" />
                </motion.button>
              ) : (
                <motion.button
                  whileHover={{ scale: 1.02, y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onNavigate('/admin')}
                  className="px-7 py-4 bg-[#DC2626] hover:bg-red-700 text-white font-bold text-base rounded-xl transition-colors inline-flex items-center justify-center gap-2.5 min-h-[52px] whitespace-nowrap shadow-sm"
                >
                  <Sparkles className="w-5 h-5" />
                  <span>{lang === 'hi' ? 'पहला वर्कशॉप इवेंट बनाएं' : 'Create First Workshop Event'}</span>
                  <ArrowRight className="w-5 h-5" />
                </motion.button>
              )}

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setShowResume((prev) => !prev)}
                className="px-5 py-4 border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] hover:border-[#101014] dark:hover:border-zinc-500 text-[#101014] dark:text-white font-semibold text-sm rounded-xl transition-colors inline-flex items-center justify-center gap-2 min-h-[52px] whitespace-nowrap"
              >
                <UserCheck className="w-4 h-4" />
                <span>{t(lang, 'resumeParticipation')}</span>
              </motion.button>
            </div>

            <AnimatePresence>
              {showResume && (
                <motion.form
                  initial={{ opacity: 0, y: -10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.22, ease: EASE_OUT }}
                  onSubmit={handleResume}
                  className="p-5 rounded-xl bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 space-y-3 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#101014] dark:text-white">
                      {lang === 'hi' ? 'अपना पंजीकरण पुनः खोलें' : 'Resume Your Workshop Session'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowResume(false)}
                      className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-zinc-400">
                    {lang === 'hi'
                      ? 'अपनी प्रतिभागी आईडी, मोबाइल नंबर और 6-अंकीय रिकवरी कोड (या पूरा नाम) दर्ज करें।'
                      : 'Enter your Participant ID, mobile number, and 6-digit recovery code (or exact registered full name).'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      required
                      placeholder="MECI-2026-00001"
                      value={resumeId}
                      onChange={(e) => setResumeId(e.target.value)}
                      className="h-11 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="10-digit Mobile"
                      value={resumeMobile}
                      onChange={(e) => setResumeMobile(e.target.value)}
                      className="h-11 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                    />
                    <input
                      type="text"
                      required
                      placeholder="6-digit Code or Full Name"
                      value={resumeSecret}
                      onChange={(e) => setResumeSecret(e.target.value)}
                      className="h-11 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                    />
                  </div>
                  {resumeError && <p className="text-xs font-medium text-[#DC2626]">{resumeError}</p>}
                  <button
                    type="submit"
                    disabled={resumeLoading}
                    className="px-5 py-2.5 bg-[#101014] dark:bg-white text-white dark:text-[#101014] text-sm font-semibold rounded-lg min-h-[42px]"
                  >
                    {resumeLoading ? 'Verifying...' : 'Open My Dashboard'}
                  </button>
                </motion.form>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Right Media Column */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: EASE_OUT }}
            className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-zinc-800 bg-[#101014] min-h-[260px] sm:min-h-[320px] group"
          >
            {!heroImgErr ? (
              <img
                src={DEFAULT_HERO_URL}
                alt="University students participating in MECI digital skills workshop"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgErr(true)}
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-white bg-gradient-to-br from-[#101014] to-zinc-800">
                <BookOpen className="w-12 h-12 text-[#D4AF37] mb-3" />
                <p className="font-serif text-xl font-bold text-center">{settings.instituteName}</p>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent flex flex-col justify-end p-6">
              <p className="text-xs font-medium text-[#D4AF37] tracking-wide">{settings.instituteName}</p>
              <p className="text-sm sm:text-base font-semibold text-white mt-1">
                {event?.institution_name || settings.location}
              </p>
            </div>
          </motion.div>
        </div>

        {/* Dynamic Workshop Metadata Strip (adapts automatically to created event; duration shown ONLY if entered by admin) */}
        {event && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16, ease: EASE_OUT }}
            className={`mt-8 grid grid-cols-2 sm:grid-cols-2 ${
              hasDuration ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
            } gap-4 bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 shadow-xs`}
          >
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                {t(lang, 'workshopDate')}
              </p>
              <p className="mt-1 font-bold text-sm sm:text-base font-mono tabular-nums text-[#101014] dark:text-white">
                {event.event_date || '—'}
              </p>
            </div>

            {hasDuration && (
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                  {t(lang, 'duration')}
                </p>
                <p className="mt-1 font-bold text-sm sm:text-base text-[#101014] dark:text-white truncate">
                  {event.duration}
                </p>
              </div>
            )}

            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                {t(lang, 'speaker')}
              </p>
              <div className="mt-1 flex items-center gap-2 min-w-0">
                <img
                  src={settings.directorPhotoDataUrl || DEFAULT_DIRECTOR_PHOTO_URL}
                  alt={event.instructor || settings.directorName}
                  className="w-7 h-7 rounded-full object-cover object-top border border-slate-300 dark:border-zinc-700 shrink-0"
                />
                <p className="font-bold text-sm sm:text-base text-[#101014] dark:text-white truncate">
                  {event.instructor || settings.directorName}
                </p>
              </div>
            </div>

            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                {t(lang, 'workshopStatus')}
              </p>
              <p className="mt-1 font-bold text-sm sm:text-base text-[#101014] dark:text-white">
                {event.workshop_status} · {event.registration_status === 'OPEN' ? 'Reg Open' : 'Reg Closed'}
              </p>
            </div>

            <div className={hasDuration ? 'col-span-2 lg:col-span-1 min-w-0' : 'min-w-0'}>
              <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                {t(lang, 'registeredParticipants')}
              </p>
              <p className="mt-1 font-extrabold text-xl font-mono tabular-nums text-[#DC2626]">
                {event.registered_count ?? 0}
              </p>
            </div>
          </motion.div>
        )}
      </section>

      {/* Benefits Section */}
      <section id="benefits" className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141419] py-14">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45, ease: EASE_OUT }}
            className="max-w-2xl mb-10"
          >
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#101014] dark:text-white">
              {t(lang, 'benefitsHeading')}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-zinc-400">
              {lang === 'hi'
                ? 'प्रत्येक पंजीकृत विद्यार्थी के लिए प्रैक्टिकल सीखने और डिजिटल मूल्यांकन का पूरा अनुभव।'
                : 'Designed for practical classroom engagement on mobile devices, even on low-bandwidth campus connections.'}
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {benefits.map((b, idx) => (
              <motion.div
                key={b.num}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.05, ease: EASE_OUT }}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                className="p-6 rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#18181E] hover:border-[#DC2626]/50 transition-colors"
              >
                <p className="text-xs font-mono font-semibold text-[#DC2626] tabular-nums">{b.num}</p>
                <h3 className="mt-2 text-lg font-bold text-[#101014] dark:text-white">{b.title}</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">{b.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Certificate Preview Section */}
      <section id="certificate" className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
            className="lg:col-span-5 space-y-4"
          >
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#101014] dark:text-white">
              {t(lang, 'certPreviewHeading')}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 leading-relaxed">
              {t(lang, 'certPreviewSub')}
            </p>
            <ul className="space-y-2.5 text-sm text-slate-700 dark:text-zinc-300 pt-2">
              <li className="flex items-start gap-2">
                <Award className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                <span>
                  <strong>Certificate of Participation</strong> — Immediate download upon completing the workshop quiz.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Award className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                <span>
                  <strong>Certificate of Excellence</strong> — Awarded automatically for scoring 80% or higher.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Award className="w-4 h-4 text-[#101014] dark:text-white shrink-0 mt-0.5" />
                <span>
                  <strong>Certificate of Achievement</strong> — Issued to Top 3 performers once rankings are finalized.
                </span>
              </li>
            </ul>
            <div className="pt-3 flex flex-wrap gap-3">
              {event && (
                <motion.button
                  whileHover={{ scale: isRegOpen ? 1.02 : 1 }}
                  whileTap={{ scale: isRegOpen ? 0.98 : 1 }}
                  onClick={onStartRegister}
                  disabled={!isRegOpen}
                  className="px-5 py-3 bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 text-white font-semibold text-sm rounded-lg transition-colors min-h-[44px]"
                >
                  {t(lang, 'participateNow')}
                </motion.button>
              )}
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onNavigate('/verify')}
                className="px-5 py-3 border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] text-sm font-semibold rounded-lg min-h-[44px]"
              >
                Verify a Certificate
              </motion.button>
            </div>
          </motion.div>

          {/* Realistic Scaled A4 Certificate Mockup Card */}
          <motion.div
            initial={{ opacity: 0, x: 16, scale: 0.98 }}
            whileInView={{ opacity: 1, x: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, ease: EASE_OUT }}
            whileHover={{ y: -3 }}
            className="lg:col-span-7"
          >
            <div className="bg-[#FFFDF8] text-[#101014] p-4 sm:p-6 rounded-xl border-2 border-[#101014] shadow-md">
              <div className="border-4 border-double border-[#D4AF37] p-5 sm:p-8 text-center relative">
                <div className="flex justify-center mb-3">
                  <BrandLogo logoDataUrl={settings.logoDataUrl} size="md" />
                </div>
                <p className="text-[11px] sm:text-xs font-bold tracking-[0.18em] text-[#DC2626]">
                  {settings.instituteName.toUpperCase()}
                </p>
                <h3 className="font-serif text-xl sm:text-3xl font-bold mt-2 text-[#101014]">
                  CERTIFICATE OF PARTICIPATION
                </h3>
                <p className="text-xs text-slate-600 mt-3">This certificate is proudly presented to</p>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-[#DC2626] mt-1.5 border-b-2 border-[#D4AF37] inline-block px-6 pb-1">
                  Your Full Name Here
                </p>
                <p className="text-xs sm:text-sm text-slate-700 mt-3 max-w-lg mx-auto leading-relaxed">
                  for successfully participating in the educational workshop on{' '}
                  <strong>{event?.event_name || 'Digital Skills & Future Career Opportunities'}</strong>
                  {event?.institution_name ? (
                    <>
                      {' '}
                      conducted at <strong>{event.institution_name}</strong>
                    </>
                  ) : null}
                  .
                </p>
                <div className="mt-6 pt-4 border-t border-slate-200 flex items-end justify-between text-left text-[11px] gap-4">
                  <div>
                    <p className="font-mono font-semibold text-[#101014]">
                      ID: MECI-{(event?.event_id?.split('-')[1] || event?.event_id?.split('-')[0] || 'WS').slice(0, 4).toUpperCase()}-2026-00001
                    </p>
                    <p className="text-slate-500">QR Verified · A4 Landscape</p>
                  </div>
                  <div className="text-right">
                    <img
                      src={settings.signatureDataUrl || DEFAULT_SIGNATURE_URL}
                      alt={`${settings.directorName} Signature`}
                      className="h-10 sm:h-12 ml-auto object-contain mix-blend-multiply mb-0.5"
                    />
                    <p className="font-bold text-[11px] text-[#101014]">{settings.directorName}</p>
                    <p className="font-semibold text-[#DC2626]">{settings.directorTitle}, MECI</p>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Workshop Speaker & Institute Leadership Card */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45, ease: EASE_OUT }}
          className="mt-12 bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-6"
        >
          <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
            <img
              src={settings.directorPhotoDataUrl || DEFAULT_DIRECTOR_PHOTO_URL}
              alt={settings.directorName}
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover object-top border-2 border-[#D4AF37]/70 shadow-xs shrink-0"
            />
            <div className="space-y-1">
              <p className="text-xs font-bold tracking-wide text-[#DC2626] uppercase">
                {lang === 'hi' ? 'वर्कशॉप वक्ता एवं संस्थान निदेशक' : 'Workshop Speaker & Institute Director'}
              </p>
              <h3 className="text-xl font-extrabold text-[#101014] dark:text-white">
                {event?.instructor || settings.directorName}
              </h3>
              <p className="text-sm text-slate-600 dark:text-zinc-400">
                {settings.directorTitle}, {settings.instituteName} · {settings.location}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-3 shrink-0">
            <motion.a
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              href={safeHttpUrl(settings.websiteUrl, DEFAULT_WEBSITE_URL)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 bg-[#101014] dark:bg-white text-white dark:text-[#101014] hover:opacity-90 text-xs sm:text-sm font-bold rounded-xl transition-opacity whitespace-nowrap"
            >
              {lang === 'hi' ? 'MECI वेबसाइट देखें' : 'Visit MECI Website'}
            </motion.a>
          </div>
        </motion.div>
      </section>

      {/* Clean Footer with Disclaimer */}
      <footer className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141419] py-10">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
              <button
                onClick={() => onNavigate(event ? `/leaderboard/${encodeURIComponent(event.event_id)}` : '/leaderboard')}
                className="hover:text-[#DC2626]"
              >
                Live Leaderboard
              </button>
              <button onClick={() => onNavigate('/verify')} className="hover:text-[#DC2626]">
                Certificate Verification
              </button>
              {event && (
                <button onClick={() => onNavigate(`/presenter/${event.event_id}`)} className="hover:text-[#DC2626]">
                  Projector Mode
                </button>
              )}
              <button onClick={() => onNavigate('/admin')} className="hover:text-[#DC2626]">
                Instructor Admin
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-500 leading-relaxed pt-3 border-t border-slate-100 dark:border-zinc-800">
            {t(lang, 'disclaimer')}
          </p>
        </div>
      </footer>
    </div>
  );
}
