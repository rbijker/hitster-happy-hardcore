// Spotify Integration - PKCE OAuth2 Flow
// Geen backend nodig - alles werkt client-side

const SPOTIFY_AUTH_URL = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';
// Minimale scopes: streaming + playback alleen als Premium beschikbaar is
const SCOPES_BASIC   = 'user-read-private user-read-email';
const SCOPES_PREMIUM = 'user-read-private user-read-email user-modify-playback-state streaming';
const SCOPES = SCOPES_BASIC; // Start minimaal; SDK-scope wordt optioneel toegevoegd

let clientId = '';
let redirectUri = '';
let accessToken = null;
let tokenExpiry = null;
let spotifyPlayer = null;
let deviceId = null;
let currentAudio = null; // Voor preview playback

// ── PKCE helpers ────────────────────────────────────────────────────────────
function generateRandomString(length) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const arr = new Uint8Array(length);
  window.crypto.getRandomValues(arr);
  return Array.from(arr, b => chars[b % chars.length]).join('');
}

async function sha256(plain) {
  const encoder = new TextEncoder();
  const data = encoder.encode(plain);
  return window.crypto.subtle.digest('SHA-256', data);
}

function base64urlencode(buffer) {
  const bytes = new Uint8Array(buffer);
  let str = '';
  bytes.forEach(b => (str += String.fromCharCode(b)));
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

// ── Auth ────────────────────────────────────────────────────────────────────
async function initiateSpotifyLogin(cid, redir) {
  clientId = cid;
  redirectUri = redir;
  localStorage.setItem('spotify_client_id', cid);
  localStorage.setItem('spotify_redirect_uri', redir);

  const verifier = generateRandomString(64);
  const challenge = base64urlencode(await sha256(verifier));
  localStorage.setItem('spotify_code_verifier', verifier);

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });

  window.location.href = `${SPOTIFY_AUTH_URL}?${params}`;
}

async function handleCallback() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const error = params.get('error');

  if (error) {
    console.error('Spotify auth error:', error);
    return false;
  }
  if (!code) return false;

  clientId = localStorage.getItem('spotify_client_id');
  redirectUri = localStorage.getItem('spotify_redirect_uri');
  const verifier = localStorage.getItem('spotify_code_verifier');

  if (!clientId || !verifier) return false;

  try {
    const resp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        code_verifier: verifier,
      }),
    });

    if (!resp.ok) throw new Error('Token exchange failed');
    const data = await resp.json();
    storeTokens(data);

    // Verwijder code uit URL
    window.history.replaceState({}, document.title, window.location.pathname);
    return true;
  } catch (e) {
    console.error('Token exchange error:', e);
    return false;
  }
}

function storeTokens(data) {
  accessToken = data.access_token;
  tokenExpiry = Date.now() + data.expires_in * 1000;
  localStorage.setItem('spotify_access_token', accessToken);
  localStorage.setItem('spotify_token_expiry', tokenExpiry);
  if (data.refresh_token) {
    localStorage.setItem('spotify_refresh_token', data.refresh_token);
  }
}

async function refreshAccessToken() {
  const refreshToken = localStorage.getItem('spotify_refresh_token');
  clientId = localStorage.getItem('spotify_client_id');
  if (!refreshToken || !clientId) return false;

  try {
    const resp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: clientId,
      }),
    });
    if (!resp.ok) return false;
    const data = await resp.json();
    storeTokens(data);
    return true;
  } catch {
    return false;
  }
}

async function getValidToken() {
  const stored = localStorage.getItem('spotify_access_token');
  const expiry = parseInt(localStorage.getItem('spotify_token_expiry') || '0');

  if (stored && Date.now() < expiry - 60000) {
    accessToken = stored;
    return accessToken;
  }

  // Probeer te refreshen
  if (await refreshAccessToken()) return accessToken;
  return null;
}

function isLoggedIn() {
  const token = localStorage.getItem('spotify_access_token');
  const expiry = parseInt(localStorage.getItem('spotify_token_expiry') || '0');
  const refresh = localStorage.getItem('spotify_refresh_token');
  return (token && Date.now() < expiry) || !!refresh;
}

