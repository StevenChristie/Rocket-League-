import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, UserPlus, Check, X, Clock, Users, AtSign, Loader } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useFriends } from '../hooks/useFriends.js';
import { findPlayerByUsername } from '../lib/firebase.js';
import { sendFriendRequest, acceptFriendRequest, declineFriendRequest } from '../lib/friends.js';
import { usePlayers } from '../hooks/usePlayers.js';
import { useMemo } from 'react';

export default function Friends() {
  const { user } = useAuth();
  const { incoming, outgoing, friends, friendUids, loading } = useFriends(user?.uid);
  const { players } = usePlayers();

  const playerById = useMemo(
    () => Object.fromEntries(players.map((p) => [p.id, p])),
    [players]
  );

  return (
    <div className="space-y-8 pb-24 md:pb-10 max-w-2xl mx-auto">
      <header>
        <div className="label">Friend network</div>
        <h1 className="display text-3xl sm:text-4xl font-black tracking-wide mt-1">Friends</h1>
        <p className="text-slate-400 text-sm mt-1">
          Search by username to add friends. Once accepted they appear on the leaderboard.
        </p>
      </header>

      <AddFriendCard uid={user?.uid} friendUids={friendUids} />

      {incoming.length > 0 && (
        <Section title="Incoming Requests" icon={<UserPlus size={16} className="text-rl-orange" />} count={incoming.length}>
          <ul className="space-y-2">
            {incoming.map((req) => (
              <RequestRow
                key={req.id}
                req={req}
                player={playerById[req.from]}
                mode="incoming"
              />
            ))}
          </ul>
        </Section>
      )}

      {outgoing.length > 0 && (
        <Section title="Sent Requests" icon={<Clock size={16} className="text-slate-400" />}>
          <ul className="space-y-2">
            {outgoing.map((req) => (
              <RequestRow
                key={req.id}
                req={req}
                player={playerById[req.to]}
                mode="outgoing"
              />
            ))}
          </ul>
        </Section>
      )}

      <Section
        title="Friends"
        icon={<Users size={16} className="text-rl-blue" />}
        count={friendUids.length}
      >
        {loading ? (
          <div className="space-y-2">
            {[0, 1].map((i) => <div key={i} className="h-14 rounded-xl bg-white/[0.03] animate-pulse" />)}
          </div>
        ) : friends.length === 0 ? (
          <div className="glass-soft p-6 text-center text-slate-400 text-sm">
            No friends yet. Search for someone by their @username above.
          </div>
        ) : (
          <ul className="space-y-2">
            {friends.map((f) => {
              const uid = f.from === user?.uid ? f.to : f.from;
              const p = playerById[uid];
              return (
                <FriendRow key={f.id} player={p} uid={uid} requestId={f.id} />
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

function Section({ title, icon, count, children }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        {icon}
        <h2 className="display text-sm font-bold tracking-[0.25em] text-slate-300 uppercase">{title}</h2>
        {count != null && (
          <span className="text-xs text-slate-500 tabular-nums ml-auto">{count}</span>
        )}
      </div>
      {children}
    </section>
  );
}

function AddFriendCard({ uid, friendUids }) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState(null); // player | 'not_found'
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function search(e) {
    e.preventDefault();
    const q = query.replace('@', '').toLowerCase().trim();
    if (!q) return;
    setSearching(true);
    setResult(null);
    setFeedback('');
    try {
      const p = await findPlayerByUsername(q);
      setResult(p || 'not_found');
    } finally {
      setSearching(false);
    }
  }

  async function send() {
    if (!result || result === 'not_found' || !uid) return;
    setSending(true);
    setFeedback('');
    try {
      const outcome = await sendFriendRequest(uid, result.id);
      if (outcome === 'sent') setFeedback('Request sent!');
      else if (outcome === 'already_friends') setFeedback('Already friends.');
      else if (outcome === 'already_sent') setFeedback('Request already pending.');
      else if (outcome === 'self') setFeedback("That's you!");
      setResult(null);
      setQuery('');
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setSending(false);
    }
  }

  const isFriend = result && result !== 'not_found' && friendUids.includes(result.id);
  const isSelf = result && result !== 'not_found' && result.id === uid;

  return (
    <div className="glass p-5 space-y-4">
      <div className="flex items-center gap-2 mb-1">
        <AtSign size={16} className="text-rl-orange" />
        <span className="display font-bold tracking-wide text-sm">Add by username</span>
      </div>

      <form onSubmit={search} className="flex gap-2">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 select-none">@</span>
          <input
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setResult(null); setFeedback(''); }}
            placeholder="username"
            className="input pl-7 w-full"
          />
        </div>
        <button type="submit" className="btn-secondary" disabled={!query.trim() || searching}>
          {searching ? <Loader size={16} className="animate-spin" /> : <Search size={16} />}
          Search
        </button>
      </form>

      <AnimatePresence>
        {result && result !== 'not_found' && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-3 glass-soft p-3 rounded-xl"
          >
            <div className="w-9 h-9 rounded-full bg-rl-orange/20 flex items-center justify-center text-sm font-bold flex-shrink-0">
              {(result.displayName || '?').slice(0, 1).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold truncate">{result.displayName}</div>
              <div className="text-slate-400 text-xs">@{result.username}</div>
            </div>
            {!isSelf && !isFriend && (
              <button onClick={send} disabled={sending} className="btn-primary text-sm">
                {sending ? <Loader size={14} className="animate-spin" /> : <UserPlus size={14} />}
                Add
              </button>
            )}
            {isFriend && <span className="text-xs text-green-400 font-bold">Already friends</span>}
            {isSelf && <span className="text-xs text-slate-400">That's you</span>}
          </motion.div>
        )}
        {result === 'not_found' && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="text-slate-400 text-sm"
          >
            No player found with that username.
          </motion.p>
        )}
      </AnimatePresence>

      {feedback && <p className="text-green-400 text-sm">{feedback}</p>}
    </div>
  );
}

function RequestRow({ req, player, mode }) {
  const [acting, setActing] = useState(false);

  async function accept() {
    setActing(true);
    try { await acceptFriendRequest(req.id); } finally { setActing(false); }
  }
  async function decline() {
    setActing(true);
    try { await declineFriendRequest(req.id); } finally { setActing(false); }
  }

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="glass-soft p-3 flex items-center gap-3"
    >
      <div className="w-9 h-9 rounded-full bg-rl-orange/20 flex items-center justify-center text-sm font-bold flex-shrink-0">
        {(player?.displayName || '?').slice(0, 1).toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-bold truncate">{player?.displayName || req.from || req.to}</div>
        {player?.username && <div className="text-slate-400 text-xs">@{player.username}</div>}
      </div>
      {mode === 'incoming' ? (
        <div className="flex gap-2">
          <button onClick={accept} disabled={acting} className="btn-primary text-sm py-1.5 px-3">
            <Check size={14} /> Accept
          </button>
          <button onClick={decline} disabled={acting} className="btn-secondary text-sm py-1.5 px-3">
            <X size={14} />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">Pending</span>
          <button onClick={decline} disabled={acting} className="btn-ghost text-xs py-1 px-2">
            <X size={12} /> Cancel
          </button>
        </div>
      )}
    </motion.li>
  );
}

function FriendRow({ player, uid, requestId }) {
  const [removing, setRemoving] = useState(false);

  async function remove() {
    if (!confirm('Remove this friend?')) return;
    setRemoving(true);
    try { await declineFriendRequest(requestId); } finally { setRemoving(false); }
  }

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="glass-soft p-3 flex items-center gap-3"
    >
      <div className="w-9 h-9 rounded-full bg-rl-blue/20 flex items-center justify-center text-sm font-bold flex-shrink-0">
        {(player?.displayName || '?').slice(0, 1).toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-bold truncate">{player?.displayName || uid}</div>
        {player?.username && <div className="text-slate-400 text-xs">@{player.username}</div>}
      </div>
      <button onClick={remove} disabled={removing} className="btn-ghost text-xs py-1 px-2 text-slate-500">
        <X size={12} />
      </button>
    </motion.li>
  );
}
