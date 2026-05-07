import { useEffect, useState, useMemo } from 'react';
import { watchFriendRequests } from '../lib/friends.js';
import {
  db,
  collection,
  query,
  where,
  onSnapshot,
  isFirebaseConfigured,
} from '../lib/firebase.js';

/**
 * Real-time friend state for the current user.
 * Returns { incoming, outgoing, friends, friendUids, loading }
 */
export function useFriends(uid) {
  const [state, setState] = useState({ incoming: [], outgoing: [], friends: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid || !isFirebaseConfigured) { setLoading(false); return; }
    const unsub = watchFriendRequests(uid, (data) => {
      setState(data);
      setLoading(false);
    });
    return unsub;
  }, [uid]);

  const friendUids = useMemo(
    () => state.friends.map((f) => (f.from === uid ? f.to : f.from)),
    [state.friends, uid]
  );

  return { ...state, friendUids, loading };
}

/**
 * Fetches live player docs for a set of UIDs.
 * Returns { players, loading }
 */
export function useFriendPlayers(uid, friendUids) {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Include self so the user always appears on their own leaderboard
  const allUids = useMemo(
    () => (uid ? [...new Set([uid, ...friendUids])] : []),
    [uid, friendUids]
  );

  useEffect(() => {
    if (!isFirebaseConfigured || !db || allUids.length === 0) {
      setPlayers([]);
      setLoading(false);
      return;
    }

    // Firestore `in` queries are limited to 30 elements — fine for a friend group
    const chunks = [];
    for (let i = 0; i < allUids.length; i += 30) {
      chunks.push(allUids.slice(i, i + 30));
    }

    const unsubs = [];
    const results = {};

    function merge() {
      const all = Object.values(results).flat();
      all.sort((a, b) => (b.mmr ?? 0) - (a.mmr ?? 0));
      setPlayers(all);
      setLoading(false);
    }

    chunks.forEach((chunk, ci) => {
      const q = query(collection(db, 'players'), where('uid', 'in', chunk));
      const unsub = onSnapshot(q, (snap) => {
        results[ci] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        merge();
      });
      unsubs.push(unsub);
    });

    return () => unsubs.forEach((u) => u());
  }, [JSON.stringify(allUids)]);

  return { players, loading };
}
