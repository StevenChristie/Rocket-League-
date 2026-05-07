import {
  db,
  doc,
  getDoc,
  collection,
  addDoc,
  updateDoc,
  query,
  where,
  getDocs,
  onSnapshot,
  serverTimestamp,
  deleteDoc,
} from './firebase.js';

/**
 * Send a friend request from `fromUid` to the player with the given username.
 * Returns 'sent' | 'already_friends' | 'already_sent' | 'self'
 */
export async function sendFriendRequest(fromUid, toUid) {
  if (!db) throw new Error('Firestore not available');
  if (fromUid === toUid) return 'self';

  // Check if already exists (either direction)
  const existing = await _findRequest(fromUid, toUid);
  if (existing) {
    if (existing.status === 'accepted') return 'already_friends';
    return 'already_sent';
  }

  await addDoc(collection(db, 'friendRequests'), {
    from: fromUid,
    to: toUid,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return 'sent';
}

/** Accept a pending friend request by its doc id. */
export async function acceptFriendRequest(requestId) {
  if (!db) throw new Error('Firestore not available');
  await updateDoc(doc(db, 'friendRequests', requestId), {
    status: 'accepted',
    updatedAt: serverTimestamp(),
  });
}

/** Decline or cancel a friend request (deletes it). */
export async function declineFriendRequest(requestId) {
  if (!db) throw new Error('Firestore not available');
  await deleteDoc(doc(db, 'friendRequests', requestId));
}

/**
 * Real-time listener for all friend requests involving `uid`.
 * Calls cb({ incoming: [...], outgoing: [...], friends: [...] })
 * Each item: { id, from, to, status, createdAt }
 */
export function watchFriendRequests(uid, cb) {
  if (!db) { cb({ incoming: [], outgoing: [], friends: [] }); return () => {}; }

  const qFrom = query(collection(db, 'friendRequests'), where('from', '==', uid));
  const qTo   = query(collection(db, 'friendRequests'), where('to',   '==', uid));

  let fromDocs = [];
  let toDocs   = [];

  function notify() {
    const incoming = toDocs
      .filter((d) => d.status === 'pending')
      .map((d) => ({ ...d }));
    const outgoing = fromDocs
      .filter((d) => d.status === 'pending')
      .map((d) => ({ ...d }));
    const friends = [
      ...fromDocs.filter((d) => d.status === 'accepted'),
      ...toDocs.filter((d) => d.status === 'accepted'),
    ];
    cb({ incoming, outgoing, friends });
  }

  const unsubFrom = onSnapshot(qFrom, (snap) => {
    fromDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    notify();
  });
  const unsubTo = onSnapshot(qTo, (snap) => {
    toDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    notify();
  });

  return () => { unsubFrom(); unsubTo(); };
}

/** Get all accepted friend UIDs for a user (one-shot). */
export async function getFriendUids(uid) {
  if (!db) return [];
  const [fromSnap, toSnap] = await Promise.all([
    getDocs(query(collection(db, 'friendRequests'), where('from', '==', uid), where('status', '==', 'accepted'))),
    getDocs(query(collection(db, 'friendRequests'), where('to',   '==', uid), where('status', '==', 'accepted'))),
  ]);
  const uids = new Set();
  fromSnap.docs.forEach((d) => uids.add(d.data().to));
  toSnap.docs.forEach((d) => uids.add(d.data().from));
  return [...uids];
}

async function _findRequest(uidA, uidB) {
  const [q1, q2] = await Promise.all([
    getDocs(query(collection(db, 'friendRequests'), where('from', '==', uidA), where('to', '==', uidB))),
    getDocs(query(collection(db, 'friendRequests'), where('from', '==', uidB), where('to', '==', uidA))),
  ]);
  const found = [...q1.docs, ...q2.docs][0];
  if (!found) return null;
  return { id: found.id, ...found.data() };
}
