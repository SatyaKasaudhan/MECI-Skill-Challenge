import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import {
  Award,
  BarChart2,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FileUp,
  GraduationCap,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Pencil,
  Play,
  Plus,
  Presentation,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sliders,
  Trash2,
  Trophy,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CertificateRecord, LeaderboardEntry, PublicSettings, WorkshopEvent } from '../types';
import { apiRequest, downloadAuthenticatedFile } from '../utils/api';
import { buildPublicAppUrl } from '../utils/routing';
import { generateAdminSummaryPdf } from '../utils/certificatePdf';
import { parseQuestionsCsv } from '../../server/csvQuestionParser';
import { DEFAULT_DIRECTOR_PHOTO_URL, DEFAULT_LOGO_URL, DEFAULT_SIGNATURE_URL } from '../i18n';
import { BrandLogo } from './BrandLogo';
import { AdminAnalyticsCharts, AnalyticsChartsPayload } from './AdminAnalyticsCharts';
import { GoogleSheetsPanel } from './GoogleSheetsPanel';
import {
  CertificateFormModal,
  ConfirmDialogConfig,
  ConfirmDialogModal,
  EditEventModal,
  LeadFormModal,
  StudentFormModal,
} from './AdminCrudModals';

type AdminTab =
  | 'dashboard'
  | 'events'
  | 'students'
  | 'questions'
  | 'live'
  | 'quiz'
  | 'results'
  | 'leaderboard'
  | 'certificates'
  | 'leads'
  | 'analytics'
  | 'reports'
  | 'settings';

interface AdminDashboardProps {
  adminToken: string;
  setAdminToken: (token: string) => void;
  onNavigate: (path: string) => void;
}

