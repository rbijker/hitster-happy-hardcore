// Hitster Happy Hardcore – Game Logic (officiële spelregels)
'use strict';

// ── Game States ──────────────────────────────────────────────────────────────
const STATE = {
  LANDING:       'LANDING',
  SETUP:         'SETUP',
  SPOTIFY_SETUP: 'SPOTIFY_SETUP',
  TURN_LISTEN:   'TURN_LISTEN',   // DJ speelt nummer, placer luistert
  TURN_NAME:     'TURN_NAME',     // Placer kan artiest+titel (+ jaar) claimen
  TURN_PLACE:    'TURN_PLACE',    // Placer kiest slot op tijdlijn
  CHALLENGE:     'CHALLENGE',     // Challenger kiest slot op tijdlijn van placer
  REVEAL:        'REVEAL',        // Jaar onthuld, resultaten verwerkt
  WIN:           'WIN',
};

// ── Game Object ──────────────────────────────────────────────────────────────
let game = newGameObject();

function newGameObject() {
  return {
    state: STATE.LANDING,
    players: [],       // { name, timeline:[{...song}], tokens:n }
    dj: 0,             // index: actieve speler die de muziek speelt
    placer: 1,         // index: speler links van DJ die de kaart plaatst
    deck: [],
    currentCard: null,
    cardsToWin: 10,
    mode: 'original',  // original | pro | expert | coop
    coopTokens: 5,     // alleen coop mode
    spotifyTrack: null,
    // Naamclaim (voor token verdienen / pro/expert vereiste)
    nameClaim: null,   // null | { artist, title, year } – ingevuld door placer
    // Plaatsing
    placerSlot: null,  // welk slot de placer heeft gekozen
    // Challenge ronde
    challengeQueue: [],  // spelerindices die nog moeten beslissen
    challenges: [],      // [{ playerIndex, slot }] – definitieve challenges
    activeChallengePlayer: null,
  };
}

// ── Token helpers ────────────────────────────────────────────────────────────
const MODE_START_TOKENS = { original: 2, pro: 5, expert: 3, coop: 0 };
const MAX_TOKENS = 5;

function playerTokens(idx) {
  if (game.mode === 'coop') return game.coopTokens;
  return game.players[idx]?.tokens ?? 0;
}

function addToken(idx, n = 1) {
  if (game.mode === 'coop') {
    game.coopTokens = Math.min(MAX_TOKENS, game.coopTokens + n);
  } else {
    game.players[idx].tokens = Math.min(MAX_TOKENS, (game.players[idx].tokens || 0) + n);
  }
}

function spendToken(idx, n = 1) {
  if (game.mode === 'coop') {
    game.coopTokens = Math.max(0, game.coopTokens - n);
  } else {
    game.players[idx].tokens = Math.max(0, (game.players[idx].tokens || 0) - n);
  }
}

function hasTokens(idx, n = 1) {
  return playerTokens(idx) >= n;
}

// ── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (window.location.search.includes('code=') || window.location.search.includes('error=')) {
    showScreen('loading');
    const success = await handleCallback();
    showToast(success ? 'Spotify verbonden! 🎵' : 'Spotify koppeling mislukt.', success ? 'success' : 'error');
  }
  initYouTube();
  render();
  attachGlobalListeners();
});

// ── Screen router ─────────────────────────────────────────────────────────────
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById('screen-' + id);
  if (el) el.classList.add('active');
}

function render() {
  switch (game.state) {
    case STATE.LANDING:        renderLanding(); break;
    case STATE.SETUP:          renderSetup(); break;
    case STATE.SPOTIFY_SETUP:  renderSpotifySetup(); break;
    case STATE.TURN_LISTEN:
    case STATE.TURN_NAME:
    case STATE.TURN_PLACE:
    case STATE.CHALLENGE:
    case STATE.REVEAL:         renderGame(); break;
    case STATE.WIN:            renderWin(); break;
  }
}

// ── Landing ───────────────────────────────────────────────────────────────────
function renderLanding() {
  showScreen('landing');
  document.getElementById('btn-start').onclick = () => { game.state = STATE.SETUP; render(); };
  document.getElementById('btn-spotify-setup').onclick = () => { game.state = STATE.SPOTIFY_SETUP; render(); };
  updateMusicBadges();
}

// ── Spotify/Muziek Setup ──────────────────────────────────────────────────────
function renderSpotifySetup() {
  showScreen('spotify-setup');
  const savedId = localStorage.getItem('spotify_client_id') || '';
  document.getElementById('input-client-id').value = savedId;

  const savedPref = localStorage.getItem('music_source') || 'auto';
  const radioBtn = document.querySelector(`input[name="music_source"][value="${savedPref}"]`);
  if (radioBtn) radioBtn.checked = true;
  document.querySelectorAll('input[name="music_source"]').forEach(r => {
    r.onchange = e => localStorage.setItem('music_source', e.target.value);
  });

  document.getElementById('btn-back-landing').onclick = () => { game.state = STATE.LANDING; render(); };

  document.getElementById('btn-connect-spotify').onclick = async () => {
    const cid = document.getElementById('input-client-id').value.trim();
    if (!cid) { showToast('Voer een Spotify Client ID in', 'error'); return; }
    await initiateSpotifyLogin(cid, window.location.origin + '/');
  };

  document.getElementById('btn-logout-spotify').onclick = () => {
    logout(); showToast('Uitgelogd bij Spotify', 'info'); updateMusicBadges();
  };
  document.getElementById('btn-logout-spotify').style.display = isLoggedIn() ? 'inline-flex' : 'none';

  document.getElementById('input-yt-key').value = getYTApiKey();
  document.getElementById('btn-save-yt-key').onclick = () => {
    const key = document.getElementById('input-yt-key').value.trim();
    if (!key) { showToast('Voer een API-sleutel in', 'error'); return; }
    saveYTApiKey(key); showToast('YouTube API-sleutel opgeslagen!', 'success'); updateMusicBadges();
  };
  document.getElementById('btn-remove-yt-key').onclick = () => {
    saveYTApiKey(''); document.getElementById('input-yt-key').value = '';
    showToast('YouTube sleutel verwijderd', 'info'); updateMusicBadges();
  };

  updateMusicBadges();
}

// ── Game Setup ────────────────────────────────────────────────────────────────
let playerCount = 2;

