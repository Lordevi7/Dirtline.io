import { PART_ART_SIZE, renderPartArt } from './part-art.js';

const frames = new Map();
function spriteFrame(type, step) {
  const key = type + ':' + (step ?? 'idle');
  if (!frames.has(key)) frames.set(key, renderPartArt(type, step));
  return frames.get(key);
}

export function partSprite(canvas, type, target = canvas) {
  canvas.width = PART_ART_SIZE.width;
  canvas.height = PART_ART_SIZE.height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let request = null, start = 0, frame = 0;

  function paint(step = null) {
    ctx.putImageData(spriteFrame(type, step), 0, 0);
  }

  function stop() {
    if (request !== null) cancelAnimationFrame(request);
    request = null;
    paint();
  }

  function tick(time) {
    if (motion.matches || document.hidden || !canvas.getClientRects().length
      || (!target.matches(':hover') && !target.contains(document.activeElement))) {
      stop(); return;
    }
    const next = Math.floor((time - start) / 72) % 24;
    if (next !== frame) { frame = next; paint(frame); }
    request = requestAnimationFrame(tick);
  }

  function play(event) {
    if (event?.pointerType === 'touch' || motion.matches || request !== null) return;
    start = performance.now(); frame = 0;
    paint(frame);
    request = requestAnimationFrame(tick);
  }

  paint();
  target.addEventListener('pointerenter', play);
  target.addEventListener('pointerleave', stop);
  target.addEventListener('pointercancel', stop);
  target.addEventListener('focusin', play);
  target.addEventListener('focusout', event => { if (!target.contains(event.relatedTarget)) stop(); });
  motion.addEventListener('change', stop);
  return { stop };
}
