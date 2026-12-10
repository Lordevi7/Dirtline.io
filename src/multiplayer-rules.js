import { PALETTES, vehicleTune } from './profile.js';
import { startingGridSlot } from './track.js';

export const MAX_PLAYERS = 8;
export const MULTIPLAYER_LAPS = 3;
export const NETWORK_INTERVAL = 50;
export const REMOTE_INTERPOLATION_DELAY = 0.12;
export const NETWORK_VERSION = 5;
export const HEARTBEAT_INTERVAL = 1000;
export const CONNECTION_TIMEOUT = 4000;
export const LOADING_TIMEOUT = 20000;
export const VOTE_DURATION = 10000;
export const RACE_COUNTDOWN = 3;
export const DEFAULT_MAP_INDICES = Object.freeze([0, 1, 2, 3, 4, 5, 6]);
export const CONNECTION_LOST = 'Connection Lost: Unstable or disconnected internet. You have been removed from the race and cannot participate.';
export const ROOM_PREFIX = `driftline-v${NETWORK_VERSION}-`;
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const NEUTRAL_INPUT = Object.freeze({ throttle: 0, reverse: 0, steer: 0, brake: 0, handbrake: false, drift: false, clutch: false, nitro: false, launch: false, inactive: false, manual: false, gearShift: 0, shiftSequence: 0 });
export const COAST_INPUT = Object.freeze({ ...NEUTRAL_INPUT, brake: 0.24, inactive: true });

export function multiplayerTune() {
  return vehicleTune({ handling: 5, engine: 5, acceleration: 5, aero: 5, turbo: 5, nitro: 5, supercharger: 5, tyre: 'medium' }, 'v');
}

export function multiplayerDrivers(roster) {
  return roster.filter((player) => player.connected).sort((a, b) => a.slot - b.slot).map((player) => ({
    ...PALETTES[(player.slot - 1) % PALETTES.length], ...startingGridSlot(player.slot), slot: player.slot,
    name: player.name || `Player ${player.slot}`, body: player.loadout?.body ?? 'stock', bot: Boolean(player.bot), number: String(player.slot).padStart(2, '0'), row: Math.floor((player.slot - 1) / 2),
    pace: 50, aggression: 0.5, style: 'Fitted multiplayer build',
  }));
}

export function pickVotedMap(votes, activeSlots, random = Math.random) {
  const counts = DEFAULT_MAP_INDICES.map((course) => activeSlots.filter((slot) => votes[slot] === course).length);
  const highest = Math.max(...counts);
  const tied = DEFAULT_MAP_INDICES.filter((_, index) => counts[index] === highest);
  return tied[Math.min(tied.length - 1, Math.floor(random() * tied.length))];
}

export function sanitizeInput(input = {}) {
  if (input.inactive) return { ...COAST_INPUT };
  const finite = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
  return {
    ...NEUTRAL_INPUT,
    throttle: Math.max(0, Math.min(1, finite(input.throttle))), reverse: Math.max(0, Math.min(1, finite(input.reverse))),
    steer: Math.max(-1, Math.min(1, finite(input.steer))), brake: Math.max(0, Math.min(1, finite(input.brake))),
    handbrake: Boolean(input.drift ?? input.handbrake), drift: Boolean(input.drift ?? input.handbrake),
    clutch: Boolean(input.clutch), nitro: Boolean(input.nitro), launch: Boolean(input.launch),
    manual: Boolean(input.manual), gearShift: Math.sign(finite(input.gearShift)),
    shiftSequence: Number.isSafeInteger(input.shiftSequence) && input.shiftSequence > 0 ? input.shiftSequence : 0,
  };
}

export function packInput(input) {
  const value = sanitizeInput(input);
  return [value.throttle, value.reverse, value.steer, value.brake,
    Number(value.drift) | Number(value.clutch) << 1 | Number(value.nitro) << 2 | Number(value.launch) << 3 | Number(value.inactive) << 4
      | Number(value.manual) << 5 | Number(value.gearShift > 0) << 6 | Number(value.gearShift < 0) << 7, value.shiftSequence];
}

export function unpackInput(value) {
  if (!Array.isArray(value) || value.length !== 6 || !value.every(Number.isFinite)) return null;
  const [throttle, reverse, steer, brake, flags, shiftSequence] = value;
  return sanitizeInput({ throttle, reverse, steer, brake, drift: Boolean(flags & 1), clutch: Boolean(flags & 2),
    nitro: Boolean(flags & 4), launch: Boolean(flags & 8), inactive: Boolean(flags & 16), manual: Boolean(flags & 32),
    gearShift: flags & 64 ? 1 : flags & 128 ? -1 : 0, shiftSequence });
}

export function ordinal(rank) {
  return `${rank}${rank % 100 >= 11 && rank % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[rank % 10] ?? 'th')}`;
}
