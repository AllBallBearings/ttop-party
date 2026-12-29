import { ARTracker } from './arTracker.js';
import { TouchControls } from './controls.js';
import { createClientGame } from './games/registry.js';
import { GAME_CATALOG } from './shared/gameCatalog.js';
import { TEAMS, normalizeBasketballOptions } from './shared/tabletopBasketballRoster.js';
import { getBasketballVolume, setBasketballVolume } from './games/basketballAudio.js';
import { WEAPONS } from './shared/stickmanShowdownEngine.js';
import { GameRoller } from './gameRoller.js';
import { CRASHOUT_PRESENTATIONS, normalizeCrashoutPresentation } from './shared/crashoutPresentation.js';
import { CITY_METRES } from './shared/crashoutScene.js';
import { HostController } from './hostController.js';
import {
  isLocalNodeHost,
  getSavedRelayUrl,
  setSavedRelayUrl,
  resolveRelayWebSocketUrl,
} from './config.js';
import { qrcode } from '../vendor/qrcode/qrcode.mjs';
import { sound } from './audio.js';
import {
  installZoomGuard,
  isFullscreenSupported,
  isFullscreen,
  enterFullscreen,
  exitFullscreen,
  onFullscreenChange,
  isStandaloneApp,
  isIOS,
} from './viewportGuard.js';

const TOKEN_KEY = 'tabletop_ar_player_token';
const NAME_KEY = 'tabletop_ar_player_name';
const ROOM_SESSION_KEY = 'tabletop_ar_confirmed_room';
const BOT_DIFFICULTY_KEY = 'tabletop_ar_bot_difficulty';

const els = {
  video: document.getElementById('cameraVideo'),
  canvas: document.getElementById('arCanvas'),
  playerHudBar: document.getElementById('playerHudBar'),
  hudMenuBtn: document.getElementById('hudMenuBtn'),
  hudMenuPopover: document.getElementById('hudMenuPopover'),
  hudMenuAlert: document.getElementById('hudMenuAlert'),
  arStatusDot: document.getElementById('arStatusDot'),
  menuStatusDot: document.getElementById('menuStatusDot'),
  arStatusText: document.getElementById('arStatusText'),
  anchorReticle: document.getElementById('anchorReticle'),
  anchorStatusDot: document.getElementById('anchorStatusDot'),
  anchorStatusText: document.getElementById('anchorStatusText'),
  motionBtn: document.getElementById('motionBtn'),
  replaceBtn: document.getElementById('replaceBtn'),
  modeBtn: document.getElementById('modeBtn'),
  menuBtn: document.getElementById('menuBtn'),
  fullscreenBtn: document.getElementById('fullscreenBtn'),
  lobbyFullscreenBtn: document.getElementById('lobbyFullscreenBtn'),
  homeScreenTip: document.getElementById('homeScreenTip'),
  homeScreenTipClose: document.getElementById('homeScreenTipClose'),
  citySize: document.getElementById('citySize'),
  cityScale: document.getElementById('cityScale'),
  citySpan: document.getElementById('citySpan'),
  scaleSlider: document.getElementById('scaleSlider'),
  scaleVal: document.getElementById('scaleVal'),

  lobbyModal: document.getElementById('lobbyModal'),
  closeLobbyBtn: document.getElementById('closeLobbyBtn'),
  roleBadge: document.getElementById('roleBadge'),
  stepTabSetup: document.getElementById('stepTabSetup'),
  stepTabGames: document.getElementById('stepTabGames'),
  stepTabBoard: document.getElementById('stepTabBoard'),
  stepTabLaunch: document.getElementById('stepTabLaunch'),
  lobbyStepBoard: document.getElementById('lobbyStepBoard'),
  lobbyStepLaunch: document.getElementById('lobbyStepLaunch'),
  lobbyStepSetup: document.getElementById('lobbyStepSetup'),
  lobbyStepGames: document.getElementById('lobbyStepGames'),
  setupBoardDot: document.getElementById('setupBoardDot'),
  setupBoardText: document.getElementById('setupBoardText'),
  scanBoardBtn: document.getElementById('scanBoardBtn'),
  setupModeBtn: document.getElementById('setupModeBtn'),
  setupBotRow: document.getElementById('setupBotRow'),
  setupReadyNote: document.getElementById('setupReadyNote'),
  nextToGamesBtn: document.getElementById('nextToGamesBtn'),
  backToSetupBtn: document.getElementById('backToSetupBtn'),
  gamesBoardChip: document.getElementById('gamesBoardChip'),
  gamesPlayerChip: document.getElementById('gamesPlayerChip'),
  gameRollerMount: document.getElementById('gameRollerMount'),

  relayBanner: document.getElementById('relayBanner'),
  relayInput: document.getElementById('relayInput'),
  saveRelayBtn: document.getElementById('saveRelayBtn'),
  soloModeBtn: document.getElementById('soloModeBtn'),

  nameInput: document.getElementById('nameInput'),
  saveNameBtn: document.getElementById('saveNameBtn'),
  rosterList: document.getElementById('rosterList'),
  difficultySection: document.getElementById('difficultySection'),
  difficultyGroup: document.getElementById('difficultyGroup'),
  hostControls: document.getElementById('hostControls'),
  guestNotice: document.getElementById('guestNotice'),
  tableStatus: document.getElementById('tableStatus'),
  tableHint: document.getElementById('tableHint'),
  newTableBtn: document.getElementById('newTableBtn'),
  startGameBtn: document.getElementById('startGameBtn'),
  addBotBtn: document.getElementById('addBotBtn'),
  clearBotsBtn: document.getElementById('clearBotsBtn'),

  joinQrBtn: document.getElementById('joinQrBtn'),
  joinQrModal: document.getElementById('joinQrModal'),
  closeJoinQrBtn: document.getElementById('closeJoinQrBtn'),
  joinQrBox: document.getElementById('joinQrBox'),
  joinUrlText: document.getElementById('joinUrlText'),

  roundBanner: document.getElementById('roundBanner'),
  roundBannerTitle: document.getElementById('roundBannerTitle'),
  roundBannerSub: document.getElementById('roundBannerSub'),
  roundHostActions: document.getElementById('roundHostActions'),
  nextRoundBtn: document.getElementById('nextRoundBtn'),
  backLobbyBtn: document.getElementById('backLobbyBtn'),

  touchOverlay: document.getElementById('touchOverlay'),
  stickZone: document.getElementById('stickZone'),
  stickKnob: document.getElementById('stickKnob'),
  jumpBtn: document.getElementById('jumpBtn'),
  shootBtn: document.getElementById('shootBtn'),
  shootBadge: document.getElementById('shootBadge'),
  eventFeed: document.getElementById('eventFeed'),
  anchorPrompt: document.getElementById('anchorPrompt'),
  promptMotionBtn: document.getElementById('promptMotionBtn'),
  placeConfirmBar: document.getElementById('placeConfirmBar'),
  placeConfirmText: document.getElementById('placeConfirmText'),
  confirmPlayBtn: document.getElementById('confirmPlayBtn'),
  adjustBoardBtn: document.getElementById('adjustBoardBtn'),
};

const savedBotDifficulty = (() => {
  try {
    return localStorage.getItem(BOT_DIFFICULTY_KEY) || 'medium';
  } catch {
    return 'medium';
  }
})();

let ws = null;
let reconnectTimer;
let replaced = false;
let soloMode = false;
let sessionChosen = false;
// Fresh invites are joins, not permission to become a host. A confirmed
// session in this tab can still reconnect or be promoted normally.
let waitingForActiveHost = false;
let joinTimeout;
let sawHostMeta = false;
let pendingJoinGame = null;
let selfPlayerId = null;
let roomKey = '';
let hostId = null;
let humanPlayers = [];
const initialMeta = () => ({
  selectedGameId: 'stickman-showdown',
  botDifficulty: savedBotDifficulty,
  inGame: false,
  bots: [],
  wins: {},
  participantReadiness: {},
  hostNetworkName: '',
  basketballOptions: normalizeBasketballOptions(),
  crashoutPresentation: normalizeCrashoutPresentation(),
});
let hostMeta = initialMeta();

let clientGame = null;
let currentGameId = null;
let lastInputSentAt = 0;
let pendingInput = { x: 0, y: 0, jump: false, shoot: false };

// Camera-relative movement: "up" on the stick always means away from this
// player across the board, wherever they stand. The view direction is
// smoothed so hand shake doesn't wobble the character.
let viewYaw = null; // board-space angle of "away from me": atan2(x, z)
const VIEW_SMOOTHING = 10; // 1/s

function updateViewYaw(dt) {
  const basis = arTracker.getBoardViewBasis(clientGame?.controlRoot);
  if (!basis) return;
  const target = Math.atan2(basis.forward[0], basis.forward[1]);
  if (viewYaw === null) {
    viewYaw = target;
    return;
  }
  let diff = target - viewYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  viewYaw += diff * Math.min(1, dt * VIEW_SMOOTHING);
}

/** Stick (x right, y away) -> board-space direction for this player's view. */
function stickToBoard(x, y) {
  // Before the board is placed, "away" defaults to the board's far side (-Z).
  const yaw = viewYaw ?? Math.PI;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  // Right = forward x up on a y-up board.
  const rx = -fz;
  const rz = fx;
  return { moveX: x * rx + y * fx, moveZ: x * rz + y * fz };
}