function renderSetup() {
  showScreen('setup');
  document.getElementById('btn-back-from-setup').onclick = () => { game.state = STATE.LANDING; render(); };
  document.getElementById('btn-dec-players').onclick = () => { if (playerCount > 2) { playerCount--; updatePlayerInputs(); } };
  document.getElementById('btn-inc-players').onclick = () => { if (playerCount < 6) { playerCount++; updatePlayerInputs(); } };
  document.getElementById('cards-to-win').onchange = e => { game.cardsToWin = parseInt(e.target.value); };
  document.getElementById('cards-to-win').value = game.cardsToWin;

  // Editie grid
  renderEditionGrid();

  // Mode selector
  const savedMode = localStorage.getItem('game_mode') || 'original';
  document.querySelectorAll('input[name="game_mode"]').forEach(r => {
    r.checked = r.value === savedMode;
    r.onchange = e => { localStorage.setItem('game_mode', e.target.value); updateModeDescription(); };
  });
  updateModeDescription();
  updatePlayerInputs();
  document.getElementById('btn-start-game').onclick = startGame;
}

function renderEditionGrid() {
  const grid = document.getElementById('edition-grid');
  if (!grid) return;
  const savedEd = localStorage.getItem('selected_edition') || 'happy-hardcore';

  grid.innerHTML = EDITIONS.map(ed => `
    <button class="edition-card ${ed.id === savedEd ? 'selected' : ''}"
      data-id="${ed.id}"
      style="--ed-color: ${ed.color}">
      <span class="edition-icon">${ed.icon}</span>
      <span class="edition-name">${ed.name}</span>
      <span class="edition-desc">${ed.desc}</span>
      ${ed.tooltip ? `<div class="edition-balloon">
        <div class="balloon-title">${ed.icon} ${ed.name}</div>
        <div class="balloon-years">📅 ${ed.tooltip.years}</div>
        <ul>${ed.tooltip.highlights.map(h => `<li>${h}</li>`).join('')}</ul>
        <div class="balloon-flavour">${ed.tooltip.flavour}</div>
        <div class="balloon-tip"></div>
      </div>` : ''}
    </button>
  `).join('');

  grid.querySelectorAll('.edition-card').forEach(btn => {
    btn.onclick = () => {
      grid.querySelectorAll('.edition-card').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      localStorage.setItem('selected_edition', btn.dataset.id);
    };
  });
}

function updateModeDescription() {
  const mode = document.querySelector('input[name="game_mode"]:checked')?.value || 'original';
  const desc = {
    original: '2 tokens per speler · Verdien tokens door artiest+titel te noemen · Skip = 1 token',
    pro:      '5 tokens per speler · Moet artiest+titel noemen om kaart te houden',
    expert:   '3 tokens per speler · Moet artiest, titel ÉN jaar correct noemen',
    coop:     'Samen spelen · 5 gedeelde tokens · 10 kaarten verzamelen als team',
  };
  const el = document.getElementById('mode-description');
  if (el) el.textContent = desc[mode] || '';
}

function updatePlayerInputs() {
  const container = document.getElementById('player-inputs');
  document.getElementById('player-count-display').textContent = playerCount;
  const existing = Array.from(container.querySelectorAll('input')).map(i => i.value);
  container.innerHTML = '';
  for (let i = 0; i < playerCount; i++) {
    const div = document.createElement('div');
    div.className = 'player-input-row';
    div.innerHTML = `<span class="player-num">P${i + 1}</span>
      <input type="text" placeholder="Speler ${i + 1}" value="${existing[i] || `Speler ${i + 1}`}" maxlength="16">`;
    container.appendChild(div);
  }
}

function startGame() {
  const inputs = document.querySelectorAll('#player-inputs input');
  const names = Array.from(inputs).map((inp, i) => inp.value.trim() || `Speler ${i + 1}`);
  if (new Set(names).size !== names.length) { showToast('Spelersnamen moeten uniek zijn!', 'error'); return; }

  const mode = document.querySelector('input[name="game_mode"]:checked')?.value || 'original';
  const startTokens = MODE_START_TOKENS[mode] ?? 2;
  const editionId = localStorage.getItem('selected_edition') || 'happy-hardcore';

  game = newGameObject();
  game.mode = mode;
  game.edition = editionId;
  game.cardsToWin = parseInt(document.getElementById('cards-to-win').value) || 10;
  game.players = names.map(name => ({ name, timeline: [], tokens: startTokens }));
  game.deck = getEditionSongs(editionId);

  // Pas themakleur en ambience toe
  applyEditionTheme(editionId);
  startParticles(editionId);
  game.dj = 0;
  game.placer = 1 % game.players.length;
  if (mode === 'coop') game.coopTokens = 5;

  // Elke speler krijgt 1 startkaart (zichtbaar met jaar)
  game.players.forEach(p => p.timeline.push({ ...game.deck.pop() }));

  game.state = STATE.TURN_LISTEN;
  drawCard();
  render();
}

// ── Draw card ──────────────────────────────────────────────────────────────────
function drawCard() {
  if (game.deck.length === 0) { game.deck = shuffleSongs(SONGS); showToast('Deck opnieuw geschud!', 'info'); }
  game.currentCard = { ...game.deck.pop() };
  game.spotifyTrack = null;
  game.placerSlot = null;
  game.nameClaim = null;
  game.challenges = [];
  game.challengeQueue = buildChallengeQueue();
  game.activeChallengePlayer = null;
  stopAllAudio();
}

// Challenge queue = alle spelers behalve de placer (incl. DJ)
function buildChallengeQueue() {
  return game.players
    .map((_, i) => i)
    .filter(i => i !== game.placer);
}

// ── Game render dispatcher ────────────────────────────────────────────────────
function renderGame() {
  showScreen('game');
  renderHeader();
  renderScores();
  renderCurrentCard();
  renderMainArea();
  renderActionArea();
}

// ── Header ────────────────────────────────────────────────────────────────────
function renderHeader() {
  const dj = game.players[game.dj];
  const placer = game.players[game.placer];
  const phase = {
    [STATE.TURN_LISTEN]: 'Luisteren',
    [STATE.TURN_NAME]:   'Naam claimen',
    [STATE.TURN_PLACE]:  'Plaatsen',
    [STATE.CHALLENGE]:   'Challenge!',
    [STATE.REVEAL]:      'Onthulling',
  }[game.state] || '';

  document.getElementById('game-dj-name').textContent     = dj.name;
  document.getElementById('game-placer-name').textContent  = placer.name;
  document.getElementById('turn-phase').textContent        = phase;

  const backBtn = document.getElementById('btn-back-to-menu');
  if (backBtn) {
    backBtn.onclick = () => {
      if (confirm('Wil je het spel verlaten en teruggaan naar het menu? Voortgang gaat verloren.')) {
        stopAllAudio();
        stopParticles();
        stopFunFacts();
        setYTSpoilerShield(false);
        applyEditionTheme('happy-hardcore'); // reset thema
        document.body.dataset.edition = '';
        game = newGameObject();
        game.state = STATE.SETUP;
        render();
      }
    };
  }

  const fxBtn = document.getElementById('btn-fx-toggle');
  if (fxBtn) {
    fxBtn.onclick = toggleFX;
    updateFXButton();
  }
}

