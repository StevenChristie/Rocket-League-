import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy, Shield, Crown, ChevronLeft, ChevronRight,
  Coffee, Trash2, Swords, Clock,
} from 'lucide-react';
import { useTeamLeague } from '../hooks/useTeamLeague.js';
import { usePlayers } from '../hooks/usePlayers.js';
import {
  db, collection, query, where, getDocs, orderBy,
  resetAllData,
} from '../lib/firebase.js';

/* ─────────────────────────────────────────────────────────── */
/* Root                                                        */
/* ─────────────────────────────────────────────────────────── */

export default function History() {
  const { league, loading: leagueLoading } = useTeamLeague();
  const { players, loading: playersLoading } = usePlayers();

  // view stack: 'leagues' → 'matches' → 'games'
  const [view, setView] = useState('leagues');
  const [selectedLeague, setSelectedLeague] = useState(null); // { leagueId, leagueNumber, teamA, teamB, winner, ...}
  const [selectedSession, setSelectedSession] = useState(null);
  const [clearing, setClearing] = useState(false);

  const playerById = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p])),
    [players]
  );

  // Build the ordered league list (newest first), numbered oldest→newest
  const leagues = useMemo(() => {
    const history = league?.leagueHistory ?? [];
    return history
      .map((entry, idx) => ({ ...entry, leagueNumber: idx + 1 }))
      .reverse();
  }, [league]);

  async function handleClear() {
    if (!confirm('Delete ALL match history and reset everyone\'s stats to zero? Cannot be undone.')) return;
    setClearing(true);
    try { await resetAllData(); }
    catch (err) { alert(err.message); }
    finally { setClearing(false); }
  }

  function openMatches(entry) {
    setSelectedLeague(entry);
    setView('matches');
  }

  function openGames(session) {
    setSelectedSession(session);
    setView('games');
  }

  function goBack() {
    if (view === 'games') { setView('matches'); setSelectedSession(null); }
    else { setView('leagues'); setSelectedLeague(null); }
  }

  if (leagueLoading || playersLoading) return <LoadingSkeleton />;

  /* ── breadcrumb / title ── */
  const breadcrumb =
    view === 'leagues' ? 'Season records' :
    view === 'matches' ? `League ${selectedLeague?.leagueNumber}` :
    `League ${selectedLeague?.leagueNumber} · Match detail`;

  const heading =
    view === 'leagues' ? 'History' :
    view === 'matches' ? teamLabel(selectedLeague, playerById) :
    sessionLabel(selectedSession, playerById);

  return (
    <div className="space-y-6 pb-24 md:pb-10 max-w-3xl mx-auto">
      {/* ── Header ── */}
      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-2">
          {view !== 'leagues' && (
            <button
              onClick={goBack}
              className="btn-ghost p-2 mt-1 -ml-1 flex-shrink-0"
              aria-label="Back"
            >
              <ChevronLeft size={20} />
            </button>
          )}
          <div>
            <div className="label">{breadcrumb}</div>
            <h1 className="display text-3xl sm:text-4xl font-black tracking-wide mt-1">
              {heading}
            </h1>
          </div>
        </div>

        {view === 'leagues' && leagues.length > 0 && (
          <button
            onClick={handleClear}
            disabled={clearing}
            className="btn-secondary text-sm text-slate-400 hover:text-red-400 hover:border-red-400/30 disabled:opacity-40"
          >
            <Trash2 size={14} />
            {clearing ? 'Clearing…' : 'Clear all data'}
          </button>
        )}
      </header>

      {/* ── Content pane ── */}
      <AnimatePresence mode="wait">
        {view === 'leagues' && (
          <Pane key="leagues" dir={-1}>
            <LeagueList
              leagues={leagues}
              playerById={playerById}
              onSelect={openMatches}
            />
          </Pane>
        )}

        {view === 'matches' && (
          <Pane key="matches" dir={1}>
            <MatchList
              leagueEntry={selectedLeague}
              playerById={playerById}
              onSelect={openGames}
            />
          </Pane>
        )}

        {view === 'games' && (
          <Pane key="games" dir={1}>
            <GameList
              session={selectedSession}
              playerById={playerById}
            />
          </Pane>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Slide transition wrapper ── */
function Pane({ children, dir }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: dir * 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: dir * -24 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

/* ─────────────────────────────────────────────────────────── */
/* Level 1 — League list                                       */
/* ─────────────────────────────────────────────────────────── */

function LeagueList({ leagues, playerById, onSelect }) {
  if (leagues.length === 0) {
    return (
      <div className="glass p-10 text-center">
        <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center">
          <Shield size={24} className="text-slate-500" />
        </div>
        <div className="display text-xl font-black text-slate-400">No league history yet</div>
        <p className="text-slate-500 mt-1 text-sm">Complete a league and it'll appear here.</p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {leagues.map((entry, idx) => {
        const winTeam = entry.winner === 'A' ? entry.teamA : entry.teamB;
        const winNames = (winTeam || []).map((uid) => playerById[uid]?.displayName || '…').join(' & ');
        const aNames = (entry.teamA || []).map((uid) => playerById[uid]?.displayName || '…').join(' & ');
        const bNames = (entry.teamB || []).map((uid) => playerById[uid]?.displayName || '…').join(' & ');
        const dateStr = fmtDate(entry.completedAt);
        const score = `${entry.teamAMatchWins}–${entry.teamBMatchWins}`;

        return (
          <motion.li
            key={entry.leagueId ?? idx}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.04 }}
          >
            <button
              onClick={() => onSelect(entry)}
              className="w-full glass hover:bg-white/[0.04] transition-colors p-4 sm:p-5 text-left flex items-center gap-4"
            >
              {/* Number badge */}
              <div className="w-10 h-10 rounded-xl bg-rl-gold/15 border border-rl-gold/20 flex items-center justify-center flex-shrink-0">
                <span className="display text-sm font-black text-rl-gold">{entry.leagueNumber}</span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="display font-bold text-base">League {entry.leagueNumber}</span>
                  <span className="text-[10px] uppercase tracking-widest px-2 py-0.5 rounded font-bold bg-rl-gold/15 text-rl-gold">
                    Champion
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 text-sm">
                  <Crown size={11} className="text-rl-gold flex-shrink-0" />
                  <span className="text-rl-gold font-semibold truncate">{winNames}</span>
                  <span className="text-slate-600 tabular-nums flex-shrink-0">· {score}</span>
                </div>
                <div className="text-xs text-slate-500 mt-1 truncate">
                  {aNames} <span className="text-slate-600">vs</span> {bNames}
                  {dateStr && <span className="ml-2 text-slate-600">· {dateStr}</span>}
                </div>
              </div>

              <ChevronRight size={16} className="text-slate-600 flex-shrink-0" />
            </button>
          </motion.li>
        );
      })}
    </ul>
  );
}