function sendRelay(payload) {
  if (soloMode || !ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function needsArPlacement() {
  return arTracker.mode === 'ar' && (!arTracker.anchor || !arTracker.locked);
}

let lobbyStep = 'setup'; // Players → Game → Table → Play.
let rollerPreviewGameId = hostMeta.selectedGameId;
let lastArStatus = { mode: 'ar', anchored: false, locked: false, message: 'Camera is off. Place your board when ready.' };
let lastReadinessKey = '';

function localReadiness() {
  if (lastArStatus.mode === 'preview') return 'preview';
  if (lastArStatus.anchored && lastArStatus.locked) return 'anchored';
  return arTracker.cameraStarted ? 'scanning' : 'pending';
}

// Older relays already forward guest input fields and host metadata. Do not
// require a Worker deployment to report these optional lobby statuses.
function reportReadiness() {
  if (waitingForActiveHost || !selfPlayerId || !hostId || !humanPlayers.some(p => p.id === selfPlayerId)) return;
  const readiness = localReadiness();
  const key = [selfPlayerId, hostId, readiness].join(':');
  if (lastReadinessKey === key) return;
  if (isSelfHost()) {
    if (!hostController.active) return;
    lastReadinessKey = key;
    hostController.setParticipantReadiness(selfPlayerId, readiness);
  } else if (ws?.readyState === WebSocket.OPEN) {
    lastReadinessKey = key;
    sendRelay({ type: 'input', lobbyReadiness: readiness });
  }
}

const stepMap = {
  setup: [els.stepTabSetup, els.lobbyStepSetup],
  games: [els.stepTabGames, els.lobbyStepGames],
  board: [els.stepTabBoard, els.lobbyStepBoard],
  launch: [els.stepTabLaunch, els.lobbyStepLaunch],
};
const byId = id => document.getElementById(id);

function setLobbyStep(step, { scroll = true } = {}) {
  lobbyStep = Object.hasOwn(stepMap, step) ? step : 'setup';
  const order = Object.keys(stepMap);
  for (const [key, [tab, panel]] of Object.entries(stepMap)) {
    const active = key === lobbyStep;
    panel.classList.toggle('hidden', !active);
    tab.classList.toggle('active', active);
    tab.classList.toggle('visited', order.indexOf(key) < order.indexOf(lobbyStep));
    tab.setAttribute('aria-pressed', String(active));
    if (active) tab.setAttribute('aria-current', 'step');
    else tab.removeAttribute('aria-current');
  }
  if (scroll) document.querySelector('.lobby-card').scrollTop = 0;
  syncBoardReadinessUi();
}

function showWelcome(show) {
  byId('lobbyWelcome').classList.toggle('hidden', !show);
  byId('guidedLobby').classList.toggle('hidden', show);
  els.roleBadge.classList.toggle('hidden', show);
  if (show) {
    byId('joinPanel').classList.add('hidden');
    byId('welcomeJoinBtn').setAttribute('aria-expanded','false');
    document.querySelector('.lobby-card').scrollTop = 0;
  }
}

function renderNetwork() {
  const info = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const type = info?.type;
  const online = navigator.onLine !== false;
  const label = !online ? 'Device offline' : type === 'wifi' ? 'Wi-Fi reported by device'
    : type === 'cellular' ? 'Mobile data reported by device' : type === 'ethernet' ? 'Wired network reported by device'
    : 'Network type unavailable in this browser';
  byId('networkStatus').textContent = label;
  const local = isLocalNodeHost() && !new URLSearchParams(location.search).has('relay');
  byId('networkHint').textContent = local
    ? 'Use the same local Wi-Fi as the host. Check the network name in Settings; this browser cannot read it.'
    : 'For local play, use the same Wi-Fi. Cloud invites also work across networks. Check the Wi-Fi name in Settings; the website cannot read it.';
  byId('networkPanel').classList.toggle('hidden', soloMode);
  byId('hostNetworkEditor').classList.toggle('hidden', !isSelfHost() || soloMode);
  const shared = String(hostMeta.hostNetworkName || '').slice(0, 32);
  byId('hostNetworkEditor').querySelector('summary').textContent = isSelfHost() && shared ? 'Shared Wi-Fi: '+shared : 'Share Wi-Fi name (optional)';
  const guest = !isSelfHost() && !!shared;
  byId('networkCompact').classList.toggle('hidden',soloMode);
  byId('networkCompact').textContent = shared ? 'Host Wi-Fi: '+shared : type==='wifi' ? 'Wi-Fi reported · name not available' : 'Check same Wi-Fi in Settings';
  byId('guestNetworkName').classList.toggle('hidden', !guest);
  byId('guestNetworkName').textContent = guest ? 'Host’s reported Wi-Fi: ' + shared + ' · Compare in Settings' : '';
}

function renderReview() {
  const game = GAME_CATALOG.find(g=>g.id===hostMeta.selectedGameId) || GAME_CATALOG[0];
  const connected = humanPlayers.filter(p=>p.connected);
  const humans = connected.length;
  const ready = connected.filter(p=>['anchored','preview'].includes(p.id===selfPlayerId ? localReadiness() : hostMeta.participantReadiness?.[p.id])).length;
  const bots = hostMeta.bots?.length || 0;
  const bb = normalizeBasketballOptions(hostMeta.basketballOptions);
  const slots = bb.teamSize*2;
  const isBB = game.id==='tabletop-basketball';
  byId('reviewGame').textContent=game.name;
  byId('reviewRules').textContent=isBB
    ? [bb.teamSize+'v'+bb.teamSize,bb.rules,bb.presentation,bb.bigHeads?'Big heads':null,TEAMS.find(t=>t.id===bb.teamA)?.name+' vs '+TEAMS.find(t=>t.id===bb.teamB)?.name,bb.duration/60+' min', 'Score limit '+bb.scoreLimit, 'AI '+(hostMeta.botDifficulty||'medium')].filter(Boolean).join(' · ')
    : game.id==='crashout' ? CRASHOUT_PRESENTATIONS.find(p=>p.id===normalizeCrashoutPresentation(hostMeta.crashoutPresentation))?.label+' · Take turns crashing for the highest score'
    : game.id==='pixel-hoops' ? 'First to 11 · Winner stays on · AI '+(hostMeta.botDifficulty||'medium')
    : 'Arena battle · Last player standing';
  byId('reviewPlayers').textContent=humans+' human'+(humans===1?'':'s')+(isBB?' · '+Math.max(0,slots-humans)+' AI'+(humans>slots?' · '+(humans-slots)+' spectating':''): ' · '+bots+' bot'+(bots===1?'':'s'));
  byId('reviewBoard').textContent=localReadiness()==='anchored' ? 'AR board locked' : localReadiness()==='preview' ? '3D view ready' : 'Not placed yet';
  byId('reviewReadiness').textContent=ready+' of '+humans+' connected ready';
  const labels={anchored:'AR ready',preview:'3D ready',scanning:'Scanning',pending:'Not placed'};
  byId('reviewRoster').replaceChildren(...humanPlayers.map(p=>{
    const li=document.createElement('li');const name=document.createElement('span');const status=document.createElement('span');
    name.textContent=p.name+(p.id===selfPlayerId?' (You)':'');
    const value=p.id===selfPlayerId?localReadiness():hostMeta.participantReadiness?.[p.id];
    status.textContent=p.connected?(labels[value]||'Not placed'):'Reconnecting';
    status.className=p.connected&&['preview','anchored'].includes(value)?'review-ready':'review-pending';
    li.append(name,status);return li;
  }));
}

function applyHostBasketballScale(value) {
  if (isSelfHost() || !Number.isFinite(Number(value))) return;
  const scale = Math.max(.5, Math.min(1.8, Number(value)));
  if (Math.abs(arTracker.boardScale - scale) > .0001) arTracker.setBoardScale(scale);
  els.scaleSlider.value = String(scale);
  els.scaleVal.textContent = scale.toFixed(1) + '× · host';
}
function syncScaleControls() {
  const selected = currentGameId || hostMeta.selectedGameId;
  const shared = currentGameId === 'crashout' || selected === 'tabletop-basketball';
  els.scaleSlider.disabled = shared && !isSelfHost();
  els.scaleVal.textContent = els.scaleSlider.disabled ? arTracker.boardScale.toFixed(1) + '× · host' : arTracker.boardScale.toFixed(1) + '×';
}

function syncBoardReadinessUi() {
  const s = lastArStatus;
  const inPreview = s.mode === 'preview';
  const ready = inPreview || Boolean(s.anchored && s.locked);

  const dotClass = 'status-dot ' + (
    inPreview
      ? 'preview'
      : (s.anchored && !s.stale) || s.qrSeen
        ? 'anchored'
        : 'searching'
  );
  if (els.setupBoardDot) els.setupBoardDot.className = dotClass;
  if (els.setupBoardText) {
    els.setupBoardText.textContent = inPreview
      ? '3D Tabletop View Ready'
      : s.anchored
        ? (s.locked ? 'Board pinned · Ready' : 'Board located · Confirm placement')
        : arTracker.cameraStarted ? s.message : 'Camera is off. Place your board when ready.';
  }
  if (els.scanBoardBtn) {
    els.scanBoardBtn.textContent = !inPreview && s.anchored
      ? 'Re-scan anchor / Move board'
      : 'Scan tabletop anchor';
  }
  if (els.setupModeBtn) {
    els.setupModeBtn.textContent = inPreview ? '✓ 3D view selected' : 'Use 3D view';
    els.setupModeBtn.setAttribute('aria-pressed', String(inPreview));
  }
  if (els.gamesBoardChip) {
    els.gamesBoardChip.textContent = inPreview
      ? '🖥️ 3D Tabletop'
      : s.anchored
        ? (s.locked ? 'Board ready' : 'Confirm placement')
        : '📷 Place Board Next';
    els.gamesBoardChip.classList.toggle('ready', ready);
  }
  if (els.setupReadyNote) {
    els.setupReadyNote.textContent = ready
      ? 'Your board is ready. The host can start once the group is assembled.'
      : 'Choose AR or 3D before the match. You may finish AR placement after the host starts.';
  }
  const next = byId('nextToLaunchBtn');
  next.textContent = ready ? 'Review & play →' : 'Review / place later →';
  if (lobbyStep === 'launch' && !els.lobbyModal.classList.contains('hidden')) renderReview();
}

function closeHudMenu() {
  if (!els.hudMenuPopover) return;
  els.hudMenuPopover.classList.add('hidden');
  if (els.hudMenuBtn) els.hudMenuBtn.setAttribute('aria-expanded', 'false');
}

function toggleHudMenu() {
  if (!els.hudMenuPopover) return;
  const willOpen = els.hudMenuPopover.classList.contains('hidden');
  els.hudMenuPopover.classList.toggle('hidden', !willOpen);
  if (els.hudMenuBtn) els.hudMenuBtn.setAttribute('aria-expanded', String(willOpen));
}

function syncPlayUi() {
  const lobbyOpen = !els.lobbyModal.classList.contains('hidden');
  const inAr = arTracker.mode === 'ar';
  const placedUnpinned = inAr && Boolean(arTracker.anchor) && !arTracker.locked;
  els.anchorPrompt.classList.toggle('hidden', lobbyOpen || !inAr || Boolean(arTracker.anchor));
  document.getElementById('anchorCameraBtn').classList.toggle('hidden', lobbyOpen || !inAr || arTracker.cameraStarted);
  byId('returnSetupBtn').classList.toggle('hidden',lobbyOpen||!inAr||Boolean(clientGame)||surfaceScan);

  if (lobbyOpen) closeHudMenu();

  // Show confirmation bar right after placing/moving the AR board.
  const showConfirm = !lobbyOpen && placedUnpinned;
  els.placeConfirmBar.classList.toggle('hidden', !showConfirm);
  const city = currentGameId === 'crashout';
  els.citySize.classList.toggle('hidden', !city || !isSelfHost());
  syncScaleControls();
  if (showConfirm) {
    if (clientGame) {
      const midRound = Boolean(hostController.activeEngine && hostController.activeEngine.roundTime > 0.15);
      els.confirmPlayBtn.textContent = isSelfHost()
        ? (midRound ? 'Resume Game' : 'Start Game')
        : 'Play Here';
      els.placeConfirmText.textContent = city
        ? isSelfHost() ? 'Fit the city to your table. Screen QR sizes vary.' : 'City size is set by the host.'
        : 'Board placed! Tap table to adjust, or tap below to play.';
    } else {
      els.confirmPlayBtn.textContent = 'Lock Board & Continue';
      els.placeConfirmText.textContent = 'Board located! Lock it to return to table setup.';
    }
  }

  // Only show touch controls & game HUD when a game is active, lobby is closed, and board is ready.
  const readyToPlay = Boolean(clientGame) && !lobbyOpen && (!inAr || arTracker.locked);
  els.touchOverlay.classList.toggle('hidden', !readyToPlay);
  document.body.classList.toggle('play-ui-hidden', !readyToPlay);
}

function pushFeedMessage(text, accentColor = '#38bdf8') {
  if (!els.eventFeed) return;
  const item = document.createElement('div');
  item.className = 'feed-item';
  item.style.borderLeftColor = accentColor;
  item.textContent = text;
  els.eventFeed.appendChild(item);

  while (els.eventFeed.children.length > 4) {
    els.eventFeed.firstChild.remove();
  }

  setTimeout(() => {
    item.classList.add('fade-out');
    setTimeout(() => item.remove(), 360);
  }, 3400);
}

function handleGameEvent(ev) {
  if (!ev) return;
  if (ev.type === 'elim') {
    if (ev.cause === 'tower') {
      const killer = ev.attackerName && ev.attackerId !== ev.targetId ? `${ev.attackerName} CRUSHED ` : '';
      pushFeedMessage(`🧱 ${killer}${ev.targetName} with a tower!`, '#facc15');
    } else if (ev.cause === 'explosion') {
      const killer = ev.attackerName && ev.attackerId !== ev.targetId ? `${ev.attackerName} blasted ` : '';
      pushFeedMessage(`💥 ${killer}${ev.targetName}!`, '#ef4444');
    } else if (ev.attackerName && ev.attackerId !== ev.targetId) {
      pushFeedMessage(`🎯 ${ev.attackerName} knocked out ${ev.targetName}`, ev.color || '#38bdf8');
    } else {
      pushFeedMessage(`💀 ${ev.targetName} was eliminated`, '#f87171');
    }
  } else if (ev.type === 'tower_collapse') {
    const name = ev.towerName || 'Block Tower';
    pushFeedMessage(`🏗️ TIMBER! The ${name} is crashing down!`, '#f59e0b');
  } else if (ev.type === 'bonus_drop' && ev.weaponId) {
    const def = WEAPONS[ev.weaponId];
    if (def) {
      pushFeedMessage(`${def.icon} Supply Drop: ${def.name}!`, def.color);
    }
  }
}

function handleGameStarted(msg) {
  if (!GAME_CATALOG.some(g=>g.id===msg.gameId)) {
    // A stale older host may still have a removed game active. Stay in the lobby.
    handleReturnedLobby();
    els.tableStatus.textContent = 'This game is no longer available. Ask your host to reload and choose another game.';
    return;
  }
  if (clientGame) {
    clientGame.dispose();
    clientGame = null;
  }
  if (els.eventFeed) els.eventFeed.innerHTML = '';
  currentGameId = msg.gameId;
  if (msg.gameId === 'tabletop-basketball') applyHostBasketballScale(msg.config?.tableScale);
  viewYaw = null;
  clientGame = createClientGame(msg.gameId, arTracker.boardRoot, msg.config, selfPlayerId, {
    sendAction: (extra) => sendGameAction(extra),
    onGameEvent: handleGameEvent,
    isPreview: () => arTracker.mode === 'preview',
    getRenderer: () => arTracker.renderer,
    onPixelRatioChange: () => arTracker.resize(),
    getSurfaceAlignment: () => arTracker.anchor?.surfaceAlignment,
    getBoardScale: () => arTracker.boardScale,
    getViewYaw: () => viewYaw??Math.PI,
  });
  arTracker.setGamePresentation(msg.gameId === 'tabletop-basketball' ? msg.config?.presentation :
    msg.gameId === 'crashout' && normalizeCrashoutPresentation(msg.config?.presentation) === 'realistic' ? 'crashout-realistic' : null);
  arTracker.setPreviewDist(clientGame?.preferredPreviewDist || 13.5);
  arTracker.setPreviewLookAtY(clientGame?.preferredPreviewLookAtY ?? 0.4);
  document.body.classList.toggle('tabletop-basketball-active', msg.gameId === 'tabletop-basketball');
  document.body.dataset.crashoutStyle = msg.gameId === 'crashout' ? normalizeCrashoutPresentation(msg.config?.presentation) : '';
  document.body.classList.toggle('basketball-realistic', msg.gameId === 'tabletop-basketball' && msg.config?.presentation === 'realistic');
  lastBasketballHudEvent = null;
  resetActionButtons();
  els.lobbyModal.classList.add('hidden');
  els.roundBanner.classList.add('hidden');
  syncPlayUi();
  if (!surfaceScan) maybeShowHomeScreenTip();
}

function handleReturnedLobby() {
  if (clientGame) {
    clientGame.dispose();
    clientGame = null;
  }
  if (els.eventFeed) els.eventFeed.innerHTML = '';
  currentGameId = null;
  delete document.body.dataset.crashoutStyle;
  arTracker.setGamePresentation(null);
  arTracker.setPreviewDist(13.5);
  arTracker.setPreviewLookAtY(0.4);
  document.body.classList.remove('tabletop-basketball-active', 'basketball-realistic');
  els.roundBanner.classList.add('hidden');
  setLobbyStep('games');
  els.lobbyModal.classList.remove('hidden');
  syncPlayUi();
}

const makeHost = () => new HostController({
  sendRelay,
  initialBotDifficulty: savedBotDifficulty,
  onLocalGameStarted: (msg) => handleGameStarted(msg),
  getBoardScale: () => arTracker.boardScale,
  onLocalState: (state) => handleGameState(state),
  onLocalReturnedLobby: () => handleReturnedLobby(),
  onHostRosterChange: (meta) => {
    hostMeta = meta;
    renderLobby();
  },
});

let hostController = makeHost();

const surfaceScan = new URLSearchParams(location.search).get('crashout') === 'surface';
const arTracker = new ARTracker({
  surfaceScan,
  videoEl: els.video,
  canvasEl: els.canvas,
  onStatus: (status) => {
    lastArStatus = status;
    const dotClass = 'status-dot ' + (
      status.mode === 'preview'
        ? 'preview'
        : (status.anchored && !status.stale) || status.qrSeen
          ? 'anchored'
          : 'searching'
    );
    els.arStatusText.textContent = status.message;
    els.arStatusDot.className = dotClass;
    if (els.menuStatusDot) els.menuStatusDot.className = dotClass;
    if (els.anchorStatusDot) els.anchorStatusDot.className = dotClass;
    if (els.anchorStatusText) els.anchorStatusText.textContent = status.message;
    if (els.anchorReticle) els.anchorReticle.classList.toggle('qr-seen', Boolean(status.surfaceReady || (!surfaceScan && status.qrSeen)));

    const needsMotion = status.mode === 'ar' && status.needsMotionPermission;
    els.modeBtn.textContent = status.mode === 'preview' ? 'Switch to AR Camera' : 'Switch to 3D View';
    els.motionBtn.style.display = needsMotion ? 'flex' : 'none';
    if (els.hudMenuAlert) els.hudMenuAlert.classList.toggle('hidden', !needsMotion);
    els.promptMotionBtn.classList.toggle('hidden', !needsMotion);
    els.replaceBtn.style.display = status.mode === 'ar' && status.anchored ? 'flex' : 'none';

    const showPrompt = status.mode === 'ar' && !status.anchored;
    els.anchorPrompt.classList.toggle('hidden', !showPrompt);
    // If switching into 3D View while paused for AR placement, auto-resume!
    if (status.mode === 'preview' && isSelfHost() && hostController.paused) {
      hostController.setPaused(false);
    }
    syncBoardReadinessUi();
    syncPlayUi();
    reportReadiness();
  },
});

// Inspection hook for automated tests and on-device debugging (?debug).
const DEBUG = new URLSearchParams(location.search).has('debug');
if (DEBUG) window.__tabletop = {
  arTracker,
  // Solo-only deterministic review/test access. Never expose the active room
  // controller in a network multiplayer session.
  get soloHost(){return soloMode ? hostController : null;},
  get basketballClient(){return soloMode && currentGameId==='tabletop-basketball' ? clientGame : null;},
  get crashoutClient(){return soloMode && currentGameId==='crashout' ? clientGame : null;},
};

// ?debug also shows a small live readout of what the tracker believes, so a
// problem on a real phone can be described with numbers.
let debugEl = null;
function updateDebugReadout() {
  if (!DEBUG) return;
  if (!debugEl) {
    debugEl = document.createElement('pre');
    Object.assign(debugEl.style, {
      position: 'fixed', left: '8px', top: '72px', zIndex: '60', margin: '0', padding: '6px 8px',
      background: 'rgba(2,6,23,0.8)', color: '#a5f3fc', font: '11px/1.35 ui-monospace, monospace',
      borderRadius: '8px', pointerEvents: 'none', whiteSpace: 'pre',
    });
    document.body.appendChild(debugEl);
  }
  const e = arTracker.engine;
  const fs = e.frameState;
  const a = arTracker.anchor;
  const cm = (m) => `${(m * 100).toFixed(1)} cm`;
  const lines = [
    `mode     ${arTracker.mode}  ${e.trackingStatus}/${e.trackingReason}`,
    `anchor   ${arTracker.anchorSource || 'none'}${arTracker.markerVisible ? ' (QR in view)' : ''}`,
    `imu      ${e.imu?.available ? 'on' : 'OFF'}   cam ${e.capW}x${e.capH}  f480 ${Number(e.focal480 || 0).toFixed(0)}`,
    `cam h    ${cm(e.opts.cameraHeight)} (world scale)`,
  ];
  if (fs?.pose) {
    const t = fs.pose.t;
    lines.push(`cam pos  ${t.map((v) => (v * 100).toFixed(0)).join(', ')} cm`);
    if (a) lines.push(`to board ${cm(Math.hypot(t[0] - a.position[0], t[1] - a.position[1], t[2] - a.position[2]))}`);
  }
  debugEl.textContent = lines.join('\n');
}

new TouchControls({
  stickZoneEl: els.stickZone,
  stickKnobEl: els.stickKnob,
  jumpBtnEl: els.jumpBtn,
  shootBtnEl: els.shootBtn,
  onChange: (input) => {
    sound.unlock();
    pendingInput = input;
    sendInput(true);
  },
});

function isSelfHost() {
  return Boolean(soloMode || (selfPlayerId && hostId && selfPlayerId === hostId));
}

function sendInput(immediate = false) {
  if (!clientGame) return;
  const now = performance.now();
  if (!immediate && now - lastInputSentAt < 33) return;
  lastInputSentAt = now;

  const move = stickToBoard(pendingInput.x, pendingInput.y);
  const cleanInput = {
    moveX: Number(move.moveX.toFixed(3)),
    moveZ: Number(move.moveZ.toFixed(3)),
    stickX: Number(pendingInput.x.toFixed(3)),
    stickY: Number(pendingInput.y.toFixed(3)),
    jump: pendingInput.jump,
    shoot: pendingInput.shoot,
  };

  if (isSelfHost()) {
    hostController.handleGuestInput(selfPlayerId, cleanInput);
    return;
  }

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'input', ...cleanInput }));
  }
}

