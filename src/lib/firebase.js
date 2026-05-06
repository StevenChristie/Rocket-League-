import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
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
export const db = app ? getFirestore(app) : null;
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
};

// ---- Player profile management ----

import { STARTING_MMR } from './ranks.js';

export async function ensurePlayerDoc(user) {
  if (!db || !user) return;
  const ref = doc(db, 'players', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      displayName: user.displayName || user.email?.split('@')[0] || 'Player',
      email: user.email || null,
      photoURL: user.photoURL || null,
      kind: 'google', // 'google' | 'manual'
      mmr: STARTING_MMR,
      peakMmr: STARTING_MMR,
      wins: 0,
      losses: 0,
      currentStreak: 0,
      bestStreak: 0,
      gamesPlayed: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

/**
 * Create a manual ("guest") player — for friends who don't sign in with Google.
 * Anyone signed in can create one. Returns the new player id.
 */
export async function createManualPlayer({ displayName, createdBy }) {
  if (!db) throw new Error('Firestore not available');
  const ref = await addDoc(collection(db, 'players'), {
    displayName: displayName.trim(),
    kind: 'manual',
    createdBy: createdBy || null,
    mmr: STARTING_MMR,
    peakMmr: STARTING_MMR,
    wins: 0,
    losses: 0,
    currentStreak: 0,
    bestStreak: 0,
    gamesPlayed: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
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