function logout() {
  ['spotify_access_token', 'spotify_token_expiry', 'spotify_refresh_token',
   'spotify_code_verifier', 'spotify_client_id', 'spotify_redirect_uri']
    .forEach(k => localStorage.removeItem(k));
  accessToken = null;
  tokenExpiry = null;
  if (spotifyPlayer) { spotifyPlayer.disconnect(); spotifyPlayer = null; }
  deviceId = null;
}

// ── API calls ────────────────────────────────────────────────────────────────
async function apiGet(endpoint) {
  const token = await getValidToken();
  if (!token) throw new Error('Not authenticated');
  const resp = await fetch(`${SPOTIFY_API_BASE}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) throw new Error(`API error ${resp.status}`);
  return resp.json();
}

async function searchTrack(title, artist) {
  const q = encodeURIComponent(`track:${title} artist:${artist}`);
  try {
    const data = await apiGet(`/search?q=${q}&type=track&limit=5`);
    const tracks = data.tracks?.items || [];
    if (tracks.length === 0) {
      // Bredere zoekactie
      const q2 = encodeURIComponent(`${title} ${artist}`);
      const data2 = await apiGet(`/search?q=${q2}&type=track&limit=5`);
      return data2.tracks?.items || [];
    }
    return tracks;
  } catch (e) {
    console.error('Search error:', e);
    return [];
  }
}

// ── Playback ────────────────────────────────────────────────────────────────
async function playPreview(previewUrl) {
  stopAudio();
  if (!previewUrl) return false;
  currentAudio = new Audio(previewUrl);
  currentAudio.volume = 0.8;
  try {
    await currentAudio.play();
    return true;
  } catch (e) {
    console.error('Preview play error:', e);
    return false;
  }
}

async function playFullTrack(trackUri) {
  if (!deviceId) return false;
  const token = await getValidToken();
  try {
    const resp = await fetch(`${SPOTIFY_API_BASE}/me/player/play?device_id=${deviceId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ uris: [trackUri] }),
    });
    return resp.ok || resp.status === 204;
  } catch {
    return false;
  }
}

function stopAudio() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = '';
    currentAudio = null;
  }
  if (spotifyPlayer) {
    spotifyPlayer.pause().catch(() => {});
  }
}

function setVolume(vol) {
  if (currentAudio) currentAudio.volume = vol;
  if (spotifyPlayer) spotifyPlayer.setVolume(vol).catch(() => {});
}

// ── Web Playback SDK (Spotify Premium) ──────────────────────────────────────
function initWebPlaybackSDK(onReady, onError) {
  if (!window.Spotify) {
    // SDK is nog niet geladen
    window.onSpotifyWebPlaybackSDKReady = () => setupPlayer(onReady, onError);
    return;
  }
  setupPlayer(onReady, onError);
}

async function setupPlayer(onReady, onError) {
  const token = await getValidToken();
  if (!token) { onError('No token'); return; }

  spotifyPlayer = new window.Spotify.Player({
    name: 'Hitster Happy Hardcore',
    getOAuthToken: async cb => {
      const t = await getValidToken();
      cb(t);
    },
    volume: 0.8,
  });

  spotifyPlayer.addListener('ready', ({ device_id }) => {
    deviceId = device_id;
    onReady(device_id);
  });
  spotifyPlayer.addListener('not_ready', () => { deviceId = null; });
  spotifyPlayer.addListener('initialization_error', ({ message }) => onError(message));
  spotifyPlayer.addListener('authentication_error', ({ message }) => onError(message));
  spotifyPlayer.addListener('account_error', ({ message }) => onError(message));

  spotifyPlayer.connect();
}

// ── Search + play (combineert alles) ─────────────────────────────────────────
async function searchAndPlay(song, onStatus) {
  onStatus('searching');
  const tracks = await searchTrack(song.title, song.artist);

  if (tracks.length === 0) {
    onStatus('not_found');
    return null;
  }

  const track = tracks[0];
  onStatus('found', track);

  // Probeer eerst volledige track via SDK
  if (deviceId && track.uri) {
    const ok = await playFullTrack(track.uri);
    if (ok) { onStatus('playing_full'); return track; }
  }

  // Fallback: 30-seconden preview
  if (track.preview_url) {
    const ok = await playPreview(track.preview_url);
    if (ok) { onStatus('playing_preview'); return track; }
  }

  onStatus('no_playback');
  return track;
}
