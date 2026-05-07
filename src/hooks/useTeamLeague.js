import { useEffect, useState } from 'react';
import { watchLeague } from '../lib/teamLeague.js';
import { isFirebaseConfigured } from '../lib/firebase.js';

export function useTeamLeague() {
  const [league, setLeague] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isFirebaseConfigured) { setLoading(false); return; }
    const unsub = watchLeague((data) => {
      setLeague(data);
      setLoading(false);
    });
    return unsub;
  }, []);

  return { league, loading };
}