// ── Scores bar ────────────────────────────────────────────────────────────────
function renderScores() {
  const container = document.getElementById('scores-bar');
  if (game.mode === 'coop') {
    const total = game.players.reduce((s, p) => s + p.timeline.length, 0);
    const pct   = Math.min(100, Math.round(total / game.cardsToWin * 100));
    container.innerHTML = `
      <div class="score-coop">
        <div class="score-coop-row">
          <span class="score-coop-label">🪙 Gedeelde tokens</span>
          <span class="score-coop-tokens">${'🪙'.repeat(game.coopTokens)}<span class="score-token-num">${game.coopTokens}</span></span>
        </div>
        <div class="score-coop-row">
          <span class="score-coop-label">🃏 Kaarten</span>
          <span class="score-coop-progress">${total} van ${game.cardsToWin}</span>
        </div>
        <div class="score-progress-bar"><div class="score-progress-fill" style="width:${pct}%"></div></div>
      </div>`;
    return;
  }
  container.innerHTML = game.players.map((p, i) => {
    const isPlacerNow = i === game.placer;
    const isDjNow     = i === game.dj;
    const cards       = p.timeline.length;
    const tokens      = p.tokens;
    const pct         = Math.min(100, Math.round(cards / game.cardsToWin * 100));
    const roleClass   = isPlacerNow ? 'active-placer' : isDjNow ? 'active-dj' : '';
    const roleBadge   = isDjNow
      ? `<span class="role-badge dj-badge">🎧 DJ</span>`
      : isPlacerNow
        ? `<span class="role-badge placer-badge">🃏 Placer</span>`
        : '';
    return `
      <div class="score-item ${roleClass}">
        <div class="score-top">
          <span class="score-name">${p.name}</span>
          ${roleBadge}
        </div>
        <div class="score-bottom">
          <span class="score-card-icon">🃏</span>
          <span class="score-card-num">${cards}</span>
          <span class="score-card-label">van ${game.cardsToWin}</span>
          <span class="score-token-num">${tokens}</span>
          <span class="score-token-icon">🪙</span>
        </div>
        <div class="score-progress-bar">
          <div class="score-progress-fill" style="width:${pct}%"></div>
        </div>
      </div>`;
  }).join('');
}

// ── Current card ──────────────────────────────────────────────────────────────
function renderCurrentCard() {
  const card = game.currentCard;
  const container = document.getElementById('current-card');
  if (!card) { container.innerHTML = ''; return; }

  const showAll = game.state === STATE.REVEAL;
  // Albumhoes alleen tonen na plaatsing (zou anders artiest/titel kunnen verraden)
  let imgHTML = '';
  if (showAll && game.spotifyTrack) {
    const img = game.spotifyTrack.album?.images?.[1]?.url || '';
    if (img) imgHTML = `<img src="${img}" alt="Album" class="album-art">`;
  }

  let resultHTML = '';
  if (showAll) resultHTML = buildRevealResult();

  container.innerHTML = `
    <div class="card ${showAll ? 'revealed' : ''}">
      ${imgHTML}
      ${showAll
        ? `<div class="card-artist">${card.artist}</div>
           <div class="card-title">"${card.title}"</div>`
        : `<div class="card-hidden-info">
             <div class="hidden-music-icon">🎵</div>
             <div class="hidden-label">Raad het nummer...</div>
           </div>`}
      ${showAll
        ? `<div class="card-year revealed-year">${card.year}</div>`
        : `<div class="card-year hidden-year">???</div>`}
      ${resultHTML}
    </div>`;
}

function buildRevealResult() {
  const card = game.currentCard;
  const placer = game.players[game.placer];
  const cards = sortedTimeline(placer).filter(c => c !== card); // existing cards excl current

  // Was placer correct?
  const placerCorrect = isSlotCorrect(game.placerSlot, card, cards);

  // Was name claim correct?
  const nameOk = checkNameClaim(card);

  // Check challenges
  const challengeResults = game.challenges.map(ch => ({
    ...ch,
    correct: isSlotCorrect(ch.slot, card, cards),
    playerName: game.players[ch.playerIndex].name,
  }));

  let html = '';

  // Placer result
  if (game.mode === 'coop') {
    html += `<div class="result-badge ${placerCorrect ? 'correct' : 'wrong'}">
      ${placerCorrect ? '✅ Correct!' : '❌ Fout! −1 token'}
    </div>`;
  } else {
    const kept = placerCorrect && (
      game.mode === 'original' ||
      (game.mode === 'pro'    && nameOk) ||
      (game.mode === 'expert' && nameOk)
    );
    const stolenBy = challengeResults.find(c => c.correct);

    if (stolenBy) {
      html += `<div class="result-badge stolen">🎯 Gestolen door ${stolenBy.playerName}!</div>`;
    } else if (kept) {
      html += `<div class="result-badge correct">✅ Correct!</div>`;
    } else if (placerCorrect && !kept) {
      html += `<div class="result-badge wrong">✅ Correct, maar naam niet goed</div>`;
    } else {
      html += `<div class="result-badge wrong">❌ Fout!</div>`;
    }

    if (nameOk && game.mode === 'original') {
      html += `<div class="result-badge token-earned">🪙 +1 token verdiend!</div>`;
    }
    challengeResults.forEach(c => {
      html += `<div class="result-badge ${c.correct ? 'stolen' : 'wrong'}">
        ${c.playerName}: ${c.correct ? '🎯 Correct gestolen!' : '❌ Challenge mislukt'}
      </div>`;
    });
  }
  return html;
}

// ── Main area (timeline of relevant player) ───────────────────────────────────
function renderMainArea() {
  const container = document.getElementById('player-timeline');

  if (game.state === STATE.CHALLENGE && game.activeChallengePlayer !== null) {
    renderChallengeArea(container);
    return;
  }

  const idx = game.state === STATE.REVEAL || game.state === STATE.TURN_PLACE
    ? game.placer
    : game.placer;

  const player = game.players[idx];
  const cards = sortedTimeline(player);

  if (game.state === STATE.TURN_PLACE) {
    renderTimelineWithSlots(container, player, cards, true);
  } else if (game.state === STATE.REVEAL) {
    renderTimelineReveal(container, player, cards);
  } else {
    renderTimelineReadonly(container, player, cards);
  }
}