function sendGameAction(extra) {
  if (!clientGame || !extra) return;
  if (isSelfHost()) {
    hostController.handleGuestInput(selfPlayerId, extra);
    return;
  }
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'input', ...extra }));
  }
}

function getCombinedPlayers() {
  const wins = hostMeta.wins || {};
  return [...humanPlayers, ...(hostMeta.bots || [])].map((p) => ({
    ...p,
    wins: wins[p.id] || 0,
  }));
}

let gameRoller = null;
function ensureGameRoller() {
  if (gameRoller || !els.gameRollerMount) return gameRoller;
  gameRoller = new GameRoller({
    containerEl: els.gameRollerMount,
    games: GAME_CATALOG,
    initialGameId: hostMeta.selectedGameId,
    canControl: isSelfHost(),
    onTick: () => {
      sound.unlock();
      sound.playRollerTick();
    },
    onSelect: (game) => {
      if (!game) return;
      rollerPreviewGameId = game.id;
      if (isSelfHost() && game.status === 'playable') {
        hostController.selectGame(game.id);
      } else {
        renderLobby();
      }
    },
  });
  return gameRoller;
}

function renderBasketballLineups(options, editable) {
  const mount = document.getElementById('basketballLineups');
  const key = [options.teamA, options.teamB, options.teamSize].join(':');
  const teams = [TEAMS.find(t => t.id === options.teamA), TEAMS.find(t => t.id === options.teamB)];
  if (mount.dataset.key !== key) {
    mount.dataset.key = key;
    mount.replaceChildren();
    teams.forEach((team, side) => {
      const fieldset = document.createElement('fieldset');
      fieldset.className = 'lineup-team';
      fieldset.style.setProperty('--team-color', team.color);
      const legend = document.createElement('legend');
      legend.textContent = (side ? 'Away · ' : 'Home · ') + team.city + ' ' + team.name;
      fieldset.append(legend);
      for (let i=0; i<options.teamSize; i++) {
        const label = document.createElement('label');
        label.textContent = 'Starter ' + (i+1);
        const select = document.createElement('select');
        select.dataset.lineup = side ? 'lineupB' : 'lineupA';
        select.dataset.slot = String(i);
        select.setAttribute('aria-label', (side ? 'Away' : 'Home') + ' starter ' + (i+1));
        for (const [index, player] of team.players.entries()) {
          select.add(new Option(player.name + ' · ' + player.role, index));
        }
        label.append(select);
        const summary = document.createElement('small');
        summary.className = 'player-attribute';
        label.append(summary);
        fieldset.append(label);
      }
      mount.append(fieldset);
    });
  }
  for (const select of mount.querySelectorAll('[data-lineup]')) {
    const side = select.dataset.lineup === 'lineupB' ? 1 : 0;
    const slot = Number(select.dataset.slot);
    const lineup = options[select.dataset.lineup];
    select.value = String(lineup[slot]);
    select.disabled = !editable;
    for(const opt of select.options) {
      const index = Number(opt.value);
      opt.disabled = index !== lineup[slot] && lineup.includes(index);
    }
    const p = teams[side].players[lineup[slot]];
    select.parentElement.querySelector('.player-attribute').textContent =
      p.signature + ' · SHO ' + Math.round(p.shoot*100) + ' · FIN ' + Math.round(p.finish*100) + ' · DEF ' + Math.round(p.defense*100);
  }
}

