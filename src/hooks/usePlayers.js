import { useEffect, useState } from 'react';
import {
  db,
  collection,
  query,
  orderBy,
  onSnapshot,
  isFirebaseConfigured,
} from '../lib/firebase.js';

export function usePlayers() {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setLoading(false);
      return;
    }
    const q = query(collection(db, 'players'), orderBy('mmr', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setPlayers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return unsub;
  }, []);

  return { players, loading };
}

export function useRecentMatches(maxN = 25) {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) {
      setLoading(false);
      return;
    }
    const q = query(collection(db, 'matches'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setMatches(snap.docs.slice(0, maxN).map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return unsub;
  }, [maxN]);

  return { matches, loading };
}
