import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Trophy, History, LogOut, Rocket, Users, Shield, BarChart2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useFriends } from '../hooks/useFriends.js';

export default function Layout({ children }) {
  const { user, signOut } = useAuth();
  const location = useLocation();

  return (
    <>
      <ArenaBackground />
      <div className="app-shell min-h-full">
        <Header user={user} signOut={signOut} />
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            {children}
          </motion.div>
        </main>
        <BottomNav uid={user?.uid} />
      </div>
    </>
  );
}

function ArenaBackground() {
  return (
    <div className="bg-arena" aria-hidden="true">
      <span className="comet" />
      <span className="comet" />
      <span className="comet" />
    </div>
  );
}

function Header({ user, signOut }) {
  return (
    <header className="sticky top-0 z-30 backdrop-blur-xl bg-rl-navyDeep/70 border-b border-white/5">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <NavLink to="/" className="flex items-center gap-2.5 group">
          <motion.div
            whileHover={{ rotate: -10, scale: 1.08 }}
            transition={{ type: 'spring', stiffness: 300 }}
            className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center"
          >
            <Rocket size={18} className="text-rl-orange" />
          </motion.div>
          <div className="leading-tight">
            <div className="display font-black text-base tracking-wider">
              <span className="text-rl-orange">RL</span>{' '}
              <span className="text-white">LEAGUE</span>
            </div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
              Friends Tracker
            </div>
          </div>
        </NavLink>

        <nav className="hidden md:flex items-center gap-1">
          <HeaderLink to="/" icon={<Trophy size={16} />}>Leaderboard</HeaderLink>
          <HeaderLink to="/league" icon={<Shield size={16} />}>Team League</HeaderLink>
          <HeaderLink to="/history" icon={<History size={16} />}>History</HeaderLink>
          <HeaderLink to="/stats" icon={<BarChart2 size={16} />}>Stats</HeaderLink>
          <HeaderLink to="/friends" icon={<Users size={16} />}>Friends</HeaderLink>
        </nav>

        <div className="flex items-center gap-2">
          {user && (
            <>
              <div className="hidden sm:flex items-center gap-2 pr-2">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName}
                    className="w-7 h-7 rounded-full border border-white/10"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-rl-orange/20 flex items-center justify-center text-xs font-bold">
                    {(user.displayName || '?').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <span className="text-sm font-medium text-slate-200 max-w-[120px] truncate">
                  {user.displayName}
                </span>
              </div>
              <button onClick={signOut} className="btn-ghost" title="Sign out">
                <LogOut size={16} />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function HeaderLink({ to, icon, children }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `relative flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
          isActive ? 'text-white' : 'text-slate-400 hover:text-white'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {icon}
          <span>{children}</span>
          {isActive && (
            <motion.span
              layoutId="nav-active"
              className="absolute inset-0 -z-10 rounded-lg bg-white/[0.06] border border-white/10"
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            />
          )}
        </>
      )}
    </NavLink>
  );
}

function BottomNav({ uid }) {
  const { incoming } = useFriends(uid);
  const pendingCount = incoming?.length ?? 0;

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 backdrop-blur-xl bg-rl-navyDeep/85 border-t border-white/5">
      <div className="grid grid-cols-5 max-w-lg mx-auto">
        <BottomLink to="/" icon={<Trophy size={18} />} label="Ladder" />
        <BottomLink to="/league" icon={<Shield size={18} />} label="League" />
        <BottomLink to="/stats" icon={<BarChart2 size={18} />} label="Stats" />
        <BottomLink to="/history" icon={<History size={18} />} label="History" />
        <BottomLink to="/friends" icon={<Users size={18} />} label="Friends" badge={pendingCount} />
      </div>
    </nav>
  );
}

function BottomLink({ to, icon, label, badge }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${
          isActive ? 'text-rl-orange' : 'text-slate-400'
        }`
      }
    >
      <span className="relative">
        {icon}
        {badge > 0 && (
          <span className="absolute -top-1 -right-1.5 w-4 h-4 rounded-full bg-rl-orange text-rl-navyDeep text-[9px] font-black flex items-center justify-center">
            {badge}
          </span>
        )}
      </span>
      <span>{label}</span>
    </NavLink>
  );
}