function renderLobby() {
  const host = isSelfHost();
  const combined = getCombinedPlayers();
  const hostPlayer = combined.find((p) => p.isHost);
  const retired = hostMeta.inGame && !GAME_CATALOG.some(g=>g.id===hostMeta.selectedGameId);

  if (waitingForActiveHost) {
    els.roleBadge.textContent = 'FINDING HOST';
    els.roleBadge.classList.remove('is-host');
  } else if (soloMode) {
    els.roleBadge.textContent = 'SOLO / OFFLINE HOST';
    els.roleBadge.classList.add('is-host');
  } else if (replaced) {
    els.roleBadge.textContent = 'SESSION MOVED';
    els.roleBadge.classList.remove('is-host');
  } else if (!ws || ws.readyState !== WebSocket.OPEN) {
    els.roleBadge.textContent = resolveRelayWebSocketUrl()
      ? 'Connecting to Relay...'
      : 'Set Cloud Relay URL or Play Solo';
    els.roleBadge.classList.remove('is-host');
  } else {
    els.roleBadge.textContent = host
      ? 'YOU ARE HOST'
      : `HOST: ${hostPlayer ? hostPlayer.name : 'Connecting...'}`;
    els.roleBadge.classList.toggle('is-host', host);
  }

  const relayUrl = resolveRelayWebSocketUrl();
  const showRelayBanner = !isLocalNodeHost() && !relayUrl;
  if (showRelayBanner) els.relayBanner.open = true;
  showWelcome(!sessionChosen);

  els.hostControls.classList.toggle('hidden', !host);
  const online = Boolean(ws?.readyState === WebSocket.OPEN && selfPlayerId && !waitingForActiveHost);
  els.joinQrBtn.disabled = !online || !host || soloMode;
  byId('inviteActions').classList.toggle('hidden', !host || soloMode);
  byId('roomCode').textContent = roomKey || '—';
  byId('playersHeading').textContent = soloMode ? 'Make it your game.' : host ? 'Get everyone together.' : 'Join the players.';
  byId('playersHelp').textContent = soloMode ? 'Enter a name and continue. Add computer opponents in the next step.' : host ? 'Name yourself, invite friends, then choose the game.' : 'Enter your name, check Wi-Fi, then continue.';
  byId('nextToGamesBtn').disabled = !soloMode && !online;
  byId('rosterCount').textContent = String(humanPlayers.filter(p=>p.connected).length);
  renderNetwork();
  els.guestNotice.classList.remove('hidden');
  els.soloModeBtn.classList.toggle('hidden', soloMode);
  els.newTableBtn.classList.toggle('hidden', !relayUrl);
  els.tableStatus.textContent = waitingForActiveHost ? 'Looking for an active host…' : retired ? 'This game was retired. Ask the host to reload and choose another.' : soloMode ? 'Playing solo on this phone'
    : replaced ? 'This session is open in another tab.'
    : !relayUrl ? 'Connect a relay or play solo.'
    : !ws ? 'Connection lost. Retrying…'
    : !online ? 'Connecting to the table…'
    : hostPlayer && !hostPlayer.connected ? 'Waiting for the host to reconnect…'
    : host ? 'Your table is open · '+humanPlayers.filter(p=>p.connected).length+' joined'
    : hostMeta.inGame ? 'You’re a guest in this game.'
    : 'You joined the table · Waiting for host';
  for (const [key,[tab]] of Object.entries(stepMap)) tab.disabled = waitingForActiveHost && key !== 'setup';
  els.tableHint.textContent = waitingForActiveHost ? 'Check the invite or table code. The host must have their table open.' : soloMode ? 'Host a table to invite friends by QR.'
    : host ? 'Friends can join while you set up the game.'
    : online ? 'Your host chooses the match. You choose your own view.' : 'Check your connection, retry, or play solo.';
  if (els.setupBotRow) els.setupBotRow.classList.toggle('hidden', !host);
  els.closeLobbyBtn.classList.toggle('hidden', !hostMeta.inGame);

  if (els.gamesPlayerChip) {
    const count = Math.max(1, combined.filter(p => p.connected).length);
    els.gamesPlayerChip.textContent = `👥 ${count} ${count === 1 ? 'Player' : 'Players'}`;
  }

  const roller = ensureGameRoller();
  if (roller) {
    roller.setCanControl(host);
    if (!host) {
      rollerPreviewGameId = hostMeta.selectedGameId;
      roller.setSelectedId(hostMeta.selectedGameId, { animate: true });
    } else if (roller.currentGame?.status === 'playable' && roller.currentGame.id !== hostMeta.selectedGameId) {
      rollerPreviewGameId = hostMeta.selectedGameId;
      roller.setSelectedId(hostMeta.selectedGameId, { animate: false });
    }
  }

  const viewedGame = GAME_CATALOG.find((g) => g.id === (host ? rollerPreviewGameId : hostMeta.selectedGameId))
    || GAME_CATALOG[0];
  const viewedPlayable = viewedGame?.status === 'playable';

  if (els.startGameBtn) {
    els.startGameBtn.disabled = !host || !viewedPlayable || launching;
    els.startGameBtn.textContent = 'Start match';
    els.startGameBtn.setAttribute('aria-label', 'Start '+(viewedGame?.name||'match'));
  }

  const activeDiff = hostMeta.botDifficulty || 'medium';
  const hasDifficulty = ['pixel-hoops', 'tabletop-basketball'].includes(viewedGame?.id);
  document.getElementById('selectedGameHeading').textContent = viewedGame?.name || 'Game settings';
  document.getElementById('selectedGameDescription').textContent = viewedGame?.tagline || '';
  document.getElementById('selectedGameControls').textContent = viewedGame?.controlsHint || 'Match settings apply to the whole table.';
  byId('gameHeading').textContent = host ? 'Choose the game.' : 'Your host’s game.';
  byId('gameSelectionHint').textContent = host ? 'Select a game, then adjust only the options that apply.' : 'The host controls the game and rules. Continue to set your own view.';
  const isBasketball = viewedGame?.id === 'tabletop-basketball';
  const crashoutSettings = document.getElementById('crashoutSettings');
  crashoutSettings.classList.toggle('hidden', viewedGame?.id !== 'crashout');
  for (const input of crashoutSettings.querySelectorAll('input')) {
    input.checked = input.value === normalizeCrashoutPresentation(hostMeta.crashoutPresentation);
    input.disabled = !host;
  }
  const humanCount = combined.filter(p=>p.connected && !p.isBot).length;
  const bbSettings = document.getElementById('basketballSettings');
  bbSettings.classList.toggle('hidden', viewedGame?.id !== 'tabletop-basketball');
  const basketballOptions = normalizeBasketballOptions(hostMeta.basketballOptions);
  const courtSlots = basketballOptions.teamSize * 2;
  const aiSlots = Math.max(0, courtSlots-humanCount);
  byId('setupBotRow').classList.toggle('hidden', !host && !isBasketball);
  els.addBotBtn.disabled = combined.length >= 8 || !host;
  els.clearBotsBtn.disabled = !host || !(hostMeta.bots||[]).length;
  byId('surfaceTestLink').classList.toggle('hidden', viewedGame?.id !== 'crashout' || hostMeta.inGame);
  byId('arPlacementHint').textContent = soloMode ? 'Scan a printed marker or tap the table, then lock the board.' : 'Scan the same printed marker as your friends, then lock the board.';
  document.getElementById('botCountLabel').textContent = isBasketball
    ? `${Math.min(courtSlots,humanCount)} human spots · ${aiSlots} AI spots (auto-fill)${humanCount > courtSlots ? ' · '+(humanCount-courtSlots)+' spectating' : ''}`
    : `${(hostMeta.bots || []).length} added · ${humanCount} human players`;
  els.addBotBtn.parentElement.classList.toggle('hidden', isBasketball);
  if (isBasketball) renderBasketballLineups(basketballOptions, host && !hostMeta.inGame);
  for (const input of bbSettings.querySelectorAll('[data-basketball-option]')) {
    input.value = String(basketballOptions[input.dataset.basketballOption]);
    input.disabled = !host || hostMeta.inGame;
  }
  const readiness = hostMeta.participantReadiness || {};
  const waiting = humanPlayers.filter(p=>p.connected && !['anchored','preview'].includes(p.id===selfPlayerId ? localReadiness() : readiness[p.id])).length;
  byId('launchHeading').textContent = host ? 'Ready to play?' : 'Wait for the host.';
  byId('launchHeadingHelp').textContent = host ? 'Check the match and readiness, then start for everyone.' : 'When the host starts, the game opens automatically. You can still adjust your view.';
  byId('launchNote').classList.toggle('hidden', !host);
  byId('launchNote').textContent = waiting ? `${waiting} player${waiting===1?'':'s'} not ready. You can start; those players can finish placement as they enter the match.` : 'All connected players have a board or 3D view.';
  byId('guestLaunchHint').textContent = hostMeta.inGame ? 'A match is already running. Resume to play.' : 'Waiting for host to start.';
  renderReview();
  document.getElementById('guestLaunchHint').classList.toggle('hidden', host);
  els.difficultySection.classList.toggle('hidden', !hasDifficulty);
  for (const btn of els.difficultyGroup.querySelectorAll('.diff-btn')) {
    const level = btn.dataset.difficulty;
    btn.classList.toggle('active', level === activeDiff);
    btn.disabled = !host;
  }

  if (viewedGame?.id === 'tabletop-basketball') applyHostBasketballScale(hostMeta.tableScale);
  syncScaleControls();
  syncBoardReadinessUi();

  els.rosterList.innerHTML = '';
  for (const p of (isBasketball ? combined.filter(p=>!p.isBot) : combined)) {
    const item = document.createElement('div');
    item.className = 'roster-item';
    const dot = document.createElement('span');
    dot.className = 'color-dot';
    dot.style.backgroundColor = p.color;
    const label = document.createElement('span');
    label.className = 'roster-name';
    label.textContent = p.name + (p.id === selfPlayerId ? ' (You)' : '');
    item.append(dot, label);
    function tag(text, style) {
      const el = document.createElement('span');
      el.className = 'tag ' + style;
      el.textContent = text;
      item.append(el);
    }
    if (p.isHost) tag('HOST', 'host');
    if (p.isBot) tag('BOT', 'bot');
    else if (!p.connected) tag('RECONNECTING', 'offline');
    else {
      const status = p.id === selfPlayerId ? localReadiness() : (hostMeta.participantReadiness || {})[p.id];
      const titles = { anchored: 'AR READY', preview: '3D VIEW', scanning: 'SCANNING', pending: 'NOT PLACED' };
      tag(titles[status] || 'JOINED', ['anchored', 'preview'].includes(status) ? 'board' : 'wait');
    }
    const winsBadge = document.createElement('span');
    winsBadge.className = 'roster-wins';
    winsBadge.textContent = p.wins + ' W';
    item.append(winsBadge);
    els.rosterList.appendChild(item);
  }

  if (!hostMeta.inGame) {
    renderHudPlayers(
      combined.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        hp: 100,
        maxHp: 100,
        alive: true,
        hasGun: false,
      }))
    );
  }
}

