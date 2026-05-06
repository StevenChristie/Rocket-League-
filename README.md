# RL League — Friends Tracker

A modern, animated 2v2 Rocket League ladder for you and your friends. Logs sessions of 4 games (1 warmup + best-of-3), tracks wins, and pushes everyone up a Bronze → Supersonic Legend rank ladder with proper rank-up celebrations.

Built with **React + Vite + Tailwind + Framer Motion**, backed by **Firebase Auth + Firestore**, ready to deploy on **Firebase Hosting**.

---

## Features

- **Google sign-in** — every friend signs in with their own Google account; new players are seeded at Silver II.
- **Full RL-style ladder** — Bronze, Silver, Gold, Platinum, Diamond, Champion, Grand Champion, Supersonic Legend. Three divisions per tier.
- **MMR per win, not per goal** — wins drive rank; scores are recorded for posterity but don't affect MMR (per spec).
- **Warmup excluded** — the first game is logged but doesn't move MMR. Best-of-3 is what counts.
- **Animated leaderboard** — chevron-stack rank badges, division progress bars with shimmer, hot-streak flames, smooth re-ordering.
- **Rank-up moments** — full-screen tier-up modal with particle burst when someone crosses Gold → Platinum etc.
- **Match history** — every game stored in Firestore with team comp, score, winner, and MMR delta.

---

## Quick start

```bash
npm install
cp .env.example .env   # fill in your Firebase config (see below)
npm run dev
```

The app runs at `http://localhost:5173`.

---

## Firebase setup (one-time)

1. **Create a Firebase project** at [console.firebase.google.com](https://console.firebase.google.com).
2. In the project settings → **General** → **Your apps**, click the web icon (`</>`) and register a new web app. Copy the config values.
3. **Enable Google sign-in:** Authentication → Sign-in method → Google → Enable.
4. **Create a Firestore database:** Firestore Database → Create database → start in production mode → pick a region.
5. Copy `.env.example` → `.env` and paste in your config values:
   ```
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
6. **Deploy security rules** (so writes from the app work):
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase use --add        # pick the project you just created
   firebase deploy --only firestore:rules,firestore:indexes
   ```

---

## Deploy to Firebase Hosting

```bash
firebase init hosting     # only the first time. Public dir: dist. SPA: yes.
npm run deploy            # builds and deploys
```

`npm run deploy` is shorthand for `npm run build && firebase deploy`.

---

## Data model (Firestore)

```
players/{uid}
  uid, displayName, email, photoURL
  mmr, peakMmr
  wins, losses, gamesPlayed
  currentStreak, bestStreak
  createdAt, updatedAt

sessions/{sessionId}
  createdBy, createdAt, closed

matches/{matchId}
  sessionId
  teamA: [uid, uid]
  teamB: [uid, uid]
  winner: 'A' | 'B'
  scoreA, scoreB    (optional, for posterity)
  isWarmup          (warmup matches don't affect MMR)
  mmrDelta          (the swing applied to each side, 0 for warmup)
  loggedBy, createdAt
```

All MMR updates run inside a Firestore transaction so a logged match and the resulting rank changes can never get out of sync.

---

## Rank tuning

Open `src/lib/ranks.js` to tweak:

- **`STARTING_MMR`** — where new players spawn (default 500 = Silver II).
- **`TIER_RANGES`** — the MMR thresholds for each tier and how many divisions each has.
- **`mmrDelta()`** — the K-factor and floor/ceiling for per-match MMR swing.

The defaults are tuned for a casual friend group playing weekly: a few months should get a regular winner to Diamond/Champion territory.

---

## Project structure

```
src/
  App.jsx              router + auth gating
  main.jsx             entry
  context/AuthContext  Google sign-in state
  lib/
    firebase.js        Firebase init + helpers
    ranks.js           rank ladder + MMR math
    sessions.js        recordMatch transaction
  hooks/usePlayers.js  live snapshot of players + matches
  components/
    Layout.jsx         header + bottom nav + page transition
    RankBadge.jsx      animated hex shield with chevron stack
    MmrBar.jsx         shimmery division progress bar
    RankUpModal.jsx    particle-burst tier-up celebration
  pages/
    Login.jsx          Google sign-in screen
    Leaderboard.jsx    hero + ranked standings
    LogSession.jsx     two-step team picker + 4-game logger
    History.jsx        recent matches feed
```

---

## Roadmap

- Head-to-head records between specific pairings
- Achievements / trophy room (10-game streak, first to Diamond, etc.)
- Seasons (quarterly reset with end-of-season trophies)
- Per-player stats page
- Season export to CSV

These were intentionally scoped out of v1 to keep the first version shippable.
