// Accessible, responsive game card grid. Keep the GameRoller interface for the suite controller.

function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function renderGameGraphic(gameId) {
  switch (gameId) {
    case 'stickman-showdown':
      return `
        <svg viewBox="0 0 112 88" class="roller-art-svg" aria-hidden="true">
          <defs>
            <linearGradient id="sgBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#1e293b"/>
              <stop offset="100%" stop-color="#0f172a"/>
            </linearGradient>
            <linearGradient id="sgFloor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#334155"/>
              <stop offset="100%" stop-color="#1e293b"/>
            </linearGradient>
          </defs>
          <rect width="112" height="88" rx="14" fill="url(#sgBg)"/>
          <polygon points="8,72 56,56 104,72 56,84" fill="url(#sgFloor)" stroke="#475569" stroke-width="1.5"/>
          <!-- Destructible wooden crate barrier -->
          <rect x="47" y="45" width="18" height="17" rx="3" fill="#b45309" stroke="#451a03" stroke-width="2"/>
          <line x1="47" y1="53" x2="65" y2="53" stroke="#78350f" stroke-width="1.5"/>
          <line x1="56" y1="45" x2="56" y2="62" stroke="#78350f" stroke-width="1.5"/>
          <!-- Red clay stickman left -->
          <circle cx="28" cy="31" r="7.5" fill="#f87171" stroke="#7f1d1d" stroke-width="2"/>
          <path d="M28,39 L28,56 M28,56 L21,69 M28,56 L35,68 M28,44 L40,42" stroke="#f87171" stroke-width="4.5" stroke-linecap="round"/>
          <!-- Blaster + muzzle spark -->
          <rect x="38" y="38" width="11" height="5" rx="1.5" fill="#94a3b8" stroke="#0f172a" stroke-width="1.4"/>
          <circle cx="53" cy="39" r="4" fill="#fde047"/>
          <line x1="57" y1="38" x2="72" y2="33" stroke="#fef08a" stroke-width="2.5" stroke-dasharray="4 3" stroke-linecap="round"/>
          <!-- Blue clay stickman jumping right -->
          <circle cx="84" cy="24" r="7.5" fill="#38bdf8" stroke="#0c4a6e" stroke-width="2"/>
          <path d="M84,32 L82,48 M82,48 L75,58 M82,48 L92,56 M83,37 L72,34" stroke="#38bdf8" stroke-width="4.5" stroke-linecap="round"/>
        </svg>`;

    case 'crashout':
      return `<svg viewBox="0 0 112 88" class="roller-art-svg" aria-hidden="true">
        <rect width="112" height="88" rx="12" fill="#162541"/>
        <path fill="#ff7226" d="M23 60V39H9V23L32 33V12H46L52 26L71 5V25L97 12L88 36H105V52L80 60Z"/>
        <path fill="#ffe66b" d="M29 52L17 34L43 43L40 24L53 37L65 21V39L87 30L76 56Z"/>
        <path fill="#10152a" d="M18 48H28L37 33H75L85 48H94V77H76V71H36V77H18Z"/>
        <path fill="#ff3942" d="M21 49H30L39 36H73L82 49H91V66H21Z"/>
        <path fill="#253659" d="M35 49L42 39H70L77 49Z"/>
        <path stroke="#fff9b6" stroke-width="6" d="M24 57H39M73 57H88"/>
        <path stroke="#181832" stroke-width="5" d="M43 61H69"/>
      </svg>`;
    case 'pixel-hoops':
      return `
        <svg viewBox="0 0 112 88" class="roller-art-svg" aria-hidden="true">
          <defs>
            <linearGradient id="phSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#1d4ed8"/>
              <stop offset="100%" stop-color="#1e1b4b"/>
            </linearGradient>
          </defs>
          <rect width="112" height="88" rx="14" fill="url(#phSky)"/>
          <!-- Hardwood half-court -->
          <rect x="6" y="56" width="100" height="26" rx="4" fill="#d97706" stroke="#78350f" stroke-width="2"/>
          <line x1="6" y1="65" x2="106" y2="65" stroke="#b45309" stroke-width="1.5"/>
          <line x1="6" y1="74" x2="106" y2="74" stroke="#b45309" stroke-width="1.5"/>
          <ellipse cx="56" cy="69" rx="22" ry="8" fill="none" stroke="#fef3c7" stroke-width="2"/>
          <!-- Backboard & rim -->
          <rect x="76" y="14" width="24" height="18" rx="2" fill="#f8fafc" stroke="#1e293b" stroke-width="2"/>
          <rect x="82" y="20" width="12" height="9" fill="none" stroke="#ef4444" stroke-width="2"/>
          <rect x="92" y="32" width="4" height="28" fill="#64748b"/>
          <line x1="72" y1="30" x2="88" y2="30" stroke="#f97316" stroke-width="3.5" stroke-linecap="round"/>
          <path d="M74,31 L77,42 M80,31 L80,42 M86,31 L83,42 M75,37 L85,37" stroke="#f8fafc" stroke-width="1.4"/>
          <!-- Pixel basketball arc -->
          <path d="M24,44 Q50,8 76,26" fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="3 3"/>
          <circle cx="54" cy="22" r="9.5" fill="#f97316" stroke="#1e293b" stroke-width="2"/>
          <path d="M45,22 L63,22 M54,13 L54,31 M48,15 Q54,22 48,29 M60,15 Q54,22 60,29" fill="none" stroke="#431407" stroke-width="1.4"/>
          <!-- 8-bit player sprite -->
          <rect x="19" y="39" width="12" height="10" rx="2" fill="#f8fafc" stroke="#0f172a" stroke-width="1.8"/>
          <rect x="18" y="49" width="14" height="14" rx="2" fill="#ef4444" stroke="#0f172a" stroke-width="1.8"/>
          <rect x="20" y="63" width="4" height="9" fill="#1e293b"/>
          <rect x="26" y="63" width="4" height="9" fill="#1e293b"/>
        </svg>`;

    case 'tabletop-basketball':
      return `<svg viewBox="0 0 112 88" class="roller-art-svg" aria-hidden="true">
        <rect width="112" height="88" rx="12" fill="#15283d"/>
        <path d="M0 88L52 25H112V88Z" fill="#bd753b"/>
        <path d="M14 83L55 38H107M52 83L84 48H112M88 83L104 62" stroke="#ffe5ba" stroke-width="2" fill="none"/>
        <path d="M89 40V12H107V29H91M85 35H105" stroke="#fff5df" stroke-width="3" fill="none"/>
        <path d="M87 37L91 49H101L104 37M88 41H103M92 37L97 49L101 37" stroke="#fff5df" fill="none" stroke-width="1"/>
        <path d="M22 66Q33 34 65 25" stroke="#f4b761" stroke-width="2.5" stroke-dasharray="3 4" fill="none"/>
        <circle cx="42" cy="33" r="21" fill="#f68a39" stroke="#491811" stroke-width="3"/>
        <path d="M22 33H62M42 13V53M26 19Q46 33 26 47M58 19Q38 33 58 47" stroke="#491811" stroke-width="2" fill="none"/>
      </svg>`;
    default:
      return `<svg viewBox="0 0 112 88" class="roller-art-svg" aria-hidden="true"><rect width="112" height="88" rx="14" fill="#1e293b"/></svg>`;
  }
}

