import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, Search, ShieldAlert, XCircle } from 'lucide-react';
import { Lang, PublicSettings } from '../types';
import { t } from '../i18n';
import { apiRequest } from '../utils/api';
import { BrandLogo } from './BrandLogo';

interface VerifyResult {
  status: 'VALID' | 'REVOKED' | 'INVALID' | 'NOT_FOUND';
  message?: string;
  certificateId?: string;
  studentName?: string;
  certificateType?: string;
  workshopName?: string;
  institutionName?: string;
  eventDate?: string;
  duration?: string;
  issueDate?: string;
  issuingInstitute?: string;
  location?: string;
}

interface VerifyCertificatePageProps {
  lang: Lang;
  settings: PublicSettings;
  initialToken: string;
  onBack: () => void;
}

export function VerifyCertificatePage({
  lang,
  settings,
  initialToken,
  onBack,
}: VerifyCertificatePageProps) {
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [loading, setLoading] = useState(false);

  const runVerify = async (token: string) => {
    if (!token.trim()) return;
    setLoading(true);
    try {
      const res = await apiRequest<VerifyResult>(
        `/api/public/verify?token=${encodeURIComponent(token.trim())}`
      );
      setResult(res);
    } catch {
      setResult({ status: 'INVALID', message: 'Verification request failed. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialToken) {
      runVerify(initialToken);
    }
  }, [initialToken]);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F8FAFC] dark:bg-[#101014] text-[#101014] dark:text-[#F8FAFC] pb-16">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#16161B]/95 backdrop-blur border-b border-slate-200 dark:border-zinc-800">
        <div className="w-full max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-zinc-300 hover:text-[#DC2626] min-h-[40px] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Home</span>
          </button>
          <div className="flex items-center gap-2">
            <BrandLogo logoDataUrl={settings.logoDataUrl} size="sm" />
            <span className="font-bold text-sm sm:text-base">{t(lang, 'verifyHeading')}</span>
          </div>
          <span className="w-12" />
        </div>
      </header>

      <main className="w-full max-w-[1000px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-6">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="text-center space-y-2"
        >
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight">{t(lang, 'verifyHeading')}</h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 max-w-xl mx-auto">
            {t(lang, 'verifySub')}
          </p>
        </motion.div>

        <motion.form
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          onSubmit={(e) => {
            e.preventDefault();
            runVerify(tokenInput);
          }}
          className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Paste verification token from QR code URL"
            className="flex-1 h-12 px-4 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] font-mono text-sm focus:outline-2 focus:outline-[#DC2626]"
          />
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={loading}
            className="px-6 py-3 bg-[#DC2626] hover:bg-red-700 text-white font-bold text-sm rounded-xl inline-flex items-center justify-center gap-2 min-h-[48px] whitespace-nowrap transition-colors"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? 'Checking...' : 'Verify Now'}</span>
          </motion.button>
        </motion.form>

        <AnimatePresence mode="wait">
          {result && (
            <motion.section
              key={`${result.status}-${result.certificateId || result.message || ''}`}
              initial={{ opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.985 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5"
            >
              {result.status === 'VALID' ? (
                <>
                  <div className="flex items-center gap-3 text-emerald-700 dark:text-emerald-400">
                    <motion.div
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                    >
                      <CheckCircle2 className="w-10 h-10 shrink-0" />
                    </motion.div>
                    <div>
                      <p className="text-xs font-bold tracking-wider">AUTHENTIC CERTIFICATE</p>
                      <h2 className="text-xl font-extrabold text-[#101014] dark:text-white">
                        Valid Certificate Verified
                      </h2>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-zinc-800 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-zinc-400">Certificate ID</dt>
                      <dd className="font-mono font-bold mt-0.5 tabular-nums">{result.certificateId}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-zinc-400">Certificate Status</dt>
                      <dd className="font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">VALID</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-zinc-400">Recipient Name</dt>
                      <dd className="font-bold text-base mt-0.5">{result.studentName}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-zinc-400">Certificate Type</dt>
                      <dd className="font-semibold mt-0.5">{result.certificateType}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-slate-500 dark:text-zinc-400">Workshop Title</dt>
                      <dd className="font-semibold mt-0.5">{result.workshopName}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-zinc-400">Venue Institution</dt>
                      <dd className="mt-0.5">{result.institutionName}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500 dark:text-zinc-400">Issue Date</dt>
                      <dd className="font-mono tabular-nums mt-0.5">{result.issueDate}</dd>
                    </div>
                    {result.duration && result.duration.trim().length > 0 && (
                      <div>
                        <dt className="text-xs text-slate-500 dark:text-zinc-400">Workshop Duration</dt>
                        <dd className="font-medium mt-0.5">{result.duration}</dd>
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <dt className="text-xs text-slate-500 dark:text-zinc-400">Issuing Institute</dt>
                      <dd className="font-semibold mt-0.5">
                        {result.issuingInstitute} · {result.location}
                      </dd>
                    </div>
                  </dl>
                </>
              ) : result.status === 'REVOKED' ? (
                <div className="flex items-start gap-3 text-[#DC2626]">
                  <ShieldAlert className="w-9 h-9 shrink-0" />
                  <div className="space-y-1">
                    <h2 className="text-xl font-extrabold">Certificate Revoked</h2>
                    <p className="text-sm text-slate-600 dark:text-zinc-300">
                      Certificate <strong>{result.certificateId}</strong> ({result.studentName}) has been revoked by the issuing institute and is no longer valid.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3 text-slate-600 dark:text-zinc-300">
                  <XCircle className="w-9 h-9 text-[#DC2626] shrink-0" />
                  <div className="space-y-1">
                    <h2 className="text-xl font-extrabold text-[#101014] dark:text-white">
                      {result.status === 'NOT_FOUND' ? 'Certificate Not Found' : 'Invalid Verification Token'}
                    </h2>
                    <p className="text-sm">
                      {result.message || 'No matching certificate record was found. Please scan the QR code printed on the official PDF certificate.'}
                    </p>
                  </div>
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