function renderHudPlayers(players) {
  els.playerHudBar.innerHTML = '';
  for (const p of players) {
    const card = document.createElement('div');
    card.className = `hud-player ${p.alive ? '' : 'dead'} ${p.id === selfPlayerId ? 'self' : ''}`;
    const pct = Math.max(0, Math.min(100, (p.hp / (p.maxHp || 100)) * 100));
    const wDef = p.hasGun && p.weaponType ? (WEAPONS[p.weaponType] || WEAPONS.pistol) : null;
    const weaponPill = wDef
      ? `<span class="hud-weapon-pill" style="border:1px solid ${wDef.color}">${wDef.icon}${p.ammo > 0 ? ' ' + p.ammo : ''}</span>`
      : (p.hasGun ? ' 🔫' : '');
    card.innerHTML = `
      <div class="hud-avatar" style="background:${p.color}"></div>
      <div class="hud-info">
        <div class="hud-name"><span></span>${weaponPill}</div>
        <div class="hud-hp-track">
          <div class="hud-hp-fill" style="width:${pct}%; background:${p.color}"></div>
        </div>
      </div>
    `;
    card.querySelector('.hud-name > span').textContent = p.name;
    els.playerHudBar.appendChild(card);
  }
}

const DEFAULT_BUTTON_UI = {
  jump: { icon: '⏫', label: 'JUMP' },
  shoot: { icon: '🎯', label: 'SHOOT' },
};

function setActionButton(btn, icon, label) {
  const iconEl = btn.querySelector('.btn-icon');
  const labelEl = btn.querySelector('.btn-label');
  if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
  if (iconEl && iconEl.textContent !== icon) iconEl.textContent = icon;
  if (labelEl && labelEl.textContent !== label) labelEl.textContent = label;
}

function resetActionButtons() {
  setActionButton(els.jumpBtn, DEFAULT_BUTTON_UI.jump.icon, DEFAULT_BUTTON_UI.jump.label);
  setActionButton(els.shootBtn, DEFAULT_BUTTON_UI.shoot.icon, DEFAULT_BUTTON_UI.shoot.label);
  els.shootBtn.style.borderColor = '';
  els.shootBtn.style.boxShadow = '';
}

let lastBasketballHudEvent = null;
function renderBasketballScoreboard(state) {
  const teams = clientGame?.config?.teams;
  if (!teams || !state.score) return;
  const ids = ['bbHomeScore', 'bbAwayScore'];
  teams.forEach((team,i)=>{
    const el = document.getElementById(ids[i]);
    el.style.setProperty('--team-color', team.color);
    el.querySelector('.bb-team-name').textContent = team.name.toUpperCase();
    el.querySelector('.bb-team-points').textContent = String(state.score[i]).padStart(2, '0');
    el.classList.toggle('has-ball', state.possess === i && state.phase !== 'round_over');
  });
  const secs = Math.max(0,Math.ceil(state.clock || 0));
  document.getElementById('bbClock').textContent = Math.floor(secs/60) + ':' + String(secs%60).padStart(2,'0');
  document.getElementById('bbPeriod').textContent = state.phase === 'round_over' ? 'FINAL' : state.period > 1 ? 'OT ' + (state.period - 1) : 'REGULATION';
  const shot = document.getElementById('bbShotClock');
  shot.textContent = String(Math.max(0,Math.ceil(state.shotClock || 0))).padStart(2,'0');
  shot.classList.toggle('urgent', state.shotClock < 5);
  if (lastBasketballHudEvent !== state.event?.id) {
    lastBasketballHudEvent = state.event?.id;
    const event = state.event;
    const eventLabel = document.getElementById('bbGameEvent');
    const names = { dunk:'DUNK', alley_oop:'ALLEY-OOP', block:'BLOCK', steal:'STEAL', intercept:'INTERCEPTION',
      foul:'FOUL', out_of_bounds:'OUT OF BOUNDS', turnover:'TURNOVER', score:event?.points===3?'THREE POINTS':'TWO POINTS', game_over:'FINAL' };
    eventLabel.textContent = names[event?.type] || '';
    eventLabel.classList.toggle('hidden', !eventLabel.textContent);
    eventLabel._shownAt = performance.now();
  }
  const eventLabel = document.getElementById('bbGameEvent');
  if (performance.now() - (eventLabel._shownAt || 0) > 1600) eventLabel.classList.add('hidden');
}

