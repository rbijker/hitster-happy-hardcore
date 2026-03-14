// YouTube Integration
// Gebruikt: YouTube Data API v3 (zoeken) + IFrame Player API (afspelen)

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

let ytApiKey = '';
let ytPlayer = null;
let ytReady = false;
let ytPendingVideoId = null;

// ── Setup ────────────────────────────────────────────────────────────────────
function initYouTube() {
  ytApiKey = localStorage.getItem('yt_api_key') || '';

  // Laad YouTube IFrame API als die nog niet geladen is
  if (!window.YT) {
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
  } else if (window.YT.Player) {
    createYTPlayer();
  }
}

// Wordt aangeroepen door YouTube IFrame API zodra die klaar is
window.onYouTubeIframeAPIReady = function () {
  createYTPlayer();
};

function createYTPlayer() {
  const container = document.getElementById('yt-player-container');
  if (!container || ytPlayer) return;

  ytPlayer = new window.YT.Player('yt-player', {
    height: '100%',
    width: '100%',
    playerVars: {
      autoplay: 0,
      controls: 1,
      modestbranding: 1,
      rel: 0,
      iv_load_policy: 3,
    },
    events: {
      onReady: () => {
        ytReady = true;
        if (ytPendingVideoId) {
          ytPlayer.loadVideoById(ytPendingVideoId);
          ytPendingVideoId = null;
        }
      },
      onStateChange: (e) => {
        // YT.PlayerState.ENDED = 0
        if (e.data === 0) {
          hideYTPlayer();
        }
      },
      onError: (e) => {
        console.warn('YouTube speler fout:', e.data);
        hideYTPlayer();
      },
    },
  });
}

// ── Opslaan / laden key ──────────────────────────────────────────────────────
function saveYTApiKey(key) {
  ytApiKey = key.trim();
  localStorage.setItem('yt_api_key', ytApiKey);
}

function getYTApiKey() {
  return localStorage.getItem('yt_api_key') || '';
}

function hasYTApiKey() {
  return !!getYTApiKey();
}

// ── Zoeken ───────────────────────────────────────────────────────────────────
async function searchYouTube(title, artist) {
  if (!ytApiKey) return null;

  const query = `${title} ${artist} official`;
  const url = `${YT_API_BASE}/search?part=snippet&q=${encodeURIComponent(query)}&type=video&videoCategoryId=10&maxResults=3&key=${ytApiKey}`;

  try {
    const resp = await fetch(url);
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err?.error?.message || `HTTP ${resp.status}`);
    }
    const data = await resp.json();
    const items = data.items || [];
    if (items.length === 0) return null;

    // Kies het beste resultaat: geef voorkeur aan officiële/VEVO kanalen
    const best = items.find(i =>
      /vevo|official|records|music/i.test(i.snippet?.channelTitle || '')
    ) || items[0];

    return {
      videoId: best.id.videoId,
      title: best.snippet.title,
      channel: best.snippet.channelTitle,
      thumbnail: best.snippet.thumbnails?.medium?.url,
    };
  } catch (e) {
    console.error('YouTube zoekfout:', e.message);
    return { error: e.message };
  }
}

// ── Afspelen ─────────────────────────────────────────────────────────────────
function playYouTube(videoId) {
  showYTPlayer();
  if (ytReady && ytPlayer) {
    ytPlayer.loadVideoById(videoId);
  } else {
    ytPendingVideoId = videoId;
  }
}

function stopYouTube() {
  if (ytReady && ytPlayer) {
    ytPlayer.stopVideo();
  }
  hideYTPlayer();
}

function setYTVolume(vol) {
  if (ytReady && ytPlayer) {
    ytPlayer.setVolume(Math.round(vol * 100));
  }
}

// ── Zwevende player UI ───────────────────────────────────────────────────────
function showYTPlayer() {
  const el = document.getElementById('yt-player-container');
  if (el) el.classList.add('visible');
}

function hideYTPlayer() {
  const el = document.getElementById('yt-player-container');
  if (el) el.classList.remove('visible');
  setYTSpoilerShield(false);
}

// Dek de YouTube videotitel af zodat die het jaar niet verraadt.
// YouTube toont de videotitel bovenin de iframe; we plakken er een ondoorzichtig vlak overheen.
function setYTSpoilerShield(active) {
  const shield = document.getElementById('yt-title-shield');
  if (!shield) return;
  shield.style.display = active ? 'block' : 'none';
}

// ── Zoek + speel (gecombineerd) ───────────────────────────────────────────────
async function searchAndPlayYouTube(song, onStatus) {
  if (!ytApiKey) {
    onStatus('no_key');
    return null;
  }

  onStatus('searching');
  const result = await searchYouTube(song.title, song.artist);

  if (!result) {
    onStatus('not_found');
    return null;
  }
  if (result.error) {
    onStatus('error', result.error);
    return null;
  }

  onStatus('found', result);
  playYouTube(result.videoId);
  onStatus('playing');
  return result;
}
