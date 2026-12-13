import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Copy, Shield, UserCheck } from 'lucide-react';
import { Lang, PublicSettings, WorkshopEvent } from '../types';
import { COURSES_LIST, KNOWLEDGE_LEVELS, t } from '../i18n';
import { apiRequest, ApiError } from '../utils/api';
import { BrandLogo } from './BrandLogo';

interface RegistrationFormProps {
  lang: Lang;
  setLang: (l: Lang) => void;
  settings: PublicSettings;
  event: WorkshopEvent;
  onBack: () => void;
  onRegistered: (payload: { studentId: string; eventId: string; fullName: string; token: string }) => void;
}

export function RegistrationForm({
  lang,
  setLang,
  settings,
  event,
  onBack,
  onRegistered,
}: RegistrationFormProps) {
  const [step, setStep] = useState<'FORM' | 'CONFIRM_NAME' | 'SUCCESS'>('FORM');
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [institution, setInstitution] = useState(event.institution_name || '');
  const [course, setCourse] = useState('');
  const [semester, setSemester] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [interestedCourse, setInterestedCourse] = useState('Not Decided');
  const [careerInterest, setCareerInterest] = useState('');
  const [knowledgeLevel, setKnowledgeLevel] = useState('Beginner');
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [guardianName, setGuardianName] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [successData, setSuccessData] = useState<{
    studentId: string;
    eventId: string;
    fullName: string;
    recoveryCode: string;
    token: string;
    registrationTime: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const minorRequired = Number(event.minor_consent_required) === 1;

  const validateForm = (): string | null => {
    const cleanName = fullName.trim();
    if (cleanName.length < 2) return lang === 'hi' ? 'कृपया अपना पूरा नाम लिखें।' : 'Please enter your full name (minimum 2 characters).';
    const digits = mobileNumber.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(digits)) {
      return lang === 'hi'
        ? 'कृपया 6, 7, 8 या 9 से शुरू होने वाला मान्य 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें।'
        : 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
    }
    if (!institution.trim()) return 'Please enter your College / School / University name.';
    if (!course.trim()) return 'Please enter your Class / Course.';
    if (!semester.trim()) return 'Please enter your Academic Year or Semester.';
    if (!privacyConsent) return 'Please accept the workshop privacy notice to continue.';
    if (minorRequired && (!guardianConsent || guardianName.trim().length < 2)) {
      return 'Parent / Guardian name and consent are required for this school workshop.';
    }
    return null;
  };

  const handleReviewName = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateForm();
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setStep('CONFIRM_NAME');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalSubmit = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{
        studentId: string;
        eventId: string;
        fullName: string;
        recoveryCode: string;
        token: string;
        registrationTime: string;
      }>('/api/public/register', {
        method: 'POST',
        body: {
          eventId: event.event_id,
          fullName: fullName.trim(),
          mobileNumber: mobileNumber.replace(/\D/g, ''),
          institution: institution.trim(),
          course: course.trim(),
          semester: semester.trim(),
          email: email.trim(),
          city: city.trim(),
          interestedCourse,
          careerInterest: careerInterest.trim(),
          knowledgeLevel,
          privacyConsent,
          marketingConsent,
          guardianConsent,
          guardianName: guardianName.trim(),
        },
      });
      setSuccessData(res);
      setStep('SUCCESS');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Network error while submitting registration. Please try again.');
      }
      setStep('FORM');
    } finally {
      setLoading(false);
    }
  };

  const copyRecovery = () => {
    if (!successData) return;
    navigator.clipboard?.writeText(`Participant ID: ${successData.studentId} | Recovery Code: ${successData.recoveryCode}`);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#101014] text-[#101014] dark:text-[#F8FAFC] pb-16">
      <header className="bg-white dark:bg-[#16161B] border-b border-slate-200 dark:border-zinc-800">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-zinc-300 hover:text-[#DC2626] min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            <BrandLogo logoDataUrl={settings.logoDataUrl} size="sm" />
            <span className="font-bold text-sm sm:text-base whitespace-nowrap">{t(lang, 'brandTitle')}</span>
          </div>

          <button
            onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
            className="px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 dark:border-zinc-700 min-h-[36px]"
          >
            {lang === 'en' ? 'हिंदी' : 'English'}
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-8">
        <div className="mb-6">
          <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
            {event.event_id} · {event.institution_name}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            {t(lang, 'regTitle')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1">{t(lang, 'regSub')}</p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm font-medium text-[#DC2626] dark:text-red-300"
          >
            {error}
          </div>
        )}

        {step === 'FORM' && (
          <form
            onSubmit={handleReviewName}
            className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-8 space-y-6"
          >
            <div className="space-y-4">
              <h2 className="text-base font-bold border-b border-slate-100 dark:border-zinc-800 pb-2">
                {lang === 'hi' ? 'अनिवार्य विवरण' : 'Required Participant Details'}
              </h2>

              <div>
                <label className="block text-sm font-semibold mb-1.5">
                  {t(lang, 'fullName')} <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Priya Verma / प्रिया वर्मा"
                  className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-base focus:outline-2 focus:outline-[#DC2626]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">
                    {t(lang, 'mobileNumber')} <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="9876543210"
                    className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-base font-mono tabular-nums focus:outline-2 focus:outline-[#DC2626]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1.5">
                    {t(lang, 'institution')} <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-base focus:outline-2 focus:outline-[#DC2626]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">
                    {t(lang, 'course')} <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                    placeholder="B.A. / B.Sc. / B.Com / BCA / Class 12"
                    className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-base focus:outline-2 focus:outline-[#DC2626]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1.5">
                    {t(lang, 'semester')} <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    placeholder="1st Year / 3rd Semester"
                    className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-base focus:outline-2 focus:outline-[#DC2626]"
                  />
                </div>
              </div>
            </div>

            {/* Optional Fields */}
            <div className="space-y-4 pt-2">
              <h2 className="text-base font-bold border-b border-slate-100 dark:border-zinc-800 pb-2">
                {lang === 'hi' ? 'अतिरिक्त जानकारी (वैकल्पिक)' : 'Learning Profile (Optional)'}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1.5">{t(lang, 'email')}</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@example.com"
                    className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">{t(lang, 'city')}</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Siddharthnagar / Birdpur"
                    className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1.5">{t(lang, 'interestedCourse')}</label>
                  <select
                    value={interestedCourse}
                    onChange={(e) => setInterestedCourse(e.target.value)}
                    className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                  >
                    {COURSES_LIST.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">{t(lang, 'knowledgeLevel')}</label>
                  <select
                    value={knowledgeLevel}
                    onChange={(e) => setKnowledgeLevel(e.target.value)}
                    className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                  >
                    {KNOWLEDGE_LEVELS.map((lvl) => (
                      <option key={lvl.value} value={lvl.value}>
                        {lang === 'hi' ? lvl.hi : lvl.en}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5">{t(lang, 'careerInterest')}</label>
                <input
                  type="text"
                  value={careerInterest}
                  onChange={(e) => setCareerInterest(e.target.value)}
                  placeholder="e.g., Govt Exams, Accounting, Software Dev, Graphic Design"
                  className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                />
              </div>
            </div>

            {/* Minor / Guardian Consent if enabled for school workshops */}
            {minorRequired && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-3">
                <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  {t(lang, 'guardianConsentLabel')}
                </p>
                <input
                  type="text"
                  required
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  placeholder={t(lang, 'guardianName')}
                  className="w-full h-11 px-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#101014] text-sm"
                />
                <label className="flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guardianConsent}
                    onChange={(e) => setGuardianConsent(e.target.checked)}
                    className="mt-0.5 h-5 w-5 accent-[#DC2626]"
                  />
                  <span>I confirm that a parent or authorized guardian has consented to participation in this school educational workshop.</span>
                </label>
              </div>
            )}

            {/* Privacy Notice & Separate Unchecked Optional Marketing Consent */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#131318] border border-slate-200 dark:border-zinc-800 space-y-3">
              <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                <Shield className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                <p>{settings.privacyNotice}</p>
              </div>

              <label className="flex items-start gap-3 text-sm cursor-pointer pt-1">
                <input
                  type="checkbox"
                  required
                  checked={privacyConsent}
                  onChange={(e) => setPrivacyConsent(e.target.checked)}
                  className="mt-0.5 h-5 w-5 accent-[#DC2626] shrink-0"
                />
                <span className="font-medium">{t(lang, 'privacyAck')} <span className="text-[#DC2626]">*</span></span>
              </label>

              <label className="flex items-start gap-3 text-xs text-slate-600 dark:text-zinc-400 cursor-pointer pt-1 border-t border-slate-200 dark:border-zinc-800">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="mt-0.5 h-5 w-5 accent-[#DC2626] shrink-0"
                />
                <span>{t(lang, 'marketingOptIn')}</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-4 bg-[#DC2626] hover:bg-red-700 text-white font-bold text-base rounded-xl transition-colors min-h-[52px]"
            >
              {t(lang, 'reviewNameBtn')}
            </button>
          </form>
        )}

        {/* Step 2: Certificate Name Confirmation */}
        {step === 'CONFIRM_NAME' && (
          <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3">
              <UserCheck className="w-7 h-7 text-[#DC2626]" />
              <div>
                <h2 className="text-xl font-bold">
                  {lang === 'hi' ? 'प्रमाणपत्र के लिए नाम की पुष्टि करें' : 'Confirm Your Certificate Name'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {lang === 'hi' ? 'कृपया जांच लें कि वर्तनी बिल्कुल सही है।' : 'Please verify spelling carefully — this exact name will appear on your official PDF certificate.'}
                </p>
              </div>
            </div>

            <div className="p-6 rounded-xl bg-[#FFFDF8] dark:bg-[#101014] border-2 border-[#D4AF37] text-center">
              <p className="text-xs text-slate-500 dark:text-zinc-400">Name on Certificate</p>
              <p className="font-serif text-2xl sm:text-3xl font-bold text-[#DC2626] mt-1">{fullName.trim()}</p>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-3">
                {course} ({semester}) · {institution} · +91 {mobileNumber}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => setStep('FORM')}
                className="flex-1 py-3.5 border border-slate-300 dark:border-zinc-700 rounded-xl font-semibold text-sm min-h-[48px]"
              >
                {t(lang, 'editDetails')}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleFinalSubmit}
                className="flex-1 py-3.5 bg-[#DC2626] hover:bg-red-700 disabled:opacity-50 text-white rounded-xl font-bold text-sm min-h-[48px]"
              >
                {loading ? 'Submitting...' : t(lang, 'confirmSubmitBtn')}
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Registration Success Screen */}
        {step === 'SUCCESS' && successData && (
          <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 text-center space-y-6">
            <div className="flex justify-center">
              <CheckCircle2 className="w-14 h-14 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-2xl font-extrabold">
                {lang === 'hi' ? 'पंजीकरण सफल रहा!' : 'Registration Successful!'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1">
                {t(lang, 'welcome')}, <strong>{successData.fullName}</strong>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left max-w-lg mx-auto">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#101014] border border-slate-200 dark:border-zinc-800">
                <p className="text-xs text-slate-500 dark:text-zinc-400">{t(lang, 'participantId')}</p>
                <p className="font-mono text-lg font-bold text-[#DC2626] tabular-nums mt-0.5">
                  {successData.studentId}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#101014] border border-slate-200 dark:border-zinc-800">
                <p className="text-xs text-slate-500 dark:text-zinc-400">Session Recovery Code</p>
                <p className="font-mono text-lg font-bold text-[#101014] dark:text-white tabular-nums mt-0.5">
                  {successData.recoveryCode}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
              Take a quick screenshot or copy your Participant ID &amp; Recovery Code in case you switch browsers or refresh your phone.
            </p>

            <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={copyRecovery}
                className="px-5 py-3 border border-slate-300 dark:border-zinc-700 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 min-h-[46px]"
              >
                <Copy className="w-4 h-4" />
                <span>{copiedCode ? 'Copied!' : 'Copy ID & Code'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onRegistered({
                    studentId: successData.studentId,
                    eventId: successData.eventId,
                    fullName: successData.fullName,
                    token: successData.token,
                  })
                }
                className="px-7 py-3 bg-[#DC2626] hover:bg-red-700 text-white rounded-xl text-sm font-bold min-h-[46px]"
              >
                Continue to Participant Dashboard
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