function handleGameState(state) {
  if (!clientGame || state.gameId !== currentGameId) return;
  if (state.gameId === 'tabletop-basketball') applyHostBasketballScale(state.tableScale);
  clientGame.applyState(state);

  // Games can supply their own HUD rows and button labels.
  if (clientGame.getHudPlayers) {
    const rows = clientGame.getHudPlayers(state);
    if (state.gameId === 'tabletop-basketball') renderBasketballScoreboard(state);
    else if (rows) renderHudPlayers(rows);
    const labels = clientGame.controlLabels || {};
    const icons = { JUKE: '💨', BLOCK: '✋', SHOOT: '🏀', STEAL: '🫳' };
    setActionButton(els.jumpBtn, labels.jumpIcon || icons[labels.jump] || '·', labels.jump || '');
    setActionButton(els.shootBtn, labels.shootIcon || icons[labels.shoot] || '·', labels.shoot || '');
    els.shootBtn.classList.toggle('armed', Boolean(labels.armed));
    els.shootBtn.classList.toggle('unarmed', !labels.armed);
    els.shootBtn.style.borderColor = '';
    els.shootBtn.style.boxShadow = '';
    if (els.shootBadge.textContent !== (labels.badge || '')) els.shootBadge.textContent = labels.badge || '';
  } else {
    renderHudPlayers(state.players);
  }

  const me = !clientGame.getHudPlayers && state.players.find((p) => p.id === selfPlayerId);
  if (me) {
    const armed = me.hasGun && me.alive;
    const wDef = armed ? (WEAPONS[me.weaponType] || WEAPONS.pistol) : null;
    els.shootBtn.classList.toggle('armed', armed);
    els.shootBtn.classList.toggle('unarmed', !armed);
    if (wDef) {
      els.shootBtn.style.borderColor = wDef.color;
      els.shootBtn.style.boxShadow = `0 0 28px ${wDef.color}88`;
      setActionButton(els.shootBtn, wDef.icon, wDef.shortName);
      els.shootBadge.textContent = me.ammo > 0 ? `${me.ammo} LEFT` : '∞ AMMO';
    } else {
      els.shootBtn.style.borderColor = '';
      els.shootBtn.style.boxShadow = '';
      setActionButton(els.shootBtn, DEFAULT_BUTTON_UI.shoot.icon, DEFAULT_BUTTON_UI.shoot.label);
      els.shootBadge.textContent = !me.alive ? 'KO' : 'GET GUN';
    }
  }

  if (state.phase === 'round_over') {
    els.roundBanner.classList.remove('hidden');
    els.roundBannerTitle.textContent = state.gameId === 'crashout' && state.players.length === 1
      ? 'Run complete' : state.winnerName
      ? `${state.winnerName} Wins!`
      : 'Draw!';
    els.roundBannerSub.textContent = isSelfHost()
      ? 'Start the next round or switch mini-games'
      : 'Waiting for Host to start next round...';
    els.roundHostActions.classList.toggle('hidden', !isSelfHost());
  } else {
    els.roundBanner.classList.add('hidden');
  }
}

function buildJoinUrl() {
  const url = new URL(location.href);
  url.search = '';
  if (roomKey) url.searchParams.set('room', roomKey);
  const savedRelay = getSavedRelayUrl();
  if ((!isLocalNodeHost() || new URLSearchParams(location.search).has('relay')) && savedRelay) {
    url.searchParams.set('relay', savedRelay);
  }
  return url.toString();
}

function renderInviteQr() {
  const joinUrl = buildJoinUrl();
  const qr = qrcode(0, 'M');
  qr.addData(joinUrl);
  qr.make();
  els.joinQrBox.innerHTML = qr.createSvgTag({ scalable: true, margin: 2 });
  els.joinUrlText.textContent = joinUrl;
}

function disconnectRelay() {
  clearTimeout(reconnectTimer);
  clearTimeout(joinTimeout);
  const old = ws;
  ws = null; // Ignore late messages and close events from a previous table.
  if (old && old.readyState < WebSocket.CLOSING) old.close();
  hostController.deactivate();
  hostId = selfPlayerId = null;
}

function sessionRoomKey(room) {
  return (resolveRelayWebSocketUrl() || '')+'|'+String(room || '').toLowerCase();
}

function startFresh(solo, { room = null, shared = false, relay = null } = {}) {
  if ((clientGame || hostMeta.inGame) && !window.confirm(
    soloMode ? 'End your solo game and host a new table?'
      : 'Leave this game? The other players will stay at their table.'
  )) return;

  const url = new URL(location.href);
  url.searchParams.delete('crashout');
  url.searchParams.delete('room');
  url.searchParams.delete('solo');
  url.searchParams.delete('shared');
  if (relay) url.searchParams.set('relay', relay);
  if (solo) url.searchParams.set('solo', '1');
  else if (shared) url.searchParams.set('shared','1');
  else if (room) url.searchParams.set('room',room);
  else {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    url.searchParams.set('room', Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''));
  }
  if (sessionChosen) saveDisplayName();
  sessionChosen = true;
  // Keep the camera and pinned anchor alive. Reloads and invites will use
  // this table, never the old auto-discovered room.
  history.replaceState(null, '', url);
  disconnectRelay();
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(ROOM_SESSION_KEY);
  waitingForActiveHost = Boolean(room && !solo && !shared);
  // An explicitly hosted room may be reopened in this same tab after reload.
  if (!waitingForActiveHost && !solo && !shared) sessionStorage.setItem(ROOM_SESSION_KEY, sessionRoomKey(url.searchParams.get('room')));
  replaced = false;
  roomKey = '';
  humanPlayers = [];
  hostMeta = initialMeta();
  lastReadinessKey = '';
  hostController = makeHost();
  document.body.classList.remove('surface-scan');
  rollerPreviewGameId = hostMeta.selectedGameId;
  gameRoller?.setSelectedId(hostMeta.selectedGameId);
  pendingInput = { x: 0, y: 0, jump: false, shoot: false };
  handleReturnedLobby();
  byId('hostNetworkInput').value = '';
  document.querySelector('.session-menu').open = false;
  setLobbyStep('setup');
  showWelcome(false);
  if (solo) enterSoloMode();
  else connectRelay();
}

function leaveToWelcome({ force = false } = {}) {
  if (!force && (clientGame || hostMeta.inGame) && !window.confirm('Leave this match and return home?')) return;
  disconnectRelay();
  const url=new URL(location.href);
  for (const key of ['room','solo','shared','crashout','style']) url.searchParams.delete(key);
  history.replaceState(null,'',url);
  try { sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(ROOM_SESSION_KEY); } catch {}
  waitingForActiveHost=false; sawHostMeta=false; pendingJoinGame=null;
  sessionChosen=false; soloMode=false; replaced=false;
  humanPlayers=[]; roomKey=''; hostMeta=initialMeta(); lastReadinessKey='';
  hostController=makeHost(); rollerPreviewGameId=hostMeta.selectedGameId;
  gameRoller?.setSelectedId(hostMeta.selectedGameId);
  if (arTracker.cameraStarted) {
    arTracker.stopCamera();
    lastArStatus={mode:arTracker.mode,anchored:false,locked:false,message:'Camera is off. Place your board when ready.'};
  }
  byId('hostNetworkInput').value='';
  document.querySelector('.session-menu').open=false;
  handleReturnedLobby();
  setLobbyStep('setup'); renderLobby();
}

const JOIN_RETRY_TEXT = 'No active host found. Check the table code or ask your host to open their table, then try again.';

function rejectFreshJoin(message = JOIN_RETRY_TEXT) {
  // The existing cloud relay elects the first connection as host in an
  // empty room. Never start that engine when the player selected Join.
  const attempted = byId('joinInput').value.trim() || location.href;
  leaveToWelcome({force:true});
  byId('joinPanel').classList.remove('hidden');
  byId('welcomeJoinBtn').setAttribute('aria-expanded','true');
  byId('joinInput').value=attempted;
  byId('joinError').textContent=message;
  byId('joinInput').focus();
}

function confirmFreshJoin() {
  if (!waitingForActiveHost || !sawHostMeta || !selfPlayerId ||
      !hostId || hostId === selfPlayerId ||
      !humanPlayers.some(p=>p.id===hostId && p.connected)) return;
  // A connected, different host must actually publish game metadata.
  // A stale room with a disconnected phantom host cannot satisfy this.
  waitingForActiveHost=false;
  clearTimeout(joinTimeout);
  sessionStorage.setItem(ROOM_SESSION_KEY, sessionRoomKey(roomKey));
  const game = pendingJoinGame;
  pendingJoinGame=null;
  if (game) handleGameStarted(game);
}

function enterSoloMode() {
  waitingForActiveHost=false;

  sessionChosen = true;
  disconnectRelay();
  soloMode = true;
  lastReadinessKey = '';
  selfPlayerId = 'solo-p1';
  hostId = selfPlayerId;
  const savedName = localStorage.getItem(NAME_KEY) || 'Red';
  humanPlayers = [{
    id: selfPlayerId,
    name: savedName,
    color: '#ff3b30',
    connected: true,
    isHost: true,
    isBot: false,
  }];
  hostController.activate(humanPlayers);
  reportReadiness();
  renderLobby();
}

