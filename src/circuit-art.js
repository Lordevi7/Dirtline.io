import { randomGenerator } from './math.js';

const themes = {
  clear: ['#233b3d', '#4f7772', '#2e524e', '#193b33', '#8ab78b'],
  mist: ['#344a4b', '#8daba4', '#597f76', '#294e44', '#c5d5b7'],
  alpine: ['#243747', '#7898aa', '#506d80', '#243c46', '#c3d4d7'],
  rain: ['#1d303d', '#5d8294', '#3a5b6b', '#203d49', '#91bdc9'],
  snow: ['#475f78', '#c5dbe3', '#8caeba', '#506d7f', '#edf5ef'],
  dust: ['#533b35', '#bf9272', '#976d50', '#634a3a', '#e7be84'],
  coast: ['#242e4b', '#a08a9c', '#665e7d', '#343c58', '#c8a79e'],
};

export function circuitRoute(track, width = 110, height = 76, padding = 8) {
  const xs = track.samples.map((point) => point.x), zs = track.samples.map((point) => point.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const scale = Math.min((width - padding * 2) / (maxX - minX), (height - padding * 2) / (maxZ - minZ));
  const project = (point) => [width / 2 + (point.x - (minX + maxX) / 2) * scale,
    height / 2 + (point.z - (minZ + maxZ) / 2) * scale].map((value) => value.toFixed(1));
  const start = project(track.samples[0]);
  return { path: `M${track.samples.filter((_, index) => index % 10 === 0).map(project).map((point) => point.join(' ')).join(' L')} Z`, start };
}

export function circuitDiagram(track) {
  const { path, start } = circuitRoute(track);
  return `<svg class="track-diagram" viewBox="0 0 110 76" aria-hidden="true"><path d="${path}"/><circle cx="${start[0]}" cy="${start[1]}" r="3"/></svg>`;
}

// Lightweight, deterministic landscape artwork; stays sharp in the offline file.
export function circuitArtwork(track, { showRoute = true } = {}) {
  const random = randomGenerator(track.course.seed);
  const [sky, haze, ridge, forest, highlight] = themes[track.course.weather] ?? themes.clear;
  const id = `circuit-${track.course.seed}`;
  const mountain = (base, spread) => `M0 260 L0 ${base} ${Array.from({ length: 19 }, (_, index) =>
    `L${index * 42} ${(base - random() * spread).toFixed(1)}`).join(' ')} L760 260 Z`;
  const peaks = mountain(170, 115), foothills = mountain(217, 77);
  const trees = Array.from({ length: 35 }, () => {
    const x = random() * 760, y = 166 + random() * 85, size = 9 + random() * 21;
    return `<path d="M${x} ${y - size} l${size * 0.42} ${size * 0.8} h${-size * 0.23} l${size * 0.42} ${size * 0.67} h${-size * 1.22} l${size * 0.42} ${-size * 0.67} h${-size * 0.23} Z"/>`;
  }).join('');
  const { path, start } = circuitRoute(track, 260, 195, 16);
  const rain = track.course.weather === 'rain' ? `<path d="${Array.from({ length: 38 }, () => {
    const x = (random() * 760).toFixed(1), y = (random() * 200).toFixed(1);
    return `M${x} ${y} l-7 19`;
  }).join(' ')}" stroke="#d4ecf4" stroke-opacity=".17"/>` : '';
  return `<svg class="circuit-art" viewBox="0 0 760 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="${id}-sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${haze}"/></linearGradient>
    <linearGradient id="${id}-shade"><stop stop-color="#080f13" stop-opacity=".75"/><stop offset=".65" stop-color="#080f13" stop-opacity=".05"/></linearGradient></defs>
    <path fill="url(#${id}-sky)" d="M0 0h760v260H0z"/>
    <circle cx="570" cy="66" r="26" fill="${highlight}" opacity=".4"/>
    <path d="${peaks}" fill="${ridge}"/><path d="${foothills}" fill="${forest}"/>
    <g fill="${sky}" opacity=".85">${trees}</g>${rain}
    <path d="M0 250 Q180 188 370 245 T760 226 V260 H0Z" fill="${forest}"/>
    ${showRoute ? `<g transform="translate(457 32)" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <path d="${path}" stroke="#071014" stroke-width="18" opacity=".3" transform="translate(0 7)"/>
      <path d="${path}" stroke="#101d23" stroke-width="14"/>
      <path d="${path}" stroke="#dbe8d8" stroke-width="3"/>
      <circle cx="${start[0]}" cy="${start[1]}" r="5" fill="#dcfb65" stroke="#172522" stroke-width="2"/>
    </g>` : ''}<path fill="url(#${id}-shade)" d="M0 0h760v260H0z"/>
  </svg>`;
}