export function AdminDashboard({ adminToken, setAdminToken, onNavigate }: AdminDashboardProps) {
  // Auth state
  const [authStatus, setAuthStatus] = useState<{
    isConfigured: boolean;
    usingEnvSecret: boolean;
    googleSheetsConnected?: boolean;
  } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [loginGasUrl, setLoginGasUrl] = useState('');
  const [showSheetUrlInput, setShowSheetUrlInput] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [newAdminPassword, setNewAdminPassword] = useState('');

  // Main admin state
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [overview, setOverview] = useState<{
    kpis: Record<string, number>;
    charts: AnalyticsChartsPayload;
    recentLogs: Array<{ log_id: string; event_id: string; action: string; actor_id: string; timestamp: string; details: string }>;
  } | null>(null);
  const [events, setEvents] = useState<WorkshopEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [students, setStudents] = useState<Array<Record<string, unknown>>>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [questions, setQuestions] = useState<Array<Record<string, unknown>>>([]);
  const [linkedQIds, setLinkedQIds] = useState<string[]>([]);
  const [qCategoryFilter, setQCategoryFilter] = useState('');
  const [results, setResults] = useState<Array<Record<string, unknown>>>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [leads, setLeads] = useState<Array<Record<string, unknown>>>([]);
  const [polls, setPolls] = useState<Array<Record<string, unknown>>>([]);
  const [settingsForm, setSettingsForm] = useState<PublicSettings | null>(null);
  const [gasDocs, setGasDocs] = useState<{ fileList: string[]; deploymentGuideHi: string; readmeEn: string; testingChecklist: string } | null>(null);

  // Modals / Inline Forms
  const [qrModal, setQrModal] = useState<{ eventId: string; url: string; png: string } | null>(null);
  const [newEv, setNewEv] = useState({
    eventId: '',
    eventName: 'AI, Digital Skills & Future Career Opportunities',
    institutionName: '',
    eventDate: new Date().toISOString().slice(0, 10),
    duration: '',
    instructor: 'Satya Kasaudhan',
    minorConsentRequired: false,
  });
  const [newPoll, setNewPoll] = useState({
    question: 'Which digital skill are you most excited to learn today?',
    optionsText: 'AI & ChatGPT Tools\nAdvanced Excel\nGraphic Design & Video Editing\nWeb Development & Coding',
  });
  const emptyQuestionForm = {
    category: 'Artificial Intelligence',
    questionEn: '',
    questionHi: '',
    optionAEn: '',
    optionAHi: '',
    optionBEn: '',
    optionBHi: '',
    optionCEn: '',
    optionCHi: '',
    optionDEn: '',
    optionDHi: '',
    correctOption: 'A',
    explanationEn: '',
    explanationHi: '',
    difficulty: 'Easy',
    marks: 1,
  };
  const [newQ, setNewQ] = useState(emptyQuestionForm);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [csvImportText, setCsvImportText] = useState('');
  const [csvAssignToEvent, setCsvAssignToEvent] = useState(true);
  const [bulkIssueMode, setBulkIssueMode] = useState<'SUBMITTED' | 'ALL_REGISTERED'>('SUBMITTED');
  const [bulkIssuing, setBulkIssuing] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogConfig | null>(null);
  const [editingEvent, setEditingEvent] = useState<WorkshopEvent | null>(null);
  const [studentModal, setStudentModal] = useState<{ mode: 'create' | 'edit'; student: Record<string, unknown> | null } | null>(null);
  const [certModal, setCertModal] = useState<{ mode: 'create' | 'edit'; certificate: CertificateRecord | null } | null>(null);
  const [leadModal, setLeadModal] = useState<{ mode: 'create' | 'edit'; lead: Record<string, unknown> | null } | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setErrorMsg('');
    setTimeout(() => setNotice(''), 4500);
  };

  useEffect(() => {
    if (!adminToken) {
      apiRequest<{ isConfigured: boolean; usingEnvSecret: boolean; googleSheetsConnected?: boolean }>('/api/admin/auth/status')
        .then(setAuthStatus)
        .catch(() => setAuthStatus({ isConfigured: false, usingEnvSecret: false, googleSheetsConnected: false }));
    }
  }, [adminToken]);

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const usingSheetLogin = Boolean(loginGasUrl.trim()) || Boolean(authStatus?.isConfigured);
    if (!usingSheetLogin && passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthLoading(true);
    try {
      const endpoint = usingSheetLogin ? '/api/admin/auth/login' : '/api/admin/auth/setup';
      const payload: Record<string, string> = { password: passwordInput };
      if (loginGasUrl.trim()) payload.gasWebhookUrl = loginGasUrl.trim();
      const res = await apiRequest<{ token: string; authSource?: string }>(endpoint, {
        method: 'POST',
        body: payload,
      });
      setAdminToken(res.token);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setLoginGasUrl('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const loadCoreData = useCallback(async (silentArg: unknown = false) => {
    const silent = silentArg === true;
    if (!adminToken) return;
    try {
      const [ov, evRes, setRes] = await Promise.all([
        apiRequest<{ kpis: Record<string, number>; charts: AnalyticsChartsPayload; recentLogs: Array<{ log_id: string; event_id: string; action: string; actor_id: string; timestamp: string; details: string }> }>('/api/admin/overview', { token: adminToken }),
        apiRequest<{ events: WorkshopEvent[] }>('/api/admin/events', { token: adminToken }),
        apiRequest<{ settings: PublicSettings }>('/api/admin/settings', { token: adminToken }),
      ]);
      setOverview(ov);
      setEvents(evRes.events);
      if (!silent) {
        setSettingsForm(setRes.settings);
      } else {
        setSettingsForm((prev) => prev || setRes.settings);
      }
      if (evRes.events.length === 0) {
        setSelectedEventId('');
      } else if (!evRes.events.some((e) => e.event_id === selectedEventId)) {
        setSelectedEventId(evRes.events[0].event_id);
      }
    } catch (err) {
      if (!silent) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load admin overview.');
      }
    }
  }, [adminToken, selectedEventId]);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData]);

  // Load tab-specific data
  const loadTabData = useCallback(async (silentArg: unknown = false) => {
    const silent = silentArg === true;
    if (!adminToken) return;
    try {
      if (tab === 'students') {
        if (!selectedEventId) { setStudents([]); return; }
        const res = await apiRequest<{ students: Array<Record<string, unknown>> }>(
          `/api/admin/students?eventId=${encodeURIComponent(selectedEventId)}&search=${encodeURIComponent(studentSearch)}`,
          { token: adminToken }
        );
        setStudents(res.students);
      } else if (tab === 'questions') {
        const qParams = new URLSearchParams();
        if (selectedEventId) qParams.set('eventId', selectedEventId);
        if (qCategoryFilter) qParams.set('category', qCategoryFilter);
        const res = await apiRequest<{ questions: Array<Record<string, unknown>>; linked: Array<{ question_id: string }> }>(
          `/api/admin/questions?${qParams.toString()}`,
          { token: adminToken }
        );
        setQuestions(res.questions);
        setLinkedQIds(res.linked.map((x) => x.question_id));
      } else if (tab === 'live') {
        if (!selectedEventId) { setPolls([]); return; }
        const pRes = await apiRequest<{ polls: Array<Record<string, unknown>> }>(`/api/admin/polls/${encodeURIComponent(selectedEventId)}`, { token: adminToken });
        setPolls(pRes.polls);
      } else if (tab === 'results') {
        if (!selectedEventId) { setResults([]); return; }
        const rRes = await apiRequest<{ results: Array<Record<string, unknown>> }>(`/api/admin/results?eventId=${encodeURIComponent(selectedEventId)}`, { token: adminToken });
        setResults(rRes.results);
      } else if (tab === 'leaderboard') {
        if (!selectedEventId) { setLeaderboard([]); return; }
        const lRes = await apiRequest<{ top10: LeaderboardEntry[] }>(`/api/public/leaderboard/${encodeURIComponent(selectedEventId)}`);
        setLeaderboard(lRes.top10);
      } else if (tab === 'certificates') {
        if (!selectedEventId) { setCertificates([]); setStudents([]); return; }
        const [cRes, sRes] = await Promise.all([
          apiRequest<{ certificates: CertificateRecord[] }>(`/api/admin/certificates?eventId=${encodeURIComponent(selectedEventId)}`, { token: adminToken }),
          apiRequest<{ students: Array<Record<string, unknown>> }>(`/api/admin/students?eventId=${encodeURIComponent(selectedEventId)}`, { token: adminToken }),
        ]);
        setCertificates(cRes.certificates);
        setStudents(sRes.students);
      } else if (tab === 'leads') {
        const ldRes = await apiRequest<{ leads: Array<Record<string, unknown>> }>('/api/admin/leads', { token: adminToken });
        setLeads(ldRes.leads);
      } else if (tab === 'reports' && !gasDocs) {
        const docs = await apiRequest<{ fileList: string[]; deploymentGuideHi: string; readmeEn: string; testingChecklist: string }>('/api/admin/gas-files-preview', { token: adminToken });
        setGasDocs(docs);
      }
    } catch (err) {
      if (!silent) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch section data.');
      }
    }
  }, [adminToken, tab, selectedEventId, studentSearch, qCategoryFilter, gasDocs]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  // Auto-refresh Admin Dashboard live stats, counts, registrations & results every 8s
  useEffect(() => {
    if (!adminToken) return;
    if (tab === 'settings' || tab === 'reports') return;
    if (editingEvent || studentModal || certModal || leadModal || qrModal || confirmDialog) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadCoreData(true);
        loadTabData(true);
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [
    adminToken,
    tab,
    editingEvent,
    studentModal,
    certModal,
    leadModal,
    qrModal,
    confirmDialog,
    loadCoreData,
    loadTabData,
  ]);

  // Auth Gate Screen
  if (!adminToken) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#101014] text-[#101014] dark:text-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-7 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <BrandLogo size="md" />
              <div>
                <h1 className="font-extrabold text-lg">MECI Admin Console</h1>
                <p className="text-xs text-slate-500 dark:text-zinc-400">Instructor &amp; Event Control</p>
              </div>
            </div>
            <button onClick={() => onNavigate('/')} className="text-xs font-semibold text-slate-500 hover:text-[#DC2626]">
              Public Site
            </button>
          </div>

          {!authStatus ? (
            <p className="text-sm text-slate-500">Checking authentication status...</p>
          ) : (
            <form onSubmit={handleAdminAuth} className="space-y-4">
              {!authStatus.isConfigured && !loginGasUrl.trim() ? (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <Shield className="w-4 h-4" /> First-Run Setup or Google Sheets Login
                  </p>
                  <p>
                    Create a new admin password (minimum 8 characters) OR connect your Google Apps Script URL below to sign in with the <span className="font-mono font-bold">AdminPassword</span> stored in your Google Sheet <span className="font-mono">Settings</span> tab.
                  </p>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121217] border border-slate-200 dark:border-zinc-800 text-xs text-slate-600 dark:text-zinc-300 space-y-1">
                  <p className="font-bold text-[#101014] dark:text-white flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-[#DC2626]" />
                    {authStatus.googleSheetsConnected || loginGasUrl.trim()
                      ? 'Google Sheets Live Password Verification Active'
                      : 'Server-Verified Admin Login'}
                  </p>
                  <p>
                    {authStatus.googleSheetsConnected || loginGasUrl.trim()
                      ? 'Your password is verified live against the AdminPassword row in your connected Google Sheet Settings tab.'
                      : 'Enter your administrator password, or link your Google Sheet Apps Script URL below to verify from Google Sheets.'}
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1.5">Admin Password</label>
                <input
                  type="password"
                  required
                  minLength={authStatus.isConfigured || Boolean(loginGasUrl.trim()) ? 4 : 8}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={authStatus.googleSheetsConnected || loginGasUrl.trim() ? 'Enter AdminPassword from Google Sheet' : 'Minimum 8 characters'}
                  className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                />
              </div>

              {!authStatus.isConfigured && !loginGasUrl.trim() && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Confirm Password</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full h-12 px-3.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                  />
                </div>
              )}

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowSheetUrlInput((v) => !v)}
                  className="text-xs font-semibold text-[#DC2626] hover:underline"
                >
                  {showSheetUrlInput
                    ? 'Hide Google Sheet Apps Script URL'
                    : authStatus.googleSheetsConnected
                    ? 'Change Google Sheet Apps Script URL'
                    : 'Login using Google Sheet Password (Enter Apps Script URL)'}
                </button>
                {showSheetUrlInput && (
                  <div className="mt-2 space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                      Google Apps Script Web App URL (Settings tab → AdminPassword)
                    </label>
                    <input
                      type="url"
                      value={loginGasUrl}
                      onChange={(e) => setLoginGasUrl(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs font-mono"
                    />
                  </div>
                )}
              </div>

              {authError && <p className="text-xs font-semibold text-[#DC2626]">{authError}</p>}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3.5 bg-[#DC2626] hover:bg-red-700 text-white font-bold text-sm rounded-xl inline-flex items-center justify-center gap-2 min-h-[48px]"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {authLoading
                    ? 'Verifying with Google Sheets...'
                    : authStatus.isConfigured || loginGasUrl.trim()
                    ? 'Sign In to Admin Dashboard'
                    : 'Claim Admin Password & Enter'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const activeEvent = events.find((e) => e.event_id === selectedEventId) || events[0];

  const updateEvent = async (eventId: string, patch: Record<string, unknown>, msg = 'Workshop updated.') => {
    try {
      await apiRequest(`/api/admin/events/${encodeURIComponent(eventId)}`, {
        method: 'PATCH',
        token: adminToken,
        body: patch,
      });
      await loadCoreData();
      await loadTabData();
      flash(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update event.');
    }
  };

  const openQrForEvent = async (evId: string) => {
    const url = buildPublicAppUrl(`/event/${encodeURIComponent(evId)}`, settingsForm?.gasWebhookUrl);
    const png = await QRCode.toDataURL(url, { width: 512, margin: 2 });
    setQrModal({ eventId: evId, url, png });
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/events', { method: 'POST', token: adminToken, body: newEv });
      setNewEv({ ...newEv, eventId: '', institutionName: '' });
      await loadCoreData();
      flash('New workshop event created with 15 default bilingual questions.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create event.');
    }
  };

  const handleDuplicateEvent = async (ev: WorkshopEvent) => {
    try {
      const res = await apiRequest<{ event: WorkshopEvent }>(
        `/api/admin/events/${encodeURIComponent(ev.event_id)}/duplicate`,
        { method: 'POST', token: adminToken, body: {} }
      );
      await loadCoreData();
      setSelectedEventId(res.event.event_id);
      flash(`Duplicated event as ${res.event.event_id}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Duplicate failed.');
    }
  };

  const handleLaunchPoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const opts = newPoll.optionsText.split('\n').map((s) => s.trim()).filter(Boolean);
    try {
      await apiRequest('/api/admin/polls', {
        method: 'POST',
        token: adminToken,
        body: { eventId: selectedEventId, question: newPoll.question, options: opts },
      });
      await loadCoreData();
      await loadTabData();
      flash('Live poll launched and pushed to Projector Mode.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Poll launch failed.');
    }
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingQuestionId) {
        await apiRequest(`/api/admin/questions/${encodeURIComponent(editingQuestionId)}`, {
          method: 'PUT',
          token: adminToken,
          body: newQ,
        });
        setEditingQuestionId(null);
        setNewQ(emptyQuestionForm);
        await loadTabData();
        flash(`Question ${editingQuestionId} updated.`);
      } else {
        await apiRequest('/api/admin/questions', { method: 'POST', token: adminToken, body: newQ });
        setNewQ(emptyQuestionForm);
        await loadTabData();
        flash('Bilingual question added to Question Bank.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save question.');
    }
  };

  const startEditQuestion = (q: Record<string, unknown>) => {
    setEditingQuestionId(String(q.question_id));
    setNewQ({
      category: String(q.category || 'Artificial Intelligence'),
      questionEn: String(q.question_en || ''),
      questionHi: String(q.question_hi || ''),
      optionAEn: String(q.option_a_en || ''),
      optionAHi: String(q.option_a_hi || ''),
      optionBEn: String(q.option_b_en || ''),
      optionBHi: String(q.option_b_hi || ''),
      optionCEn: String(q.option_c_en || ''),
      optionCHi: String(q.option_c_hi || ''),
      optionDEn: String(q.option_d_en || ''),
      optionDHi: String(q.option_d_hi || ''),
      correctOption: String(q.correct_option || 'A'),
      explanationEn: String(q.explanation_en || ''),
      explanationHi: String(q.explanation_hi || ''),
      difficulty: String(q.difficulty || 'Easy'),
      marks: Number(q.marks || 1),
    });
  };

  const handleDeleteEvent = (ev: WorkshopEvent) => {
    setConfirmDialog({
      title: `Delete Workshop Event ${ev.event_id}?`,
      message: `This permanently removes "${ev.event_name}" (${ev.institution_name}) along with its registrations, quiz submissions, polls, and certificates. This cannot be undone.`,
      confirmLabel: 'Delete Event',
      danger: true,
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/events/${encodeURIComponent(ev.event_id)}`, {
            method: 'DELETE',
            token: adminToken,
          });
          await loadCoreData();
          await loadTabData();
          flash(`Event ${ev.event_id} deleted.`);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to delete event.');
        }
      },
    });
  };

  const handleSaveStudent = async (payload: Record<string, unknown>, studentId?: string) => {
    try {
      if (studentId) {
        await apiRequest(`/api/admin/students/${encodeURIComponent(studentId)}`, {
          method: 'PATCH',
          token: adminToken,
          body: payload,
        });
        flash(`Student ${studentId} updated (certificate name synced).`);
      } else {
        const res = await apiRequest<{ studentId: string; recoveryCode: string }>('/api/admin/students', {
          method: 'POST',
          token: adminToken,
          body: payload,
        });
        flash(`Registered ${res.studentId} (Recovery PIN: ${res.recoveryCode}).`);
      }
      await loadTabData();
      await loadCoreData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save student record.');
      throw err;
    }
  };

  const handleDeleteStudent = (sid: string, fullName: string) => {
    setConfirmDialog({
      title: `Delete Student ${sid}?`,
      message: `Remove ${fullName} (${sid}) and their quiz submissions, answers, poll votes, and certificates from this workshop?`,
      confirmLabel: 'Delete Student',
      danger: true,
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/students/${encodeURIComponent(sid)}`, {
            method: 'DELETE',
            token: adminToken,
          });
          await loadTabData();
          await loadCoreData();
          flash(`Student ${sid} deleted and leaderboard ranks updated.`);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to delete student.');
        }
      },
    });
  };

  const handleDeleteQuestion = (qid: string) => {
    setConfirmDialog({
      title: `Delete Question ${qid}?`,
      message: 'This removes the question from the global Question Bank and unlinks it from events.',
      confirmLabel: 'Delete Question',
      danger: true,
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/questions/${encodeURIComponent(qid)}`, {
            method: 'DELETE',
            token: adminToken,
          });
          if (editingQuestionId === qid) {
            setEditingQuestionId(null);
            setNewQ(emptyQuestionForm);
          }
          await loadTabData();
          flash(`Question ${qid} deleted.`);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to delete question.');
        }
      },
    });
  };

  const handleDeletePoll = (pollId: string, question: string) => {
    setConfirmDialog({
      title: 'Delete Live Poll?',
      message: `Permanently delete poll "${question}" and all its recorded votes?`,
      confirmLabel: 'Delete Poll',
      danger: true,
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/polls/${encodeURIComponent(pollId)}`, {
            method: 'DELETE',
            token: adminToken,
          });
          await loadTabData();
          flash('Poll deleted.');
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to delete poll.');
        }
      },
    });
  };

  const handleDeleteResult = (submissionId: string, studentName: string) => {
    setConfirmDialog({
      title: 'Delete Quiz Submission?',
      message: `Delete quiz score for ${studentName}? This allows the student to retake the quiz and recomputes workshop ranks.`,
      confirmLabel: 'Delete Submission',
      danger: true,
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/results/${encodeURIComponent(submissionId)}`, {
            method: 'DELETE',
            token: adminToken,
          });
          await loadTabData();
          await loadCoreData();
          flash(`Submission deleted for ${studentName}.`);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to delete submission.');
        }
      },
    });
  };

  const handleSaveCertificate = async (payload: Record<string, unknown>, certificateId?: string) => {
    try {
      if (certificateId) {
        await apiRequest(`/api/admin/certificates/${encodeURIComponent(certificateId)}`, {
          method: 'PATCH',
          token: adminToken,
          body: payload,
        });
        flash(`Certificate ${certificateId} updated.`);
      } else {
        await apiRequest('/api/admin/certificates/issue', {
          method: 'POST',
          token: adminToken,
          body: payload,
        });
        flash('Certificate issued successfully.');
      }
      await loadTabData();
      await loadCoreData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save certificate.');
      throw err;
    }
  };

  const handleDeleteCertificate = (cid: string, studentName: string) => {
    setConfirmDialog({
      title: `Delete Certificate ${cid}?`,
      message: `Permanently delete certificate ${cid} issued to ${studentName}? Its QR verification link will stop validating.`,
      confirmLabel: 'Delete Certificate',
      danger: true,
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/certificates/${encodeURIComponent(cid)}`, {
            method: 'DELETE',
            token: adminToken,
          });
          await loadTabData();
          await loadCoreData();
          flash(`Certificate ${cid} deleted.`);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to delete certificate.');
        }
      },
    });
  };

  const handleSaveLead = async (payload: Record<string, unknown>, leadId?: string) => {
    try {
      if (leadId) {
        await apiRequest(`/api/admin/leads/${encodeURIComponent(leadId)}`, {
          method: 'PATCH',
          token: adminToken,
          body: payload,
        });
        flash(`Admission lead ${leadId} updated.`);
      } else {
        await apiRequest('/api/admin/leads', {
          method: 'POST',
          token: adminToken,
          body: payload,
        });
        flash('Admission enquiry added.');
      }
      await loadTabData();
      await loadCoreData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save admission lead.');
      throw err;
    }
  };

  const handleDeleteLead = (leadId: string, studentName: string) => {
    setConfirmDialog({
      title: 'Delete Admission Lead?',
      message: `Permanently delete admission enquiry for ${studentName}?`,
      confirmLabel: 'Delete Lead',
      danger: true,
      onConfirm: async () => {
        try {
          await apiRequest(`/api/admin/leads/${encodeURIComponent(leadId)}`, {
            method: 'DELETE',
            token: adminToken,
          });
          await loadTabData();
          await loadCoreData();
          flash(`Lead for ${studentName} deleted.`);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to delete lead.');
        }
      },
    });
  };

  const handleCsvFileSelect = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setCsvImportText(content);
      const parsed = parseQuestionsCsv(content);
      flash(`Loaded ${file.name}: ${parsed.rows.length} valid question(s) ready to import.`);
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleBulkCsv = async () => {
    try {
      const res = await apiRequest<{ imported: number; skipped?: number; assignedCount?: number }>(
        '/api/admin/questions/bulk-csv',
        {
          method: 'POST',
          token: adminToken,
          body: {
            csvText: csvImportText,
            eventId: selectedEventId,
            assignToEvent: csvAssignToEvent,
          },
        }
      );
      setCsvImportText('');
      await loadTabData();
      await loadCoreData();
      const assignNote =
        res.assignedCount && selectedEventId ? ` and assigned to ${selectedEventId}` : '';
      flash(`Successfully imported ${res.imported} questions from CSV${assignNote}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bulk CSV import failed.');
    }
  };

  const handleBulkIssueCertificates = async () => {
    if (!selectedEventId || bulkIssuing) return;
    setBulkIssuing(true);
    try {
      const res = await apiRequest<{
        issuedCount: number;
        skippedCount: number;
        totalParticipants: number;
      }>('/api/admin/certificates/bulk-issue', {
        method: 'POST',
        token: adminToken,
        body: { eventId: selectedEventId, mode: bulkIssueMode },
      });
      await loadTabData();
      await loadCoreData();
      if (res.issuedCount === 0) {
        flash(
          res.totalParticipants === 0
            ? `No ${bulkIssueMode === 'ALL_REGISTERED' ? 'registered students' : 'quiz submissions'} found for ${selectedEventId} yet.`
            : `All ${res.totalParticipants} eligible participant(s) already have their certificates issued.`
        );
      } else {
        flash(
          `One-click issued ${res.issuedCount} new certificate(s) across ${res.totalParticipants} participant(s) in ${selectedEventId}.`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Bulk certificate issue failed.');
    } finally {
      setBulkIssuing(false);
    }
  };

  const toggleLinkQuestion = async (qid: string) => {
    const next = linkedQIds.includes(qid) ? linkedQIds.filter((id) => id !== qid) : [...linkedQIds, qid];
    setLinkedQIds(next);
    try {
      await apiRequest(`/api/admin/events/${encodeURIComponent(selectedEventId)}/questions`, {
        method: 'PUT',
        token: adminToken,
        body: { questionIds: next },
      });
      await loadCoreData();
      flash(`Updated event quiz bank (${next.length} questions assigned).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update event questions.');
    }
  };

  const handleImageUpload = (
    field: 'logoDataUrl' | 'directorPhotoDataUrl' | 'signatureDataUrl' | 'sealDataUrl',
    file: File | null
  ) => {
    if (!file || !settingsForm) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorMsg('Please upload a PNG, JPG, or WebP image file.');
      return;
    }
    if (file.size > 1_200_000) {
      setErrorMsg('Please upload an image under 1.2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSettingsForm({ ...settingsForm, [field]: String(reader.result || '') });
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    if (newAdminPassword.trim() && newAdminPassword.trim().length < 8) {
      setErrorMsg('New admin password must be at least 8 characters.');
      return;
    }
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        token: adminToken,
        body: {
          settings: {
            ...settingsForm,
            ...(newAdminPassword.trim() ? { newAdminPassword: newAdminPassword.trim() } : {}),
          },
        },
      });
      setNewAdminPassword('');
      flash(
        newAdminPassword.trim()
          ? 'Settings & new AdminPassword saved and synced to Google Sheets!'
          : 'Institute settings, phone numbers, branding assets, and course details saved.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/admin/auth/logout', { method: 'POST', token: adminToken });
    } catch {}
    setAdminToken('');
    onNavigate('/');
  };

  // All 14 Sidebar Navigation Items
  const navItems: Array<{ id: AdminTab | 'logout'; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'events', label: 'Manage Events', icon: Calendar },
    { id: 'students', label: 'Student Registrations', icon: Users },
    { id: 'questions', label: 'Question Bank', icon: BookOpen },
    { id: 'live', label: 'Live Workshop', icon: Radio },
    { id: 'quiz', label: 'Quiz Management', icon: Sliders },
    { id: 'results', label: 'Results', icon: ClipboardList },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    { id: 'certificates', label: 'Certificates', icon: Award },
    { id: 'leads', label: 'Admission Leads', icon: GraduationCap },
    { id: 'analytics', label: 'Analytics', icon: BarChart2 },
    { id: 'reports', label: 'Google Sheets & Reports', icon: FileSpreadsheet },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'logout', label: 'Logout', icon: LogOut },
  ];

  const kpis = overview?.kpis || {};

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#101014] text-[#101014] dark:text-[#F8FAFC] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#101014] text-zinc-200 border-r border-zinc-800 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandLogo logoDataUrl={settingsForm?.logoDataUrl} size="sm" />
            <span className="font-bold text-sm text-white whitespace-nowrap">MECI Admin</span>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-zinc-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id === 'logout') {
                    handleLogout();
                  } else {
                    setTab(item.id);
                    setSidebarOpen(false);
                  }
                }}
                className={`w-full px-3 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2.5 transition-colors text-left ${
                  active
                    ? 'bg-[#DC2626] text-white'
                    : item.id === 'logout'
                    ? 'text-red-400 hover:bg-zinc-900 mt-3'
                    : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar with Active Event Selector & Projector Launch */}
        <header className="sticky top-0 z-20 h-16 bg-white dark:bg-[#16161B] border-b border-slate-200 dark:border-zinc-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-zinc-700"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-bold truncate">
              Admin / <span className="text-[#DC2626] capitalize">{tab}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <select
              aria-label="Active Admin Event"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs font-semibold max-w-[200px]"
            >
              {events.length === 0 ? (
                <option value="">No workshops yet</option>
              ) : (
                events.map((ev) => (
                  <option key={ev.event_id} value={ev.event_id}>
                    {ev.event_id} — {ev.institution_name}
                  </option>
                ))
              )}
            </select>

            <button
              onClick={() => setTab('reports')}
              className={`h-9 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap border transition-colors ${
                tab === 'reports'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Google Sheets</span>
            </button>

            <button
              disabled={!selectedEventId}
              onClick={() => selectedEventId && onNavigate(`/presenter/${encodeURIComponent(selectedEventId)}`)}
              className="h-9 px-3 rounded-lg bg-[#101014] dark:bg-white text-white dark:text-[#101014] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40"
            >
              <Presentation className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Projector</span>
            </button>

            <button
              onClick={() => { loadCoreData(); loadTabData(); }}
              title="Refresh"
              className="h-9 w-9 rounded-lg border border-slate-300 dark:border-zinc-700 flex items-center justify-center"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:px-8 max-w-[1440px] w-full mx-auto space-y-6">
          {notice && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              {notice}
            </div>
          )}
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-[#DC2626] dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* 1. DASHBOARD OVERVIEW */}
          {tab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Events', value: kpis.totalEvents ?? 0 },
                  { label: 'Total Registered Students', value: kpis.totalStudents ?? 0 },
                  { label: 'Active Participants', value: kpis.activeParticipants ?? 0 },
                  { label: 'Quiz Submissions', value: kpis.quizSubmissions ?? 0 },
                  { label: 'Certificates Issued', value: kpis.certificatesIssued ?? 0 },
                  { label: 'Certificate Download Requests', value: kpis.certDownloads ?? 0 },
                  { label: 'Average Score', value: `${kpis.averageScore ?? 0}%` },
                  { label: 'Highest Score', value: `${kpis.highestScore ?? 0}%` },
                  { label: 'Admission Enquiries', value: kpis.admissionEnquiries ?? 0 },
                  { label: 'Demo Class Bookings', value: kpis.demoBookings ?? 0 },
                  { label: 'Admission Conversions', value: kpis.admissionConversions ?? 0 },
                ].map((stat, idx) => (
                  <motion.div
                    key={stat.label}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: idx * 0.03 }}
                    whileHover={{ y: -2 }}
                    className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs"
                  >
                    <p className="text-xs text-slate-500 dark:text-zinc-400">{stat.label}</p>
                    <p className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[#101014] dark:text-white">
                      {stat.value}
                    </p>
                  </motion.div>
                ))}
              </div>

              {/* Recent Activity Logs */}
              <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5">
                <h2 className="text-sm font-bold mb-3">Recent Workshop Activity Logs</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-slate-500 border-b border-slate-200 dark:border-zinc-800">
                      <tr>
                        <th className="py-2 pr-4">Timestamp (IST)</th>
                        <th className="py-2 pr-4">Event</th>
                        <th className="py-2 pr-4">Action</th>
                        <th className="py-2 pr-4">Actor</th>
                        <th className="py-2">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                      {(overview?.recentLogs || []).map((log) => (
                        <tr key={log.log_id}>
                          <td className="py-2 pr-4 font-mono tabular-nums whitespace-nowrap">{log.timestamp}</td>
                          <td className="py-2 pr-4 font-mono">{log.event_id || '—'}</td>
                          <td className="py-2 pr-4 font-semibold">{log.action}</td>
                          <td className="py-2 pr-4 font-mono">{log.actor_id}</td>
                          <td className="py-2 text-slate-600 dark:text-zinc-400">{log.details}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* 2. MANAGE EVENTS */}
          {tab === 'events' && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateEvent}
                className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-4"
              >
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#DC2626]" /> Create New Workshop Event
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    required
                    placeholder="Event ID (e.g., COLLEGE-2026-002)"
                    value={newEv.eventId}
                    onChange={(e) => setNewEv({ ...newEv, eventId: e.target.value })}
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm font-mono"
                  />
                  <input
                    required
                    placeholder="Workshop Title"
                    value={newEv.eventName}
                    onChange={(e) => setNewEv({ ...newEv, eventName: e.target.value })}
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                  />
                  <input
                    required
                    placeholder="Institution Name (School / College / Univ)"
                    value={newEv.institutionName}
                    onChange={(e) => setNewEv({ ...newEv, institutionName: e.target.value })}
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                  />
                  <input
                    type="date"
                    value={newEv.eventDate}
                    onChange={(e) => setNewEv({ ...newEv, eventDate: e.target.value })}
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                  />
                  <input
                    placeholder="Duration (Optional — e.g., 45 Mins, 2 Hours)"
                    value={newEv.duration}
                    onChange={(e) => setNewEv({ ...newEv, duration: e.target.value })}
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                  />
                  <input
                    placeholder="Speaker / Instructor"
                    value={newEv.instructor}
                    onChange={(e) => setNewEv({ ...newEv, instructor: e.target.value })}
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={newEv.minorConsentRequired}
                      onChange={(e) => setNewEv({ ...newEv, minorConsentRequired: e.target.checked })}
                      className="accent-[#DC2626]"
                    />
                    <span>School Event (Require Parent / Guardian Consent for Minors)</span>
                  </label>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold rounded-lg"
                  >
                    Create Workshop Event
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                {events.length === 0 && (
                  <div className="bg-white dark:bg-[#18181E] border border-dashed border-slate-300 dark:border-zinc-700 rounded-xl p-8 text-center space-y-2">
                    <p className="text-sm font-bold text-[#101014] dark:text-white">No Workshop Events Yet</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
                      Create your first workshop above — or pull your existing live events from Google Sheets in the Google Sheets &amp; Reports tab.
                    </p>
                  </div>
                )}
                {events.map((ev) => (
                  <div
                    key={ev.event_id}
                    className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-bold text-[#DC2626]">{ev.event_id}</span>
                        <span>·</span>
                        <span>{ev.event_date}</span>
                        {ev.duration && ev.duration.trim().length > 0 && (
                          <>
                            <span>·</span>
                            <span>{ev.duration}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>{ev.student_count ?? 0} Registered · {ev.submission_count ?? 0} Submitted</span>
                        {ev.is_archived === 1 && <span className="text-amber-600 font-bold">· ARCHIVED</span>}
                      </div>
                      <h3 className="text-base font-bold">{ev.event_name}</h3>
                      <p className="text-xs text-slate-600 dark:text-zinc-400">
                        {ev.institution_name} · Speaker: {ev.instructor} · Quiz: {ev.quiz_status}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setEditingEvent(ev)}
                        className="px-3 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        onClick={() => openQrForEvent(ev.event_id)}
                        className="px-3 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <QrCode className="w-3.5 h-3.5" /> QR Code
                      </button>
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(
                            buildPublicAppUrl(`/event/${encodeURIComponent(ev.event_id)}`, settingsForm?.gasWebhookUrl)
                          );
                          flash(`Registration link copied for ${ev.event_id}.`);
                        }}
                        className="px-3 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy Link
                      </button>
                      <button
                        onClick={() => handleDuplicateEvent(ev)}
                        className="px-3 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold"
                      >
                        Duplicate
                      </button>
                      <button
                        onClick={() => updateEvent(ev.event_id, { makeDefault: true }, `${ev.event_id} set as default landing workshop.`)}
                        className="px-3 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold"
                      >
                        Set Active Default
                      </button>
                      <button
                        onClick={() => updateEvent(ev.event_id, { isArchived: ev.is_archived ? 0 : 1 }, 'Archive state updated.')}
                        className="px-3 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-400"
                      >
                        {ev.is_archived ? 'Unarchive' : 'Archive'}
                      </button>
                      {events.length > 1 && (
                        <button
                          onClick={() => handleDeleteEvent(ev)}
                          className="px-3 py-2 border border-red-300 dark:border-red-900 rounded-lg text-xs font-semibold text-[#DC2626] inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. STUDENT REGISTRATIONS */}
          {tab === 'students' && (
            <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Search name, mobile, ID, course..."
                    className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    disabled={!selectedEventId}
                    onClick={() => setStudentModal({ mode: 'create', student: null })}
                    className="px-4 py-2 bg-[#DC2626] hover:bg-red-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Add Student
                  </button>
                  <button
                    onClick={() => downloadAuthenticatedFile('/api/admin/export/students', adminToken, 'MECI_Students.csv')}
                    className="px-4 py-2 bg-[#101014] dark:bg-white text-white dark:text-[#101014] rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-500 border-b border-slate-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-2 pr-3">ID</th>
                      <th className="py-2 pr-3">Student Name</th>
                      <th className="py-2 pr-3">Mobile</th>
                      <th className="py-2 pr-3">Course / Sem</th>
                      <th className="py-2 pr-3">Interest</th>
                      <th className="py-2 pr-3 text-right">Score</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {students.length === 0 ? (
                      <tr><td colSpan={7} className="py-8 text-center text-slate-500">No students registered for this event yet.</td></tr>
                    ) : students.map((st) => {
                      const sid = String(st.student_id);
                      return (
                        <tr key={sid}>
                          <td className="py-2.5 pr-3 font-mono tabular-nums">{sid}</td>
                          <td className="py-2.5 pr-3 font-semibold">{String(st.full_name)}</td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums">{String(st.mobile_number)}</td>
                          <td className="py-2.5 pr-3">{String(st.course)} · {String(st.semester)}</td>
                          <td className="py-2.5 pr-3">{String(st.interested_course || '—')}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            {st.percentage !== null && st.percentage !== undefined ? `${st.obtained_marks}/${st.total_marks} (${st.percentage}%)` : 'Pending'}
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap space-x-2.5">
                            <button
                              onClick={() => setStudentModal({ mode: 'edit', student: st })}
                              className="text-blue-600 hover:underline font-semibold inline-flex items-center gap-1"
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </button>
                            <button
                              onClick={() =>
                                setConfirmDialog({
                                  title: `Reset Quiz for ${String(st.full_name)}?`,
                                  message: `Clear quiz answers and score for ${sid} so they can re-attempt the workshop quiz?`,
                                  confirmLabel: 'Reset Quiz',
                                  danger: true,
                                  onConfirm: async () => {
                                    await apiRequest(`/api/admin/students/${sid}/reset-quiz`, {
                                      method: 'POST',
                                      token: adminToken,
                                    });
                                    await loadTabData();
                                    flash(`Quiz attempt reset for ${sid}.`);
                                  },
                                })
                              }
                              className="text-amber-700 dark:text-amber-400 hover:underline font-semibold"
                            >
                              Reset Quiz
                            </button>
                            <button
                              onClick={() => handleDeleteStudent(sid, String(st.full_name))}
                              className="text-[#DC2626] hover:underline font-semibold inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. QUESTION BANK (100 Bilingual Questions + Add + CSV Bulk Import + Event Link) */}
          {tab === 'questions' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Add or Edit Question */}
                <form
                  onSubmit={handleSaveQuestion}
                  className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold">
                      {editingQuestionId ? `Edit Question (${editingQuestionId})` : 'Add New Bilingual Question'}
                    </h2>
                    {editingQuestionId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingQuestionId(null);
                          setNewQ(emptyQuestionForm);
                        }}
                        className="text-xs font-semibold text-slate-500 hover:text-[#DC2626]"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      required
                      placeholder="Category"
                      value={newQ.category}
                      onChange={(e) => setNewQ({ ...newQ, category: e.target.value })}
                      className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs"
                    />
                    <select
                      value={newQ.correctOption}
                      onChange={(e) => setNewQ({ ...newQ, correctOption: e.target.value })}
                      className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs"
                    >
                      <option value="A">Correct: A</option>
                      <option value="B">Correct: B</option>
                      <option value="C">Correct: C</option>
                      <option value="D">Correct: D</option>
                    </select>
                    <select
                      value={newQ.difficulty}
                      onChange={(e) => setNewQ({ ...newQ, difficulty: e.target.value })}
                      className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                  </div>
                  <input required placeholder="Question (English)" value={newQ.questionEn} onChange={(e) => setNewQ({ ...newQ, questionEn: e.target.value })} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                  <input placeholder="Question (Hindi)" value={newQ.questionHi} onChange={(e) => setNewQ({ ...newQ, questionHi: e.target.value })} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                  <div className="grid grid-cols-2 gap-2">
                    <input required placeholder="Option A (EN)" value={newQ.optionAEn} onChange={(e) => setNewQ({ ...newQ, optionAEn: e.target.value })} className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                    <input placeholder="Option A (HI)" value={newQ.optionAHi} onChange={(e) => setNewQ({ ...newQ, optionAHi: e.target.value })} className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                    <input required placeholder="Option B (EN)" value={newQ.optionBEn} onChange={(e) => setNewQ({ ...newQ, optionBEn: e.target.value })} className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                    <input placeholder="Option B (HI)" value={newQ.optionBHi} onChange={(e) => setNewQ({ ...newQ, optionBHi: e.target.value })} className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                    <input required placeholder="Option C (EN)" value={newQ.optionCEn} onChange={(e) => setNewQ({ ...newQ, optionCEn: e.target.value })} className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                    <input placeholder="Option C (HI)" value={newQ.optionCHi} onChange={(e) => setNewQ({ ...newQ, optionCHi: e.target.value })} className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                    <input required placeholder="Option D (EN)" value={newQ.optionDEn} onChange={(e) => setNewQ({ ...newQ, optionDEn: e.target.value })} className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                    <input placeholder="Option D (HI)" value={newQ.optionDHi} onChange={(e) => setNewQ({ ...newQ, optionDHi: e.target.value })} className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input placeholder="Explanation (English)" value={newQ.explanationEn} onChange={(e) => setNewQ({ ...newQ, explanationEn: e.target.value })} className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                    <input placeholder="Explanation (Hindi)" value={newQ.explanationHi} onChange={(e) => setNewQ({ ...newQ, explanationHi: e.target.value })} className="h-9 px-2.5 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs" />
                  </div>
                  <button type="submit" className="px-4 py-2 bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold rounded-lg">
                    {editingQuestionId ? 'Update Question' : 'Save Question'}
                  </button>
                </form>

                {/* Bulk CSV Import */}
                <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold">Bulk Import Questions (CSV)</h2>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                        <FileUp className="w-3.5 h-3.5 text-[#DC2626]" />
                        <span>Upload .CSV File</span>
                        <input
                          type="file"
                          accept=".csv,text/csv"
                          onChange={(e) => {
                            handleCsvFileSelect(e.target.files?.[0] || null);
                            e.currentTarget.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => downloadAuthenticatedFile('/api/admin/export/questions', adminToken, 'MECI_QuestionBank_100.csv')}
                        className="text-xs font-semibold text-[#DC2626] hover:underline"
                      >
                        Download CSV Template
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Upload any `.csv` file or paste CSV rows below. Supports both the 17-column bilingual template and simple Excel sheets (`Category, Question, OptionA, OptionB, OptionC, OptionD, CorrectOption`).
                  </p>
                  <textarea
                    rows={6}
                    value={csvImportText}
                    onChange={(e) => setCsvImportText(e.target.value)}
                    placeholder="QuestionID,Category,QuestionEnglish,QuestionHindi,OptionAEnglish,OptionAHindi,OptionBEnglish,OptionBHindi,OptionCEnglish,OptionCHindi,OptionDEnglish,OptionDHindi,CorrectOption,ExplanationEnglish,ExplanationHindi,Difficulty,Marks"
                    className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] font-mono text-[11px]"
                  />
                  {csvImportText.trim() && (() => {
                    const preview = parseQuestionsCsv(csvImportText);
                    return (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Ready to import: <strong>{preview.rows.length}</strong> valid question(s)
                        {preview.skipped > 0 ? ` (${preview.skipped} row(s) skipped)` : ''}
                      </p>
                    );
                  })()}
                  {selectedEventId && (
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={csvAssignToEvent}
                        onChange={(e) => setCsvAssignToEvent(e.target.checked)}
                        className="accent-[#DC2626]"
                      />
                      <span>Automatically assign imported questions to active event ({selectedEventId})</span>
                    </label>
                  )}
                  <button
                    type="button"
                    disabled={!csvImportText.trim()}
                    onClick={handleBulkCsv}
                    className="px-4 py-2.5 bg-[#101014] dark:bg-white text-white dark:text-[#101014] disabled:opacity-40 text-xs font-bold rounded-lg inline-flex items-center gap-1.5 min-h-[40px]"
                  >
                    <Upload className="w-3.5 h-3.5" /> Import CSV Questions
                  </button>
                </div>
              </div>

              {/* Browse & Assign to Selected Event */}
              <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold">
                      Bilingual Question Bank ({questions.length} loaded · {linkedQIds.length} assigned to {selectedEventId})
                    </h2>
                    <p className="text-xs text-slate-500">Check/uncheck questions to include them in the active workshop quiz.</p>
                  </div>
                  <select
                    value={qCategoryFilter}
                    onChange={(e) => setQCategoryFilter(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs"
                  >
                    <option value="">All 10 Categories</option>
                    {[
                      'Computer Fundamentals', 'Artificial Intelligence', 'ChatGPT and AI Tools',
                      'MS Word', 'MS Excel', 'PowerPoint', 'Internet and Cloud Computing',
                      'Digital Literacy', 'Cyber Safety Awareness', 'Career and Digital Skills',
                    ].map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800">
                  {questions.map((q) => {
                    const qid = String(q.question_id);
                    const checked = linkedQIds.includes(qid);
                    return (
                      <div key={qid} className="py-3 flex items-start justify-between gap-4">
                        <label className="flex items-start gap-3 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleLinkQuestion(qid)}
                            className="mt-1 h-4 w-4 accent-[#DC2626]"
                          />
                          <div className="space-y-0.5">
                            <p className="text-xs font-mono text-slate-500">
                              {qid} · {String(q.category)} · {String(q.difficulty || 'Easy')} · Ans: <strong className="text-emerald-700 dark:text-emerald-400">{String(q.correct_option)}</strong>
                            </p>
                            <p className="text-sm font-semibold">{String(q.question_en)}</p>
                            <p className="text-xs text-slate-500 dark:text-zinc-400">{String(q.question_hi)}</p>
                          </div>
                        </label>
                        <div className="flex items-center gap-2 shrink-0 pt-0.5">
                          <button
                            type="button"
                            onClick={() => startEditQuestion(q)}
                            className="px-2.5 py-1.5 border border-slate-300 dark:border-zinc-700 rounded-md text-xs font-semibold text-blue-600 inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteQuestion(qid)}
                            className="px-2.5 py-1.5 border border-red-200 dark:border-red-900 rounded-md text-xs font-semibold text-[#DC2626] inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 5. LIVE WORKSHOP CONTROLLER */}
          {tab === 'live' && activeEvent && (
            <div className="space-y-6">
              {/* Primary Live State Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-bold">Workshop &amp; Registration State</h2>
                  <p className="text-xs text-slate-500">
                    Workshop: <strong>{activeEvent.workshop_status}</strong> · Registration: <strong>{activeEvent.registration_status}</strong>
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => updateEvent(activeEvent.event_id, { workshopStatus: 'LIVE' }, 'Workshop marked LIVE.')} className="py-2 px-3 bg-emerald-600 text-white rounded-lg text-xs font-bold">Start Workshop</button>
                    <button onClick={() => updateEvent(activeEvent.event_id, { workshopStatus: 'PAUSED' }, 'Workshop paused.')} className="py-2 px-3 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold">Pause Workshop</button>
                    <button onClick={() => updateEvent(activeEvent.event_id, { registrationStatus: 'OPEN' }, 'Registration opened.')} className="py-2 px-3 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold">Open Registration</button>
                    <button onClick={() => updateEvent(activeEvent.event_id, { registrationStatus: 'CLOSED' }, 'Registration closed.')} className="py-2 px-3 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold">Close Registration</button>
                    <button onClick={() => updateEvent(activeEvent.event_id, { workshopStatus: 'ENDED', quizStatus: 'CLOSED' }, 'Workshop ended.')} className="col-span-2 py-2 px-3 bg-[#101014] dark:bg-zinc-800 text-white rounded-lg text-xs font-bold">End Workshop</button>
                  </div>
                </section>

                <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-bold">Quiz Activation &amp; Certificates</h2>
                  <p className="text-xs text-slate-500">
                    Quiz: <strong>{activeEvent.quiz_status}</strong> ({activeEvent.quiz_mode}) · Certs: <strong>{activeEvent.certificate_status}</strong>
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => updateEvent(activeEvent.event_id, { quizStatus: 'ACTIVE', presenterSlide: 'QUIZ' }, 'Quiz ACTIVATED for all registered students!')}
                      className="py-2.5 px-3 bg-[#DC2626] hover:bg-red-700 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Play className="w-3.5 h-3.5" /> Launch Quiz
                    </button>
                    <button
                      onClick={() => updateEvent(activeEvent.event_id, { quizStatus: 'LOCKED' }, 'Quiz locked.')}
                      className="py-2.5 px-3 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold"
                    >
                      Lock Quiz
                    </button>
                    <button
                      onClick={() => updateEvent(activeEvent.event_id, { leaderboardFinalized: true, presenterSlide: 'LEADERBOARD' }, 'Leaderboard finalized & Top-3 Achievement certificates issued!')}
                      className="py-2 px-3 border border-[#D4AF37] text-amber-800 dark:text-[#D4AF37] rounded-lg text-xs font-bold"
                    >
                      Finalize Leaderboard
                    </button>
                    <button
                      onClick={() => updateEvent(activeEvent.event_id, { certificateStatus: 'RELEASED', reviewReleased: true, presenterSlide: 'CERTIFICATES' }, 'Certificates & Answer Review released!')}
                      className="py-2 px-3 border border-emerald-600 text-emerald-700 dark:text-emerald-400 rounded-lg text-xs font-bold"
                    >
                      Release Certificates
                    </button>
                  </div>
                </section>

                <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-bold">Remote Projector Slide Control</h2>
                  <p className="text-xs text-slate-500">Current Slide: <strong className="font-mono">{activeEvent.presenter_slide}</strong></p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'WELCOME', label: 'Welcome & QR' },
                      { id: 'POLL', label: 'Live Poll Chart' },
                      { id: 'QUIZ', label: 'Live Quiz' },
                      { id: 'LEADERBOARD', label: 'Leaderboard' },
                      { id: 'CERTIFICATES', label: 'Certificate Slide' },
                      { id: 'ADMISSION', label: 'Admission Offer' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        onClick={() => updateEvent(activeEvent.event_id, { presenterSlide: s.id }, `Projector switched to ${s.label}.`)}
                        className={`py-2 px-2.5 rounded-lg text-xs font-semibold border ${
                          activeEvent.presenter_slide === s.id
                            ? 'bg-[#DC2626] text-white border-[#DC2626]'
                            : 'border-slate-300 dark:border-zinc-700'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                    <button
                      onClick={() =>
                        updateEvent(
                          activeEvent.event_id,
                          { presenterSlide: 'COUNTDOWN', countdownEndIso: new Date(Date.now() + 5 * 60_000).toISOString() },
                          '5-minute countdown started on Projector.'
                        )
                      }
                      className="col-span-2 py-2 px-2.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-zinc-700"
                    >
                      Start 5-Min Projector Countdown
                    </button>
                  </div>
                </section>
              </div>

              {/* Mode 1 Instructor-Controlled Question Release Deck */}
              <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold">Mode 1 (Instructor-Controlled) vs Mode 2 (Independent Quiz)</h2>
                    <p className="text-xs text-slate-500">Switch quiz delivery mode or step through individual live questions with answer stats &amp; explanations.</p>
                  </div>
                  <div className="inline-flex rounded-lg border border-slate-300 dark:border-zinc-700 p-0.5">
                    <button
                      onClick={() => updateEvent(activeEvent.event_id, { quizMode: 'INDEPENDENT' }, 'Switched to Mode 2: Independent Timed Quiz.')}
                      className={`px-3 py-1.5 text-xs font-bold rounded-md ${activeEvent.quiz_mode === 'INDEPENDENT' ? 'bg-[#101014] text-white' : ''}`}
                    >
                      Mode 2: Independent
                    </button>
                    <button
                      onClick={() => updateEvent(activeEvent.event_id, { quizMode: 'INSTRUCTOR' }, 'Switched to Mode 1: Instructor-Controlled Live Questions.')}
                      className={`px-3 py-1.5 text-xs font-bold rounded-md ${activeEvent.quiz_mode === 'INSTRUCTOR' ? 'bg-[#DC2626] text-white' : ''}`}
                    >
                      Mode 1: Instructor-Controlled
                    </button>
                  </div>
                </div>

                {activeEvent.quiz_mode === 'INSTRUCTOR' && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
                    <span className="text-xs font-mono font-bold">
                      Active Live Q: #{activeEvent.active_question_order || 0} / {activeEvent.total_questions}
                    </span>
                    <button
                      onClick={() =>
                        updateEvent(
                          activeEvent.event_id,
                          {
                            quizStatus: 'ACTIVE',
                            presenterSlide: 'QUIZ',
                            activeQuestionOrder: Math.min(activeEvent.total_questions, (activeEvent.active_question_order || 0) + 1),
                            revealActiveAnswer: 0,
                          },
                          'Released next live question to phones & projector.'
                        )
                      }
                      className="px-4 py-2 bg-[#DC2626] text-white text-xs font-bold rounded-lg"
                    >
                      Release Next Question
                    </button>
                    <button
                      onClick={() => updateEvent(activeEvent.event_id, { revealActiveAnswer: 1 }, 'Revealed correct answer & bilingual explanation!')}
                      className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-lg"
                    >
                      Reveal Answer &amp; Explanation
                    </button>
                  </div>
                )}
              </section>

              {/* Launch Live Poll */}
              <section className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold">Launch Live Audience Poll</h2>
                <form onSubmit={handleLaunchPoll} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-6 space-y-2">
                    <input
                      required
                      value={newPoll.question}
                      onChange={(e) => setNewPoll({ ...newPoll, question: e.target.value })}
                      placeholder="Poll Question"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-sm"
                    />
                    <textarea
                      rows={4}
                      value={newPoll.optionsText}
                      onChange={(e) => setNewPoll({ ...newPoll, optionsText: e.target.value })}
                      placeholder="One option per line"
                      className="w-full p-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs"
                    />
                    <button type="submit" className="px-5 py-2.5 bg-[#DC2626] text-white text-xs font-bold rounded-lg">
                      Launch Poll on Phones &amp; Projector
                    </button>
                  </div>

                  <div className="lg:col-span-6 space-y-2">
                    <p className="text-xs font-semibold text-slate-500">Event Polls ({polls.length})</p>
                    {polls.map((p) => (
                      <div key={String(p.poll_id)} className="p-3 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs flex items-center justify-between gap-3">
                        <div>
                          <p className="font-bold">{String(p.poll_question)}</p>
                          <p className="text-slate-500">{String(p.status)} · {String(p.totalVotes)} votes</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {p.status === 'OPEN' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/admin/polls/${p.poll_id}/close`, { method: 'POST', token: adminToken });
                                await loadTabData();
                                flash('Live poll closed.');
                              }}
                              className="px-3 py-1.5 border border-slate-300 dark:border-zinc-700 rounded font-semibold"
                            >
                              Close Poll
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeletePoll(String(p.poll_id), String(p.poll_question))}
                            className="px-2.5 py-1.5 border border-red-200 dark:border-red-900 rounded font-semibold text-[#DC2626] inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </form>
              </section>
            </div>
          )}

          {/* 6. QUIZ MANAGEMENT */}
          {tab === 'quiz' && activeEvent && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                updateEvent(
                  activeEvent.event_id,
                  {
                    totalQuestions: Number(fd.get('totalQuestions')),
                    marksPerQuestion: Number(fd.get('marksPerQuestion')),
                    negativeMarking: Number(fd.get('negativeMarking')),
                    passingPercentage: Number(fd.get('passingPercentage')),
                    quizDurationMinutes: Number(fd.get('quizDurationMinutes')),
                    questionTimerSeconds: Number(fd.get('questionTimerSeconds')),
                    excellenceThreshold: Number(fd.get('excellenceThreshold')),
                    certificateStatus: String(fd.get('certificateStatus')),
                    reviewReleased: fd.get('reviewReleased') === 'on',
                  },
                  'Quiz rules and certificate eligibility saved.'
                );
              }}
              className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-5 max-w-3xl"
            >
              <h2 className="text-base font-bold">Quiz Configuration for {activeEvent.event_id}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold mb-1">Total Questions</label>
                  <input name="totalQuestions" type="number" min={1} max={100} defaultValue={activeEvent.total_questions} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Marks per Question</label>
                  <input name="marksPerQuestion" type="number" step="0.5" min={0.5} defaultValue={activeEvent.marks_per_question} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Negative Marking (0 = Disabled)</label>
                  <input name="negativeMarking" type="number" step="0.25" min={0} defaultValue={activeEvent.negative_marking} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Passing Percentage (%)</label>
                  <input name="passingPercentage" type="number" min={0} max={100} defaultValue={activeEvent.passing_percentage} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Total Quiz Duration (Minutes)</label>
                  <input name="quizDurationMinutes" type="number" min={1} max={120} defaultValue={activeEvent.quiz_duration_minutes} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Per-Question Timer (Seconds)</label>
                  <input name="questionTimerSeconds" type="number" min={10} max={300} defaultValue={activeEvent.question_timer_seconds} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Certificate of Excellence Threshold (%)</label>
                  <input name="excellenceThreshold" type="number" min={50} max={100} defaultValue={activeEvent.excellence_threshold} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Certificate Release Policy</label>
                  <select name="certificateStatus" defaultValue={activeEvent.certificate_status} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]">
                    <option value="AUTO">AUTO (Immediate after submission)</option>
                    <option value="RELEASED">RELEASED (All certificates unlocked)</option>
                    <option value="HOLD">HOLD (Wait for instructor release)</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input name="reviewReleased" type="checkbox" defaultChecked={activeEvent.review_released === 1} className="accent-[#DC2626]" />
                <span>Allow students to review correct answers &amp; explanations after submission</span>
              </label>
              <button type="submit" className="px-6 py-2.5 bg-[#DC2626] text-white text-xs font-bold rounded-lg">
                Save Quiz Settings
              </button>
            </form>
          )}

          {/* 7. RESULTS */}
          {tab === 'results' && (
            <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-bold">Quiz Submissions &amp; Scores ({results.length})</h2>
                <div className="flex gap-2">
                  <button
                    onClick={() => downloadAuthenticatedFile('/api/admin/export/results', adminToken, 'MECI_Quiz_Results.csv')}
                    className="px-3.5 py-2 border border-slate-300 dark:border-zinc-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                  <button
                    onClick={() =>
                      generateAdminSummaryPdf(
                        `MECI Quiz Results - ${selectedEventId}`,
                        `Marvellous Education Computer Institute · Exported ${new Date().toLocaleDateString()}`,
                        ['Rank', 'Student ID', 'Name', 'Score', 'Percent', 'Time(s)', 'Category'],
                        results.map((r) => [
                          String(r.rank_num ?? '-'),
                          String(r.student_id),
                          String(r.full_name),
                          `${r.obtained_marks}/${r.total_marks}`,
                          `${r.percentage}%`,
                          String(r.time_taken_seconds),
                          String(r.performance),
                        ])
                      )
                    }
                    className="px-3.5 py-2 bg-[#DC2626] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Export PDF Report
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-500 border-b border-slate-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-2 pr-3">Rank</th>
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3">Correct / Wrong</th>
                      <th className="py-2 pr-3 text-right">Marks</th>
                      <th className="py-2 pr-3 text-right">%</th>
                      <th className="py-2 pr-3 text-right">Time</th>
                      <th className="py-2 pr-3">Performance</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {results.length === 0 ? (
                      <tr><td colSpan={8} className="py-8 text-center text-slate-500">No quiz submissions yet.</td></tr>
                    ) : results.map((r) => (
                      <tr key={String(r.submission_id)}>
                        <td className="py-2.5 pr-3 font-mono font-bold tabular-nums">#{String(r.rank_num ?? '-')}</td>
                        <td className="py-2.5 pr-3 font-semibold">{String(r.full_name)} <span className="text-slate-400 font-mono">({String(r.student_id)})</span></td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums">{String(r.correct)} / {String(r.incorrect)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{String(r.obtained_marks)}/{String(r.total_marks)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono font-bold tabular-nums">{String(r.percentage)}%</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{String(r.time_taken_seconds)}s</td>
                        <td className="py-2.5 pr-3 font-semibold">{String(r.performance)}</td>
                        <td className="py-2.5 text-right">
                          <button
                            onClick={() => handleDeleteResult(String(r.submission_id), String(r.full_name))}
                            className="text-[#DC2626] hover:underline font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8. LEADERBOARD */}
          {tab === 'leaderboard' && activeEvent && (
            <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold">Top 10 Leaderboard ({activeEvent.event_id})</h2>
                  <p className="text-xs text-slate-500">
                    Status: <strong>{activeEvent.leaderboard_finalized ? 'FINALIZED (Top 3 Certificates Issued)' : 'LIVE PREVIEW'}</strong>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => updateEvent(activeEvent.event_id, { leaderboardFinalized: true }, 'Leaderboard finalized and Top-3 Certificates of Achievement issued!')}
                    className="px-4 py-2 bg-[#DC2626] text-white text-xs font-bold rounded-lg"
                  >
                    Finalize Leaderboard &amp; Issue Top-3
                  </button>
                  <button
                    onClick={() => {
                      updateEvent(activeEvent.event_id, { presenterSlide: 'LEADERBOARD' });
                      onNavigate(`/presenter/${activeEvent.event_id}`);
                    }}
                    className="px-4 py-2 border border-slate-300 dark:border-zinc-700 text-xs font-semibold rounded-lg"
                  >
                    Display on Projector
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {leaderboard.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center">No participants ranked yet.</p>
                ) : leaderboard.map((row) => (
                  <div key={row.rank} className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-extrabold text-sm text-[#DC2626] w-8 tabular-nums">#{row.rank}</span>
                      <span className="font-bold text-sm">{row.alias}</span>
                    </div>
                    <div className="font-mono text-xs tabular-nums flex items-center gap-4">
                      <span>{row.score}/{row.totalMarks} ({row.percentage}%)</span>
                      <span className="text-slate-500">{row.timeTakenSeconds}s</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. CERTIFICATES */}
          {tab === 'certificates' && (
            <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold">Issued Certificates ({certificates.length})</h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    One-click issue automatically awards Participation, Excellence, and Top-3 Achievement certificates without duplicates.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={bulkIssueMode}
                    onChange={(e) =>
                      setBulkIssueMode(e.target.value === 'ALL_REGISTERED' ? 'ALL_REGISTERED' : 'SUBMITTED')
                    }
                    className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs font-medium"
                  >
                    <option value="SUBMITTED">Quiz Submitted Only</option>
                    <option value="ALL_REGISTERED">All Registered Students</option>
                  </select>
                  <button
                    type="button"
                    disabled={!selectedEventId || bulkIssuing}
                    onClick={handleBulkIssueCertificates}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 min-h-[36px] whitespace-nowrap"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>{bulkIssuing ? 'Issuing All...' : 'One-Click Issue All'}</span>
                  </button>
                  <button
                    disabled={!selectedEventId}
                    onClick={() => setCertModal({ mode: 'create', certificate: null })}
                    className="px-4 py-2 bg-[#DC2626] hover:bg-red-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 min-h-[36px] whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" /> Issue Single
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-500 border-b border-slate-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-2 pr-3">Certificate ID</th>
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Issue Date</th>
                      <th className="py-2 pr-3 text-right">Downloads</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {certificates.length === 0 ? (
                      <tr><td colSpan={7} className="py-8 text-center text-slate-500">No certificates issued for this event yet.</td></tr>
                    ) : certificates.map((c) => (
                      <tr key={c.certificate_id}>
                        <td className="py-2.5 pr-3 font-mono font-semibold tabular-nums">{c.certificate_id}</td>
                        <td className="py-2.5 pr-3 font-semibold">{c.student_name}</td>
                        <td className="py-2.5 pr-3">{c.certificate_type}</td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums">{c.issue_date}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{c.download_request_count}</td>
                        <td className={`py-2.5 pr-3 font-bold ${c.certificate_status === 'VALID' ? 'text-emerald-600' : 'text-[#DC2626]'}`}>
                          {c.certificate_status}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap space-x-2.5">
                          <button
                            onClick={() => setCertModal({ mode: 'edit', certificate: c })}
                            className="text-blue-600 hover:underline font-semibold inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                          <button
                            onClick={() => {
                              navigator.clipboard?.writeText(
                                buildPublicAppUrl(
                                  `/verify?token=${encodeURIComponent(c.verification_token)}`,
                                  settingsForm?.gasWebhookUrl
                                )
                              );
                              flash(`Verification URL copied for ${c.certificate_id}.`);
                            }}
                            className="text-slate-700 dark:text-zinc-300 hover:underline font-semibold"
                          >
                            Copy Link
                          </button>
                          <button
                            onClick={async () => {
                              const nextStatus = c.certificate_status === 'VALID' ? 'REVOKED' : 'VALID';
                              await apiRequest(`/api/admin/certificates/${c.certificate_id}/status`, {
                                method: 'PATCH',
                                token: adminToken,
                                body: { status: nextStatus },
                              });
                              await loadTabData();
                              flash(`Certificate ${c.certificate_id} marked ${nextStatus}.`);
                            }}
                            className="text-amber-700 dark:text-amber-400 hover:underline font-semibold"
                          >
                            {c.certificate_status === 'VALID' ? 'Revoke' : 'Restore'}
                          </button>
                          <button
                            onClick={() => handleDeleteCertificate(c.certificate_id, c.student_name)}
                            className="text-[#DC2626] hover:underline font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 10. ADMISSION LEADS */}
          {tab === 'leads' && (
            <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-bold">Admission Enquiries &amp; Free Demo Class Bookings ({leads.length})</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setLeadModal({ mode: 'create', lead: null })}
                    className="px-4 py-2 bg-[#DC2626] hover:bg-red-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Lead
                  </button>
                  <button
                    onClick={() => downloadAuthenticatedFile('/api/admin/export/leads', adminToken, 'MECI_Admission_Leads.csv')}
                    className="px-3.5 py-2 bg-[#101014] dark:bg-white text-white dark:text-[#101014] rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-500 border-b border-slate-200 dark:border-zinc-800">
                    <tr>
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3">Mobile</th>
                      <th className="py-2 pr-3">Course</th>
                      <th className="py-2 pr-3">Demo Date</th>
                      <th className="py-2 pr-3">Lead Status</th>
                      <th className="py-2 pr-3">Remarks</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {leads.length === 0 ? (
                      <tr><td colSpan={7} className="py-8 text-center text-slate-500">No admission enquiries yet.</td></tr>
                    ) : leads.map((ld) => {
                      const id = String(ld.lead_id);
                      return (
                        <tr key={id}>
                          <td className="py-2.5 pr-3 font-semibold">{String(ld.student_name)}</td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums">{String(ld.mobile)}</td>
                          <td className="py-2.5 pr-3 font-semibold text-[#DC2626]">{String(ld.interested_course)}</td>
                          <td className="py-2.5 pr-3 font-mono">{String(ld.demo_class_date || '—')}</td>
                          <td className="py-2.5 pr-3">
                            <select
                              value={String(ld.lead_status)}
                              onChange={async (e) => {
                                await apiRequest(`/api/admin/leads/${id}`, {
                                  method: 'PATCH',
                                  token: adminToken,
                                  body: { leadStatus: e.target.value, followUpDate: ld.follow_up_date || '', remarks: ld.remarks || '' },
                                });
                                await loadTabData();
                                await loadCoreData();
                                flash('Lead status updated.');
                              }}
                              className="h-8 px-2 rounded border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs"
                            >
                              {['NEW', 'CONTACTED', 'DEMO_SCHEDULED', 'CONVERTED', 'CLOSED'].map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600 dark:text-zinc-400 max-w-[200px] truncate">{String(ld.remarks || '—')}</td>
                          <td className="py-2.5 text-right whitespace-nowrap space-x-2.5">
                            <button
                              onClick={() => setLeadModal({ mode: 'edit', lead: ld })}
                              className="text-blue-600 hover:underline font-semibold inline-flex items-center gap-1"
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </button>
                            <button
                              onClick={() => handleDeleteLead(id, String(ld.student_name))}
                              className="text-[#DC2626] hover:underline font-semibold inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 11. ANALYTICS (All 6 Chart.js Charts) */}
          {tab === 'analytics' && (
            overview ? (
              <AdminAnalyticsCharts charts={overview.charts} />
            ) : (
              <div className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-600 dark:text-zinc-300">
                  Loading live analytics charts...
                </p>
                <button
                  type="button"
                  onClick={loadCoreData}
                  className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold"
                >
                  Refresh Analytics
                </button>
              </div>
            )
          )}

          {/* 12. GOOGLE SHEETS CONNECTION & CSV EXPORTS */}
          {tab === 'reports' && (
            <div className="space-y-6">
              <GoogleSheetsPanel
                adminToken={adminToken}
                settings={settingsForm}
                onSettingsUpdated={loadCoreData}
                onFlash={flash}
                onError={setErrorMsg}
                onAskConfirm={setConfirmDialog}
              />

              <section className="max-w-4xl bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Database className="w-5 h-5 text-[#DC2626]" /> Download CSV &amp; Backups
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <button
                    onClick={() => downloadAuthenticatedFile('/api/admin/export/students', adminToken, 'MECI_Students.csv')}
                    className="p-3 rounded-lg border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] text-xs font-semibold text-left"
                  >
                    Students CSV
                  </button>
                  <button
                    onClick={() => downloadAuthenticatedFile('/api/admin/export/results', adminToken, 'MECI_Quiz_Results.csv')}
                    className="p-3 rounded-lg border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] text-xs font-semibold text-left"
                  >
                    Quiz Results CSV
                  </button>
                  <button
                    onClick={() => downloadAuthenticatedFile('/api/admin/export/leads', adminToken, 'MECI_Admission_Leads.csv')}
                    className="p-3 rounded-lg border border-slate-300 dark:border-zinc-700 hover:border-[#DC2626] text-xs font-semibold text-left"
                  >
                    Admission Leads CSV
                  </button>
                  <button
                    onClick={() => downloadAuthenticatedFile('/api/admin/export/backup', adminToken, 'MECI_Full_Backup.json')}
                    className="p-3 rounded-lg bg-[#101014] dark:bg-white text-white dark:text-[#101014] text-xs font-bold text-left"
                  >
                    Full JSON Backup
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* 13. SETTINGS (Branding Uploads, Fees, Privacy, Google Sheets Webhook) */}
          {tab === 'settings' && settingsForm && (
            <form
              onSubmit={handleSaveSettings}
              className="bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-6 max-w-4xl"
            >
              <h2 className="text-base font-bold">Institute Branding, Course Pricing &amp; Google Sheets Integration</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold mb-1">Institute Name</label>
                  <input value={settingsForm.instituteName} onChange={(e) => setSettingsForm({ ...settingsForm, instituteName: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Location</label>
                  <input value={settingsForm.location} onChange={(e) => setSettingsForm({ ...settingsForm, location: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Director Name (on Certificate)</label>
                  <input value={settingsForm.directorName} onChange={(e) => setSettingsForm({ ...settingsForm, directorName: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Phone Number</label>
                  <input value={settingsForm.phone} onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">WhatsApp Number (with 91 prefix)</label>
                  <input value={settingsForm.whatsapp} onChange={(e) => setSettingsForm({ ...settingsForm, whatsapp: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Official Website URL</label>
                  <input value={settingsForm.websiteUrl} onChange={(e) => setSettingsForm({ ...settingsForm, websiteUrl: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Featured Course Title</label>
                  <input value={settingsForm.featuredCourseName} onChange={(e) => setSettingsForm({ ...settingsForm, featuredCourseName: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014]" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">One-Time ₹</label>
                    <input value={settingsForm.featuredCourseOneTimeFee} onChange={(e) => setSettingsForm({ ...settingsForm, featuredCourseOneTimeFee: e.target.value })} className="w-full h-10 px-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] font-mono" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Monthly ₹</label>
                    <input value={settingsForm.featuredCourseMonthlyFee} onChange={(e) => setSettingsForm({ ...settingsForm, featuredCourseMonthlyFee: e.target.value })} className="w-full h-10 px-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] font-mono" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">Months</label>
                    <input value={settingsForm.featuredCourseMonths} onChange={(e) => setSettingsForm({ ...settingsForm, featuredCourseMonths: e.target.value })} className="w-full h-10 px-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] font-mono" />
                  </div>
                </div>
              </div>

              {/* Upload Logo, Director Photo, Director Signature, Institute Seal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100 dark:border-zinc-800">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Institute Logo</label>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleImageUpload('logoDataUrl', e.target.files?.[0] || null)} className="text-xs w-full" />
                  <img src={settingsForm.logoDataUrl || DEFAULT_LOGO_URL} alt="Logo Preview" className="mt-2 h-14 w-14 rounded-full object-contain border bg-white p-0.5" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Director / Speaker Photo</label>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleImageUpload('directorPhotoDataUrl', e.target.files?.[0] || null)} className="text-xs w-full" />
                  <img src={settingsForm.directorPhotoDataUrl || DEFAULT_DIRECTOR_PHOTO_URL} alt="Director Photo Preview" className="mt-2 h-14 w-14 rounded-full object-cover object-top border" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Director Signature (PNG)</label>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleImageUpload('signatureDataUrl', e.target.files?.[0] || null)} className="text-xs w-full" />
                  <img src={settingsForm.signatureDataUrl || DEFAULT_SIGNATURE_URL} alt="Signature Preview" className="mt-2 h-12 rounded border bg-white p-1 object-contain" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">Institute Seal (Optional)</label>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleImageUpload('sealDataUrl', e.target.files?.[0] || null)} className="text-xs w-full" />
                  {settingsForm.sealDataUrl && <img src={settingsForm.sealDataUrl} alt="Seal Preview" className="mt-2 h-12 rounded border bg-white p-1" />}
                </div>
              </div>

              {/* Google Apps Script Sync Webhook + Privacy Notice */}
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-zinc-800">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Google Apps Script Web App URL (Optional Real-Time Sync to Google Sheets)
                  </label>
                  <input
                    value={settingsForm.gasWebhookUrl || ''}
                    onChange={(e) => setSettingsForm({ ...settingsForm, gasWebhookUrl: e.target.value })}
                    placeholder="https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Update Admin Login Password (Optional · Syncs to Google Sheet <span className="font-mono">Settings → AdminPassword</span>)
                  </label>
                  <input
                    type="password"
                    value={newAdminPassword}
                    onChange={(e) => setNewAdminPassword(e.target.value)}
                    placeholder="Leave blank to keep current password (min 8 chars to update)"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Workshop Privacy Notice</label>
                  <textarea
                    rows={3}
                    value={settingsForm.privacyNotice}
                    onChange={(e) => setSettingsForm({ ...settingsForm, privacyNotice: e.target.value })}
                    className="w-full p-3 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#101014] text-xs"
                  />
                </div>
              </div>

              <button type="submit" className="px-6 py-3 bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold rounded-xl inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> Save All Settings
              </button>
            </form>
          )}
        </main>
      </div>

      {/* Event QR Modal with PNG Download */}
      {qrModal && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-white dark:bg-[#18181E] border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 text-center space-y-4">
            <h3 className="text-base font-extrabold">Workshop QR Code · {qrModal.eventId}</h3>
            <img src={qrModal.png} alt="Event QR Code" className="w-60 h-60 mx-auto rounded-xl border border-slate-200" />
            <p className="text-xs font-mono text-slate-500 break-all">{qrModal.url}</p>
            <div className="flex gap-2">
              <a
                href={qrModal.png}
                download={`MECI_QR_${qrModal.eventId}.png`}
                className="flex-1 py-2.5 bg-[#DC2626] text-white text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Download PNG
              </a>
              <button
                onClick={() => setQrModal(null)}
                className="flex-1 py-2.5 border border-slate-300 dark:border-zinc-700 text-xs font-semibold rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CRUD Modals & Destructive Action Confirmation */}
      {editingEvent && (
        <EditEventModal
          event={editingEvent}
          onClose={() => setEditingEvent(null)}
          onSave={async (eventId, patch) => {
            await updateEvent(eventId, patch, `Workshop ${eventId} updated.`);
          }}
        />
      )}

      {studentModal && (
        <StudentFormModal
          mode={studentModal.mode}
          eventId={selectedEventId}
          defaultInstitution={activeEvent?.institution_name || ''}
          student={studentModal.student}
          onClose={() => setStudentModal(null)}
          onSave={handleSaveStudent}
        />
      )}

      {certModal && (
        <CertificateFormModal
          mode={certModal.mode}
          eventId={selectedEventId}
          students={students}
          certificate={certModal.certificate}
          onClose={() => setCertModal(null)}
          onSave={handleSaveCertificate}
        />
      )}

      {leadModal && (
        <LeadFormModal
          mode={leadModal.mode}
          eventId={selectedEventId}
          lead={leadModal.lead}
          onClose={() => setLeadModal(null)}
          onSave={handleSaveLead}
        />
      )}

      <ConfirmDialogModal config={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </div>
  );
}