/* ─────────────────────────────────────────────────────────── */
/* Level 2 — Match list (sessions in a league)                */
/* ─────────────────────────────────────────────────────────── */

function MatchList({ leagueEntry, playerById, onSelect }) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!leagueEntry?.leagueId) { setLoading(false); return; }
    let cancelled = false;
    async function load() {
      try {
        const q = query(
          collection(db, 'sessions'),
          where('leagueId', '==', leagueEntry.leagueId)
        );
        const snap = await getDocs(q);
        if (cancelled) return;
        const docs = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0));
        setSessions(docs);
      } catch (e) {
        console.error('MatchList fetch error', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [leagueEntry?.leagueId]);

  if (loading) return <LoadingSkeleton rows={3} />;

  if (sessions.length === 0) {
    return (
      <div className="glass p-10 text-center">
        <div className="display text-xl font-black text-slate-400">No matches recorded</div>
        <p className="text-slate-500 mt-1 text-sm">
          Matches logged in this league will appear here.
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {sessions.map((session, idx) => {
        const aNames = (session.teamA || leagueEntry.teamA || [])
          .map((uid) => playerById[uid]?.displayName || '…').join(' & ');
        const bNames = (session.teamB || leagueEntry.teamB || [])
          .map((uid) => playerById[uid]?.displayName || '…').join(' & ');
        const winner = session.matchWinner;
        const aW = session.teamAGameWins ?? 0;
        const bW = session.teamBGameWins ?? 0;
        const dateStr = fmtDatetime(session.createdAt);

        return (
          <motion.li
            key={session.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.04 }}
          >
            <button
              onClick={() => onSelect(session)}
              className="w-full glass hover:bg-white/[0.04] transition-colors p-4 sm:p-5 text-left flex items-center gap-4"
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                winner ? 'bg-rl-orange/15 border border-rl-orange/20' : 'bg-white/[0.04] border border-white/[0.08]'
              }`}>
                {winner
                  ? <Trophy size={16} className="text-rl-orange" />
                  : <Swords size={16} className="text-slate-500" />}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="display font-bold text-sm">Match {idx + 1}</span>
                  {winner && (
                    <span className={`text-[10px] uppercase tracking-widest px-2 py-0.5 rounded font-bold ${
                      winner === 'A' ? 'bg-rl-orange/15 text-rl-orange' : 'bg-rl-blue/15 text-rl-blue'
                    }`}>
                      Team {winner} won
                    </span>
                  )}
                </div>
                <div className="text-sm mt-0.5">
                  <span className={winner === 'A' ? 'text-rl-orange font-semibold' : 'text-slate-400'}>{aNames}</span>
                  <span className="text-slate-600 mx-1.5 font-bold tabular-nums">{aW}–{bW}</span>
                  <span className={winner === 'B' ? 'text-rl-blue font-semibold' : 'text-slate-400'}>{bNames}</span>
                </div>
                {dateStr && (
                  <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                    <Clock size={10} /> {dateStr}
                  </div>
                )}
              </div>

              <ChevronRight size={16} className="text-slate-600 flex-shrink-0" />
            </button>
          </motion.li>
        );
      })}
    </ul>
  );
}

/* ─────────────────────────────────────────────────────────── */
/* Level 3 — Game list (individual games in a session)        */
/* ─────────────────────────────────────────────────────────── */

function GameList({ session, playerById }) {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session?.id) { setLoading(false); return; }
    let cancelled = false;
    async function load() {
      try {
        const q = query(
          collection(db, 'matches'),
          where('sessionId', '==', session.id)
        );
        const snap = await getDocs(q);
        if (cancelled) return;
        const docs = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0));
        setGames(docs);
      } catch (e) {
        console.error('GameList fetch error', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [session?.id]);

  if (loading) return <LoadingSkeleton rows={5} />;

  const nonWarmup = games.filter((g) => !g.isWarmup);
  const aWins = nonWarmup.filter((g) => g.winner === 'A').length;
  const bWins = nonWarmup.filter((g) => g.winner === 'B').length;
  const matchWinner = session.matchWinner ?? (aWins >= 3 ? 'A' : bWins >= 3 ? 'B' : null);

  const teamA = session.teamA || games[0]?.teamA || [];
  const teamB = session.teamB || games[0]?.teamB || [];
  const aNames = teamA.map((uid) => playerById[uid]?.displayName || '…').join(' & ');
  const bNames = teamB.map((uid) => playerById[uid]?.displayName || '…').join(' & ');

  if (games.length === 0) {
    return (
      <div className="glass p-10 text-center">
        <div className="display text-xl font-black text-slate-400">No games found</div>
      </div>
    );
  }

  let gameCounter = 0;

  return (
    <div className="space-y-4">
      {/* Match summary */}
      <div className="glass p-4 sm:p-5 flex items-center gap-4">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
          matchWinner ? 'bg-rl-orange/15 border border-rl-orange/20' : 'bg-white/[0.04] border border-white/[0.08]'
        }`}>
          {matchWinner ? <Trophy size={16} className="text-rl-orange" /> : <Swords size={16} className="text-slate-500" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap text-sm font-semibold">
            <span className={matchWinner === 'A' ? 'text-rl-orange' : 'text-slate-300'}>{aNames}</span>
            <span className="display text-lg font-black tabular-nums text-white">{aWins}–{bWins}</span>
            <span className={matchWinner === 'B' ? 'text-rl-blue' : 'text-slate-300'}>{bNames}</span>
          </div>
          {matchWinner && (
            <div className="flex items-center gap-1.5 mt-0.5 text-xs">
              <Crown size={11} className="text-rl-gold" />
              <span className="text-slate-400">
                Team {matchWinner} won the match
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Individual game rows */}
      <div className="glass overflow-hidden">
        <div className="px-4 py-2 border-b border-white/[0.05] grid grid-cols-[2rem_1fr_auto] gap-3 text-[10px] uppercase tracking-[0.2em] text-slate-500 font-bold">
          <span>#</span>
          <span>Result</span>
          <span className="text-right">MMR</span>
        </div>
        <ul className="divide-y divide-white/[0.04]">
          {games.map((game) => {
            if (!game.isWarmup) gameCounter++;
            const num = game.isWarmup ? null : gameCounter;
            const aW = game.winner === 'A';
            const bW = game.winner === 'B';
            const gTeamA = game.teamA || teamA;
            const gTeamB = game.teamB || teamB;
            const gANames = gTeamA.map((uid) => playerById[uid]?.displayName || '…').join(' & ');
            const gBNames = gTeamB.map((uid) => playerById[uid]?.displayName || '…').join(' & ');

            return (
              <li
                key={game.id}
                className={`px-4 py-3 grid grid-cols-[2rem_1fr_auto] gap-3 items-center ${game.isWarmup ? 'opacity-55' : ''}`}
              >
                {/* Number / warmup icon */}
                <div className="flex items-center justify-center">
                  {game.isWarmup
                    ? <Coffee size={13} className="text-slate-600" />
                    : <span className="text-[11px] text-slate-600 font-bold tabular-nums">{num}</span>}
                </div>

                {/* Teams */}
                <div className="min-w-0 text-sm">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={aW ? 'font-bold text-rl-orange' : bW ? 'text-slate-500' : 'text-slate-400'}>
                      {gANames}
                    </span>
                    <span className="text-slate-700 text-xs font-bold">vs</span>
                    <span className={bW ? 'font-bold text-rl-blue' : aW ? 'text-slate-500' : 'text-slate-400'}>
                      {gBNames}
                    </span>
                    {game.scoreA != null && game.scoreB != null && (
                      <span className="text-slate-600 text-xs tabular-nums">
                        ({game.scoreA}–{game.scoreB})
                      </span>
                    )}
                  </div>
                  {game.isWarmup && (
                    <div className="text-[10px] text-slate-600 mt-0.5 uppercase tracking-wider font-bold">Warmup · no MMR</div>
                  )}
                </div>

                {/* MMR delta */}
                <div className="text-right text-xs tabular-nums flex-shrink-0">
                  {game.isWarmup ? (
                    <span className="text-slate-700">—</span>
                  ) : (
                    <span className={aW ? 'text-rl-orange font-semibold' : 'text-rl-blue font-semibold'}>
                      {aW ? '+' : '-'}{game.mmrDelta}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── */
/* Helpers                                                     */
/* ─────────────────────────────────────────────────────────── */

function LoadingSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-20 rounded-xl bg-white/[0.03] animate-pulse" />
      ))}
    </div>
  );
}

function teamLabel(entry, playerById) {
  if (!entry) return 'League';
  const aNames = (entry.teamA || []).map((uid) => playerById[uid]?.displayName || '…').join(' & ');
  const bNames = (entry.teamB || []).map((uid) => playerById[uid]?.displayName || '…').join(' & ');
  return `${aNames} vs ${bNames}`;
}

function sessionLabel(session, playerById) {
  if (!session) return 'Match';
  const teamA = session.teamA || [];
  const aNames = teamA.map((uid) => playerById[uid]?.displayName || '…').join(' & ');
  const winner = session.matchWinner;
  const aW = session.teamAGameWins ?? 0;
  const bW = session.teamBGameWins ?? 0;
  return winner ? `Team ${winner} won ${Math.max(aW, bW)}–${Math.min(aW, bW)}` : `${aW}–${bW}`;
}

function fmtDate(val) {
  if (!val) return '';
  const d = val?.toDate ? val.toDate() : val instanceof Date ? val : new Date(val);
  if (isNaN(d)) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtDatetime(val) {
  if (!val) return '';
  const d = val?.toDate ? val.toDate() : val instanceof Date ? val : new Date(val);
  if (isNaN(d)) return '';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
