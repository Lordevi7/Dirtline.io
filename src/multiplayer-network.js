// Override PeerJS 1.5.4's defaults: its bundled TURN hostnames no longer resolve.
// Vite embeds these settings in both the hosted and single-file builds.
export function multiplayerPeerOptions(env = import.meta.env ?? {}) {
  const urls = String(env.VITE_TURN_URLS ?? '').split(',').map((url) => url.trim()).filter(Boolean);
  const username = String(env.VITE_TURN_USERNAME ?? '').trim();
  const credential = String(env.VITE_TURN_CREDENTIAL ?? '');
  if (urls.some((url) => !/^turns?:[^\s]+$/i.test(url)) || (urls.length && (!username || !credential))) {
    throw new Error('The multiplayer relay is not configured correctly. Ask the game host to check the TURN settings.');
  }
  const iceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  if (urls.length) iceServers.push({ urls, username, credential });
  return { secure: true, config: { iceServers, iceTransportPolicy: 'all' } };
}
