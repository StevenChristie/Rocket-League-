import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
  runTransaction,
  where,
  getDocs,
  limit,
  writeBatch,
  increment,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

export const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
// Use initializeFirestore with IndexedDB persistence so matches queue offline
export const db = app
  ? initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    })
  : null;
const googleProvider = new GoogleAuthProvider();

export async function signInWithGoogle() {
  if (!auth) throw new Error('Firebase not configured');
  const result = await signInWithPopup(auth, googleProvider);
  await ensurePlayerDoc(result.user);
  return result.user;
}

export async function signOutUser() {
  if (!auth) return;
  await signOut(auth);
}

export function watchAuthState(cb) {
  if (!auth) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, cb);
}

// Re-export everything modules need
export {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
  runTransaction,
  where,
  getDocs,
  limit,
  writeBatch,
  increment,
};

// ---- Player profile management ----

import { STARTING_MMR } from './ranks.js';

/** Returns the player doc + whether username needs to be set. */
export async function ensurePlayerDoc(user) {
  if (!db || !user) return { needsUsername: false };
  const ref = doc(db, 'players', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      displayName: user.displayName || user.email?.split('@')[0] || 'Player',
      email: user.email || null,
      photoURL: user.photoURL || null,
      kind: 'google',
      username: null,
      mmr: STARTING_MMR,
      peakMmr: STARTING_MMR,
      wins: 0,
      losses: 0,
      matchWins: 0,
      matchLosses: 0,
      currentStreak: 0,
      bestStreak: 0,
      gamesPlayed: 0,
      goals: 0,
      assists: 0,
      saves: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { needsUsername: true };
  }
  const data = snap.data();
  return { needsUsername: !data.username };
}

/** Check if a username string is valid format. */
export function isValidUsername(u) {
  return /^[a-z0-9_]{3,20}$/.test(u);
}

/** Check whether a username is already taken. Returns true (available) on any read error. */
export async function checkUsernameAvailable(username) {
  if (!db) return true;
  try {
    const snap = await getDoc(doc(db, 'usernames', username.toLowerCase()));
    return !snap.exists();
  } catch {
    // Rules not yet deployed or offline — assume available; write will be the real gate
    return true;
  }
}

/** Claim a username for a user — atomic via batch write. */
export async function claimUsername(uid, username) {
  if (!db) throw new Error('Firestore not available');
  const lower = username.toLowerCase().trim();
  if (!isValidUsername(lower)) throw new Error('Username must be 3-20 chars: letters, numbers, underscores.');
  const available = await checkUsernameAvailable(lower);
  if (!available) throw new Error('Username already taken. Pick another.');
  const batch = writeBatch(db);
  batch.set(doc(db, 'usernames', lower), { uid, createdAt: serverTimestamp() });
  batch.update(doc(db, 'players', uid), { username: lower, updatedAt: serverTimestamp() });
  await batch.commit();
}

/** Find a player by exact username. Returns player data or null. */
export async function findPlayerByUsername(username) {
  if (!db) throw new Error('Firestore not available');
  const lower = username.toLowerCase().trim();
  const snap = await getDoc(doc(db, 'usernames', lower));
  if (!snap.exists()) return null;
  const { uid } = snap.data();
  const playerSnap = await getDoc(doc(db, 'players', uid));
  if (!playerSnap.exists()) return null;
  return { id: playerSnap.id, ...playerSnap.data() };
}

/**
 * Rename a player. Friend-group trust model — anyone signed in can rename anyone.
 */
export async function renamePlayer(playerId, newName) {
  if (!db) throw new Error('Firestore not available');
  const trimmed = (newName || '').trim();
  if (!trimmed) throw new Error('Name cannot be empty');
  await updateDoc(doc(db, 'players', playerId), {
    displayName: trimmed,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Archive the current season's stats, then wipe matches/sessions and reset
 * every player back to Bronze I. The archived snapshot is saved to the
 * 'seasons' collection so history isn't lost.
 */
export async function resetSeason({ label } = {}) {
  if (!db) throw new Error('Firestore not available');

  const STARTING_MMR_VAL = (await import('./ranks.js')).STARTING_MMR;

  const [playerSnap, matchSnap, sessionSnap] = await Promise.all([
    getDocs(collection(db, 'players')),
    getDocs(collection(db, 'matches')),
    getDocs(collection(db, 'sessions')),
  ]);

  // 1. Archive a snapshot of all player stats for this season
  await addDoc(collection(db, 'seasons'), {
    label: label || `Season — ${new Date().toLocaleDateString()}`,
    archivedAt: serverTimestamp(),
    players: playerSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });

  // 2. Delete all matches & sessions, reset all player stats
  const ops = [
    ...matchSnap.docs.map((d) => ({ type: 'delete', ref: d.ref })),
    ...sessionSnap.docs.map((d) => ({ type: 'delete', ref: d.ref })),
    ...playerSnap.docs.map((d) => ({
      type: 'update',
      ref: d.ref,
      data: {
        mmr: STARTING_MMR_VAL,
        peakMmr: STARTING_MMR_VAL,
        wins: 0,
        losses: 0,
        matchWins: 0,
        matchLosses: 0,
        currentStreak: 0,
        bestStreak: 0,
        gamesPlayed: 0,
        goals: 0,
        assists: 0,
        saves: 0,
        updatedAt: serverTimestamp(),
      },
    })),
  ];

  for (let i = 0; i < ops.length; i += 499) {
    const chunk = ops.slice(i, i + 499);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'delete') batch.delete(op.ref);
      else batch.update(op.ref, op.data);
    }
    await batch.commit();
  }
}

/**
 * Delete all matches + sessions and reset every player's stats to zero.
 * Used by the dev "Clear history" button.
 */
export async function resetAllData() {
  if (!db) throw new Error('Firestore not available');

  const STARTING_MMR_VAL = (await import('./ranks.js')).STARTING_MMR;

  const [matchSnap, sessionSnap, playerSnap] = await Promise.all([
    getDocs(collection(db, 'matches')),
    getDocs(collection(db, 'sessions')),
    getDocs(collection(db, 'players')),
  ]);

  // Firestore batches are limited to 500 ops — chunk if needed
  const ops = [
    ...matchSnap.docs.map((d) => ({ type: 'delete', ref: d.ref })),
    ...sessionSnap.docs.map((d) => ({ type: 'delete', ref: d.ref })),
    ...playerSnap.docs.map((d) => ({
      type: 'update',
      ref: d.ref,
      data: {
        mmr: STARTING_MMR_VAL,
        peakMmr: STARTING_MMR_VAL,
        wins: 0,
        losses: 0,
        matchWins: 0,
        matchLosses: 0,
        currentStreak: 0,
        bestStreak: 0,
        gamesPlayed: 0,
        goals: 0,
        assists: 0,
        saves: 0,
        updatedAt: serverTimestamp(),
      },
    })),
  ];

  for (let i = 0; i < ops.length; i += 499) {
    const chunk = ops.slice(i, i + 499);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'delete') batch.delete(op.ref);
      else batch.update(op.ref, op.data);
    }
    await batch.commit();
  }
}
