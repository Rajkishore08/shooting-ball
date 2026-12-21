/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Expo / kiosk helpers: per-game leaderboards, player numbering,
 * activity tracking for the idle auto-return, and fullscreen.
 * Everything is stored in localStorage on the expo machine.
 */

export interface LeaderEntry {
  id: string;
  name: string;
  score: number;
  at: number;
}

const LB_PREFIX = 'sysol-lb-';
const PLAYER_KEY = 'sysol-player-counter';
const PLAYS_KEY = 'sysol-total-plays';
const LB_SIZE = 10;

/** Return to the portal after this long with no hand, mouse or touch activity. */
export const IDLE_RETURN_MS = 60_000;

export const GAME_NAMES: Record<string, string> = {
  fruitninja: 'Fruit Ninja AR',
  angrybirds: 'Angry Birds AR',
  starpilot: 'Star Pilot',
  skypop: 'Sky Pop',
  neonrally: 'Neon Rally',
  handduel: 'Hand Duel',
  mathcatch: 'Math Catch',
  signalrecall: 'Signal Recall',
  palmkeeper: 'Palm Keeper'
};

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
export function onLeaderboardChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getLeaderboard(gameId: string): LeaderEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LB_PREFIX + gameId) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveLeaderboard(gameId: string, list: LeaderEntry[]) {
  localStorage.setItem(LB_PREFIX + gameId, JSON.stringify(list));
  notify();
}

export function nextPlayerName(): string {
  const n = Number(localStorage.getItem(PLAYER_KEY) || 0) + 1;
  localStorage.setItem(PLAYER_KEY, String(n));
  return `Player ${n}`;
}

export function getTotalPlays(): number {
  return Number(localStorage.getItem(PLAYS_KEY) || 0);
}

/**
 * Record a finished game. Returns the entry id and its 1-based rank,
 * or rank 0 if the score did not make the top 10.
 */
export function submitScore(gameId: string, score: number, name?: string): { id: string; rank: number; name: string } {
  localStorage.setItem(PLAYS_KEY, String(getTotalPlays() + 1));
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  if (score <= 0) {
    notify();
    return { id, rank: 0, name: name || '' };
  }
  const playerName = name || nextPlayerName();
  const list = getLeaderboard(gameId);
  list.push({ id, name: playerName, score, at: Date.now() });
  list.sort((a, b) => b.score - a.score || a.at - b.at);
  const trimmed = list.slice(0, LB_SIZE);
  saveLeaderboard(gameId, trimmed);
  const rank = trimmed.findIndex((e) => e.id === id) + 1;
  return { id, rank, name: playerName };
}

export function renameEntry(gameId: string, id: string, name: string) {
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, 16);
  if (!clean) return;
  const list = getLeaderboard(gameId);
  const e = list.find((x) => x.id === id);
  if (e) {
    e.name = clean;
    saveLeaderboard(gameId, list);
  }
}

export function clearAllLeaderboards() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith(LB_PREFIX) || k.startsWith('sysol-best-'))
    .forEach((k) => localStorage.removeItem(k));
  localStorage.removeItem(PLAYER_KEY);
  localStorage.removeItem(PLAYS_KEY);
  notify();
}

// --- Activity tracking (for idle auto-return) ---------------------------
let lastActivity = performance.now();
export function markActivity() {
  lastActivity = performance.now();
}
export function msSinceActivity() {
  return performance.now() - lastActivity;
}

// --- Fullscreen ----------------------------------------------------------
export function toggleFullscreen() {
  const doc = document as any;
  if (!document.fullscreenElement && !doc.webkitFullscreenElement) {
    const el = document.documentElement as any;
    (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {});
  } else {
    (document.exitFullscreen || doc.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
  }
}