export class GameRoller {
  constructor({ containerEl, games, initialGameId, canControl = true, onSelect, onTick }) {
    this.containerEl = containerEl;
    this.games = games || [];
    this.canControl = Boolean(canControl);
    this.onSelect = onSelect || (() => {});
    this.onTick = onTick || (() => {});
    this.targetIndex = Math.max(0, this.games.findIndex(g => g.id === initialGameId));
    this.shell = document.createElement('div');
    this.shell.className = 'game-roller game-grid';
    this.shell.setAttribute('role', 'group');
    this.shell.setAttribute('aria-label', 'Choose a game');
    this.itemEls = this.games.map((g, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      // roller-dot retained as a stable automation selector.
      button.className = 'roller-dot game-card-option';
      button.dataset.gameId = g.id;
      button.setAttribute('aria-label', g.name);
      button.innerHTML = `
        <span class="game-card-art">${g.id==='crashout' ? '<img src="./assets/lobby/crashout.jpg" alt="" loading="lazy">' : g.id==='tabletop-basketball' ? '<img src="./assets/lobby/basketball.jpg" alt="" loading="lazy">' : renderGameGraphic(g.id)}</span>
        <span class="game-card-copy">
          <span class="game-card-status">${g.id === 'tabletop-basketball' ? '2v2 / 5v5' : g.id === 'pixel-hoops' ? '1v1 · ROTATION' : g.id === 'crashout' ? 'CRASH CHALLENGE' : 'ARENA BATTLE'}</span>
          <strong>${escapeHtml(g.name)}</strong>
          <span class="game-card-description">${escapeHtml(g.tagline)}</span>
        </span>
        <span class="game-card-check" aria-hidden="true">✓</span>`;
      button.addEventListener('click', () => {
        if (this.canControl && g.status === 'playable') this.rollTo(i);
      });
      this.shell.appendChild(button);
      return button;
    });
    this.containerEl.replaceChildren(this.shell);
    this._sync();
  }

  get currentGame() { return this.games[this.targetIndex] || null; }
  setCanControl(value) {
    this.canControl = Boolean(value);
    this._sync();
  }
  setSelectedId(id) {
    const i = this.games.findIndex(g => g.id === id);
    if (i >= 0) this.rollTo(i, { emit: false });
  }
  rollTo(index, { emit = true } = {}) {
    if (!this.games[index]) return;
    const changed = index !== this.targetIndex;
    this.targetIndex = index;
    this._sync();
    if (changed && emit) {
      this.onTick();
      this.onSelect(this.currentGame);
    }
  }
  _sync() {
    this.shell.classList.toggle('readonly', !this.canControl);
    this.itemEls.forEach((el, i) => {
      const selected = i === this.targetIndex;
      el.classList.toggle('active', selected);
      el.setAttribute('aria-pressed', String(selected));
      el.disabled = !this.canControl || this.games[i].status !== 'playable';
    });
  }
}
