import { motion } from 'framer-motion';
import { Rocket, Trophy, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
  const { signIn, configured } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 grid-bg">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {Array.from({ length: 20 }).map((_, i) => (
          <motion.span
            key={i}
            className="absolute block w-1 h-1 rounded-full bg-rl-orange/40"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
            }}
            animate={{
              y: [-20, -100],
              opacity: [0, 1, 0],
            }}
            transition={{
              duration: 4 + Math.random() * 3,
              repeat: Infinity,
              delay: Math.random() * 4,
              ease: 'easeOut',
            }}
          />
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="relative w-full max-w-md glass p-8 sm:p-10"
      >
        <motion.div
          initial={{ rotate: -180, scale: 0 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 15, delay: 0.2 }}
          className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-rl-orange to-rl-blue flex items-center justify-center shadow-glow mb-6"
        >
          <Rocket size={28} className="text-rl-navyDeep" />
        </motion.div>

        <h1 className="display text-3xl sm:text-4xl font-black text-center tracking-wider">
          <span className="text-rl-orange">RL</span> LEAGUE
        </h1>
        <p className="text-center text-slate-400 mt-2 text-sm">
          A 2v2 ladder for you and your friends.
        </p>

        <div className="my-8 grid grid-cols-3 gap-3 text-center">
          <Feature icon={<Trophy size={18} />} label="Ranked ladder" />
          <Feature icon={<Zap size={18} />} label="Live MMR" />
          <Feature icon={<Rocket size={18} />} label="Rank-up FX" />
        </div>

        {configured ? (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => signIn().catch((err) => alert(err.message))}
            className="btn-primary w-full"
          >
            <GoogleMark />
            Sign in with Google
          </motion.button>
        ) : (
          <div className="text-center text-sm text-rl-orange bg-rl-orange/10 border border-rl-orange/30 rounded-xl p-4">
            <strong>Firebase not configured.</strong>
            <p className="text-slate-300 mt-1 text-xs">
              Copy <code>.env.example</code> → <code>.env</code> and fill in your Firebase
              project values, then restart <code>npm run dev</code>.
            </p>
          </div>
        )}

        <p className="text-center text-[11px] text-slate-500 mt-6">
          New players are seeded at <span className="text-slate-300">Silver II</span>. Win
          to climb.
        </p>
      </motion.div>
    </div>
  );
}

function Feature({ icon, label }) {
  return (
    <div className="glass-soft py-3 flex flex-col items-center gap-1">
      <span className="text-rl-orange">{icon}</span>
      <span className="text-[11px] uppercase tracking-wider text-slate-400">{label}</span>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.46 1.18 4.93l3.66-2.83z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"/>
    </svg>
  );
}
