import { useCallback, useEffect, useState } from 'react';
import { Lang, PublicSettings, WorkshopEvent } from './types';
import { apiRequest } from './utils/api';
import { getCurrentRoutePath, navigateToRoute } from './utils/routing';
import { LandingPage } from './components/LandingPage';
import { RegistrationForm } from './components/RegistrationForm';
import { ParticipantDashboard } from './components/ParticipantDashboard';
import { QuizEngine } from './components/QuizEngine';
import { ResultPage } from './components/ResultPage';
import { VerifyCertificatePage } from './components/VerifyCertificatePage';
import { ProjectorMode } from './components/ProjectorMode';
import { AdminDashboard } from './components/AdminDashboard';
import { PublicLeaderboardPage } from './components/PublicLeaderboardPage';

interface StudentSessionState {
  token: string;
  studentId: string;
  eventId: string;
  fullName: string;
}

type StudentView = 'LANDING' | 'REGISTER' | 'DASHBOARD' | 'QUIZ' | 'RESULT';

export default function App() {
  const [routePath, setRoutePath] = useState(() => getCurrentRoutePath());
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('meci_lang') === 'hi' ? 'hi' : 'en'));
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('meci_theme') === 'dark');

  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [event, setEvent] = useState<WorkshopEvent | null>(null);
  const [activeEvents, setActiveEvents] = useState<
    Array<{
      event_id: string;
      event_name: string;
      institution_name: string;
      event_date: string;
      workshop_status: string;
      registration_status: string;
    }>
  >([]);

  // Auth tokens kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState('');
  const [studentSession, setStudentSession] = useState<StudentSessionState | null>(null);
  const [studentView, setStudentView] = useState<StudentView>('LANDING');

  // Sync theme on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('meci_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('meci_lang', lang);
  }, [lang]);

  // Listen to browser back/forward SPA navigation (History API + Hash routing for GitHub Pages)
  useEffect(() => {
    const onRouteChange = () => setRoutePath(getCurrentRoutePath());
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  const navigate = useCallback((path: string) => {
    navigateToRoute(path);
    setRoutePath(path.startsWith('/') ? path : `/${path}`);
    window.scrollTo({ top: 0 });
  }, []);

  // Parse path & optional eventId
  const parsedUrl = new URL(routePath, window.location.origin);
  const pathname = parsedUrl.pathname;
  const queryEventId = parsedUrl.searchParams.get('eventId') || parsedUrl.searchParams.get('event') || '';
  const pathEventMatch = pathname.match(/^\/event\/([^/]+)/);
  const presenterMatch = pathname.match(/^\/presenter(?:\/([^/]+))?/);
  const leaderboardMatch = pathname.match(/^\/leaderboard(?:\/([^/]+))?/);
  const requestedEventId = pathEventMatch ? decodeURIComponent(pathEventMatch[1]) : queryEventId;

  const loadBootstrap = useCallback(async (evId = '') => {
    try {
      const url = evId ? `/api/public/bootstrap?eventId=${encodeURIComponent(evId)}` : '/api/public/bootstrap';
      const res = await apiRequest<{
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
      }>(url);
      setSettings(res.settings);
      setEvent(res.event);
      setActiveEvents(res.activeEvents);
    } catch {
      // retry silently on next interaction
    }
  }, []);

  useEffect(() => {
    loadBootstrap(requestedEventId);
  }, [loadBootstrap, requestedEventId]);

  // Route 1: Admin Dashboard (/admin)
  if (pathname.startsWith('/admin')) {
    return (
      <AdminDashboard
        adminToken={adminToken}
        setAdminToken={setAdminToken}
        onNavigate={navigate}
      />
    );
  }

  // Route 2: Projector Presentation Mode (/presenter or /presenter/:eventId)
  if (presenterMatch) {
    const targetEvId = presenterMatch[1]
      ? decodeURIComponent(presenterMatch[1])
      : event?.event_id || activeEvents[0]?.event_id || '';
    return <ProjectorMode eventId={targetEvId} onExit={() => navigate('/')} />;
  }

  // Route 3: Live Public Leaderboard (/leaderboard or /leaderboard/:eventId)
  if (leaderboardMatch) {
    if (!settings) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#101014]">
          <p className="text-sm text-slate-500">Loading live leaderboard...</p>
        </div>
      );
    }
    const initialScope = leaderboardMatch[1] ? decodeURIComponent(leaderboardMatch[1]) : 'ALL';
    return (
      <PublicLeaderboardPage
        lang={lang}
        setLang={setLang}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        settings={settings}
        activeEvents={activeEvents}
        initialEventId={initialScope}
        onSelectScope={(scopeEventId) => {
          navigate(scopeEventId === 'ALL' ? '/leaderboard' : `/leaderboard/${encodeURIComponent(scopeEventId)}`);
        }}
        onStartParticipate={(evId) => {
          if (evId) {
            navigate(`/event/${encodeURIComponent(evId)}`);
          } else {
            navigate('/');
          }
          setStudentView('REGISTER');
        }}
        onNavigate={navigate}
      />
    );
  }

  // Route 4: Public Certificate Verification (/verify or /verify-certificate)
  if (pathname.startsWith('/verify')) {
    const token = parsedUrl.searchParams.get('token') || '';
    if (!settings) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#101014]">
          <p className="text-sm text-slate-500">Loading certificate verifier...</p>
        </div>
      );
    }
    return (
      <VerifyCertificatePage
        lang={lang}
        settings={settings}
        initialToken={token}
        onBack={() => navigate('/')}
      />
    );
  }

  if (!settings) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#101014]">
        <p className="text-sm font-medium text-slate-500">Loading MECI Skill Challenge...</p>
      </div>
    );
  }

  // Route 4: Participant Student Experience (Landing -> Register -> Dashboard -> Quiz -> Result)
  if (studentSession && studentView === 'QUIZ') {
    return (
      <QuizEngine
        lang={lang}
        setLang={setLang}
        studentToken={studentSession.token}
        eventId={studentSession.eventId}
        studentId={studentSession.studentId}
        onSubmitted={() => setStudentView('RESULT')}
        onExit={() => setStudentView('DASHBOARD')}
      />
    );
  }

  if (studentSession && studentView === 'RESULT') {
    return (
      <ResultPage
        lang={lang}
        setLang={setLang}
        studentToken={studentSession.token}
        onBackToDashboard={() => setStudentView('DASHBOARD')}
        onOpenFullLeaderboard={() =>
          navigate(`/leaderboard/${encodeURIComponent(studentSession.eventId)}`)
        }
      />
    );
  }

  if (studentSession && studentView === 'DASHBOARD') {
    return (
      <ParticipantDashboard
        lang={lang}
        setLang={setLang}
        studentToken={studentSession.token}
        onStartQuiz={() => setStudentView('QUIZ')}
        onOpenResults={() => setStudentView('RESULT')}
        onSignOut={() => {
          setStudentSession(null);
          setStudentView('LANDING');
          loadBootstrap(requestedEventId);
        }}
      />
    );
  }

  if (studentView === 'REGISTER' && event) {
    return (
      <RegistrationForm
        lang={lang}
        setLang={setLang}
        settings={settings}
        event={event}
        onBack={() => setStudentView('LANDING')}
        onRegistered={(payload) => {
          setStudentSession(payload);
          setStudentView('DASHBOARD');
        }}
      />
    );
  }

  return (
    <LandingPage
      lang={lang}
      setLang={setLang}
      darkMode={darkMode}
      setDarkMode={setDarkMode}
      settings={settings}
      event={event}
      activeEvents={activeEvents}
      onSelectEvent={(evId) => {
        navigate(`/event/${encodeURIComponent(evId)}`);
      }}
      onStartRegister={() => setStudentView('REGISTER')}
      onResumeSuccess={(payload) => {
        setStudentSession(payload);
        setStudentView('DASHBOARD');
      }}
      onNavigate={navigate}
    />
  );
}