function renderTimelineReadonly(container, player, cards) {
  container.innerHTML = `
    <div class="timeline-label">📅 Tijdlijn van ${player.name}</div>
    <div class="timeline-cards">
      ${cards.map(renderCardChip).join('<div class="timeline-arrow">→</div>')}
    </div>`;
}

function renderTimelineReveal(container, player, cards) {
  // Highlight the newly placed card if placer was correct
  const card = game.currentCard;
  container.innerHTML = `
    <div class="timeline-label">📅 Tijdlijn van ${player.name}</div>
    <div class="timeline-cards">
      ${cards.map(c => {
        const isNew = c.title === card?.title && c.artist === card?.artist;
        return `${isNew ? '<div class="timeline-arrow new-card-arrow">→</div>' : ''}${renderCardChip(c, isNew)}`;
      }).join('<div class="timeline-arrow">→</div>')}
    </div>`;
}

function renderTimelineWithSlots(container, player, cards, isPlacerSlotPick) {
  const card = game.currentCard;
  container.innerHTML = `
    <div class="timeline-label">📅 Waar hoort "${card.title}"?</div>
    <div class="timeline-place-hint">Klik op ▼ om te plaatsen</div>
    <div class="timeline-cards">
      ${slotBtn(0)}
      ${cards.map((c, i) => `${renderCardChip(c)}${slotBtn(i + 1)}`).join('<div class="timeline-arrow">→</div>')}
    </div>`;

  container.querySelectorAll('.place-slot').forEach(btn => {
    btn.onclick = () => {
      const slot = parseInt(btn.dataset.idx);
      if (isPlacerSlotPick) {
        game.placerSlot = slot;
        // Markeer de geselecteerde slot visueel
        container.querySelectorAll('.place-slot').forEach(b => b.classList.remove('selected-slot'));
        btn.classList.add('selected-slot');
        // Toon bevestigknop
        const confirmArea = document.getElementById('slot-confirm-area');
        if (confirmArea) confirmArea.style.display = 'flex';
      } else {
        // Challenge plaatsing
        commitChallenge(slot);
      }
    };
  });
}

function renderChallengeArea(container) {
  const challengerIdx = game.activeChallengePlayer;
  const challenger = game.players[challengerIdx];
  const placer = game.players[game.placer];
  const cards = sortedTimeline(placer);

  // Verzamel al bezette slots: placer + eerdere challengers
  const takenSlots = new Set();
  if (game.placerSlot !== null) takenSlots.add(game.placerSlot);
  game.challenges.forEach(ch => takenSlots.add(ch.slot));

  container.innerHTML = `
    <div class="timeline-label">🎯 ${challenger.name} – challenge: waar past het nummer?</div>
    <div class="timeline-place-hint">🚫 Bezette slots zijn al gekozen — kies een andere plek</div>
    <div class="timeline-cards">
      ${slotBtn(0, takenSlots.has(0))}
      ${cards.map((c, i) => `${renderCardChip(c)}${slotBtn(i + 1, takenSlots.has(i + 1))}`).join('<div class="timeline-arrow">→</div>')}
    </div>`;

  container.querySelectorAll('.place-slot:not([disabled])').forEach(btn => {
    btn.onclick = () => commitChallenge(parseInt(btn.dataset.idx));
  });
}

function slotBtn(idx, taken = false) {
  if (taken) {
    return `<button class="place-slot slot-taken" data-idx="${idx}" disabled title="Al gekozen">
      <span class="slot-arrow">🚫</span>
    </button>`;
  }
  return `<button class="place-slot" data-idx="${idx}" title="Hier plaatsen">
    <span class="slot-arrow">▼</span>
  </button>`;
}

function renderCardChip(card, highlight = false) {
  return `<div class="timeline-card ${highlight ? 'new-card' : ''}">
    <div class="tc-artist">${card.artist}</div>
    <div class="tc-title">"${card.title}"</div>
    <div class="tc-year">${card.year}</div>
  </div>`;
}

// ── Action area ───────────────────────────────────────────────────────────────
function renderActionArea() {
  const container = document.getElementById('action-area');
  container.innerHTML = '';

  if (game.state === STATE.TURN_LISTEN) renderListenActions(container);
  else if (game.state === STATE.TURN_NAME)  renderNameActions(container);
  else if (game.state === STATE.TURN_PLACE) renderPlaceActions(container);
  else if (game.state === STATE.CHALLENGE)  renderChallengeActions(container);
  else if (game.state === STATE.REVEAL)     renderRevealActions(container);
}

// TURN_LISTEN actions
function renderListenActions(container) {
  const placerIdx = game.placer;
  const placer = game.players[placerIdx];
  const canSkip = hasTokens(placerIdx, 1);
  startFunFacts(); // toon fun facts tijdens het luisteren

  container.innerHTML = `
    <div class="action-group">
      <button class="btn btn-play" id="btn-play-song">▶ Speel nummer</button>
      <button class="btn btn-secondary" id="btn-to-place">✅ Klaar – Ga plaatsen</button>
    </div>
    <div class="action-group">
      <button class="btn btn-secondary ${canSkip ? '' : 'disabled-faded'}" id="btn-skip-song"
        title="Kost 1 token">↩ Skip (1 🪙)</button>
      <button class="btn btn-secondary" id="btn-free-card"
        title="Kost 3 tokens">🎁 Gratis kaart (3 🪙)</button>
      <button class="btn btn-redraw" id="btn-redraw-song"
        title="Nummer bevat een aankondiging of live-intro — verwissel gratis">🔄 Live/aankondiging</button>
    </div>
    <div class="playback-status" id="playback-status"></div>
    <div class="volume-row">
      <span>🔊</span>
      <input type="range" id="volume-slider" min="0" max="1" step="0.05" value="0.8">
    </div>
    <p class="turn-info">🎧 <strong>${game.players[game.dj].name}</strong> speelt het nummer.
    <strong>${placer.name}</strong> plaatst de kaart.</p>`;

  document.getElementById('btn-play-song').onclick = playSong;
  document.getElementById('btn-to-place').onclick = () => {
    stopFunFacts();
    if (game.mode === 'pro' || game.mode === 'expert') {
      game.state = STATE.TURN_NAME;
    } else {
      game.state = STATE.TURN_PLACE;
    }
    stopAllAudio();
    render();
  };
  document.getElementById('btn-skip-song').onclick = () => {
    if (!hasTokens(placerIdx, 1)) { showToast('Niet genoeg tokens om te skippen!', 'error'); return; }
    spendToken(placerIdx, 1);
    stopFunFacts();
    showToast(`${placer.name} spendeert 1 🪙 – nieuwe kaart!`, 'info');
    drawCard(); render();
  };
  document.getElementById('btn-free-card').onclick = doFreeCard;
  document.getElementById('btn-redraw-song').onclick = () => {
    stopAllAudio();
    stopFunFacts();
    // Huidige kaart terug onderaan het deck leggen zodat die later opnieuw kan komen
    if (game.currentCard) game.deck.unshift(game.currentCard);
    drawCard();
    showToast('🔄 Nieuw nummer getrokken — geen kosten.', 'info');
    render();
  };
  document.getElementById('volume-slider').oninput = e => setVolume(parseFloat(e.target.value));
}

