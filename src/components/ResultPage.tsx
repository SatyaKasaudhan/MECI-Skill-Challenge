import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  GraduationCap,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  Share2,
  Trophy,
  Vibrate,
  VibrateOff,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { CertificateRecord, CourseItem, Lang, LeaderboardEntry, PublicSettings } from '../types';
import { COURSES_LIST, t } from '../i18n';
import { apiRequest, safeHttpUrl } from '../utils/api';
import { buildAppHref } from '../utils/routing';
import { generateCertificatePdf } from '../utils/certificatePdf';
import {
  buildWhatsAppScoreUrl,
  GeneratedScoreBadge,
  generateScoreBadgePng,
} from '../utils/scoreBadgeCard';
import { BrandLogo } from './BrandLogo';
import {
  playCelebrationFanfare,
  playCorrectAnswer,
  playOptionSelect,
  triggerHaptic,
  useHapticEnabled,
  useSoundEnabled,
} from '../utils/soundHaptics';

interface ResultPayload {
  student: {
    studentId: string;
    fullName: string;
    institution: string;
    mobileNumber: string;
    interestedCourse: string;
  };
  event: {
    eventId: string;
    eventName: string;
    institutionName: string;
    eventDate: string;
    duration: string;
    instructor: string;
    leaderboardFinalized: boolean;
    reviewReleased: boolean;
    certificateStatus: string;
  };
  submission: {
    submission_id: string;
    total_questions: number;
    attempted: number;
    correct: number;
    incorrect: number;
    unattempted: number;
    obtained_marks: number;
    total_marks: number;
    percentage: number;
    time_taken_seconds: number;
    rankDisplay: number | null;
    performance: string;
    performanceLabelHi: string;
    feedbackEn: string;
    feedbackHi: string;
  };
  certificates: CertificateRecord[];
  answerReview: Array<{
    question_id: string;
    selected_option: string;
    correct_option: string;
    is_correct: number;
    marks_awarded: number;
    question_en: string;
    question_hi: string;
    explanation_en: string;
    explanation_hi: string;
  }>;
  settings: PublicSettings;
}

interface ResultPageProps {
  lang: Lang;
  setLang: (l: Lang) => void;
  studentToken: string;
  onBackToDashboard: () => void;
  onOpenFullLeaderboard?: () => void;
}

