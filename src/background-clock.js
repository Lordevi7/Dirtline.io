// Rendering stays on rAF. A Worker drives simulation, heartbeats, votes, and
// packets when rAF stops in background tabs. An interval supports file origins
// or browsers that block Workers. A monotonic gate deduplicates both sources.
export function createBackgroundClock(update, interval = 20) {
  let previous = performance.now();
  let stopped = false, worker = null, url = null;
  function tick() {
    if (stopped) return;
    const now = performance.now();
    if (now - previous < interval * 0.45) return;
    const dt = Math.max(0, (now - previous) / 1000);
    previous = now; update(dt, now);
  }
  try {
    url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${interval});`], { type: 'text/javascript' }));
    worker = new Worker(url); worker.onmessage = tick;
  } catch { /* interval remains available */ }
  const fallback = setInterval(tick, interval);
  return { tick, stop() { stopped = true; clearInterval(fallback); worker?.terminate(); if (url) URL.revokeObjectURL(url); } };
}