function connectRelay() {
  if (!sessionChosen) return;
  disconnectRelay();
  sawHostMeta=false; pendingJoinGame=null;
  const baseWsUrl = resolveRelayWebSocketUrl();
  if (!baseWsUrl) {
    renderLobby();
    return;
  }

  soloMode = false;
  const wsUrl = new URL(baseWsUrl);
  const pageParams = new URLSearchParams(location.search);
  const explicitRoom = pageParams.get('room');
  if (explicitRoom) wsUrl.searchParams.set('room', explicitRoom);

  let socket;
  try {
    socket = new WebSocket(wsUrl.toString());
  } catch {
    // For example, a mobile browser may reject an insecure saved relay.
    renderLobby();
    els.tableStatus.textContent = 'Cannot connect to this relay. You can still play solo.';
    els.relayBanner.classList.remove('hidden');
    return;
  }
  ws = socket;
  renderLobby();

  socket.addEventListener('open', () => {
    if (socket !== ws) return;
    if (waitingForActiveHost) joinTimeout=setTimeout(()=>{if(socket===ws && waitingForActiveHost) rejectFreshJoin();},12000);
    const savedToken = sessionStorage.getItem(TOKEN_KEY) || '';
    const savedName = localStorage.getItem(NAME_KEY) || '';
    if (savedName && !els.nameInput.value.trim()) els.nameInput.value = savedName;

    ws.send(JSON.stringify({
      type: 'hello',
      heartbeat: true,
      token: savedToken,
      name: savedName,
    }));
  });

  socket.addEventListener('message', (event) => {
    if (socket !== ws) return;
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }

    switch (msg.type) {
      case 'ping':
        sendRelay({ type: 'pong' });
        break;

      case 'welcome':
        if (waitingForActiveHost && (msg.isHost || msg.hostId===msg.playerId)) { rejectFreshJoin(); break; }
        lastReadinessKey = '';
        selfPlayerId = msg.playerId;
        roomKey = msg.roomKey || '';
        hostId = msg.hostId;
        sessionStorage.setItem(TOKEN_KEY, msg.token);
        if (!waitingForActiveHost && roomKey) sessionStorage.setItem(ROOM_SESSION_KEY,sessionRoomKey(roomKey));
        if (isSelfHost()) {
          // The host engine is local and was stopped on disconnect. Clear
          // stale match data even on relays without host cleanup support.
          if (clientGame) handleReturnedLobby();
          sendRelay({ type: 'relay_broadcast', payload: { type: 'returned_lobby' } });
          hostController.activate([]);
        } else {
          hostController.deactivate();
        }
        reportReadiness();
        renderLobby();
        break;

      case 'room_state':
        if (waitingForActiveHost && msg.hostId===selfPlayerId) { rejectFreshJoin(); break; }
        roomKey = msg.roomKey || roomKey;
        hostId = msg.hostId;
        humanPlayers = msg.players || [];
        if (isSelfHost()) {
          if (!hostController.active) hostController.activate(humanPlayers);
          else hostController.syncHumanPlayers(humanPlayers);
        } else {
          hostController.deactivate();
        }
        confirmFreshJoin();
        const me = humanPlayers.find(p=>p.id===selfPlayerId);
        if (me && !els.nameInput.value.trim()) els.nameInput.value = me.name;
        reportReadiness();
        renderLobby();
        break;

      case 'you_are_host':
        if (msg.hostId !== selfPlayerId) break;
        if (waitingForActiveHost) { rejectFreshJoin(); break; }
        hostId = selfPlayerId;
        hostController.activate(humanPlayers.filter(p => p.connected));
        hostController.returnToLobby();
        lastReadinessKey = '';
        reportReadiness();
        renderLobby();
        break;

      case 'host_meta':
        if (!isSelfHost()) {
          hostMeta = msg;
          sawHostMeta=true;
          confirmFreshJoin();
          // A restarted host may retain the same ID but lose its lobby state.
          // Resend once when the new host supports readiness and lacks ours.
          if (msg.participantReadiness && selfPlayerId && msg.participantReadiness[selfPlayerId] !== localReadiness()) {
            lastReadinessKey = '';
            reportReadiness();
          }
          if (!msg.inGame && clientGame) handleReturnedLobby();
          renderLobby();
        }
        break;

      case 'input':
        if (isSelfHost() && msg.from) {
          if (typeof msg.lobbyReadiness === 'string') hostController.setParticipantReadiness(msg.from, msg.lobbyReadiness);
          else hostController.handleGuestInput(msg.from, msg);
        }
        break;

      case 'game_started':
        if (waitingForActiveHost) pendingJoinGame=msg;
        else if (!isSelfHost()) handleGameStarted(msg);
        break;

      case 'game_state':
        if (!isSelfHost()) handleGameState(msg.state);
        break;

      case 'returned_lobby':
        pendingJoinGame=null;
        if (!isSelfHost() && clientGame) handleReturnedLobby();
        break;

      default:
        break;
    }
  });

  socket.addEventListener('close', event => {
    if (socket !== ws) return;
    disconnectRelay();
    replaced = event.code === 4001;
    if (clientGame) handleReturnedLobby();
    humanPlayers = [];
    hostMeta = initialMeta();
    renderLobby();
    if (!replaced && sessionChosen) reconnectTimer = setTimeout(connectRelay, 1500);
  });
}

// Explicitly release the socket when a mobile browser navigates away.
// Switching apps alone is not a leave request.
window.addEventListener('pagehide', () => {
  if (!soloMode) disconnectRelay();
});
window.addEventListener('pageshow', event => {
  if (event.persisted && sessionChosen && !soloMode && !replaced) connectRelay();
});

// UI event bindings
function saveDisplayName() {
  const name = els.nameInput.value.trim().slice(0, 14);
  if (!name) return;
  localStorage.setItem(NAME_KEY, name);
  if (soloMode) {
    humanPlayers[0].name = name;
    hostController.syncHumanPlayers(humanPlayers);
    renderLobby();
  } else if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'set_name', name }));
  }
  els.saveNameBtn.textContent = 'Saved';
  setTimeout(() => { els.saveNameBtn.textContent = 'Save'; }, 1400);
}
els.saveNameBtn.addEventListener('click', saveDisplayName);
els.nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') saveDisplayName(); });

els.saveRelayBtn.addEventListener('click', () => {
  const raw = els.relayInput.value.trim();
  if (!raw) return;
  try {
    const normalized = setSavedRelayUrl(raw);
    els.relayInput.value = normalized;
    if (sessionChosen && !soloMode) connectRelay();
    else { els.saveRelayBtn.textContent = 'Saved'; setTimeout(()=>els.saveRelayBtn.textContent='Connect',1200); }
  } catch {
    alert('Please enter a valid WebSocket or HTTPS Worker URL (e.g. wss://tabletop-ar-relay.yourname.workers.dev/ws)');
  }
});

els.soloModeBtn.addEventListener('click', () => startFresh(true));
els.newTableBtn.addEventListener('click', () => startFresh(false));
byId('welcomeHostBtn').addEventListener('click',()=>startFresh(false));
byId('welcomeSoloBtn').addEventListener('click',()=>startFresh(true));
byId('welcomeJoinBtn').addEventListener('click',()=>{
  const panel=byId('joinPanel'); const open=panel.classList.contains('hidden');
  panel.classList.toggle('hidden',!open); byId('welcomeJoinBtn').setAttribute('aria-expanded',String(open));
  if(open) byId('joinInput').focus();
});
byId('nearbyBtn').addEventListener('click',()=>startFresh(false,{shared:true}));
byId('leaveTableBtn').addEventListener('click',leaveToWelcome);
byId('homeFromSetupBtn').addEventListener('click',leaveToWelcome);
byId('joinForm').addEventListener('submit',e=>{
  e.preventDefault();
  let input=byId('joinInput').value.trim(), room, relay=null;
  try {
    if (/^[a-zA-Z0-9_-]{1,32}$/.test(input)) room=input.toLowerCase();
    else {
      const invite=new URL(input);
      if (!['https:','http:'].includes(invite.protocol) || invite.username || invite.password) throw Error();
      room=invite.searchParams.get('room');
      relay=invite.searchParams.get('relay');
      if(relay) {
        const endpoint=new URL(relay);
        if(!['ws:','wss:','http:','https:'].includes(endpoint.protocol)||endpoint.username||endpoint.password)throw Error();
      }
    }
    if(!room||! /^[a-zA-Z0-9_-]{1,32}$/.test(room))throw Error();
    byId('joinError').textContent='';
    startFresh(false,{room:room.toLowerCase(),relay});
  }catch{byId('joinError').textContent='Use a valid TTOP Party invite link or table code from your host.';}
});
byId('saveNetworkBtn').addEventListener('click',()=>{
  if(!isSelfHost()||soloMode)return;
  hostController.setHostNetworkName(byId('hostNetworkInput').value);
  byId('saveNetworkBtn').textContent='Shared';
  setTimeout(()=>byId('saveNetworkBtn').textContent='Share',1200);
});
window.addEventListener('online',renderNetwork);
window.addEventListener('offline',renderNetwork);
(navigator.connection||navigator.mozConnection||navigator.webkitConnection)?.addEventListener?.('change',renderNetwork);


// ---- Full screen ----
// The game goes full screen when a match starts (needs a tap, so it happens on
// Start Match / Next Round, or a guest's first touch on the controls). If the
// player leaves full screen with the small button, we stop forcing it back.
let fullscreenOptOut = false;
const HOME_TIP_KEY = 'tabletop_ar_home_tip_seen';

function autoFullscreen() {
  if (!fullscreenOptOut) enterFullscreen();
}

function updateFullscreenBtns() {
  const on = isFullscreen();
  const label = on ? 'Exit Full' : 'Fullscreen';
  for (const btn of [els.fullscreenBtn, els.lobbyFullscreenBtn]) {
    if (!btn) continue;
    btn.textContent = label;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Exit fullscreen' : 'Enter fullscreen');
    btn.title = on ? 'Exit fullscreen' : 'Enter fullscreen';
  }
}

function showHomeScreenTip(force = false) {
  if (!force) {
    if (isFullscreenSupported() || isStandaloneApp() || !isIOS()) return;
    try {
      if (localStorage.getItem(HOME_TIP_KEY)) return;
      localStorage.setItem(HOME_TIP_KEY, '1');
    } catch { /* storage unavailable: still show once this session */ }
  }
  els.homeScreenTip.classList.remove('hidden');
  clearTimeout(showHomeScreenTip._t);
  showHomeScreenTip._t = setTimeout(() => els.homeScreenTip.classList.add('hidden'), 9000);
}

function maybeShowHomeScreenTip() {
  showHomeScreenTip(false);
}

async function toggleFullscreen() {
  if (isFullscreenSupported()) {
    if (isFullscreen()) {
      fullscreenOptOut = true;
      await exitFullscreen();
    } else {
      fullscreenOptOut = false;
      const ok = await enterFullscreen();
      if (!ok) showHomeScreenTip(true);
    }
    updateFullscreenBtns();
  } else {
    // iOS Safari/Chrome blocks the Fullscreen API; nudge scroll & show Home Screen tip.
    window.scrollTo(0, 1);
    showHomeScreenTip(true);
  }
}

if (isStandaloneApp()) {
  els.fullscreenBtn.style.display = 'none';
  if (els.lobbyFullscreenBtn) els.lobbyFullscreenBtn.style.display = 'none';
} else {
  updateFullscreenBtns();
  onFullscreenChange(updateFullscreenBtns);
  els.fullscreenBtn.addEventListener('click', toggleFullscreen);
  if (els.lobbyFullscreenBtn) els.lobbyFullscreenBtn.addEventListener('click', toggleFullscreen);
  if (isFullscreenSupported()) {
    // Guests get the match start over the network (no tap), so go full screen
    // on their first touch of the game controls.
    els.touchOverlay.addEventListener('pointerdown', () => {
      if (!isFullscreen()) autoFullscreen();
    }, true);
  }
}

els.homeScreenTipClose.addEventListener('click', () => {
  els.homeScreenTip.classList.add('hidden');
});

installZoomGuard();

let launching = false;
els.startGameBtn.addEventListener('click', async () => {
  if (!isSelfHost() || launching || els.startGameBtn.disabled) return;
  launching = true;
  els.startGameBtn.disabled = true;
  autoFullscreen();
  sound.unlock();
  saveDisplayName();
  arTracker.requestMotionPermission();
  if (arTracker.mode === 'ar' && !arTracker.cameraStarted) await arTracker.startCamera();
  if (isSelfHost()) hostController.startGame(undefined, { startPaused: needsArPlacement() });
  launching = false;
  renderLobby();
});

