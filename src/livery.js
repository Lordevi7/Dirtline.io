export const STRIPES = [
  { id: 'factory', name: 'Factory graphics' }, { id: 'none', name: 'Clean paint' },
  { id: 'twin', name: 'Twin racing stripes' }, { id: 'slash', name: 'Diagonal slash' },
  { id: 'chevron', name: 'Chevron' },
];
export const DECALS = [
  { id: 'factory', name: 'Factory sponsors' }, { id: 'none', name: 'No decals' },
  { id: 'bolt', name: 'Lightning bolt' }, { id: 'star', name: 'Trail star' },
  { id: 'checker', name: 'Checkered flag' },
];
export const WHEEL_COLORS = [
  { id: 'factory', name: 'Factory alloy' }, { id: 'silver', name: 'Silver', color: '#c9d3d6' },
  { id: 'black', name: 'Graphite', color: '#252d35' }, { id: 'gold', name: 'Gold', color: '#d5a74f' },
  { id: 'white', name: 'Ceramic white', color: '#edf2e8' }, { id: 'accent', name: 'Match stripe' },
];
export const NUMBER_STYLES = [
  { id: 'race', name: 'Race italic' }, { id: 'block', name: 'Block' },
  { id: 'outline', name: 'Outline' }, { id: 'digital', name: 'Digital' },
];
export const DEFAULT_LIVERY = Object.freeze({ stripe: 'factory', decal: 'factory', wheel: 'factory', numberStyle: 'race', stripeColor: null });
const choices = { stripe: STRIPES, decal: DECALS, wheel: WHEEL_COLORS, numberStyle: NUMBER_STYLES };
const validColor = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
export function normalizeLivery(raw) {
  return { ...Object.fromEntries(Object.entries(choices).map(([key, list]) => [key, list.some(item => item.id === raw?.[key]) ? raw[key] : DEFAULT_LIVERY[key]])),
    stripeColor: validColor(raw?.stripeColor) ? raw.stripeColor.toLowerCase() : null };
}
export function setLivery(profile, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return false;
  const entries = Object.entries(patch);
  if (!entries.length || entries.some(([key, value]) => key === 'stripeColor' ? value !== null && !validColor(value) : (!Object.hasOwn(choices, key) || !choices[key].some(item => item.id === value)))) return false;
  profile.livery = normalizeLivery({ ...profile.livery, ...patch });
  return true;
}
export const stripeColor = driver => normalizeLivery(driver.livery).stripeColor ?? driver.accent;
export function wheelColor(driver) {
  const wheel = normalizeLivery(driver.livery).wheel;
  return wheel === 'accent' ? stripeColor(driver) : WHEEL_COLORS.find(item => item.id === wheel)?.color ?? null;
}

// Shared canvas artwork keeps the garage, every body, race and replay identical.
export function paintStripes(ctx, w, h, driver, side = false) {
  const { stripe } = normalizeLivery(driver.livery);
  if (stripe === 'factory') return false;
  ctx.save(); ctx.fillStyle = stripeColor(driver);
  if (stripe === 'twin') {
    if (side) { ctx.fillRect(0, h * .68, w, h * .075); ctx.fillRect(0, h * .79, w, h * .075); }
    else { ctx.fillRect(w * .34, 0, w * .12, h); ctx.fillRect(w * .54, 0, w * .12, h); }
  } else if (stripe === 'slash') {
    for (let i = 0; i < 3; i++) {
      const x = w * (.15 + i * .23);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w * .12, 0);
      ctx.lineTo(x + w * .36, h); ctx.lineTo(x + w * .24, h); ctx.closePath(); ctx.fill();
    }
  } else if (stripe === 'chevron') {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      if (side) { const x = w * (.05 + i * .28); ctx.moveTo(x, 0); ctx.lineTo(x + w * .2, h * .5); ctx.lineTo(x, h); }
      else { const y = h * (.10 + i * .3); ctx.moveTo(0, y); ctx.lineTo(w * .5, y + h * .16); ctx.lineTo(w, y); }
      ctx.strokeStyle = stripeColor(driver); ctx.lineWidth = Math.min(w, h) * .09; ctx.stroke();
    }
  }
  ctx.restore(); return true;
}
export function paintDecal(ctx, driver, x, y, size) {
  const { decal } = normalizeLivery(driver.livery);
  if (decal === 'factory' || decal === 'none') return;
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#f3f5ec'; ctx.strokeStyle = driver.ink;
  ctx.lineWidth = size * .06; ctx.lineJoin = 'round';
  if (decal === 'checker') {
    ctx.fillRect(-size * .5, -size * .4, size, size * .8);
    ctx.fillStyle = driver.ink;
    for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) if ((row + col) % 2 === 0) ctx.fillRect(-size * .5 + col * size / 5, -size * .4 + row * size / 5, size / 5, size / 5);
    ctx.strokeRect(-size * .5, -size * .4, size, size * .8);
  } else {
    ctx.beginPath();
    if (decal === 'star') for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / 5, r = size * (i % 2 ? .23 : .5);
      ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    else for (const [u, v] of [[.12,-.55],[-.4,.08],[-.05,.08],[-.17,.55],[.43,-.17],[.05,-.17]]) ctx.lineTo(u * size, v * size);
    ctx.closePath(); ctx.stroke(); ctx.fill();
  }
  ctx.restore();
}
export function paintNumber(ctx, driver, x, y, size, fill = '#f3f5ec', edge = driver.ink) {
  const { numberStyle } = normalizeLivery(driver.livery);
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.font = `${numberStyle === 'race' ? 'italic ' : ''}900 ${size}px ${numberStyle === 'digital' ? 'monospace' : 'Arial, sans-serif'}`;
  ctx.lineWidth = size * .085; ctx.strokeStyle = edge; ctx.strokeText(driver.number, x, y);
  if (numberStyle === 'outline') { ctx.lineWidth = size * .022; ctx.strokeStyle = fill; ctx.strokeText(driver.number, x, y); }
  else { ctx.fillStyle = fill; ctx.fillText(driver.number, x, y); }
  ctx.restore();
}
