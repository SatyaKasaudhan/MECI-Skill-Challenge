import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Lang, PublicSettings, WorkshopEvent } from './types';
import { apiRequest } from './utils/api';
import { extractGasUrlFromLocation, getCurrentRoutePath, navigateToRoute } from './utils/routing';
import { registerExternalGasWebhookUrl } from './utils/staticApiEngine';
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
    const gasFromQr = extractGasUrlFromLocation(routePath);
    if (gasFromQr) {
      registerExternalGasWebhookUrl(gasFromQr);
    }
    loadBootstrap(requestedEventId);
  }, [loadBootstrap, requestedEventId, routePath]);

  // Keep Landing page live (event status, new live workshops & participant counts)
  useEffect(() => {
    if (studentView !== 'LANDING') return;
    if (pathname !== '/' && !pathname.startsWith('/event/')) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadBootstrap(requestedEventId);
      }
    }, 10_000);
    return () => clearInterval(id);
  }, [studentView, pathname, requestedEventId, loadBootstrap]);

  const renderScreen = () => {
    // Route 1: Admin Dashboard (/admin)
    if (pathname.startsWith('/admin')) {
      return {
        key: 'admin',
        node: (
          <AdminDashboard
            adminToken={adminToken}
            setAdminToken={setAdminToken}
            onNavigate={navigate}
          />
        ),
      };
    }

    // Route 2: Projector Presentation Mode (/presenter or /presenter/:eventId) — Admin-only access
    if (presenterMatch) {
      if (!adminToken) {
        return {
          key: 'admin-for-presenter',
          node: (
            <AdminDashboard
              adminToken={adminToken}
              setAdminToken={setAdminToken}
              onNavigate={navigate}
            />
          ),
        };
      }
      const targetEvId = presenterMatch[1]
        ? decodeURIComponent(presenterMatch[1])
        : event?.event_id || activeEvents[0]?.event_id || '';
      return {
        key: `presenter-${targetEvId}`,
        node: <ProjectorMode eventId={targetEvId} onExit={() => navigate('/admin')} />,
      };
    }

    // Route 3: Live Public Leaderboard (/leaderboard or /leaderboard/:eventId)
    if (leaderboardMatch) {
      if (!settings) {
        return {
          key: 'loading-leaderboard',
          node: (
            <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#101014]">
              <p className="text-sm text-slate-500">Loading live leaderboard...</p>
            </div>
          ),
        };
      }
      const initialScope = leaderboardMatch[1] ? decodeURIComponent(leaderboardMatch[1]) : 'ALL';
      return {
        key: 'leaderboard',
        node: (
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
        ),
      };
    }

    // Route 4: Public Certificate Verification (/verify or /verify-certificate)
    if (pathname.startsWith('/verify')) {
      const token = parsedUrl.searchParams.get('token') || '';
      if (!settings) {
        return {
          key: 'loading-verify',
          node: (
            <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#101014]">
              <p className="text-sm text-slate-500">Loading certificate verifier...</p>
            </div>
          ),
        };
      }
      return {
        key: 'verify',
        node: (
          <VerifyCertificatePage
            lang={lang}
            settings={settings}
            initialToken={token}
            onBack={() => navigate('/')}
          />
        ),
      };
    }

    if (!settings) {
      return {
        key: 'loading-app',
        node: (
          <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#101014]">
            <p className="text-sm font-medium text-slate-500">Loading MECI Skill Challenge...</p>
          </div>
        ),
      };
    }

    // Route 5: Participant Student Experience (Landing -> Register -> Dashboard -> Quiz -> Result)
    if (studentSession && studentView === 'QUIZ') {
      return {
        key: 'student-quiz',
        node: (
          <QuizEngine
            lang={lang}
            setLang={setLang}
            studentToken={studentSession.token}
            eventId={studentSession.eventId}
            studentId={studentSession.studentId}
            onSubmitted={() => setStudentView('RESULT')}
            onExit={() => setStudentView('DASHBOARD')}
          />
        ),
      };
    }

    if (studentSession && studentView === 'RESULT') {
      return {
        key: 'student-result',
        node: (
          <ResultPage
            lang={lang}
            setLang={setLang}
            studentToken={studentSession.token}
            onBackToDashboard={() => setStudentView('DASHBOARD')}
            onOpenFullLeaderboard={() =>
              navigate(`/leaderboard/${encodeURIComponent(studentSession.eventId)}`)
            }
          />
        ),
      };
    }

    if (studentSession && studentView === 'DASHBOARD') {
      return {
        key: 'student-dashboard',
        node: (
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
        ),
      };
    }

    if (studentView === 'REGISTER' && event) {
      return {
        key: 'student-register',
        node: (
          <RegistrationForm
            lang={lang}
            setLang={setLang}
            settings={settings}
            event={event}
            onBack={() => {
              setStudentView('LANDING');
              loadBootstrap(requestedEventId);
            }}
            onRegistered={(payload) => {
              setStudentSession(payload);
              setStudentView('DASHBOARD');
              loadBootstrap(requestedEventId);
            }}
          />
        ),
      };
    }

    return {
      key: 'landing',
      node: (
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
      ),
    };
  };

  const screen = renderScreen();

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        <motion.div
          key={screen.key}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-screen w-full overflow-x-clip"
        >
          {screen.node}
        </motion.div>
      </AnimatePresence>
    </MotionConfig>
  );
}