const crashoutChoices = document.getElementById('crashoutStyleChoices');
for (const style of CRASHOUT_PRESENTATIONS) {
  const label = document.createElement('label');
  label.className = 'crashout-style-choice';
  const input = document.createElement('input');
  input.type = 'radio'; input.name = 'crashout-style'; input.value = style.id;
  input.checked = style.id === normalizeCrashoutPresentation();
  const text = document.createElement('div');
  const title = document.createElement('strong'); title.textContent = style.label;
  const description = document.createElement('small'); description.textContent = style.description;
  text.append(title, description); label.append(input, text); crashoutChoices.append(label);
}
crashoutChoices.addEventListener('change', event => {
  if (isSelfHost() && event.target.checked) hostController.setCrashoutPresentation(event.target.value);
});

const basketballVolume = document.getElementById('basketballVolume');
const basketballVolumeLabel = document.getElementById('basketballVolumeLabel');
basketballVolume.value = String(Math.round(getBasketballVolume()*100));
basketballVolumeLabel.textContent = basketballVolume.value + '%';
basketballVolume.addEventListener('input', () => {
  setBasketballVolume(Number(basketballVolume.value)/100);
  basketballVolumeLabel.textContent = basketballVolume.value + '%';
});
const basketballPanel = document.getElementById('basketballSettings');
for (const selector of basketballPanel.querySelectorAll('[data-basketball-option^=team]')) {
  if (selector.dataset.basketballOption === 'teamSize') continue;
  for (const team of TEAMS) selector.add(new Option(team.city + ' ' + team.name, team.id));
}
basketballPanel.addEventListener('change', event => {
  if (!isSelfHost()) return;
  const lineupKey = event.target.dataset.lineup;
  if (lineupKey) {
    const options = normalizeBasketballOptions(hostMeta.basketballOptions);
    const slot = Number(event.target.dataset.slot);
    const choices = [...options[lineupKey]];
    choices[slot] = Number(event.target.value);
    hostController.setBasketballOptions({ [lineupKey]: choices });
    return;
  }
  const field = event.target.dataset.basketballOption;
  if (!field) return;
  const val = event.target.value;
  hostController.setBasketballOptions({ [field]: field === 'bigHeads' ? val === 'true' : val });
});

els.addBotBtn.addEventListener('click', () => {
  if (isSelfHost()) hostController.addBot();
});

els.clearBotsBtn.addEventListener('click', () => {
  if (isSelfHost()) hostController.clearBots();
});

els.difficultyGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.diff-btn');
  if (!btn || !isSelfHost()) return;
  const level = btn.dataset.difficulty;
  if (!level) return;
  try { localStorage.setItem(BOT_DIFFICULTY_KEY, level); } catch {}
  hostMeta = { ...hostMeta, botDifficulty: level };
  hostController.setBotDifficulty(level);
  renderLobby();
});

els.nextRoundBtn.addEventListener('click', () => {
  autoFullscreen();
  sound.unlock();
  if (isSelfHost()) {
    hostController.startGame(undefined, { startPaused: needsArPlacement() });
  }
});

els.backLobbyBtn.addEventListener('click', () => {
  if (isSelfHost()) hostController.returnToLobby();
});

if (els.hudMenuBtn) {
  els.hudMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleHudMenu();
  });
}

document.addEventListener('pointerdown', (e) => {
  if (!els.hudMenuPopover || els.hudMenuPopover.classList.contains('hidden')) return;
  if (els.hudMenuPopover.contains(e.target) || els.hudMenuBtn?.contains(e.target)) return;
  closeHudMenu();
});

els.motionBtn.addEventListener('click', () => {
  closeHudMenu();
  sound.unlock();
  arTracker.requestMotionPermission();
});

document.getElementById('anchorCameraBtn').addEventListener('click', async () => {
  sound.unlock();
  arTracker.requestMotionPermission();
  await arTracker.startCamera();
  syncPlayUi();
  reportReadiness();
});

els.promptMotionBtn.addEventListener('click', () => {
  sound.unlock();
  arTracker.requestMotionPermission();
});

els.menuBtn.addEventListener('click', () => {
  closeHudMenu();
  arTracker.requestMotionPermission();
  els.lobbyModal.classList.toggle('hidden');
  syncPlayUi();
});

els.closeLobbyBtn.addEventListener('click', () => {
  arTracker.requestMotionPermission();
  els.lobbyModal.classList.add('hidden');
  syncPlayUi();
});

function beginMoveBoard() {
  closeHudMenu();
  arTracker.requestMotionPermission();
  if (isSelfHost() && hostController.activeEngine) {
    hostController.setPaused(true);
  }
  arTracker.replaceBoard();
  syncPlayUi();
}

els.replaceBtn.addEventListener('click', beginMoveBoard);
els.adjustBoardBtn.addEventListener('click', beginMoveBoard);

for (const [key,[tab]] of Object.entries(stepMap)) tab.addEventListener('click',()=>{
  if (lobbyStep==='setup' && key!=='setup') saveDisplayName();
  setLobbyStep(key); renderLobby();
});
els.nextToGamesBtn.addEventListener('click',()=>{sound.unlock();saveDisplayName();setLobbyStep('games');renderLobby();});
els.backToSetupBtn.addEventListener('click',()=>setLobbyStep('setup'));
byId('nextToBoardBtn').addEventListener('click',()=>setLobbyStep('board'));
byId('backToGamesBtn').addEventListener('click',()=>setLobbyStep('games'));
byId('nextToLaunchBtn').addEventListener('click',()=>{setLobbyStep('launch');renderLobby();});
byId('backToBoardBtn').addEventListener('click',()=>setLobbyStep('board'));
if (els.scanBoardBtn) {
  els.scanBoardBtn.addEventListener('click', async () => {
    sound.unlock();
    arTracker.requestMotionPermission();
    if (arTracker.mode === 'preview' || !arTracker.cameraStarted) {
      const ok = await arTracker.startCamera();
      if (!ok) {
        syncBoardReadinessUi();
        reportReadiness();
        return;
      }
    }
    if (arTracker.anchor) {
      arTracker.replaceBoard();
    }
    els.lobbyModal.classList.add('hidden');
    syncPlayUi();
  });
}
if (els.setupModeBtn) {
  els.setupModeBtn.addEventListener('click', async () => {
    sound.unlock();
    if (arTracker.mode !== 'preview') {
      if (arTracker.cameraStarted) arTracker.stopCamera();
      arTracker.setPreviewMode('3D Tabletop View');
    }
    syncBoardReadinessUi();
    reportReadiness();
  });
}

byId('returnSetupBtn').addEventListener('click',()=>{setLobbyStep('board');els.lobbyModal.classList.remove('hidden');syncPlayUi();});

els.confirmPlayBtn.addEventListener('click', () => {
  autoFullscreen();
  sound.unlock();
  arTracker.requestMotionPermission();
  arTracker.setLocked(true);
  if (!clientGame) {
    setLobbyStep('board');
    els.lobbyModal.classList.remove('hidden');
  } else if (isSelfHost()) {
    hostController.setPaused(false);
  }
  syncBoardReadinessUi();
  syncPlayUi();
});

els.modeBtn.addEventListener('click', async () => {
  closeHudMenu();
  await arTracker.toggleMode();
});

els.fullscreenBtn.addEventListener('click', () => {
  closeHudMenu();
});

function resizeBoard(event) {
  const val = Number(event.target.value);
  els.scaleSlider.value = els.cityScale.value = String(val);
  els.scaleVal.textContent = val.toFixed(1) + '×';
  els.citySpan.textContent = '≈ ' + Math.round(CITY_METRES * val * 100) + ' cm';
  arTracker.setBoardScale(val);
  if (isSelfHost() && (currentGameId === 'tabletop-basketball' || hostMeta.selectedGameId === 'tabletop-basketball')) hostController.broadcastBoardScale();
  if (isSelfHost() && currentGameId === 'crashout' && hostController.paused) {
    hostController.broadcastState();
  }
}
els.scaleSlider.addEventListener('input', resizeBoard);
els.cityScale.addEventListener('input', resizeBoard);

els.joinQrBtn.addEventListener('click', () => {
  renderInviteQr();
  els.joinQrModal.classList.remove('hidden');
});

document.getElementById('copyJoinUrlBtn').addEventListener('click', async e => {
  try {
    await navigator.clipboard.writeText(buildJoinUrl());
    e.target.textContent = 'Copied!';
    setTimeout(() => { e.target.textContent = 'Copy invite link'; }, 1500);
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(els.joinUrlText);
    selection.removeAllRanges(); selection.addRange(range);
  }
});

els.closeJoinQrBtn.addEventListener('click', () => {
  els.joinQrModal.classList.add('hidden');
});

setInterval(() => {
  if (
    pendingInput.x !== 0 ||
    pendingInput.y !== 0 ||
    pendingInput.jump ||
    pendingInput.shoot
  ) {
    sendInput(false);
  }
}, 40);

let lastFrame = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (clientGame) clientGame.update(dt);
  arTracker.update(dt, clientGame?.previewView);
  updateViewYaw(dt);
  if (DEBUG && now - (updateDebugReadout.last || 0) > 200) {
    updateDebugReadout.last = now;
    updateDebugReadout();
  }
}

// Boot
setLobbyStep('setup');
els.nameInput.value = localStorage.getItem(NAME_KEY) || '';
els.relayInput.value = getSavedRelayUrl();
if (surfaceScan) {
  // This entry point works on static hosting even if the room relay is down.
  document.body.classList.add('surface-scan');
  els.anchorPrompt.querySelector('p').textContent = 'Point down at a well-lit table with visible detail. Move your phone slowly from side to side.';
  const link = els.anchorPrompt.querySelector('a');
  link.href = './crashout.html';
  link.textContent = 'Open the Quick Look preview';
  enterSoloMode();
  hostController.setCrashoutPresentation(new URLSearchParams(location.search).get('style'));
  hostController.startGame('crashout', { startPaused: true });
} else if (new URLSearchParams(location.search).get('solo') === '1') {
  enterSoloMode();
  setLobbyStep('setup');
} else if (new URLSearchParams(location.search).has('room') || new URLSearchParams(location.search).has('shared')) {
  sessionChosen = true;
  const incomingRoom = new URLSearchParams(location.search).get('room');
  if (incomingRoom !== null && !/^[a-zA-Z0-9_-]{1,32}$/.test(incomingRoom)) {
    rejectFreshJoin('This invite has an invalid table code. Ask your host for a fresh invite.');
  } else {
    waitingForActiveHost = Boolean(incomingRoom && sessionStorage.getItem(ROOM_SESSION_KEY)!==sessionRoomKey(incomingRoom));
    connectRelay();
  }
} else {
  renderLobby();
}
if (surfaceScan) arTracker.startCamera();
requestAnimationFrame(animate);
