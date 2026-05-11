import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import Login from './pages/Login.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import History from './pages/History.jsx';
import Friends from './pages/Friends.jsx';
import TeamLeague from './pages/TeamLeague.jsx';
import LogStats from './pages/LogStats.jsx';
import Stats from './pages/Stats.jsx';
import PlayerProfile from './pages/PlayerProfile.jsx';
import Layout from './components/Layout.jsx';
import UsernameSetup from './components/UsernameSetup.jsx';

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </AuthProvider>
  );
}

function AppRoutes() {
  const { user, loading, configured, needsUsername } = useAuth();

  if (!configured) return <Login />;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-slate-400 animate-pulse">Loading…</div>
      </div>
    );
  }

  if (!user) return <Login />;

  // Gate on username before showing anything else
  if (needsUsername) return <UsernameSetup />;

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Leaderboard />} />
        <Route path="/history" element={<History />} />
        <Route path="/friends" element={<Friends />} />
        <Route path="/league" element={<TeamLeague />} />
        <Route path="/log-stats" element={<LogStats />} />
        <Route path="/stats" element={<Stats />} />
        <Route path="/player/:uid" element={<PlayerProfile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
