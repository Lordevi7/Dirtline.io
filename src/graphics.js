export const FRAME_INTERVAL = 1000 / 60;
export const GRAPHICS = {
  high: { name: 'High', scale: 1.5, shadows: true, shadowSize: 2048, detail: true, description: 'Full scenery, soft shadows and paint reflections.' },
  medium: { name: 'Medium', scale: 1, shadows: true, shadowSize: 1024, detail: false, description: 'Lighter scenery, standard shadows and reflections.' },
  low: { name: 'Low', scale: 0.7, shadows: false, shadowSize: 512, detail: false, description: 'Reduced resolution and scenery, with shadows off.' },
};
const SETTINGS_KEY = 'dirtline.graphics.v1';

export function readGraphics(storage) {
  try { const saved = (storage ?? globalThis.localStorage).getItem(SETTINGS_KEY); return Object.hasOwn(GRAPHICS, saved) ? saved : 'high'; }
  catch { return 'high'; }
}

export function saveGraphics(quality, storage) {
  if (!Object.hasOwn(GRAPHICS, quality)) return false;
  try { (storage ?? globalThis.localStorage).setItem(SETTINGS_KEY, quality); return true; } catch { return false; }
}

export function graphicsScale(quality, pixelRatio = 1, software = false, racing = false) {
  const scale = Math.min(Math.max(0.5, pixelRatio || 1), GRAPHICS[quality].scale);
  return software ? Math.min(scale, racing ? 0.51 : 0.82) : scale;
}
