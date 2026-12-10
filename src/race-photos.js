export function circuitPhoto(key) {
  return new URL(`./assets/circuits/${key}.webp`, import.meta.url).href;
}

export function setCircuitPhoto(element, key) {
  element.style.setProperty('--circuit-photo', `url("${circuitPhoto(key)}")`);
}
