// Rocket League-style ranking ladder.
// Each tier has 3 divisions (except Supersonic Legend, which is a single tier).
// MMR thresholds are friend-league scale, not real RL — tuned so a casual group
// progresses meaningfully across a few months of weekly play.

export const TIERS = [
  { key: 'bronze',    name: 'Bronze',             color: '#A45A2A', glow: 'rgba(164, 90, 42, 0.5)'  },
  { key: 'silver',    name: 'Silver',             color: '#B8C4CC', glow: 'rgba(184, 196, 204, 0.5)'},
  { key: 'gold',      name: 'Gold',               color: '#FFC847', glow: 'rgba(255, 200, 71, 0.55)'},
  { key: 'platinum',  name: 'Platinum',           color: '#7DD8E0', glow: 'rgba(125, 216, 224, 0.55)'},
  { key: 'diamond',   name: 'Diamond',            color: '#5AB1FF', glow: 'rgba(90, 177, 255, 0.6)' },
  { key: 'champion',  name: 'Champion',           color: '#A86BFF', glow: 'rgba(168, 107, 255, 0.6)'},
  { key: 'gc',        name: 'Grand Champion',     color: '#FF5C5C', glow: 'rgba(255, 92, 92, 0.65)' },
  { key: 'ssl',       name: 'Supersonic Legend',  color: '#F5F5F5', glow: 'rgba(255, 255, 255, 0.7)'},
];

// MMR per tier — width within each tier is divided into 3 equal divisions
// (except SSL, which is open-ended).
// Increasing tier width as we go up to make later ranks feel meaningful.
export const TIER_RANGES = [
  { key: 'bronze',   min: 0,    max: 300,  divisions: 3 },
  { key: 'silver',   min: 300,  max: 600,  divisions: 3 },
  { key: 'gold',     min: 600,  max: 950,  divisions: 3 },
  { key: 'platinum', min: 950,  max: 1300, divisions: 3 },
  { key: 'diamond',  min: 1300, max: 1700, divisions: 3 },
  { key: 'champion', min: 1700, max: 2150, divisions: 3 },
  { key: 'gc',       min: 2150, max: 2650, divisions: 3 },
  { key: 'ssl',      min: 2650, max: Infinity, divisions: 1 },
];

export const STARTING_MMR = 0; // start everyone at Bronze I

// MMR adjustment per match win / loss.
// Wins tighter at higher ranks, losses gentler — friend-group dynamics.
// You can tune these to taste.
export function mmrDelta({ winnerMmr, loserMmr }) {
  const K = 32; // base swing
  const expected = 1 / (1 + Math.pow(10, (loserMmr - winnerMmr) / 400));
  const delta = Math.round(K * (1 - expected));
  // Floor + ceiling to keep things moving even with mismatched ranks
  return Math.max(8, Math.min(48, delta));
}

export function getTierByKey(key) {
  return TIERS.find((t) => t.key === key) || TIERS[0];
}

export function getRangeByKey(key) {
  return TIER_RANGES.find((r) => r.key === key) || TIER_RANGES[0];
}

// Resolve an MMR number into a tier + division ("Diamond II", etc.)
export function rankFromMmr(mmr) {
  const range = TIER_RANGES.find((r) => mmr >= r.min && mmr < r.max) || TIER_RANGES[TIER_RANGES.length - 1];
  const tier = getTierByKey(range.key);

  let division = 1;
  let progressInDivision = 0;
  let divisionMin = range.min;
  let divisionMax = range.max;

  if (range.divisions > 1 && Number.isFinite(range.max)) {
    const span = (range.max - range.min) / range.divisions;
    division = Math.min(range.divisions, Math.floor((mmr - range.min) / span) + 1);
    divisionMin = range.min + (division - 1) * span;
    divisionMax = range.min + division * span;
    progressInDivision = (mmr - divisionMin) / (divisionMax - divisionMin);
  } else {
    progressInDivision = 1;
  }

  // Progress across the entire tier (for the big bar)
  const tierProgress = Number.isFinite(range.max)
    ? (mmr - range.min) / (range.max - range.min)
    : 1;

  const divisionLabel = range.divisions > 1 ? ['I', 'II', 'III'][division - 1] : '';
  const fullName = range.divisions > 1 ? `${tier.name} ${divisionLabel}` : tier.name;

  return {
    mmr,
    tier,
    range,
    division,
    divisionLabel,
    fullName,
    progressInDivision: Math.max(0, Math.min(1, progressInDivision)),
    tierProgress: Math.max(0, Math.min(1, tierProgress)),
    divisionMin,
    divisionMax,
  };
}

// Detects whether two MMR values straddle a tier or division boundary.
// Used to trigger rank-up animations.
export function detectRankChange(prevMmr, nextMmr) {
  const prev = rankFromMmr(prevMmr);
  const next = rankFromMmr(nextMmr);
  if (prev.tier.key !== next.tier.key) {
    return {
      changed: true,
      kind: nextMmr > prevMmr ? 'tier-up' : 'tier-down',
      prev,
      next,
    };
  }
  if (prev.division !== next.division) {
    return {
      changed: true,
      kind: nextMmr > prevMmr ? 'division-up' : 'division-down',
      prev,
      next,
    };
  }
  return { changed: false, prev, next };
}

// Apply a single match result, returning new MMR for both players.
// Wins drive ranking; goals are recorded but don't affect MMR (per user spec).
export function applyMatchResult({ winnerMmr, loserMmr }) {
  const delta = mmrDelta({ winnerMmr, loserMmr });
  return {
    winnerMmr: winnerMmr + delta,
    loserMmr: Math.max(0, loserMmr - delta),
    delta,
  };
}