// TURN_NAME actions (pro/expert: placer moet artiest+titel (+ jaar) claimen)
function renderNameActions(container) {
  const placer = game.players[game.placer];
  const needYear = game.mode === 'expert';

  container.innerHTML = `
    <div class="name-claim-box">
      <p class="name-claim-title">
        ${game.mode === 'pro'    ? '🎤 Pro mode: noem artiest + titel om de kaart te houden!' : ''}
        ${game.mode === 'expert' ? '🏆 Expert mode: noem artiest, titel én jaar!' : ''}
        ${game.mode === 'original' ? '🪙 Ken jij het nummer? Verdien een token!' : ''}
      </p>
      <div class="name-inputs">
        <input id="claim-artist" type="text" placeholder="Artiest..." autocomplete="off">
        <input id="claim-title"  type="text" placeholder="Titel..." autocomplete="off">
        ${needYear ? `<input id="claim-year" type="number" placeholder="Jaar..." min="1980" max="2030">` : ''}
      </div>
      <div class="action-group" style="margin-top:0.75rem;">
        <button class="btn btn-neon" id="btn-submit-name">✅ Bevestigen</button>
        <button class="btn btn-secondary" id="btn-skip-name">Overslaan</button>
      </div>
    </div>
    <p class="turn-info">🎧 <strong>${placer.name}</strong> plaatst de kaart.</p>`;

  document.getElementById('btn-submit-name').onclick = () => {
    const artist = document.getElementById('claim-artist').value.trim();
    const title  = document.getElementById('claim-title').value.trim();
    const year   = needYear ? parseInt(document.getElementById('claim-year').value) : null;
    game.nameClaim = { artist, title, year };
    game.state = STATE.TURN_PLACE;
    render();
  };
  document.getElementById('btn-skip-name').onclick = () => {
    game.nameClaim = null;
    game.state = STATE.TURN_PLACE;
    render();
  };
}

// TURN_PLACE actions
function renderPlaceActions(container) {
  const placer = game.players[game.placer];
  container.innerHTML = `
    <div id="slot-confirm-area" style="display:none;" class="action-group">
      <button class="btn btn-neon" id="btn-confirm-slot">🔄 Bevestig plaatsing → Uitdagingen?</button>
    </div>
    <div class="action-group">
      <button class="btn btn-secondary" id="btn-back-listen">↩ Terug naar luisteren</button>
    </div>
    <p class="turn-info"><strong>${placer.name}</strong>: klik een ▼ om de kaart te plaatsen.</p>`;

  document.getElementById('btn-back-listen').onclick = () => {
    game.state = STATE.TURN_LISTEN;
    render();
  };
  document.getElementById('btn-confirm-slot').onclick = () => {
    if (game.placerSlot === null) { showToast('Kies eerst een slot!', 'error'); return; }
    startChallengeRound();
  };
}

// CHALLENGE actions
function renderChallengeActions(container) {
  const challengerIdx = game.activeChallengePlayer;
  if (challengerIdx === null) { proceedToReveal(); return; }
  const challenger = game.players[challengerIdx];
  const canChallenge = hasTokens(challengerIdx, 1);

  container.innerHTML = `
    <div class="challenge-prompt">
      <p><strong>${challenger.name}</strong> – wil je uitdagen? (kost 1 🪙)</p>
      <div class="action-group">
        ${canChallenge
          ? `<button class="btn btn-challenge" id="btn-do-hitster">🎯 HITSTER! (1 🪙)</button>`
          : `<span class="no-tokens-msg">Geen tokens om uit te dagen</span>`}
        <button class="btn btn-secondary" id="btn-pass-challenge">Pas →</button>
      </div>
    </div>`;

  if (canChallenge) {
    document.getElementById('btn-do-hitster').onclick = () => {
      // Toon de tijdlijn van de placer met slots voor deze challenger
      spendToken(challengerIdx, 1);
      renderMainArea(); // update to show challenger's slot pick
    };
  }
  document.getElementById('btn-pass-challenge').onclick = advanceChallengeQueue;
}

// REVEAL actions
function renderRevealActions(container) {
  const won = checkWin();

  // Handmatige token-toekenning (alleen in niet-coop modi)
  const tokenSection = game.mode !== 'coop' ? `
    <div class="token-award-section">
      <p class="token-award-label">🪙 Naam &amp; artiest correct geraden door:</p>
      <div class="token-award-btns">
        ${game.players.map((p, i) => `
          <button class="btn btn-token-award" data-pidx="${i}" title="+1 token voor ${p.name}">
            ${p.name} <span class="token-award-count">(${playerTokens(i)} 🪙)</span>
          </button>`).join('')}
      </div>
    </div>` : '';

  container.innerHTML = tokenSection + (won
    ? `<button class="btn btn-neon" id="btn-go-win">🏆 Naar winscherm!</button>`
    : `<button class="btn btn-neon" id="btn-next-turn">Volgende beurt →</button>`);

  container.querySelectorAll('.btn-token-award').forEach(btn => {
    btn.onclick = () => {
      const i = parseInt(btn.dataset.pidx);
      addToken(i, 1);
      showToast(`🪙 +1 token voor ${game.players[i].name}!`, 'success');
      // Update de tokentellingen in de knoppen zonder volledig te herre-renderen
      container.querySelectorAll('.btn-token-award').forEach(b => {
        const pi = parseInt(b.dataset.pidx);
        b.querySelector('.token-award-count').textContent = `(${playerTokens(pi)} 🪙)`;
      });
      renderScores(); // update tokentellers in scorebalk
    };
  });

  if (won) {
    document.getElementById('btn-go-win').onclick = () => { game.state = STATE.WIN; render(); };
  } else {
    document.getElementById('btn-next-turn').onclick = () => {
      const nextDj     = (game.dj + 1) % game.players.length;
      const nextPlacer = (nextDj + 1) % game.players.length;
      showHandoffOverlay(nextDj, nextPlacer, nextTurn);
    };
  }
}

