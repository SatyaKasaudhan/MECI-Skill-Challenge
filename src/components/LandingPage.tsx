import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Lang, PublicSettings, WorkshopEvent } from '../types';
import {
  DEFAULT_DIRECTOR_PHOTO_URL,
  DEFAULT_SIGNATURE_URL,
  DEFAULT_WEBSITE_URL,
  t,
} from '../i18n';
import { BrandLogo } from './BrandLogo';
import { HeroImageSlider, ShowcaseSlider } from './ShowcaseSlider';
import { apiRequest, safeHttpUrl } from '../utils/api';

interface CourseCatalogItem {
  name: string;
  duration: string;
  highlight: string;
}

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

  const phoneNumbers = useMemo(
    () =>
      (settings.phone || '')
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .map((label) => ({ label, href: label.replace(/[^\d+]/g, '') }))
        .filter((p) => p.href.length >= 7),
    [settings.phone]
  );

  const cleanWa = useMemo(() => (settings.whatsapp || '').split(',')[0].replace(/\D/g, ''), [settings.whatsapp]);

  const featuredBenefits = useMemo<string[]>(() => {
    try {
      const parsed = JSON.parse(settings.featuredCourseBenefitsJson || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [settings.featuredCourseBenefitsJson]);

  const coursesCatalog = useMemo<CourseCatalogItem[]>(() => {
    try {
      const parsed = JSON.parse(settings.coursesCatalogJson || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [settings.coursesCatalogJson]);

  const oneTimeFee = Number(settings.featuredCourseOneTimeFee || 6400);
  const monthlyFee = Number(settings.featuredCourseMonthlyFee || 800);
  const months = Number(settings.featuredCourseMonths || 12);
  const monthlyTotal = monthlyFee * months;

  const hasDuration = Boolean(event?.duration && event.duration.trim().length > 0);
  const isRegOpen = Boolean(event && event.registration_status === 'OPEN');

  const benefits = [
    {
      num: '01.',
      title: t(lang, 'benefit1'),
      desc:
        lang === 'hi'
          ? 'विद्यार्थियों के लिए पूर्णतः निःशुल्क एवं व्यावहारिक डिजिटल कौशल कार्यशाला।'
          : 'Zero-fee practical technology awareness session tailored to each host institution.',
    },
    {
      num: '02.',
      title: t(lang, 'benefit2'),
      desc:
        lang === 'hi'
          ? 'आधुनिक AI टूल्स, एडवांस्ड एक्सेल और साइबर सुरक्षा का सीधा प्रैक्टिकल प्रदर्शन।'
          : 'Hands-on walkthrough of AI tools, Excel workflows, and practical cyber safety.',
    },
    {
      num: '03.',
      title: t(lang, 'benefit3'),
      desc:
        lang === 'hi'
          ? 'हिंदी और अंग्रेजी दोनों भाषाओं में लाइव मोबाइल क्विज प्रतियोगिता।'
          : 'Live mobile-first bilingual MCQ competition with instant scoring and accuracy review.',
    },
    {
      num: '04.',
      title: t(lang, 'benefit4'),
      desc:
        lang === 'hi'
          ? 'क्विज के तुरंत बाद QR कोड सत्यापित A4 PDF प्रमाणपत्र डाउनलोड करें।'
          : 'Download a print-ready A4 PDF certificate with scannable online QR verification.',
    },
    {
      num: '05.',
      title: t(lang, 'benefit5'),
      desc:
        lang === 'hi'
          ? 'कॉलेज के बाद सरकारी व प्राइवेट डिजिटल करियर का सही मार्गदर्शन।'
          : 'Actionable roadmaps for office administration, accounting, design, AI, and web careers.',
    },
    {
      num: '06.',
      title: t(lang, 'benefit6'),
      desc:
        lang === 'hi'
          ? '80%+ स्कोर पर एक्सीलेंस और शीर्ष 3 को अचीवमेंट प्रमाणपत्र।'
          : 'Certificate of Excellence for 80%+ accuracy and Top-3 Achievement honours.',
    },
  ];

  const navigateAndClose = (path: string) => {
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F8FAFC] dark:bg-[#101014] text-[#101014] dark:text-[#F8FAFC]">
      {/* Strict 3-Zone Public Top Bar (Zero Admin or Projector Controls) */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#101014]/95 backdrop-blur-md border-b border-slate-200 dark:border-zinc-800">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Clean Brand Wordmark */}
          <button
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#DC2626] rounded min-w-0"
          >
            <BrandLogo logoDataUrl={settings.logoDataUrl} size="sm" />
            <span className="font-bold text-sm sm:text-lg tracking-tight text-[#101014] dark:text-white whitespace-nowrap shrink-0">
              {t(lang, 'brandTitle')}
            </span>
          </button>

          {/* Zone 2: 5 Concise Single-Line Public Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-sm font-medium text-slate-600 dark:text-zinc-300">
            <a href="#workshop" className="hover:text-[#DC2626] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t(lang, 'navWorkshop')}
            </a>
            <a href="#gallery" className="hover:text-[#DC2626] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {lang === 'hi' ? 'गैलरी' : 'Gallery'}
            </a>
            <a href="#courses" className="hover:text-[#DC2626] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {lang === 'hi' ? 'कोर्सेस' : 'Courses'}
            </a>
            <a href="#certificate" className="hover:text-[#DC2626] dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t(lang, 'navCertificate')}
            </a>
            <button
              onClick={() => onNavigate('/verify')}
              className="hover:text-[#DC2626] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t(lang, 'navVerify')}
            </button>
          </nav>

          {/* Zone 3: Single Primary Public Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            {event ? (
              <motion.button
                whileHover={{ scale: isRegOpen ? 1.02 : 1 }}
                whileTap={{ scale: isRegOpen ? 0.98 : 1 }}
                onClick={onStartRegister}
                disabled={!isRegOpen}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                {t(lang, 'participateNow')}
              </motion.button>
            ) : (
              <a
                href="#courses"
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#DC2626] hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] inline-flex items-center"
              >
                {lang === 'hi' ? 'कोर्सेस देखें' : 'Explore Courses'}
              </a>
            )}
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

        {/* Public Mobile Navigation Drawer (Strictly Public Links Only) */}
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
                <a
                  href="#gallery"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  {lang === 'hi' ? 'गैलरी' : 'Gallery'}
                </a>
                <a
                  href="#courses"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 px-3 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  {lang === 'hi' ? 'कोर्सेस एवं फीस' : 'Courses & Programs'}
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
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      {/* Public Info Strip: Institute Contact, Language, Theme & Leaderboard */}
      <div className="border-b border-slate-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#16161B]">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600 dark:text-zinc-400 min-w-0">
            <span className="font-semibold text-[#101014] dark:text-white">{settings.instituteName}</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">{settings.location}</span>
            {phoneNumbers.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 font-mono">
                  {phoneNumbers.map((p, idx) => (
                    <span key={p.href} className="inline-flex items-center gap-1.5">
                      <a href={`tel:${p.href}`} className="font-semibold text-[#101014] dark:text-zinc-200 hover:text-[#DC2626] transition-colors">
                        {p.label}
                      </a>
                      {idx < phoneNumbers.length - 1 && <span className="text-slate-400">/</span>}
                    </span>
                  ))}
                </span>
              </>
            )}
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
          </div>
        </div>
      </div>

      {/* Section 1: Hero Split with Animated Photo Slideshow */}
      <section id="workshop" className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-8 sm:pt-12 pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT }}
            className="lg:col-span-6 flex flex-col justify-between space-y-6 min-w-0"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-zinc-400">
                <span className="font-semibold text-[#DC2626]">{settings.tagline}</span>
                <span aria-hidden="true">·</span>
                <span>{event?.institution_name || settings.location}</span>
                {event?.event_id && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{event.event_id}</span>
                  </>
                )}
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[3.15rem] font-extrabold tracking-tight leading-[1.08] text-[#101014] dark:text-white [text-wrap:balance]">
                {event?.event_name ||
                  (lang === 'hi'
                    ? 'प्रैक्टिकल कंप्यूटर शिक्षा, AI और डिजिटल स्किल चैलेंज'
                    : 'Practical Computer Education, AI Workshops & Digital Skill Challenge')}
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-zinc-300 leading-relaxed max-w-2xl">
                {event
                  ? `${t(lang, 'heroHeadline')} ${t(lang, 'heroSub')}`
                  : lang === 'hi'
                  ? 'मार्वेलस एजुकेशन कंप्यूटर इंस्टीट्यूट (MECI), बर्डपुर में आधुनिक लैब, करियर-केंद्रित कंप्यूटर कोर्सेस और लाइव कॉलेज डिजिटल स्किल कार्यशालाओं से जुड़ें।'
                  : 'Marvellous Education Computer Institute (MECI), Birdpur delivers hands-on computer education, career-focused diploma courses, and interactive campus digital skill workshops with QR-verified certification.'}
              </p>
            </div>

            <div className="space-y-4 pt-1">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {event ? (
                  <motion.button
                    whileHover={{ scale: isRegOpen ? 1.02 : 1, y: isRegOpen ? -1 : 0 }}
                    whileTap={{ scale: isRegOpen ? 0.98 : 1 }}
                    onClick={onStartRegister}
                    disabled={!isRegOpen}
                    className="px-7 py-4 bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 text-white font-bold text-sm sm:text-base rounded-xl transition-colors inline-flex items-center justify-center gap-2.5 min-h-[52px] whitespace-nowrap shadow-xs"
                  >
                    <span>{isRegOpen ? t(lang, 'participateNow') : lang === 'hi' ? 'पंजीकरण बंद है' : 'Registration Closed'}</span>
                    <ArrowRight className="w-5 h-5" />
                  </motion.button>
                ) : (
                  <a
                    href="#courses"
                    className="px-7 py-4 bg-[#DC2626] hover:bg-red-700 text-white font-bold text-sm sm:text-base rounded-xl transition-colors inline-flex items-center justify-center gap-2.5 min-h-[52px] whitespace-nowrap shadow-xs"
                  >
                    <span>{lang === 'hi' ? 'कोर्सेस और एडमिशन देखें' : 'Explore Courses & Admissions'}</span>
                    <ArrowRight className="w-5 h-5" />
                  </a>
                )}

                {event ? (
                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setShowResume((prev) => !prev)}
                    className="px-5 py-4 border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] hover:border-[#101014] dark:hover:border-zinc-500 text-[#101014] dark:text-white font-semibold text-sm rounded-xl transition-colors inline-flex items-center justify-center gap-2 min-h-[52px] whitespace-nowrap"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>{t(lang, 'resumeParticipation')}</span>
                  </motion.button>
                ) : (
                  <button
                    onClick={() => onNavigate('/verify')}
                    className="px-5 py-4 border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] hover:border-[#101014] dark:hover:border-zinc-500 text-[#101014] dark:text-white font-semibold text-sm rounded-xl transition-colors inline-flex items-center justify-center gap-2 min-h-[52px] whitespace-nowrap"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{lang === 'hi' ? 'प्रमाणपत्र सत्यापित करें' : 'Verify Certificate'}</span>
                  </button>
                )}
              </div>

              {/* Quick Resume Toggle when browsing institute page without active event */}
              {!event && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-zinc-400">
                  <button
                    type="button"
                    onClick={() => setShowResume((prev) => !prev)}
                    className="font-semibold text-[#101014] dark:text-zinc-200 hover:text-[#DC2626] underline underline-offset-4 transition-colors"
                  >
                    {lang === 'hi' ? 'पहले से पंजीकृत विद्यार्थी? सेशन खोलें' : 'Already registered for a workshop? Resume session'}
                  </button>
                  {cleanWa && (
                    <a
                      href={`https://wa.me/${cleanWa}?text=${encodeURIComponent('Hello MECI, I would like information about courses and upcoming workshops.')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{lang === 'hi' ? 'WhatsApp पर संपर्क करें' : 'WhatsApp Enquiry'}</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            <AnimatePresence>
              {showResume && (
                <motion.form
                  initial={{ opacity: 0, y: -10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.22, ease: EASE_OUT }}
                  onSubmit={handleResume}
                  className="p-5 rounded-xl bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 space-y-3 shadow-xs"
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

          {/* Right Media Column: Interactive Animated Hero Image Slideshow */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.06, ease: EASE_OUT }}
            className="lg:col-span-6 min-w-0"
          >
            <HeroImageSlider
              lang={lang}
              instituteName={settings.instituteShortName || 'MECI'}
              subtitle={event?.institution_name || settings.location}
            />
          </motion.div>
        </div>

        {/* Dynamic Active Workshop Info Strip (only shown when a workshop event is active) */}
        {event && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12, ease: EASE_OUT }}
            className={`mt-8 grid grid-cols-2 ${
              hasDuration ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
            } gap-4 bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5`}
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
                  referrerPolicy="no-referrer"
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

      {/* Section 2: Full-Width Animated Image Slideshow Gallery with Thumbnail Filmstrip */}
      <ShowcaseSlider lang={lang} instituteName={settings.instituteName} />

      {/* Section 3: Editorial Workshop & Learning Benefits */}
      <section id="benefits" className="border-t border-slate-200 dark:border-zinc-800 py-14 sm:py-16">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45, ease: EASE_OUT }}
            className="max-w-2xl mb-10"
          >
            <p className="text-xs font-semibold text-[#DC2626] tracking-wide">
              {lang === 'hi' ? 'कार्यशाला एवं प्रशिक्षण के लाभ' : 'Workshop Highlights'}
            </p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#101014] dark:text-white [text-wrap:balance]">
              {t(lang, 'benefitsHeading')}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-zinc-400">
              {lang === 'hi'
                ? 'प्रत्येक विद्यार्थी के लिए प्रैक्टिकल सीखने, लाइव मूल्यांकन और प्रमाणपत्र का संपूर्ण अनुभव।'
                : 'Built for practical classroom learning, seamless mobile participation, and verified recognition across campuses.'}
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {benefits.map((b, idx) => (
              <motion.div
                key={b.num}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.04, ease: EASE_OUT }}
                className="p-6 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#18181E] hover:border-[#DC2626]/40 transition-colors"
              >
                <p className="text-xs font-mono font-semibold text-[#DC2626] tabular-nums">{b.num}</p>
                <h3 className="mt-2 text-lg font-bold text-[#101014] dark:text-white">{b.title}</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">{b.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4: MECI Career Courses & Featured ADCA Program (Live from Institute Settings) */}
      <section id="courses" className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141419] py-14 sm:py-16">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-1.5">
              <p className="text-xs font-semibold text-[#DC2626] tracking-wide">
                {lang === 'hi' ? 'प्रैक्टिकल करियर कोर्सेस' : 'Career Programs at MECI'}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#101014] dark:text-white [text-wrap:balance]">
                {lang === 'hi'
                  ? 'जॉब-रेडी कंप्यूटर डिप्लोमा एवं सर्टिफिकेशन कोर्सेस'
                  : 'Job-Ready Computer Diplomas & Practical Skill Courses'}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {cleanWa && (
                <a
                  href={`https://wa.me/${cleanWa}?text=${encodeURIComponent('Hello MECI, I would like admission & fee details for computer courses.')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 min-h-[42px] whitespace-nowrap transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'WhatsApp जानकारी' : 'WhatsApp Enquiry'}</span>
                </a>
              )}
              {phoneNumbers[0] && (
                <a
                  href={`tel:${phoneNumbers[0].href}`}
                  className="px-4 py-2.5 border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 min-h-[42px] whitespace-nowrap transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span>Call {phoneNumbers[0].label}</span>
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Featured Flagship Diploma Card */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#18181E] p-6 sm:p-7 space-y-5">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#DC2626]">
                  {lang === 'hi' ? 'सबसे लोकप्रिय डिप्लोमा प्रोग्राम' : 'Flagship Career Diploma'}
                </p>
                <h3 className="text-xl sm:text-2xl font-extrabold text-[#101014] dark:text-white">
                  {settings.featuredCourseName || 'ADCA – 12 Months'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {settings.instituteName} · {settings.location}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-zinc-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {lang === 'hi' ? 'वन-टाइम फीस' : 'One-Time Fee'}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-[#DC2626]">
                    ₹{oneTimeFee.toLocaleString('en-IN')}
                  </p>
                  {monthlyTotal > oneTimeFee && (
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                      Save ₹{(monthlyTotal - oneTimeFee).toLocaleString('en-IN')}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {lang === 'hi' ? 'मासिक किस्त' : 'Monthly Plan'}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold font-mono tabular-nums text-[#101014] dark:text-white">
                    ₹{monthlyFee.toLocaleString('en-IN')}
                    <span className="text-xs font-normal text-slate-500">/mo</span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                    {months} months (₹{monthlyTotal.toLocaleString('en-IN')})
                  </p>
                </div>
              </div>

              {featuredBenefits.length > 0 && (
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3 border-t border-slate-200 dark:border-zinc-800 text-xs text-slate-700 dark:text-zinc-300">
                  {featuredBenefits.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="pt-2 flex flex-wrap gap-2.5">
                {phoneNumbers.map((p) => (
                  <a
                    key={p.href}
                    href={`tel:${p.href}`}
                    className="flex-1 min-w-[160px] py-2.5 px-3.5 bg-[#101014] dark:bg-white text-white dark:text-[#101014] hover:opacity-90 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 min-h-[42px] whitespace-nowrap transition-opacity"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{p.label}</span>
                  </a>
                ))}
              </div>
            </div>

            {/* All Courses Catalog Grid */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {coursesCatalog.map((course, idx) => (
                <div
                  key={`${course.name}-${idx}`}
                  className="p-5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#18181E] hover:border-[#DC2626]/40 transition-colors flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-base font-bold text-[#101014] dark:text-white">{course.name}</h3>
                      <span className="text-xs font-mono font-semibold tabular-nums text-[#DC2626] shrink-0">
                        {course.duration}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                      {course.highlight}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Certificate Preview + Institute Leadership */}
      <section id="certificate" className="border-t border-slate-200 dark:border-zinc-800 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, x: -14 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45, ease: EASE_OUT }}
            className="lg:col-span-5 space-y-4"
          >
            <p className="text-xs font-semibold text-[#DC2626] tracking-wide">
              {lang === 'hi' ? 'सत्यापित डिजिटल प्रमाणपत्र' : 'Verified Credentials'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#101014] dark:text-white [text-wrap:balance]">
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
                className="px-5 py-3 border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181E] hover:border-[#DC2626] text-sm font-semibold rounded-lg min-h-[44px] transition-colors"
              >
                {lang === 'hi' ? 'प्रमाणपत्र सत्यापित करें' : 'Verify a Certificate'}
              </motion.button>
            </div>
          </motion.div>

          {/* Realistic Scaled A4 Certificate Mockup Card */}
          <motion.div
            initial={{ opacity: 0, x: 14, scale: 0.98 }}
            whileInView={{ opacity: 1, x: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
            className="lg:col-span-7"
          >
            <div className="bg-[#FFFDF8] text-[#101014] p-4 sm:p-6 rounded-xl border-2 border-[#101014] shadow-sm">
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
                    <p className="font-mono font-semibold text-[#101014] tabular-nums">
                      ID: MECI-{(event?.event_id?.split('-')[1] || event?.event_id?.split('-')[0] || 'WS').slice(0, 4).toUpperCase()}-2026-00001
                    </p>
                    <p className="text-slate-500">QR Verified · A4 Landscape</p>
                  </div>
                  <div className="text-right">
                    <img
                      src={settings.signatureDataUrl || DEFAULT_SIGNATURE_URL}
                      alt={`${settings.directorName} Signature`}
                      referrerPolicy="no-referrer"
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

        {/* Institute Director & Campus Contact Card */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45, ease: EASE_OUT }}
          className="mt-12 bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
        >
          <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
            <img
              src={settings.directorPhotoDataUrl || DEFAULT_DIRECTOR_PHOTO_URL}
              alt={settings.directorName}
              referrerPolicy="no-referrer"
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover object-top border-2 border-[#D4AF37]/70 shrink-0"
            />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#DC2626]">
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

          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2.5 shrink-0">
            {safeHttpUrl(settings.mapsUrl) && (
              <a
                href={safeHttpUrl(settings.mapsUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-3 border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] text-xs sm:text-sm font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap transition-colors min-h-[44px]"
              >
                <MapPin className="w-4 h-4" />
                <span>{lang === 'hi' ? 'लोकेशन देखें' : 'Campus Directions'}</span>
              </a>
            )}
            <a
              href={safeHttpUrl(settings.websiteUrl, DEFAULT_WEBSITE_URL)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 bg-[#101014] dark:bg-white text-white dark:text-[#101014] hover:opacity-90 text-xs sm:text-sm font-bold rounded-xl inline-flex items-center gap-1.5 transition-opacity whitespace-nowrap min-h-[44px]"
            >
              <span>{lang === 'hi' ? 'MECI वेबसाइट देखें' : 'Visit MECI Website'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </motion.div>
      </section>

      {/* Quiet Public Footer (Clean Info & Public Navigation) */}
      <footer className="border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#141419] py-10">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-start gap-3">
              <BrandLogo logoDataUrl={settings.logoDataUrl} size="sm" />
              <div>
                <p className="font-bold text-sm text-[#101014] dark:text-white">{settings.instituteName}</p>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{settings.location}</p>
                {phoneNumbers.length > 0 && (
                  <p className="text-xs text-slate-600 dark:text-zinc-300 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold text-slate-500 dark:text-zinc-400">Contact:</span>
                    {phoneNumbers.map((p, idx) => (
                      <span key={p.href} className="inline-flex items-center gap-1.5">
                        <a href={`tel:${p.href}`} className="font-mono font-semibold hover:text-[#DC2626] transition-colors">
                          {p.label}
                        </a>
                        {idx < phoneNumbers.length - 1 && <span className="text-slate-400">·</span>}
                      </span>
                    ))}
                  </p>
                )}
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
              <a href="#gallery" className="hover:text-[#DC2626]">
                Gallery
              </a>
              <a href="#courses" className="hover:text-[#DC2626]">
                Courses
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
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-zinc-500 leading-relaxed max-w-4xl">
              {t(lang, 'disclaimer')}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="text-[11px] text-slate-400 dark:text-zinc-600 hover:text-slate-600 dark:hover:text-zinc-400 transition-colors whitespace-nowrap self-start sm:self-end shrink-0"
            >
              Staff Login
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