export function ResultPage({
  lang,
  setLang,
  studentToken,
  onBackToDashboard,
  onOpenFullLeaderboard,
}: ResultPageProps) {
  const [data, setData] = useState<ResultPayload | null>(null);
  const [error, setError] = useState('');
  const [downloadingId, setDownloadingId] = useState('');
  const [downloadNote, setDownloadNote] = useState('');
  const [showReview, setShowReview] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [showAllCourses, setShowAllCourses] = useState(false);

  // Optional Admission Enquiry / Demo Class Booking state
  const [demoCourse, setDemoCourse] = useState('ADCA');
  const [demoDate, setDemoDate] = useState('');
  const [demoRemarks, setDemoRemarks] = useState('');
  const [leadSuccess, setLeadSuccess] = useState('');
  const [leadError, setLeadError] = useState('');
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [soundEnabled, setSoundEnabled] = useSoundEnabled();
  const [hapticEnabled, setHapticEnabled] = useHapticEnabled();
  const [scoreBadge, setScoreBadge] = useState<GeneratedScoreBadge | null>(null);
  const [badgeLoading, setBadgeLoading] = useState(false);
  const celebratedSubRef = useRef('');

  useEffect(() => {
    (async () => {
      try {
        const res = await apiRequest<ResultPayload>('/api/student/result', { token: studentToken });
        setData(res);
        if (res.student.interestedCourse && res.student.interestedCourse !== 'Not Decided') {
          setDemoCourse(res.student.interestedCourse);
        }
        if (celebratedSubRef.current !== res.submission.submission_id) {
          celebratedSubRef.current = res.submission.submission_id;
          if (Number(res.submission.percentage) >= 50) {
            playCelebrationFanfare();
          } else if (Number(res.submission.correct) > 0) {
            playCorrectAnswer();
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load quiz result.');
      }
    })();
  }, [studentToken]);

  // Generate downloadable QR Score Card & WhatsApp Badge PNG
  useEffect(() => {
    if (!data) return;
    let active = true;
    const primaryCert =
      data.certificates.find((c) => c.certificate_status === 'VALID') || data.certificates[0];

    setBadgeLoading(true);
    generateScoreBadgePng({
      studentId: data.student.studentId,
      studentName: data.student.fullName,
      eventId: data.event.eventId,
      eventName: data.event.eventName,
      institutionName: data.event.institutionName,
      eventDate: data.event.eventDate,
      instituteName: data.settings.instituteName,
      location: data.settings.location,
      logoUrl: data.settings.logoDataUrl || undefined,
      obtainedMarks: data.submission.obtained_marks,
      totalMarks: data.submission.total_marks,
      percentage: data.submission.percentage,
      correct: data.submission.correct,
      totalQuestions: data.submission.total_questions,
      timeTakenSeconds: data.submission.time_taken_seconds,
      rankDisplay: data.submission.rankDisplay,
      performance: data.submission.performance,
      certificateId: primaryCert?.certificate_id,
      verificationToken: primaryCert?.verification_token,
      gasWebhookUrl: data.settings.gasWebhookUrl,
    })
      .then((badge) => {
        if (active) setScoreBadge(badge);
      })
      .catch(() => {
        // fallback gracefully if canvas image cannot render
      })
      .finally(() => {
        if (active) setBadgeLoading(false);
      });

    return () => {
      active = false;
    };
  }, [data]);

  const handleDownloadCertificate = async (cert: CertificateRecord) => {
    if (!data) return;
    setDownloadingId(cert.certificate_id);
    setDownloadNote('');
    try {
      await apiRequest('/api/student/certificate/download-log', {
        method: 'POST',
        token: studentToken,
        body: { certificateId: cert.certificate_id },
      });

      const rankLabel =
        cert.certificate_type === 'Certificate of Achievement' && data.submission.rankDisplay
          ? `RANK #${data.submission.rankDisplay} — TOP PERFORMER`
          : cert.certificate_type === 'Certificate of Excellence'
          ? `SCORED ${data.submission.percentage}% — DISTINCTION`
          : undefined;

      await generateCertificatePdf({
        certificateId: cert.certificate_id,
        certificateType: cert.certificate_type,
        studentName: cert.student_name,
        workshopTitle: data.event.eventName,
        institutionName: data.event.institutionName,
        eventDate: data.event.eventDate,
        duration: data.event.duration,
        issueDate: cert.issue_date,
        verificationToken: cert.verification_token,
        instituteName: data.settings.instituteName,
        location: data.settings.location,
        directorName: data.settings.directorName,
        directorTitle: data.settings.directorTitle,
        logoUrl: data.settings.logoDataUrl || undefined,
        signatureUrl: data.settings.signatureDataUrl || undefined,
        sealUrl: data.settings.sealDataUrl || undefined,
        rankLabel,
        gasWebhookUrl: data.settings.gasWebhookUrl,
      });

      // Accurate messaging: never claim file was saved to device storage since browsers only expose download request
      playCelebrationFanfare();
      setDownloadNote(
        `Certificate PDF (${cert.certificate_id}) generated and download requested. Please check your browser downloads or re-download anytime.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate certificate PDF.');
    } finally {
      setDownloadingId('');
    }
  };

  const openLeaderboard = async () => {
    if (!data) return;
    setShowLeaderboard((prev) => !prev);
    if (leaderboard.length === 0) {
      try {
        const res = await apiRequest<{ top10: LeaderboardEntry[] }>(
          `/api/public/leaderboard/${data.event.eventId}`
        );
        setLeaderboard(res.top10);
      } catch {
        // ignore
      }
    }
  };

  const handleBookDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setLeadError('');
    setLeadSuccess('');
    setLeadSubmitting(true);
    try {
      const res = await apiRequest<{ leadId: string; message: string }>('/api/public/lead', {
        method: 'POST',
        body: {
          studentId: data.student.studentId,
          eventId: data.event.eventId,
          studentName: data.student.fullName,
          mobile: data.student.mobileNumber,
          interestedCourse: demoCourse,
          demoClassDate: demoDate,
          remarks: demoRemarks,
        },
      });
      setLeadSuccess(`${res.message} (Reference: ${res.leadId})`);
      setDemoRemarks('');
    } catch (err) {
      setLeadError(err instanceof Error ? err.message : 'Unable to submit enquiry.');
    } finally {
      setLeadSubmitting(false);
    }
  };

  if (error && !data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#101014] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <p className="text-sm text-[#DC2626] font-medium">{error}</p>
          <button onClick={onBackToDashboard} className="px-4 py-2 bg-[#101014] text-white rounded-lg text-sm">
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#101014] flex items-center justify-center p-6">
        <p className="text-sm text-slate-600 dark:text-zinc-400">Loading your scored result...</p>
      </div>
    );
  }

  const { student, event, submission, certificates, answerReview, settings } = data;
  const pct = Math.min(100, Math.max(0, Number(submission.percentage)));
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  const formatDuration = (sec: number) => `${Math.floor(sec / 60)}m ${sec % 60}s`;

  const oneTimeFee = Number(settings.featuredCourseOneTimeFee || 6400);
  const monthlyFee = Number(settings.featuredCourseMonthlyFee || 800);
  const months = Number(settings.featuredCourseMonths || 12);
  const monthlyTotal = monthlyFee * months;

  let featuredBenefits: string[] = [];
  let coursesCatalog: CourseItem[] = [];
  try { featuredBenefits = JSON.parse(settings.featuredCourseBenefitsJson || '[]'); } catch {}
  try { coursesCatalog = JSON.parse(settings.coursesCatalogJson || '[]'); } catch {}

  const cleanWa = (settings.whatsapp || '').split(',')[0].replace(/\D/g, '');
  const phoneNumbers = (settings.phone || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((label) => ({ label, href: label.replace(/[^\d+]/g, '') }))
    .filter((p) => p.href.length >= 7);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F8FAFC] dark:bg-[#101014] text-[#101014] dark:text-[#F8FAFC] pb-16">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#16161B]/95 backdrop-blur border-b border-slate-200 dark:border-zinc-800">
        <div className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BrandLogo logoDataUrl={settings.logoDataUrl} size="sm" />
            <span className="font-bold text-sm sm:text-base whitespace-nowrap">{t(lang, 'resultHeading')}</span>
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
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[#DC2626]" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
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
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
            >
              {hapticEnabled ? <Vibrate className="w-4 h-4 text-[#DC2626]" /> : <VibrateOff className="w-4 h-4 text-slate-400" />}
            </button>
            <button
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-zinc-700 min-h-[40px] hover:border-[#DC2626] transition-colors"
            >
              {lang === 'en' ? 'हिंदी' : 'English'}
            </button>
            <button
              onClick={onBackToDashboard}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-zinc-700 min-h-[40px] hover:border-[#DC2626] transition-colors"
            >
              Dashboard
            </button>
          </div>
        </div>
      </header>

      <main className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
        {/* Result Summary Card with Circular Score Ring */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 shadow-sm"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            {/* Circular SVG Score Chart */}
            <div className="md:col-span-4 flex flex-col items-center justify-center">
              <div className="relative w-40 h-40">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 140 140">
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    className="text-slate-200 dark:text-zinc-800"
                    strokeWidth="12"
                  />
                  <motion.circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={pct >= 75 ? '#16A34A' : pct >= 40 ? '#D4AF37' : '#DC2626'}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    initial={{ strokeDashoffset: circumference }}
                    animate={{ strokeDashoffset: dashOffset }}
                    transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-3xl font-extrabold tabular-nums">{pct}%</span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                    {submission.obtained_marks} / {submission.total_marks}
                  </span>
                </div>
              </div>
              <p className="mt-3 text-base font-extrabold text-[#DC2626]">
                {lang === 'hi' ? submission.performanceLabelHi : submission.performance}
              </p>
              {submission.rankDisplay ? (
                <p className="text-xs font-mono font-bold text-[#B45309] dark:text-[#D4AF37] mt-0.5 tabular-nums">
                  Final Rank: #{submission.rankDisplay}
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Rank published when finalized
                </p>
              )}
            </div>

            {/* Participant & Detailed Breakdown */}
            <div className="md:col-span-8 space-y-5">
              <div>
                <p className="text-xs font-mono text-slate-500 dark:text-zinc-400 tabular-nums">
                  {student.studentId} · {event.eventName}
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">{student.fullName}</h1>
                <p className="text-sm text-slate-600 dark:text-zinc-300 mt-2 leading-relaxed">
                  {lang === 'hi' ? submission.feedbackHi : submission.feedbackEn}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#101014] border border-slate-200 dark:border-zinc-800">
                  <p className="text-xs text-slate-500 dark:text-zinc-400">Total / Attempted</p>
                  <p className="font-mono text-lg font-bold tabular-nums mt-0.5">
                    {submission.total_questions} / {submission.attempted}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#101014] border border-slate-200 dark:border-zinc-800">
                  <p className="text-xs text-slate-500 dark:text-zinc-400">Correct / Incorrect</p>
                  <p className="font-mono text-lg font-bold tabular-nums mt-0.5">
                    <span className="text-emerald-600">{submission.correct}</span>
                    <span className="text-slate-400 mx-1">/</span>
                    <span className="text-[#DC2626]">{submission.incorrect}</span>
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#101014] border border-slate-200 dark:border-zinc-800">
                  <p className="text-xs text-slate-500 dark:text-zinc-400">Unattempted · Time</p>
                  <p className="font-mono text-lg font-bold tabular-nums mt-0.5">
                    {submission.unattempted} · {formatDuration(submission.time_taken_seconds)}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  onClick={openLeaderboard}
                  className="px-4 py-2.5 border border-slate-300 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 min-h-[44px] hover:border-[#DC2626] transition-colors"
                >
                  <Trophy className="w-4 h-4 text-[#D4AF37]" />
                  <span>{t(lang, 'viewLeaderboard')}</span>
                </button>
                {event.reviewReleased && (
                  <button
                    onClick={() => setShowReview((p) => !p)}
                    className="px-4 py-2.5 border border-slate-300 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-semibold min-h-[44px] hover:border-[#DC2626] transition-colors"
                  >
                    {showReview ? 'Hide Answer Review' : t(lang, 'reviewAnswers')}
                  </button>
                )}
                <a
                  href="#learning-journey"
                  className="px-4 py-2.5 border border-slate-300 dark:border-zinc-700 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 min-h-[44px] hover:border-[#DC2626] transition-colors"
                >
                  <GraduationCap className="w-4 h-4 text-[#DC2626]" />
                  <span>{t(lang, 'exploreCourses')}</span>
                </a>
              </div>
            </div>
          </div>
        </motion.section>

        {/* One-Tap WhatsApp Score Card & QR Badge */}
        {(() => {
          const primaryCert =
            certificates.find((c) => c.certificate_status === 'VALID') || certificates[0];
          const waShareHref = buildWhatsAppScoreUrl({
            studentId: student.studentId,
            studentName: student.fullName,
            eventId: event.eventId,
            eventName: event.eventName,
            institutionName: event.institutionName,
            eventDate: event.eventDate,
            instituteName: settings.instituteName,
            location: settings.location,
            obtainedMarks: submission.obtained_marks,
            totalMarks: submission.total_marks,
            percentage: submission.percentage,
            correct: submission.correct,
            totalQuestions: submission.total_questions,
            timeTakenSeconds: submission.time_taken_seconds,
            rankDisplay: submission.rankDisplay,
            performance: submission.performance,
            certificateId: primaryCert?.certificate_id,
            verificationToken: primaryCert?.verification_token,
            gasWebhookUrl: settings.gasWebhookUrl,
          });
          const canNativeFileShare =
            typeof navigator !== 'undefined' &&
            typeof navigator.share === 'function' &&
            Boolean(scoreBadge?.blob);

          const handleDownloadScoreBadge = () => {
            if (!scoreBadge) return;
            triggerHaptic(18);
            const a = document.createElement('a');
            a.href = scoreBadge.dataUrl;
            a.download = scoreBadge.fileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            playOptionSelect();
          };

          const handleNativeShareBadge = async () => {
            if (!scoreBadge?.blob || typeof navigator.share !== 'function') return;
            triggerHaptic(18);
            try {
              const file = new File([scoreBadge.blob], scoreBadge.fileName, { type: 'image/png' });
              const shareData: ShareData = {
                title: `${student.fullName} — ${settings.instituteName} Quiz Score Card`,
                text: `I scored ${submission.percentage}% (${submission.obtained_marks}/${submission.total_marks}) in ${event.eventName}!`,
                files: navigator.canShare?.({ files: [file] }) ? [file] : undefined,
                url: scoreBadge.targetUrl,
              };
              await navigator.share(shareData);
            } catch {
              // User cancelled native share sheet
            }
          };

          return (
            <motion.section
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-4 flex justify-center">
                  {scoreBadge ? (
                    <img
                      src={scoreBadge.dataUrl}
                      alt={`${student.fullName} QR Score Card`}
                      className="w-full max-w-[260px] aspect-square rounded-2xl border border-slate-200 dark:border-zinc-700 shadow-md object-cover"
                    />
                  ) : (
                    <div className="w-full max-w-[260px] aspect-square rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-950 text-white flex flex-col items-center justify-center gap-2 p-4 text-center">
                      <QrCode className="w-10 h-10 text-[#D4AF37]" />
                      <p className="text-xs text-zinc-400">
                        {badgeLoading ? 'Rendering QR Score Badge...' : 'QR Score Card Ready'}
                      </p>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-8 space-y-4">
                  <div>
                    <p className="text-xs font-bold text-[#DC2626] uppercase tracking-wide">
                      {lang === 'hi' ? 'अपनी उपलब्धि साझा करें' : 'Share Your Achievement'}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-extrabold mt-1">
                      {lang === 'hi'
                        ? 'वन-टैप WhatsApp स्कोर कार्ड और QR बैज'
                        : 'One-Tap WhatsApp Score Card & QR Badge'}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
                      {lang === 'hi'
                        ? 'अपना सत्यापित QR स्कोर बैज PNG डाउनलोड करें या एक क्लिक में अपना परिणाम और सत्यापन लिंक WhatsApp पर भेजें।'
                        : 'Download your scannable QR score badge PNG or share your official score and verification link directly on WhatsApp.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-1">
                    <motion.a
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      href={waShareHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => triggerHaptic(18)}
                      className="px-5 py-3 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 min-h-[48px] transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>{lang === 'hi' ? 'WhatsApp पर शेयर करें' : 'Share Score on WhatsApp'}</span>
                    </motion.a>

                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      disabled={!scoreBadge}
                      onClick={handleDownloadScoreBadge}
                      className="px-5 py-3 bg-[#101014] dark:bg-white text-white dark:text-[#101014] disabled:opacity-40 text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 min-h-[48px] transition-colors whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      <span>{lang === 'hi' ? 'QR स्कोर बैज डाउनलोड (PNG)' : 'Download QR Badge (PNG)'}</span>
                    </motion.button>

                    {canNativeFileShare && (
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        type="button"
                        onClick={handleNativeShareBadge}
                        className="px-4 py-3 border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 min-h-[48px] transition-colors whitespace-nowrap"
                      >
                        <Share2 className="w-4 h-4 text-[#DC2626]" />
                        <span>{lang === 'hi' ? 'बैज इमेज शेयर करें' : 'Share Card Image'}</span>
                      </motion.button>
                    )}
                  </div>
                </div>
              </div>
            </motion.section>
          );
        })()}

        {/* Certificates Download Section (Never gated by marketing/admission enquiry!) */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-extrabold flex items-center gap-2">
                <Award className="w-5 h-5 text-[#D4AF37]" />
                <span>Your Official MECI Certificates</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Print-ready A4 Landscape PDF with unique QR verification code. Free to download and re-download anytime.
              </p>
            </div>
          </div>

          {downloadNote && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-800 dark:text-emerald-200">
              {downloadNote}
            </div>
          )}

          {certificates.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-zinc-400">
              Certificates are currently held by the instructor and will become available once released.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {certificates.map((cert, idx) => {
                const revoked = cert.certificate_status === 'REVOKED';
                return (
                  <motion.div
                    key={cert.certificate_id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.34, delay: idx * 0.06 }}
                    whileHover={{ y: -2 }}
                    className="p-5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-[#FFFDF8] dark:bg-[#121217] flex flex-col justify-between gap-4 shadow-xs"
                  >
                    <div>
                      <p className="text-xs font-mono font-semibold text-[#B45309] dark:text-[#D4AF37] tabular-nums">
                        {cert.certificate_id} · {cert.certificate_status}
                      </p>
                      <h3 className="text-lg font-bold text-[#101014] dark:text-white mt-1">
                        {cert.certificate_type}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1">
                        Issued to <strong>{cert.student_name}</strong> on {cert.issue_date}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <motion.button
                        whileHover={{ scale: 1.015 }}
                        whileTap={{ scale: 0.98 }}
                        disabled={revoked || downloadingId === cert.certificate_id}
                        onClick={() => handleDownloadCertificate(cert)}
                        className="flex-1 px-4 py-3 bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 text-white text-sm font-bold rounded-lg inline-flex items-center justify-center gap-2 min-h-[44px] transition-colors"
                      >
                        <Download className="w-4 h-4" />
                        <span>
                          {revoked
                            ? 'Revoked'
                            : downloadingId === cert.certificate_id
                            ? 'Generating PDF...'
                            : t(lang, 'downloadCert')}
                        </span>
                      </motion.button>
                      <a
                        href={buildAppHref(`/verify?token=${encodeURIComponent(cert.verification_token)}`)}
                        className="px-3.5 py-3 border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] rounded-lg text-xs font-semibold inline-flex items-center gap-1 min-h-[44px] transition-colors"
                      >
                        <span>Verify</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </motion.section>

        {/* Optional Live Leaderboard Panel */}
        <AnimatePresence>
        {showLeaderboard && (
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28 }}
            className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Top 10 Workshop Leaderboard (Privacy-Protected)</h2>
              {onOpenFullLeaderboard && (
                <button
                  type="button"
                  onClick={onOpenFullLeaderboard}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Trophy className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{lang === 'hi' ? 'पूरा लाइव लीडरबोर्ड खोलें' : 'Open Full Live Leaderboard'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {leaderboard.length === 0 ? (
              <p className="text-sm text-slate-500">No submissions ranked yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-slate-500 border-b border-slate-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-2 pr-4">Rank</th>
                      <th className="py-2 pr-4">Participant</th>
                      <th className="py-2 pr-4 text-right">Score</th>
                      <th className="py-2 pr-4 text-right">Accuracy</th>
                      <th className="py-2 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {leaderboard.map((row) => (
                      <tr key={row.rank}>
                        <td className="py-2.5 pr-4 font-mono font-bold tabular-nums">
                          {row.rank === 1 ? '1 (Gold)' : row.rank === 2 ? '2 (Silver)' : row.rank === 3 ? '3 (Bronze)' : `#${row.rank}`}
                        </td>
                        <td className="py-2.5 pr-4 font-medium">{row.alias}</td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                          {row.score}/{row.totalMarks}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{row.percentage}%</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formatDuration(row.timeTakenSeconds)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.section>
        )}
        </AnimatePresence>

        {/* Answer Review Section (when released) */}
        <AnimatePresence>
        {showReview && answerReview.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28 }}
            className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm space-y-4"
          >
            <h2 className="text-lg font-bold">Answer Review &amp; Explanations</h2>
            <div className="space-y-3">
              {answerReview.map((item, idx) => (
                <div
                  key={item.question_id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-bold">
                      {idx + 1}. {lang === 'hi' ? item.question_hi : item.question_en}
                    </p>
                    {item.is_correct ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-5 h-5 text-[#DC2626] shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-zinc-400">
                    Your Answer: <strong>{item.selected_option || 'Unattempted'}</strong> · Correct Option:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">{item.correct_option}</strong>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {lang === 'hi' ? item.explanation_hi : item.explanation_en}
                  </p>
                </div>
              ))}
            </div>
          </motion.section>
        )}
        </AnimatePresence>

        {/* Separate Optional Admission Enquiry & Featured Course Section */}
        <section
          id="learning-journey"
          className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-[#DC2626]">OPTIONAL CAREER PROGRAMS · {settings.instituteName}</p>
            <h2 className="text-2xl sm:text-3xl font-extrabold">{t(lang, 'journeyHeading')}</h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-2xl">
              Interested in building practical job-ready computer skills? Explore our structured training programs in Birdpur, Siddharthnagar, or book a free hands-on demo class.
            </p>
          </div>

          {/* Featured ADCA Plan */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 p-6 rounded-xl bg-[#101014] text-white space-y-5">
              <div>
                <p className="text-xs font-semibold text-[#D4AF37]">FEATURED DIPLOMA PROGRAM</p>
                <h3 className="text-2xl font-extrabold mt-1">{settings.featuredCourseName}</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-zinc-900 border border-[#D4AF37]/60">
                  <p className="text-xs text-zinc-400">One-Time Payment Option</p>
                  <p className="font-mono text-2xl font-extrabold text-[#D4AF37] tabular-nums mt-1">
                    ₹{oneTimeFee.toLocaleString('en-IN')}
                  </p>
                  <p className="text-xs text-zinc-400 mt-1">Total 12-month fee paid upfront</p>
                </div>
                <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-700">
                  <p className="text-xs text-zinc-400">Monthly Payment Plan</p>
                  <p className="font-mono text-2xl font-extrabold text-white tabular-nums mt-1">
                    ₹{monthlyFee.toLocaleString('en-IN')}<span className="text-sm font-normal text-zinc-400">/month</span>
                  </p>
                  <p className="text-xs text-zinc-300 mt-1">
                    For {months} months (Total monthly-plan cost: <strong>₹{monthlyTotal.toLocaleString('en-IN')}</strong>)
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-zinc-400 mb-2.5">Included Student Benefits</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-200">
                  {featuredBenefits.map((b) => (
                    <div key={b} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Optional Free Demo Class / Admission Enquiry Form */}
            <form
              onSubmit={handleBookDemo}
              className="lg:col-span-5 p-6 rounded-xl bg-slate-50 dark:bg-[#131318] border border-slate-200 dark:border-zinc-800 space-y-4"
            >
              <div>
                <h3 className="text-lg font-bold">{t(lang, 'bookDemo')}</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Optional enquiry — no obligation. Visit our lab and experience practical training firsthand.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Course of Interest</label>
                <select
                  value={demoCourse}
                  onChange={(e) => setDemoCourse(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#101014] text-sm"
                >
                  {COURSES_LIST.filter((c) => c !== 'Not Decided').map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Preferred Demo Class Date (Optional)</label>
                <input
                  type="date"
                  value={demoDate}
                  onChange={(e) => setDemoDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#101014] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Questions or Preferred Batch Timing</label>
                <textarea
                  rows={2}
                  value={demoRemarks}
                  onChange={(e) => setDemoRemarks(e.target.value)}
                  placeholder="e.g., Morning batch after college"
                  className="w-full p-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#101014] text-sm"
                />
              </div>

              {leadError && <p className="text-xs font-medium text-[#DC2626]">{leadError}</p>}
              {leadSuccess && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{leadSuccess}</p>}

              <button
                type="submit"
                disabled={leadSubmitting}
                className="w-full py-3 bg-[#DC2626] hover:bg-red-700 text-white font-bold text-sm rounded-lg min-h-[44px]"
              >
                {leadSubmitting ? 'Submitting...' : 'Book a Free Demo Class / Enquire'}
              </button>
            </form>
          </div>

          {/* Highlighted Courses Toggle Grid */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold">Courses Offered at MECI</h3>
              <button
                type="button"
                onClick={() => setShowAllCourses((p) => !p)}
                className="text-xs font-semibold text-[#DC2626] hover:underline"
              >
                {showAllCourses ? 'Show Compact' : 'Explore All Courses'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(showAllCourses ? coursesCatalog : coursesCatalog.slice(0, 6)).map((c) => (
                <div
                  key={c.name}
                  className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-[#131318]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-sm">{c.name}</h4>
                    <span className="text-xs font-mono text-slate-500">{c.duration}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1.5 leading-relaxed">{c.highlight}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Direct Contact CTAs */}
          <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 flex flex-wrap gap-2.5">
            {cleanWa && (
              <a
                href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(`Hello MECI, I participated in ${event.eventName} (${student.studentId}) and would like admission details.`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 min-h-[42px]"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Contact on WhatsApp</span>
              </a>
            )}
            {phoneNumbers.map((p) => (
              <a
                key={p.href}
                href={`tel:${p.href}`}
                className="px-4 py-2.5 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 min-h-[42px]"
              >
                <Phone className="w-4 h-4" />
                <span>Call {p.label}</span>
              </a>
            ))}
            {safeHttpUrl(settings.mapsUrl) && (
              <a
                href={safeHttpUrl(settings.mapsUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 min-h-[42px]"
              >
                <MapPin className="w-4 h-4" />
                <span>Get Directions</span>
              </a>
            )}
            {safeHttpUrl(settings.websiteUrl) && (
              <a
                href={safeHttpUrl(settings.websiteUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 min-h-[42px]"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Visit Official Website</span>
              </a>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