// ── Challenge flow ─────────────────────────────────────────────────────────────
function startChallengeRound() {
  // Reset queue (alle spelers behalve placer)
  game.challengeQueue = buildChallengeQueue();
  advanceChallengeQueue();
}

function advanceChallengeQueue() {
  if (game.challengeQueue.length === 0) {
    proceedToReveal();
    return;
  }
  game.activeChallengePlayer = game.challengeQueue.shift();
  game.state = STATE.CHALLENGE;
  render();
}

function commitChallenge(slot) {
  // De actieve challenger kiest definitief dit slot
  game.challenges.push({ playerIndex: game.activeChallengePlayer, slot });
  game.activeChallengePlayer = null;
  advanceChallengeQueue();
}

function proceedToReveal() {
  game.activeChallengePlayer = null;
  game.state = STATE.REVEAL;
  applyRevealEffects();
  render();
}

// ── Reveal & token/card effects ───────────────────────────────────────────────
function applyRevealEffects() {
  const card = game.currentCard;
  const placer = game.players[game.placer];
  const existingCards = sortedTimeline(placer).filter(c => c !== card);

  const placerCorrect = isSlotCorrect(game.placerSlot, card, existingCards);
  const nameOk = checkNameClaim(card);
  const challengeResults = game.challenges.map(ch => ({
    ...ch,
    correct: isSlotCorrect(ch.slot, card, existingCards),
  }));

  const successfulChallenger = challengeResults.find(c => c.correct);

  if (game.mode === 'coop') {
    if (placerCorrect) {
      placer.timeline.push({ ...card });
    } else {
      game.coopTokens = Math.max(0, game.coopTokens - 1);
    }
    return;
  }

  // Failed challengers lose token (already spent when clicking HITSTER)
  challengeResults.filter(c => !c.correct).forEach(c => {
    // Token already spent in renderChallengeActions
  });

  if (successfulChallenger) {
    // Challenger steals card
    const winner = game.players[successfulChallenger.playerIndex];
    winner.timeline.push({ ...card });
    showToast(`🎯 ${winner.name} steelt de kaart!`, 'success');
  } else if (placerCorrect) {
    const meetsRequirement =
      game.mode === 'original' ? true :
      game.mode === 'pro'    ? nameOk :
      game.mode === 'expert' ? nameOk : true;

    if (meetsRequirement) {
      placer.timeline.push({ ...card });
      // Tokens worden uitsluitend handmatig toegekend via de naam-raad knop
    }
  }
}

// ── Free card action ──────────────────────────────────────────────────────────
function doFreeCard() {
  const idx = game.placer;
  if (!hasTokens(idx, 3)) {
    showToast(`${game.players[idx].name} heeft 3 🪙 nodig!`, 'error');
    return;
  }
  spendToken(idx, 3);
  const card = game.deck.length > 0 ? game.deck.pop() : { ...SONGS[0] };
  game.players[idx].timeline.push({ ...card });
  showToast(`🎁 Gratis kaart: ${card.title} (${card.year}) toegevoegd!`, 'success');
  if (checkWin()) { game.state = STATE.WIN; render(); return; }
  // Trek een nieuwe kaart zodat de beurt gewoon verder gaat met spelen
  drawCard();
  game.state = STATE.TURN_LISTEN;
  render();
}

// ── Slot correctness ──────────────────────────────────────────────────────────
function isSlotCorrect(slot, card, existingCards) {
  if (slot === null || slot === undefined) return false;
  const sorted = [...existingCards].sort((a, b) => a.year - b.year);
  const left  = sorted[slot - 1];
  const right = sorted[slot];
  const leftOk  = !left  || left.year  <= card.year;
  const rightOk = !right || right.year >= card.year;
  return leftOk && rightOk;
}

function sortedTimeline(player) {
  return [...player.timeline].sort((a, b) => a.year - b.year);
}

// ── Name claim check ──────────────────────────────────────────────────────────
function checkNameClaim(card) {
  const claim = game.nameClaim;
  if (!claim) return false;
  const normalize = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const artistOk = normalize(claim.artist || '').includes(normalize(card.artist)) ||
                   normalize(card.artist).includes(normalize(claim.artist || ''));
  const titleOk  = normalize(claim.title  || '').includes(normalize(card.title))  ||
                   normalize(card.title).includes(normalize(claim.title  || ''));
  if (game.mode === 'expert') {
    return artistOk && titleOk && parseInt(claim.year) === card.year;
  }
  return artistOk && titleOk;
}

// ── Win check ─────────────────────────────────────────────────────────────────
function checkWin() {
  if (game.mode === 'coop') {
    const total = game.players.reduce((s, p) => s + p.timeline.length, 0);
    return total >= game.cardsToWin || game.coopTokens <= 0;
  }
  return game.players.some(p => p.timeline.length >= game.cardsToWin);
}

// ── Handoff overlay ───────────────────────────────────────────────────────────
function showHandoffOverlay(nextDjIdx, nextPlacerIdx, onReady) {
  const overlay = document.getElementById('handoff-overlay');
  if (!overlay) { onReady(); return; }

  document.getElementById('handoff-dj-name').textContent     = game.players[nextDjIdx].name;
  document.getElementById('handoff-placer-name').textContent = game.players[nextPlacerIdx].name;
  overlay.style.display = 'flex';

  const btn = document.getElementById('btn-handoff-ready');
  // vervang elke keer de listener zodat die niet opeenstapelt
  const fresh = btn.cloneNode(true);
  btn.parentNode.replaceChild(fresh, btn);
  fresh.onclick = () => {
    overlay.style.display = 'none';
    onReady();
  };
}

// ── Next turn ─────────────────────────────────────────────────────────────────
function nextTurn() {
  game.dj     = (game.dj + 1) % game.players.length;
  game.placer = (game.dj + 1) % game.players.length;
  game.state  = STATE.TURN_LISTEN;
  setYTSpoilerShield(false);
  stopAllAudio();
  drawCard();
  render();
}

// ── Spoiler shield (met editie-icoon) ────────────────────────────────────────
function showSpoilerShield() {
  const shield = document.getElementById('yt-title-shield');
  if (!shield) return;
  const ed = getEdition(game.edition || 'happy-hardcore');
  shield.dataset.icon = ed?.icon || '🎵';
  setYTSpoilerShield(true);
}

