import { ENGINE_ART_SIZE, renderEngineArt } from './engine-art.js';

const ENGINE_IDS = new Set(['inline', 'v', 'w', 'flat', 'rotary']);
// Share the small raster frames between the fitted engine, shop and upgrades.
const frames = new Map();
function spriteFrame(id, step) {
  const key = id + ':' + (step ?? 'idle');
  if (!frames.has(key)) frames.set(key, renderEngineArt(id, step));
  return frames.get(key);
}

export function engineSprite(canvas, { hover = false, hoverTarget = canvas } = {}) {
  canvas.width = ENGINE_ART_SIZE.width; canvas.height = ENGINE_ART_SIZE.height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  let engineId, engineAccent, request = null, start = 0, frame = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function paint(step) {
    if (!engineId) return;
    ctx.putImageData(spriteFrame(engineId, step), 0, 0);
  }
  function stop() {
    if (request !== null) cancelAnimationFrame(request);
    request = null; paint(null);
  }
  function tick(time) {
    if (motion.matches || document.hidden || !canvas.getClientRects().length || (!hoverTarget.matches(':hover') && !hoverTarget.contains(document.activeElement))) { stop(); return; }
    const next = Math.floor((time - start) / 72) % 24;
    if (next !== frame) { frame = next; paint(frame); }
    request = requestAnimationFrame(tick);
  }
  if (hover) {
    const play = event => {
      if (event.pointerType === 'touch' || motion.matches || !engineId || request !== null) return;
      start = performance.now(); frame = 0; paint(frame); request = requestAnimationFrame(tick);
    };
    hoverTarget.addEventListener('pointerenter', play);
    hoverTarget.addEventListener('pointerleave', stop);
    hoverTarget.addEventListener('pointercancel', stop);
    hoverTarget.addEventListener('focusin', play);
    hoverTarget.addEventListener('focusout', event => { if (!hoverTarget.contains(event.relatedTarget)) stop(); });
    motion.addEventListener('change', stop);
  }
  return engine => {
    if (engine.id === engineId && engine.color === engineAccent) return;
    engineId = ENGINE_IDS.has(engine.id) ? engine.id : 'inline';
    engineAccent = engine.color; paint(request === null ? null : frame);
  };
}
