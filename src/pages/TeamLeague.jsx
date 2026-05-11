import { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy, Shield, Crown, Settings, Check, Swords, RotateCcw,
  ClipboardList, Vote, Users2, Bell, BellOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTeamLeague } from '../hooks/useTeamLeague.js';
import { usePlayers } from '../hooks/usePlayers.js';
import { configureLeague, openVoting, castVote, respondToLeagueInvite, MATCH_LIMIT } from '../lib/teamLeague.js';
import { resetSeason } from '../lib/firebase.js';
import { useLeagueNotifications, requestNotificationPermission } from '../hooks/useLeagueNotifications.js';
import LogMatchModal from '../components/LogMatchModal.jsx';
import RankBadge from '../components/RankBadge.jsx';
import {
  db, doc, setDoc, updateDoc, deleteDoc, addDoc, collection,
  serverTimestamp, getDocs, where, query, onSnapshot,
} from '../lib/firebase.js';

export default function TeamLeague() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { league, loading } = useTeamLeague();
  const { players } = usePlayers();
  const [showConfig, setShowConfig] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showResetSeason, setShowResetSeason] = useState(false);
  const [votingError, setVotingError] = useState('');

  // Phase-change + invite notifications
  useLeagueNotifications(league, user?.uid);
  const [notifPerm, setNotifPerm] = useState(
    () => ('Notification' in window ? Notification.permission : 'unsupported')
  );
  async function handleEnableNotifications() {
    const perm = await requestNotificationPermission();
    setNotifPerm(perm);
  }

  const playerById = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p])),
    [players]
  );

  const allLeaguePlayers = [...(league?.teamA || []), ...(league?.teamB || [])];
  const isInLeague = user?.uid && allLeaguePlayers.includes(user.uid);
  const isOfficial = user?.uid && league?.matchOfficial === user.uid;
  const myVote = league?.matchOfficialVotes?.[user?.uid];
  const voteCount = Object.keys(league?.matchOfficialVotes || {}).length;
  const isAdmin = user?.uid && league?.createdBy === user.uid;
  const [inviteError, setInviteError] = useState('');

  async function handleOpenVoting() {
    try { await openVoting(); } catch (e) { alert(e.message); }
  }

  async function handleVote(nomineeUid) {
    if (!user?.uid || myVote) return;
    setVotingError('');
    try { await castVote({ voterUid: user.uid, nomineeUid }); }
    catch (e) { setVotingError(e.message); }
  }

  async function handleInviteResponse(response) {
    setInviteError('');
    try { await respondToLeagueInvite({ uid: user.uid, response }); }
    catch (e) { setInviteError(e.message); }
  }

  if (loading) return <LoadingSkeleton />;

  const status = league?.status ?? null;
  const canConfigure = !status || status === 'completed';

  return (
    <div className="space-y-8 pb-24 md:pb-10 max-w-5xl mx-auto">
      {/* ── Header ── */}
      <header className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="label flex items-center gap-2">
            <Shield size={12} className="text-rl-blue" />
            Team League
            {status && (
              <StatusBadge status={status} />
            )}
          </div>
          <h1 className="display-tight text-4xl sm:text-5xl font-black mt-2 leading-none">
            <span className="neon-blue">THE</span>{' '}
            <span className="text-white">LEAGUE</span>
          </h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Notification permission pill */}
          {notifPerm === 'default' && (
            <button
              onClick={handleEnableNotifications}
              className="btn-ghost text-xs flex items-center gap-1.5 text-slate-400 hover:text-white"
              title="Get notified when voting opens, the league goes live, etc."
            >
              <Bell size={13} /> Notify me
            </button>
          )}
          {notifPerm === 'granted' && (
            <span
              className="flex items-center gap-1.5 text-[11px] text-green-500/70 font-medium px-2 py-1"
              title="Browser notifications are on"
            >
              <Bell size={12} /> Notifications on
            </span>
          )}
          {notifPerm === 'denied' && (
            <span
              className="flex items-center gap-1.5 text-[11px] text-slate-600 px-2 py-1 cursor-default"
              title="Notifications blocked in browser settings"
            >
              <BellOff size={12} /> Notifications blocked
            </span>
          )}

          {canConfigure && (
            <button onClick={() => setShowConfig(true)} className="btn-secondary text-sm">
              <Settings size={14} />
              {!league ? 'Set up league' : status === 'completed' ? 'New league' : 'Edit teams'}
            </button>
          )}
          {status === 'setup' && (
            <button onClick={handleOpenVoting} className="btn-primary text-sm">
              <Vote size={15} /> Open voting
            </button>
          )}
        </div>
      </header>

      {/* ── Phase content ── */}
      {!league && <EmptyState onSetup={() => setShowConfig(true)} />}

      {status === 'inviting' && (
        <InvitingPhase
          league={league}
          playerById={playerById}
          userId={user?.uid}
          isAdmin={isAdmin}
          onRespond={handleInviteResponse}
          onReconfigure={() => setShowConfig(true)}
          error={inviteError}
        />
      )}

      {status === 'setup' && (
        <SetupPhase league={league} playerById={playerById} />
      )}

      {status === 'voting' && (
        <VotingPhase
          league={league}
          playerById={playerById}
          userId={user?.uid}
          isInLeague={isInLeague}
          myVote={myVote}
          voteCount={voteCount}
          onVote={handleVote}
          error={votingError}
        />
      )}

      {status === 'active' && (
        <ActivePhase
          league={league}
          playerById={playerById}
          isOfficial={isOfficial}
          officialPlayer={playerById[league.matchOfficial]}
          onLog={() => setShowLog(true)}
        />
      )}

      {status === 'completed' && (
        <CompletedPhase
          league={league}
          playerById={playerById}
          onNewLeague={() => setShowConfig(true)}
          onResetSeason={() => setShowResetSeason(true)}
        />
      )}

      {/* ── Dev tools (development only) ── */}
      {import.meta.env.DEV && (
        <DevPanel
          league={league}
          userId={user?.uid}
          onClear={() => setShowConfig(true)}
        />
      )}

      {/* ── Modals ── */}
      <AnimatePresence>
        {showConfig && (
          <ConfigureModal
            players={players}
            current={league}
            userId={user?.uid}
            onClose={() => setShowConfig(false)}
          />
        )}
        {showLog && (
          <LogMatchModal
            league={league}
            playerById={playerById}
            onClose={() => setShowLog(false)}
            onDone={() => setShowLog(false)}
          />
        )}
        {showResetSeason && (
          <ResetSeasonModal onClose={() => setShowResetSeason(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}

/* ────────────────────────────────────────────────────────── */
/* Phase: Setup                                              */
/* ────────────────────────────────────────────────────────── */

function SetupPhase({ league, playerById }) {
  const teamA = league?.teamA || [];
  const teamB = league?.teamB || [];

  return (
    <div className="space-y-4">
      <div className="glass p-5 sm:p-6">
        <p className="text-sm text-slate-400 mb-5">
          Teams are set. When everyone is ready, open voting to elect your match official.
        </p>
        <div className="grid sm:grid-cols-2 gap-4">
          <TeamCard color="orange" label="Team A" players={teamA} playerById={playerById} />
          <TeamCard color="blue" label="Team B" players={teamB} playerById={playerById} />
        </div>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────── */
/* Phase: Inviting                                           */
/* ────────────────────────────────────────────────────────── */

function InvitingPhase({ league, playerById, userId, isAdmin, onRespond, onReconfigure, error }) {
  const [busy, setBusy] = useState(false);
  const inviteStatus = league?.inviteStatus || {};
  const entries = Object.entries(inviteStatus);
  const accepted = entries.filter(([, v]) => v.status === 'accepted').length;
  const anyDeclined = entries.some(([, v]) => v.status === 'declined');
  const myInvite = inviteStatus[userId];
  const myPending = myInvite?.status === 'pending';

  async function respond(response) {
    setBusy(true);
    try { await onRespond(response); } finally { setBusy(false); }
  }

  const teamEntries = (team) => entries.filter(([, v]) => v.team === team);

  function InviteRow({ uid, status: st }) {
    const p = playerById[uid];
    const icon = st === 'accepted' ? '✅' : st === 'declined' ? '❌' : '⏳';
    const cls  = st === 'accepted' ? 'text-green-400' : st === 'declined' ? 'text-red-400' : 'text-slate-500';
    return (
      <div className="flex items-center gap-3 py-2.5 border-b border-white/[0.05] last:border-0">
        <span className="text-base">{icon}</span>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm truncate">{p?.displayName || '…'}</div>
          {p?.username && <div className="text-[10px] text-slate-500">@{p.username}</div>}
        </div>
        <span className={`text-[10px] font-bold uppercase tracking-wide ${cls}`}>{st}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* My invite banner */}
      {myPending && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass p-5 sm:p-6 border border-rl-orange/30 relative overflow-hidden"
        >
          <div className="absolute inset-0 pointer-events-none"
            style={{ background: 'radial-gradient(60% 120% at 50% 0%, rgba(245,130,32,0.10), transparent)' }} />
          <div className="relative flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex-1">
              <div className="label flex items-center gap-1.5 text-rl-orange mb-1">
                <Shield size={11} /> League invite
              </div>
              <p className="text-white font-bold text-lg">
                You've been invited to <span className="neon-orange">Team {myInvite.team}</span>
              </p>
              <p className="text-slate-400 text-sm mt-0.5">
                Accept to lock in your spot before the league kicks off.
              </p>
            </div>
            <div className="flex gap-2 flex-shrink-0">
              <button
                onClick={() => respond('declined')}
                disabled={busy}
                className="btn-secondary text-sm disabled:opacity-40"
              >
                Decline
              </button>
              <motion.button
                whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                onClick={() => respond('accepted')}
                disabled={busy}
                className="btn-primary text-sm disabled:opacity-40"
              >
                <Check size={14} /> Accept
              </motion.button>
            </div>
          </div>
          {error && <p className="text-rl-orange text-xs mt-3 relative">{error}</p>}
        </motion.div>
      )}

      {/* Status card */}
      <div className="glass p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="display text-lg font-black tracking-wide">Waiting for confirmations</h2>
            <p className="text-sm text-slate-400 mt-0.5">Invites sent — players need to accept.</p>
          </div>
          <div className="text-right flex-shrink-0">
            <div className="display text-2xl font-black tabular-nums">
              {accepted}<span className="text-slate-600">/{entries.length}</span>
            </div>
            <div className="text-[10px] uppercase tracking-widest text-slate-500">confirmed</div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-rl-orange"
            animate={{ width: `${(accepted / Math.max(entries.length, 1)) * 100}%` }}
            transition={{ duration: 0.5 }}
          />
        </div>

        {/* Team columns */}
        <div className="grid sm:grid-cols-2 gap-4">
          {[['A', 'orange'], ['B', 'blue']].map(([team, color]) => (
            <div key={team} className={`glass-soft p-4 rounded-xl border ${color === 'orange' ? 'border-rl-orange/20' : 'border-rl-blue/20'}`}>
              <div className={`display font-bold tracking-wide text-sm mb-2 ${color === 'orange' ? 'text-rl-orange' : 'text-rl-blue'}`}>
                Team {team}
              </div>
              {teamEntries(team).map(([uid, { status: st }]) => (
                <InviteRow key={uid} uid={uid} status={st} />
              ))}
            </div>
          ))}
        </div>

        {/* Admin actions */}
        {isAdmin && (
          <div className="flex items-center gap-3 pt-1 border-t border-white/[0.06]">
            <button
              onClick={onReconfigure}
              className="btn-ghost text-sm flex items-center gap-1.5 text-slate-400"
            >
              <RotateCcw size={13} /> Reconfigure teams
            </button>
            {anyDeclined && (
              <span className="text-xs text-amber-400">Someone declined — consider reconfiguring.</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────── */
/* Phase: Voting                                             */
/* ────────────────────────────────────────────────────────── */

function VotingPhase({ league, playerById, userId, isInLeague, myVote, voteCount, onVote, error }) {
  const allPlayers = [...(league?.teamA || []), ...(league?.teamB || [])];
  const total = allPlayers.length;

  return (
    <div className="space-y-5">
      {/* Teams reminder */}
      <div className="grid sm:grid-cols-2 gap-3">
        <TeamCard color="orange" label="Team A" players={league?.teamA || []} playerById={playerById} compact />
        <TeamCard color="blue" label="Team B" players={league?.teamB || []} playerById={playerById} compact />
      </div>

      {/* Voting panel */}
      <div className="glass p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="display text-lg font-black tracking-wide flex items-center gap-2">
              <Vote size={16} className="text-rl-orange" /> Vote for match official
            </h2>
            <p className="text-sm text-slate-400 mt-0.5">
              The elected official will log all matches for this league.
            </p>
          </div>
          <div className="text-right flex-shrink-0">
            <div className="display text-2xl font-black tabular-nums">{voteCount}<span className="text-slate-600">/{total}</span></div>
            <div className="text-[10px] uppercase tracking-widest text-slate-500">votes in</div>
          </div>
        </div>

        {/* Vote progress bar */}
        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-rl-orange"
            animate={{ width: `${(voteCount / total) * 100}%` }}
            transition={{ duration: 0.5 }}
          />
        </div>

        {myVote ? (
          <div className="glass-soft p-4 rounded-xl text-center">
            <div className="text-sm text-slate-400">Your vote is in</div>
            <div className="font-bold mt-0.5">{playerById[myVote]?.displayName || '…'}</div>
            <div className="text-xs text-slate-500 mt-1">Waiting for {total - voteCount} more vote{total - voteCount !== 1 ? 's' : ''}…</div>
          </div>
        ) : isInLeague ? (
          <div className="space-y-2">
            <p className="text-xs text-slate-500 uppercase tracking-widest font-bold">Choose one:</p>
            <div className="grid grid-cols-2 gap-2">
              {allPlayers.map((uid) => {
                const p = playerById[uid];
                return (
                  <motion.button
                    key={uid}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onVote(uid)}
                    className="glass-soft p-3 rounded-xl text-left hover:border-white/20 hover:bg-white/[0.06] transition-all border border-white/[0.06]"
                  >
                    <div className="font-bold text-sm truncate">{p?.displayName || '…'}</div>
                    {p?.username && <div className="text-[11px] text-slate-500">@{p.username}</div>}
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">{Math.round(p?.mmr ?? 0)} MMR</div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="text-sm text-slate-500 text-center py-2">
            Only league players can vote.
          </div>
        )}

        {error && <p className="text-rl-orange text-sm">{error}</p>}
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────── */
/* Phase: Active                                             */
/* ────────────────────────────────────────────────────────── */

// Shared responsive grid for all table rows + header
const TABLE_GRID =
  'grid-cols-[2rem_1fr_2.5rem_2.5rem_2.5rem_3rem] sm:grid-cols-[2.5rem_1fr_3rem_3rem_3rem_9rem_3.5rem]';

function ActivePhase({ league, playerById, isOfficial, officialPlayer, onLog }) {
  const { teamA = [], teamB = [], teamAMatchWins = 0, teamBMatchWins = 0 } = league;

  // Live last-5 form for the current league
  const [recentSessions, setRecentSessions] = useState([]);
  useEffect(() => {
    if (!league?.leagueId || !db) return;
    const q = query(collection(db, 'sessions'), where('leagueId', '==', league.leagueId));
    return onSnapshot(q, (snap) => {
      setRecentSessions(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((s) => s.closed && s.matchWinner)
          .sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0))
          .slice(0, 5)
      );
    });
  }, [league?.leagueId]);

  // oldest→newest for left-to-right display (matches PL style)
  const aForm = [...recentSessions].reverse().map((s) => (s.matchWinner === 'A' ? 'W' : 'L'));
  const bForm = [...recentSessions].reverse().map((s) => (s.matchWinner === 'B' ? 'W' : 'L'));

  const rows = [
    { label: 'Team A', color: 'orange', players: teamA, wins: teamAMatchWins, losses: teamBMatchWins, pts: teamAMatchWins * 3, form: aForm },
    { label: 'Team B', color: 'blue',   players: teamB, wins: teamBMatchWins, losses: teamAMatchWins, pts: teamBMatchWins * 3, form: bForm },
  ].sort((a, b) => b.wins - a.wins);

  const leader = rows[0];
  const trailer = rows[1];
  const gapLabel = leader.wins === trailer.wins
    ? 'Level on wins'
    : `${leader.label} leads by ${leader.wins - trailer.wins}`;

  return (
    <div className="space-y-3">

      {/* ── Main league table ── */}
      <div className="glass overflow-hidden">

        {/* Table header bar — title left, column labels right-aligned to match grid */}
        <div className="relative overflow-hidden border-b border-white/[0.07]">
          <div className="absolute inset-0 pointer-events-none"
            style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.04) 0%, transparent 55%)' }} />
          <div className={`relative grid ${TABLE_GRID} gap-x-3 px-4 py-5 items-end`}>
            {/* # col — empty */}
            <div />
            {/* Club col — title + subtitle */}
            <div>
              <div className="display font-black text-2xl sm:text-3xl tracking-[0.12em] text-white uppercase leading-none">
                League Table
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5 uppercase tracking-[0.28em]">
                Season 1 · Most points after {MATCH_LIMIT} matches
              </div>
            </div>
            {/* MP */}
            <div className="text-center text-[10px] uppercase tracking-[0.22em] font-bold text-slate-500 pb-0.5">MP</div>
            {/* W */}
            <div className="text-center text-[10px] uppercase tracking-[0.22em] font-bold text-green-600 pb-0.5">W</div>
            {/* L */}
            <div className="text-center text-[10px] uppercase tracking-[0.22em] font-bold text-red-700 pb-0.5">L</div>
            {/* Last 5 */}
            <div className="hidden sm:block text-center text-[10px] uppercase tracking-[0.22em] font-bold text-slate-500 pb-0.5">Last 5</div>
            {/* Pts */}
            <div className="text-center text-[10px] uppercase tracking-[0.22em] font-bold text-rl-orange pb-0.5">Pts</div>
          </div>
        </div>

        {/* Rows */}
        {rows.map((row, idx) => {
          const isFirst = idx === 0 && row.wins > rows[1]?.wins;
          const accentBar = row.color === 'orange' ? 'bg-rl-orange' : 'bg-rl-blue';
          const accentText = row.color === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
          const accentGlow = row.color === 'orange' ? 'neon-orange' : 'neon-blue';
          const pct = Math.min((row.wins / MATCH_LIMIT) * 100, 100);
          const mp = row.wins + row.losses;

          return (
            <motion.div
              key={row.label}
              layout
              className="relative border-b border-white/[0.04] last:border-0"
            >
              {/* Left colour stripe — gradient fade top/bottom */}
              <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${accentBar}`}
                style={{ opacity: 0.9 }} />

              {/* Row background glow */}
              <div className="absolute inset-0 pointer-events-none"
                style={{ background: row.color === 'orange'
                  ? `linear-gradient(90deg, rgba(245,130,32,${isFirst ? '0.10' : '0.04'}) 0%, transparent 55%)`
                  : `linear-gradient(90deg, rgba(0,191,255,${isFirst ? '0.10' : '0.04'}) 0%, transparent 55%)` }} />

              <div className={`relative grid ${TABLE_GRID} gap-x-3 px-4 py-6 items-center`}>

                {/* Position badge */}
                <div className="flex items-center justify-center">
                  {isFirst ? (
                    <div className="w-9 h-9 rounded-xl bg-rl-gold/20 border border-rl-gold/30 flex items-center justify-center">
                      <Crown size={16} className="text-rl-gold" />
                    </div>
                  ) : (
                    <span className="display font-black text-3xl text-slate-700 tabular-nums">{idx + 1}</span>
                  )}
                </div>

                {/* Club info */}
                <div className="min-w-0 pr-3">
                  <div className={`display font-black text-2xl sm:text-3xl tracking-wide leading-none ${accentText} ${isFirst ? accentGlow : ''}`}>
                    {row.label}
                  </div>
                  <div className="text-sm text-slate-400 mt-1.5 leading-snug font-medium">
                    {row.players.map((uid) => playerById[uid]?.displayName || '…').join(' & ')}
                  </div>
                  {/* Progress bar */}
                  <div className="mt-3 flex items-center gap-2.5">
                    <div className="flex-1 h-2 rounded-full bg-white/[0.06] overflow-hidden">
                      <motion.div
                        className={`h-full rounded-full ${accentBar}`}
                        style={{ boxShadow: row.color === 'orange'
                          ? '0 0 6px rgba(245,130,32,0.6)'
                          : '0 0 6px rgba(0,191,255,0.6)' }}
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 1, ease: 'easeOut' }}
                      />
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums flex-shrink-0 font-semibold">
                      {row.wins} / {MATCH_LIMIT}
                    </span>
                  </div>
                </div>

                {/* MP */}
                <div className="text-center">
                  <span className="text-lg text-slate-400 tabular-nums font-bold">{mp}</span>
                </div>

                {/* W */}
                <div className="text-center">
                  <span className="text-lg font-black text-green-400 tabular-nums">{row.wins}</span>
                </div>

                {/* L */}
                <div className="text-center">
                  <span className="text-lg text-red-500/70 tabular-nums font-bold">{row.losses}</span>
                </div>

                {/* Last 5 */}
                <div className="hidden sm:flex items-center justify-center gap-1.5">
                  <FormDots results={row.form} />
                </div>

                {/* Pts — dominant number */}
                <div className="text-center">
                  <span className={`display font-black text-4xl tabular-nums leading-none ${accentText} ${isFirst ? accentGlow : ''}`}>
                    {row.pts}
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })}

        {/* Match official footer */}
        <div className="px-4 py-4 border-t border-white/[0.07] flex items-center justify-between gap-3"
          style={{ background: 'rgba(255,255,255,0.018)' }}>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rl-orange/15 border border-rl-orange/20 flex items-center justify-center flex-shrink-0">
              <Crown size={14} className="text-rl-orange" />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold leading-none">Match Official</div>
              <div className="font-bold text-base mt-0.5 text-slate-200">{officialPlayer?.displayName || '…'}</div>
            </div>
          </div>
          {isOfficial ? (
            <button onClick={onLog} className="btn-primary">
              <ClipboardList size={16} /> Log match
            </button>
          ) : (
            <span className="text-sm text-slate-500">Logs all matches</span>
          )}
        </div>
      </div>

    </div>
  );
}

/* ────────────────────────────────────────────────────────── */
/* Phase: Completed                                          */
/* ────────────────────────────────────────────────────────── */

/* ── Confetti canvas ── */

function Confetti() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;

    const COLORS = ['#f58220', '#00bfff', '#ffc847', '#ff4545', '#a8ff78', '#ff88cc', '#fff'];
    const particles = Array.from({ length: 160 }, () => ({
      x:        Math.random() * canvas.width,
      y:        Math.random() * canvas.height * -0.5 - 20,
      w:        Math.random() * 10 + 5,
      h:        Math.random() * 5 + 3,
      color:    COLORS[Math.floor(Math.random() * COLORS.length)],
      rotation: Math.random() * 360,
      rotSpeed: (Math.random() - 0.5) * 7,
      vx:       (Math.random() - 0.5) * 2.5,
      vy:       Math.random() * 3.5 + 2,
      opacity:  1,
    }));

    const startTime = Date.now();
    const DURATION   = 5000;
    const FADE_START = 3800;
    let raf;

    function draw() {
      const elapsed = Date.now() - startTime;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotSpeed;
        if (elapsed > FADE_START) {
          p.opacity = Math.max(0, 1 - (elapsed - FADE_START) / (DURATION - FADE_START));
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.globalAlpha = p.opacity;
        ctx.fillStyle   = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (elapsed < DURATION) {
        raf = requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-[60]"
    />
  );
}

function CompletedPhase({ league, playerById, onNewLeague, onResetSeason }) {
  const { teamA = [], teamB = [], teamAMatchWins = 0, teamBMatchWins = 0 } = league;
  const winner = teamAMatchWins >= teamBMatchWins ? 'A' : 'B';
  const winningTeam = winner === 'A' ? teamA : teamB;
  const winnerColor = winner === 'A' ? 'text-rl-orange neon-orange' : 'text-rl-blue neon-blue';

  return (
    <div className="space-y-5">
      {/* Confetti burst on load */}
      <Confetti />

      {/* Champion banner */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative panel overflow-hidden p-8 text-center"
      >
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: winner === 'A'
            ? 'radial-gradient(60% 120% at 50% 0%, rgba(245,130,32,0.15), transparent)'
            : 'radial-gradient(60% 120% at 50% 0%, rgba(0,191,255,0.12), transparent)' }} />
        <Trophy size={36} className="mx-auto text-rl-gold mb-3" />
        <div className="label flex items-center justify-center gap-1.5 mb-1">
          <Crown size={12} className="text-rl-gold" /> League Champions
        </div>
        <div className={`display text-4xl font-black ${winnerColor}`}>Team {winner}</div>
        <div className="text-slate-300 mt-1 font-semibold">
          {winningTeam.map((uid) => playerById[uid]?.displayName || '…').join(' & ')}
        </div>
        <div className="text-slate-500 text-sm mt-1 tabular-nums">
          Final: {teamAMatchWins}–{teamBMatchWins}
        </div>
        <div className="flex items-center justify-center gap-3 mt-6 flex-wrap">
          <button onClick={onNewLeague} className="btn-primary">
            <Users2 size={16} /> New league
          </button>
          <button onClick={onResetSeason} className="btn-secondary">
            <RotateCcw size={15} /> Reset season
          </button>
        </div>
      </motion.div>
    </div>
  );
}

/* ── Reset Season Modal ── */

function ResetSeasonModal({ onClose }) {
  const [label, setLabel] = useState(`Season — ${new Date().toLocaleDateString()}`);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function handleReset() {
    setBusy(true);
    setError('');
    try {
      await resetSeason({ label });
      setDone(true);
    } catch (e) {
      setError(e.message || 'Failed to reset');
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="relative w-full max-w-md glass p-6 sm:p-8"
        initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 240, damping: 22 }}
        onClick={(e) => e.stopPropagation()}
      >
        {done ? (
          <div className="text-center py-4">
            <motion.div
              initial={{ scale: 0.4 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 18 }}
              className="w-14 h-14 rounded-full bg-green-500/20 border border-green-500/30 flex items-center justify-center mx-auto mb-4"
            >
              <Check size={24} className="text-green-400" />
            </motion.div>
            <h2 className="display text-xl font-black">Season archived!</h2>
            <p className="text-slate-400 text-sm mt-1">All stats reset to Bronze I. Fresh start.</p>
            <button onClick={onClose} className="btn-primary mt-6 mx-auto">Done</button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                <RotateCcw size={18} className="text-red-400" />
              </div>
              <div>
                <h2 className="display text-xl font-black tracking-wide">Reset Season</h2>
                <p className="text-sm text-slate-400">Archive stats and start fresh.</p>
              </div>
            </div>

            <div className="glass-soft p-3 rounded-xl mb-5 text-sm text-slate-300 space-y-1">
              <p>✓ Current player stats saved to season archive</p>
              <p>✓ All MMR reset to Bronze I</p>
              <p>✓ Match & session history cleared</p>
              <p className="text-slate-500 text-xs mt-2">This cannot be undone — the archive is read-only.</p>
            </div>

            <div className="mb-5">
              <label className="text-xs text-slate-500 uppercase tracking-widest font-bold mb-1.5 block">Season label</label>
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="input w-full"
                placeholder="Season 1"
              />
            </div>

            {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

            <div className="flex justify-between gap-3">
              <button onClick={onClose} className="btn-secondary">Cancel</button>
              <button
                onClick={handleReset}
                disabled={busy || !label.trim()}
                className="bg-red-500/20 border border-red-500/30 text-red-300 hover:bg-red-500/30 px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {busy ? 'Archiving…' : <><RotateCcw size={14} /> Reset season</>}
              </button>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}

/* ────────────────────────────────────────────────────────── */
/* Shared sub-components                                     */
/* ────────────────────────────────────────────────────────── */

function StatusBadge({ status }) {
  const map = {
    setup:     { label: 'Setup',    cls: 'bg-slate-500/20 text-slate-400' },
    voting:    { label: 'Voting',   cls: 'bg-rl-orange/20 text-rl-orange' },
    active:    { label: 'Active',   cls: 'bg-green-500/20 text-green-400' },
    completed: { label: 'Finished', cls: 'bg-rl-gold/20 text-rl-gold'    },
  };
  const s = map[status] || map.setup;
  return (
    <span className={`text-[9px] uppercase tracking-[0.2em] px-2 py-0.5 rounded font-bold ${s.cls}`}>
      {s.label}
    </span>
  );
}

function TeamCard({ color, label, players, playerById, compact }) {
  const accent = color === 'orange' ? 'text-rl-orange' : 'text-rl-blue';
  const border = color === 'orange' ? 'border-rl-orange/20' : 'border-rl-blue/20';
  return (
    <div className={`glass-soft p-4 rounded-xl border ${border}`}>
      <div className={`display font-bold tracking-wide text-sm mb-3 ${accent}`}>{label}</div>
      <div className="space-y-2">
        {players.length === 0
          ? <div className="text-xs text-slate-600">No players assigned</div>
          : players.map((uid) => {
            const p = playerById[uid];
            return (
              <div key={uid} className="flex items-center gap-2">
                {!compact && <RankBadge mmr={p?.mmr ?? 0} size="sm" showLabel={false} animate={false} />}
                <div>
                  <div className="text-sm font-semibold leading-tight">{p?.displayName || '…'}</div>
                  {p?.username && <div className="text-[10px] text-slate-500">@{p.username}</div>}
                </div>
              </div>
            );
          })
        }
      </div>
    </div>
  );
}


function FormDots({ results }) {
  return (
    <>
      {Array.from({ length: 5 }).map((_, i) => {
        const r = results[i];
        if (!r) {
          return (
            <span key={i}
              className="w-7 h-7 rounded-full border border-white/[0.10] bg-white/[0.03]" />
          );
        }
        const isW = r === 'W';
        return (
          <motion.span
            key={i}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: i * 0.05, type: 'spring', stiffness: 300, damping: 20 }}
            className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black ${
              isW
                ? 'bg-green-500 text-white shadow-[0_0_10px_rgba(34,197,94,0.55)]'
                : 'bg-red-500   text-white shadow-[0_0_10px_rgba(239,68,68,0.50)]'
            }`}
          >
            {r}
          </motion.span>
        );
      })}
    </>
  );
}

function EmptyState({ onSetup }) {
  return (
    <div className="glass p-12 text-center">
      <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-white/[0.06] border border-white/[0.10] flex items-center justify-center">
        <Shield size={28} className="text-rl-orange" />
      </div>
      <div className="display text-2xl font-black">No league configured</div>
      <p className="text-slate-400 mt-2 text-sm max-w-xs mx-auto">
        Set your two fixed teams and kick off the league.
      </p>
      <button onClick={onSetup} className="btn-primary mt-6">
        <Settings size={16} /> Set up league
      </button>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <div className="h-10 w-48 rounded-xl bg-white/[0.03] animate-pulse" />
      <div className="h-40 rounded-xl bg-white/[0.03] animate-pulse" />
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="h-24 rounded-xl bg-white/[0.03] animate-pulse" />
        <div className="h-24 rounded-xl bg-white/[0.03] animate-pulse" />
      </div>
    </div>
  );
}

/* ── Dev panel ── */

const TEST_UIDS = ['test-player-1', 'test-player-2', 'test-player-3'];
const TEST_NAMES = ['Alex', 'Jordan', 'Sam'];

function DevPanel({ league, userId, onClear }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function seed() {
    if (!userId) return;
    setBusy(true); setMsg('');
    try {
      for (let i = 0; i < 3; i++) {
        await setDoc(doc(db, 'players', TEST_UIDS[i]), {
          uid: TEST_UIDS[i],
          displayName: `${TEST_NAMES[i]} (Test)`,
          username: TEST_NAMES[i].toLowerCase() + '_test',
          mmr: 500 + i * 120,
          peakMmr: 500 + i * 120,
          wins: i, losses: 0,
          currentStreak: 0, bestStreak: 0,
          gamesPlayed: i, kind: 'test',
          email: null, photoURL: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await addDoc(collection(db, 'friendRequests'), {
          from: userId,
          to: TEST_UIDS[i],
          status: 'accepted',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setMsg('✓ 3 test players seeded and added as friends');
    } catch (e) { setMsg('Error: ' + e.message); }
    finally { setBusy(false); }
  }

  async function autoVote() {
    if (!league || league.status !== 'voting') { setMsg('Open voting first'); return; }
    setBusy(true); setMsg('');
    try {
      const allPlayers = [...(league.teamA || []), ...(league.teamB || [])];
      for (const uid of allPlayers) {
        await castVote({ voterUid: uid, nomineeUid: userId });
      }
      setMsg('✓ All votes cast — you are the match official');
    } catch (e) { setMsg('Error: ' + e.message); }
    finally { setBusy(false); }
  }

  async function clearLeague() {
    setBusy(true); setMsg('');
    try {
      await deleteDoc(doc(db, 'teamLeague', 'current'));
      onClear?.();
    } catch (e) { setMsg('Error: ' + e.message); }
    finally { setBusy(false); }
  }

  async function declareWinner() {
    if (!league || league.status !== 'active') { setMsg('League must be active to declare a winner'); return; }
    setBusy(true); setMsg('');
    try {
      const aWins = 8;
      const bWins = MATCH_LIMIT - aWins; // 7 — total = 15, Team A wins
      const entry = {
        leagueId: league.leagueId || null,
        winner: 'A',
        teamA: league.teamA,
        teamB: league.teamB,
        teamAMatchWins: aWins,
        teamBMatchWins: bWins,
        completedAt: new Date(),
      };
      await updateDoc(doc(db, 'teamLeague', 'current'), {
        status: 'completed',
        teamAMatchWins: aWins,
        teamBMatchWins: bWins,
        leagueHistory: [...(league.leagueHistory || []), entry],
      });
      setMsg('✓ Team A declared winner');
    } catch (e) { setMsg('Error: ' + e.message); }
    finally { setBusy(false); }
  }

  async function cleanup() {
    setBusy(true); setMsg('');
    try {
      for (const uid of TEST_UIDS) {
        try { await deleteDoc(doc(db, 'players', uid)); } catch {}
      }
      if (userId) {
        const snap = await getDocs(query(collection(db, 'friendRequests'), where('from', '==', userId)));
        for (const d of snap.docs) {
          if (TEST_UIDS.includes(d.data().to)) await deleteDoc(d.ref);
        }
      }
      setMsg('✓ Test data cleared');
    } catch (e) { setMsg('Error: ' + e.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="border border-dashed border-amber-500/30 rounded-xl p-4 bg-amber-500/[0.03]">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[10px] text-amber-500 font-bold uppercase tracking-widest">Dev Tools</span>
        <span className="text-[9px] text-slate-600">· development only</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={seed} disabled={busy}
          className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 disabled:opacity-40 transition-colors">
          Seed 3 test players + friends
        </button>
        <button onClick={autoVote} disabled={busy || !league || league.status !== 'voting'}
          className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-slate-300 disabled:opacity-40 transition-colors">
          Cast all votes → me
        </button>
        <button onClick={declareWinner} disabled={busy || !league || league.status !== 'active'}
          className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-500 disabled:opacity-40 transition-colors">
          Declare Team A winner
        </button>
        <button onClick={clearLeague} disabled={busy}
          className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-500 disabled:opacity-40 transition-colors">
          Clear league
        </button>
        <button onClick={cleanup} disabled={busy}
          className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-500 disabled:opacity-40 transition-colors">
          Clear test data
        </button>
      </div>
      {msg && <p className="text-xs text-slate-400 mt-2">{msg}</p>}
    </div>
  );
}

/* ── Configure modal — invite friends to teams ── */

function ConfigureModal({ players, current, userId, onClose }) {
  const [assignments, setAssignments] = useState(() => {
    // Pre-fill from existing invites when reconfiguring
    if (current?.inviteStatus) {
      const prev = {};
      Object.entries(current.inviteStatus).forEach(([uid, { team }]) => { prev[uid] = team; });
      return prev;
    }
    return {};
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const teamA = Object.entries(assignments).filter(([, t]) => t === 'A').map(([uid]) => uid);
  const teamB = Object.entries(assignments).filter(([, t]) => t === 'B').map(([uid]) => uid);
  const ready = teamA.length === 2 && teamB.length === 2;

  function toggleTeam(uid, team) {
    setAssignments((prev) => ({ ...prev, [uid]: prev[uid] === team ? null : team }));
  }

  async function sendInvites() {
    if (!ready) return;
    setSaving(true);
    setError('');
    try {
      const invites = {};
      Object.entries(assignments).forEach(([uid, team]) => { if (team) invites[uid] = team; });
      await configureLeague({ invites, createdBy: userId });
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="relative w-full max-w-lg glass p-6 sm:p-8 max-h-[90vh] overflow-y-auto"
        initial={{ scale: 0.92, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 240, damping: 22 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center">
            <Swords size={18} className="text-rl-orange" />
          </div>
          <div>
            <h2 className="display text-xl font-black tracking-wide">Invite to League</h2>
            <p className="text-sm text-slate-400">Assign friends to teams — they'll get an invite.</p>
          </div>
        </div>

        {/* Slot counters */}
        <div className="flex items-center gap-4 mb-5 mt-4">
          <div className="flex items-center gap-1.5 text-sm">
            <span className="w-2 h-2 rounded-full bg-rl-orange" />
            <span className="text-slate-400">Team A:</span>
            <span className={`font-black tabular-nums ${teamA.length === 2 ? 'text-rl-orange' : 'text-white'}`}>
              {teamA.length}/2
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-sm">
            <span className="w-2 h-2 rounded-full bg-rl-blue" />
            <span className="text-slate-400">Team B:</span>
            <span className={`font-black tabular-nums ${teamB.length === 2 ? 'text-rl-blue' : 'text-white'}`}>
              {teamB.length}/2
            </span>
          </div>
          {ready && (
            <motion.span
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className="ml-auto text-xs text-green-400 font-bold"
            >
              ✓ Ready to send
            </motion.span>
          )}
        </div>

        {/* Player list */}
        {players.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-sm">
            Add friends first via the Friends page.
          </div>
        ) : (
          <div className="space-y-2">
            {players.map((p) => {
              const assigned = assignments[p.id];
              const aFull = teamA.length >= 2 && assigned !== 'A';
              const bFull = teamB.length >= 2 && assigned !== 'B';

              return (
                <motion.div
                  key={p.id}
                  layout
                  className={`flex items-center gap-3 p-3.5 rounded-xl border transition-colors ${
                    assigned === 'A' ? 'bg-rl-orange/[0.07] border-rl-orange/25' :
                    assigned === 'B' ? 'bg-rl-blue/[0.07] border-rl-blue/25' :
                    'bg-white/[0.03] border-white/[0.07]'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm truncate">{p.displayName}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {p.username ? `@${p.username} · ` : ''}{Math.round(p.mmr ?? 0)} MMR
                    </div>
                  </div>

                  {/* Team A button */}
                  <button
                    onClick={() => !aFull && toggleTeam(p.id, 'A')}
                    disabled={aFull}
                    className={`w-9 h-9 rounded-lg text-xs font-black transition-all flex-shrink-0 ${
                      assigned === 'A'
                        ? 'bg-rl-orange text-rl-navyDeep shadow-[0_0_12px_rgba(245,130,32,0.4)]'
                        : aFull
                        ? 'bg-white/[0.03] text-slate-700 cursor-not-allowed'
                        : 'bg-rl-orange/10 text-rl-orange hover:bg-rl-orange/20'
                    }`}
                  >
                    A
                  </button>

                  {/* Team B button */}
                  <button
                    onClick={() => !bFull && toggleTeam(p.id, 'B')}
                    disabled={bFull}
                    className={`w-9 h-9 rounded-lg text-xs font-black transition-all flex-shrink-0 ${
                      assigned === 'B'
                        ? 'bg-rl-blue text-rl-navyDeep shadow-[0_0_12px_rgba(0,191,255,0.4)]'
                        : bFull
                        ? 'bg-white/[0.03] text-slate-700 cursor-not-allowed'
                        : 'bg-rl-blue/10 text-rl-blue hover:bg-rl-blue/20'
                    }`}
                  >
                    B
                  </button>
                </motion.div>
              );
            })}
          </div>
        )}

        {error && <p className="text-rl-orange text-sm mt-4">{error}</p>}

        <div className="flex justify-between gap-3 mt-6">
          <button onClick={onClose} className="btn-secondary">Cancel</button>
          <button
            onClick={sendInvites}
            disabled={!ready || saving}
            className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? 'Sending…' : <><Check size={16} /> Send invites</>}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