// ── Playback ──────────────────────────────────────────────────────────────────
async function playSong() {
  const btn = document.getElementById('btn-play-song');
  const status = document.getElementById('playback-status');
  if (!btn || !status) return;

  btn.disabled = true;
  btn.innerHTML = '<span class="btn-icon">⏳</span> Laden...';

  const card = game.currentCard;
  const useSpotify = isLoggedIn();
  const useYT = hasYTApiKey();
  const pref = localStorage.getItem('music_source') || 'auto';

  function resetBtn() {
    btn.disabled = false;
    btn.innerHTML = '▶ Speel nummer';
    btn.onclick = playSong;
  }
  function stopBtn() {
    btn.disabled = false;
    btn.innerHTML = '⏹ Stop';
    btn.onclick = () => { stopAllAudio(); resetBtn(); };
  }

  if (!useSpotify && !useYT) {
    status.innerHTML = '⚠️ Geen muziekbron gekoppeld.';
    resetBtn(); return;
  }

  async function trySpotify() {
    let ok = false;
    await searchAndPlay(card, (s, track) => {
      if (s === 'found') { game.spotifyTrack = track; renderCurrentCard(); }
      if (s === 'playing_full')    { status.innerHTML = '▶ Speelt via <strong style="color:#1ed760">Spotify</strong>'; ok = true; stopBtn(); }
      if (s === 'playing_preview') { status.innerHTML = '▶ Speelt via <strong style="color:#1ed760">Spotify</strong> (preview)'; ok = true; stopBtn(); }
    });
    return ok;
  }

  async function tryYouTube() {
    let ok = false;
    await searchAndPlayYouTube(card, (s, data) => {
      if (s === 'found')    { status.innerHTML = '🔍 Gevonden op <strong style="color:#ff4444">YouTube</strong>...'; showSpoilerShield(); }
      if (s === 'playing')  { status.innerHTML = '▶ Speelt via <strong style="color:#ff4444">YouTube</strong>'; ok = true; stopBtn(); }
      if (s === 'not_found') status.textContent = '❌ Niet gevonden op YouTube.';
      if (s === 'error')     status.textContent = `⚠️ YouTube: ${data}`;
      if (s === 'no_key')    status.textContent = '⚠️ Geen YouTube API-sleutel.';
    });
    return ok;
  }

  if (pref === 'youtube') {
    const ok = useYT && await tryYouTube();
    if (!ok && useSpotify) await trySpotify();
    else if (!ok) resetBtn();
  } else {
    const ok = useSpotify && await trySpotify();
    if (!ok && useYT) await tryYouTube();
    else if (!ok) resetBtn();
  }
}

function stopAllAudio() {
  stopAudio();
  stopYouTube();
}

// ── Play again with same players ──────────────────────────────────────────────
function playAgainSamePlayers() {
  const names      = game.players.map(p => p.name);
  const mode       = game.mode;
  const editionId  = game.edition || localStorage.getItem('selected_edition') || 'happy-hardcore';
  const cardsToWin = game.cardsToWin;

  stopAllAudio();
  stopParticles();
  stopFunFacts();

  const startTokens = MODE_START_TOKENS[mode] ?? 2;
  game = newGameObject();
  game.mode       = mode;
  game.edition    = editionId;
  game.cardsToWin = cardsToWin;
  game.players    = names.map(name => ({ name, timeline: [], tokens: startTokens }));
  game.deck       = getEditionSongs(editionId);
  if (mode === 'coop') game.coopTokens = 5;

  applyEditionTheme(editionId);
  startParticles(editionId);

  game.dj     = 0;
  game.placer = 1 % game.players.length;
  game.players.forEach(p => p.timeline.push({ ...game.deck.pop() }));

  game.state = STATE.TURN_LISTEN;
  drawCard();
  render();
}

// ── Win Screen ────────────────────────────────────────────────────────────────
function renderWin() {
  showScreen('win');

  let winnerName, winnerScore;
  if (game.mode === 'coop') {
    const total = game.players.reduce((s, p) => s + p.timeline.length, 0);
    const won = total >= game.cardsToWin;
    winnerName  = won ? '🎉 Team' : '💀 Team verloren';
    winnerScore = won ? `${total} kaarten verzameld!` : `Tokens op na ${total} kaarten`;
  } else {
    const best = [...game.players].sort((a, b) => b.timeline.length - a.timeline.length)[0];
    winnerName  = best.name;
    winnerScore = `${best.timeline.length} kaarten in tijdlijn`;
  }

  document.getElementById('winner-name').textContent  = winnerName;
  document.getElementById('winner-score').textContent = winnerScore;

  const standings = [...game.players]
    .sort((a, b) => b.timeline.length - a.timeline.length)
    .map((p, i) => `<div class="standing-row">
      <span class="standing-pos">${i + 1}.</span>
      <span class="standing-name">${p.name}</span>
      <span class="standing-score">${p.timeline.length} kaarten · ${p.tokens} 🪙</span>
    </div>`).join('');
  document.getElementById('final-standings').innerHTML = standings;

  document.getElementById('btn-play-again').onclick = () => {
    playerCount = 2;
    game = newGameObject();
    game.state = STATE.SETUP;
    render();
  };
  document.getElementById('btn-same-players').onclick = playAgainSamePlayers;
  document.getElementById('btn-back-home').onclick = () => {
    game = newGameObject();
    render();
  };

  stopAllAudio();
  stopParticles();
  stopFunFacts();
  startConfetti();
  playVictoryFanfare(game.edition);
}

// ── Victory fanfare (Web Audio API) ──────────────────────────────────────────
function playVictoryFanfare(editionId) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    // Melodie per editie-sfeer
    const profiles = {
      'happy-hardcore': { notes:[523,659,784,1047,1319], gap:0.10, dur:0.22, wave:'sawtooth', vol:0.18 },
      'rock':           { notes:[220,277,330,440,554,660], gap:0.13, dur:0.28, wave:'sawtooth', vol:0.20 },
      'christmas':      { notes:[523,587,659,698,784,880,1047], gap:0.16, dur:0.35, wave:'sine',     vol:0.16 },
      'urban-hiphop':   { notes:[147,175,196,220,262,330], gap:0.12, dur:0.25, wave:'square',  vol:0.14 },
      'celebration':    { notes:[523,659,784,1047,784,659,1047,1319], gap:0.12, dur:0.26, wave:'sine', vol:0.18 },
    };
    const p = profiles[editionId] || { notes:[523,659,784,880,1047], gap:0.13, dur:0.28, wave:'sine', vol:0.16 };

    p.notes.forEach((freq, i) => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = p.wave;
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * p.gap;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(p.vol, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + p.dur);
      osc.start(t);
      osc.stop(t + p.dur + 0.05);
    });
  } catch (e) { /* audio niet beschikbaar */ }
}

// ── Confetti ──────────────────────────────────────────────────────────────────
function startConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  const colors = ['#ff006e','#00f5ff','#ffbe0b','#8338ec','#3a86ff','#fb5607'];
  const particles = Array.from({length:150}, () => ({
    x: Math.random()*canvas.width, y: Math.random()*-canvas.height,
    r: Math.random()*8+4, color: colors[Math.floor(Math.random()*colors.length)],
    vx: (Math.random()-0.5)*3, vy: Math.random()*4+2,
    rot: Math.random()*360, vrot: (Math.random()-0.5)*5,
  }));
  let frame;
  function draw() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    particles.forEach(p => {
      ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.rot*Math.PI/180);
      ctx.fillStyle=p.color; ctx.fillRect(-p.r/2,-p.r/2,p.r,p.r*0.6); ctx.restore();
      p.x+=p.vx; p.y+=p.vy; p.rot+=p.vrot;
      if(p.y>canvas.height){p.y=-10;p.x=Math.random()*canvas.width;}
    });
    frame=requestAnimationFrame(draw);
  }
  draw();
  setTimeout(()=>{cancelAnimationFrame(frame);ctx.clearRect(0,0,canvas.width,canvas.height);},8000);
}

// ── Toast ─────────────────────────────────────────────────────────────────────
function showToast(message, type = 'info') {
  let c = document.getElementById('toast-container');
  if (!c) { c = document.createElement('div'); c.id='toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div');
  t.className = `toast toast-${type}`; t.textContent = message;
  c.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 3000);
}

// ── Edition theme + ambience ──────────────────────────────────────────────────
function applyEditionTheme(editionId) {
  const ed = getEdition(editionId);
  document.documentElement.style.setProperty('--pink', ed.color);
  document.body.dataset.edition = editionId;
}

// ── FX toggle ────────────────────────────────────────────────────────────────
function fxEnabled() {
  return localStorage.getItem('fx_enabled') !== 'false';
}

function toggleFX() {
  const next = !fxEnabled();
  localStorage.setItem('fx_enabled', next);
  if (next) {
    startParticles(game.edition);
    if (game.state === STATE.TURN_LISTEN) startFunFacts();
  } else {
    stopParticles();
    stopFunFacts();
  }
  updateFXButton();
}

function updateFXButton() {
  const btn = document.getElementById('btn-fx-toggle');
  if (!btn) return;
  const on = fxEnabled();
  btn.textContent = on ? '⚡ FX' : '💤 FX';
  btn.classList.toggle('fx-off', !on);
  btn.title = on ? 'Animaties & feitjes uitschakelen' : 'Animaties & feitjes inschakelen';
}

// ── Particle system ───────────────────────────────────────────────────────────
let _particleInterval = null;

function startParticles(editionId) {
  if (!fxEnabled()) return;
  stopParticles();
  const ed = getEdition(editionId);
  if (!ed?.particles?.length) return;

  const layer = document.getElementById('particles-layer');
  if (!layer) return;

  _particleInterval = setInterval(() => {
    if (!layer.isConnected || layer.children.length >= 14) return;
    const el = document.createElement('span');
    el.className = 'game-particle';
    el.textContent = ed.particles[Math.floor(Math.random() * ed.particles.length)];
    el.style.left = (3 + Math.random() * 94) + '%';
    el.style.fontSize = (0.85 + Math.random() * 1.1) + 'rem';
    el.style.animationDuration = (5 + Math.random() * 6) + 's';
    el.style.animationDelay = (Math.random() * 0.5) + 's';
    el.style.opacity = (0.45 + Math.random() * 0.4).toFixed(2);
    layer.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
  }, 1100);
}

function stopParticles() {
  if (_particleInterval) { clearInterval(_particleInterval); _particleInterval = null; }
  const layer = document.getElementById('particles-layer');
  if (layer) layer.innerHTML = '';
}

// ── Fun facts ─────────────────────────────────────────────────────────────────
let _funFactInterval = null;
let _lastFunFactIdx  = -1;

function showFunFact() {
  const ed = getEdition(game.edition);
  if (!ed?.funFacts?.length) return;

  // Kies een ander feit dan het vorige
  let idx;
  do { idx = Math.floor(Math.random() * ed.funFacts.length); }
  while (ed.funFacts.length > 1 && idx === _lastFunFactIdx);
  _lastFunFactIdx = idx;

  const el = document.getElementById('fun-fact-display');
  if (!el) return;
  el.textContent = '💡 ' + ed.funFacts[idx];
  el.classList.remove('show');
  void el.offsetWidth; // reflow voor herstart animatie
  el.classList.add('show');
}

function startFunFacts() {
  if (!fxEnabled()) return;
  stopFunFacts();
  showFunFact();
  _funFactInterval = setInterval(showFunFact, 11000);
}

function stopFunFacts() {
  if (_funFactInterval) { clearInterval(_funFactInterval); _funFactInterval = null; }
  const el = document.getElementById('fun-fact-display');
  if (el) { el.classList.remove('show'); el.textContent = ''; }
}

// ── Badge updater

function updateMusicBadges() {
  const update = (id, ok, label) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = ok ? `✅ ${label}` : `⚠️ ${label}`;
    el.className = el.className.replace(/(connected|disconnected)/g, '') + ' ' + (ok ? 'connected' : 'disconnected');
  };
  update('spotify-status-badge',       isLoggedIn(),   'Spotify');
  update('yt-status-badge',            hasYTApiKey(),  'YouTube');
  update('spotify-status-badge-setup', isLoggedIn(),   isLoggedIn() ? 'Verbonden ✅' : 'Niet verbonden');
  update('yt-status-badge-setup',      hasYTApiKey(),  hasYTApiKey() ? 'Sleutel opgeslagen ✅' : 'Niet ingesteld');
}

// ── Global listeners ──────────────────────────────────────────────────────────
function attachGlobalListeners() {
  document.addEventListener('keydown', e => {
    if (e.code === 'Space' && game.state === STATE.TURN_LISTEN) {
      e.preventDefault(); playSong();
    }
  });
}

window.onSpotifyWebPlaybackSDKReady = () => {
  if (isLoggedIn()) {
    initWebPlaybackSDK(
      () => showToast('Spotify Premium afspelen actief!', 'success'),
      err => console.warn('Spotify SDK:', err)
    );
  }
};
