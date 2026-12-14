const PLAYER_COLORS = [
  { name: 'Red', hex: '#ff3b30' },
  { name: 'Blue', hex: '#0a84ff' },
  { name: 'Green', hex: '#30d158' },
  { name: 'Yellow', hex: '#ffd60a' },
  { name: 'Purple', hex: '#bf5af2' },
  { name: 'Orange', hex: '#ff9f0a' },
  { name: 'Cyan', hex: '#64d2ff' },
  { name: 'Pink', hex: '#ff375f' },
];

const HOST_GRACE_MS = 7000;

// The Worker and the LAN server must agree on which socket owns a player.
// Only opt-in browsers are probed so an older client can still host a match.
const PROBE_MS = 20000;
class RelayRoom {
  constructor(roomKey, uuid = () => crypto.randomUUID()) {
    this.uuid = uuid;
    this.roomKey = roomKey;
    this.players = new Map();
    this.tokenToId = new Map();
    this.sockets = new Map();
    this.disconnectTimers = new Map();
    this.hostId = null;
    this.lastGameStarted = null;
    this.lastHostMeta = null;
  }

  _pickColor(preferIdx = 0) {
    const used = new Set();
    for (const p of this.players.values()) used.add(p.color);
    for (let i = 0; i < PLAYER_COLORS.length; i++) {
      const c = PLAYER_COLORS[(preferIdx + i) % PLAYER_COLORS.length];
      if (!used.has(c.hex)) return c;
    }
    return PLAYER_COLORS[this.players.size % PLAYER_COLORS.length];
  }

  attach(ws) {
    let id;
    let probe;
    let missed = 0;
    const close = () => {
      clearInterval(probe);
      if (id && this.sockets.get(id) === ws) this.disconnectClient(id);
    };
    ws.addEventListener('close', close);
    ws.addEventListener('error', close);
    ws.addEventListener('message', event => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (!id) {
        if (msg.type !== 'hello') return;
        id = this.connectClient(ws, msg);
        if (msg.heartbeat === true) {
          probe = setInterval(() => {
            if (this.sockets.get(id) !== ws) return clearInterval(probe);
            if (missed >= 2) {
              close();
              try { ws.close(4000, 'Heartbeat timeout'); } catch {}
              return;
            }
            missed++;
            this._send(ws, { type: 'ping' });
          }, PROBE_MS);
        }
      } else if (this.sockets.get(id) === ws) {
        missed = 0;
        this.handleMessage(id, msg);
      }
    });
  }

  _clearHostState() {
    if (this.lastGameStarted) {
      for (const socket of this.sockets.values()) this._send(socket, { type: 'returned_lobby' });
    }
    this.lastGameStarted = null;
    this.lastHostMeta = null;
  }

  _ensureHost() {
    if (this.hostId && this.players.has(this.hostId)) return;
    // Map iteration preserves join order, including tied timestamps.
    const next = Array.from(this.players.values()).find(p =>
      p.connected && this.sockets.get(p.id)?.readyState === 1);
    this.hostId = next?.id ?? null;
  }

  _send(ws, payload) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(payload)); } catch { /* close event handles cleanup */ }
    }
  }

  _broadcastRoomState() {
    const players = Array.from(this.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      colorName: p.colorName,
      connected: p.connected,
      isHost: p.id === this.hostId,
      isBot: false,
    }));

    const state = {
      type: 'room_state',
      roomKey: this.roomKey,
      hostId: this.hostId,
      players,
    };
    for (const ws of this.sockets.values()) this._send(ws, state);
  }

  connectClient(ws, hello = {}) {
    const token = typeof hello.token === 'string' && hello.token.length >= 8
      ? hello.token
      : this.uuid();
    const requestedName = typeof hello.name === 'string' ? hello.name.trim().slice(0, 14) : '';

    let player = null;
    const existingId = this.tokenToId.get(token);
    if (existingId && this.players.has(existingId)) {
      player = this.players.get(existingId);
      if (this.disconnectTimers.has(player.id)) {
        clearTimeout(this.disconnectTimers.get(player.id));
        this.disconnectTimers.delete(player.id);
      }
      player.connected = true;
      if (requestedName) player.name = requestedName;
    } else {
      const id = `p-${this.uuid().slice(0, 8)}`;
      const colorObj = this._pickColor(this.players.size);
      player = {
        id,
        token,
        name: requestedName || colorObj.name,
        color: colorObj.hex,
        colorName: colorObj.name,
        connected: true,
        joinedAt: Date.now(),
      };
      this.players.set(id, player);
      this.tokenToId.set(token, id);
    }

    const replaced = this.sockets.get(player.id);
    this.sockets.set(player.id, ws);
    if (replaced && replaced !== ws) {
      try { replaced.close(4001, 'Session opened in another tab'); } catch {}
    }
    // The game engine lived on the previous host connection. It cannot
    // be reconstructed from the cached game_started message.
    if (this.hostId === player.id) this._clearHostState();
    this._ensureHost();

    this._send(ws, {
      type: 'welcome',
      playerId: player.id,
      token: player.token,
      roomKey: this.roomKey,
      hostId: this.hostId,
      isHost: player.id === this.hostId,
    });

    if (this.lastHostMeta && player.id !== this.hostId) {
      this._send(ws, this.lastHostMeta);
    }
    if (this.lastGameStarted && player.id !== this.hostId) {
      this._send(ws, this.lastGameStarted);
    }

    this._broadcastRoomState();
    return player.id;
  }

  disconnectClient(playerId) {
    const player = this.players.get(playerId);
    if (!player?.connected) return;

    this.sockets.delete(playerId);
    player.connected = false;
    this._broadcastRoomState();

    const timer = setTimeout(() => {
      this.disconnectTimers.delete(playerId);
      const cur = this.players.get(playerId);
      if (!cur || cur.connected) return;

      this.players.delete(playerId);
      this.tokenToId.delete(cur.token);

      if (this.hostId === playerId) {
        this._clearHostState();
        this.hostId = null;
        this._ensureHost();
        const newHostWs = this.hostId ? this.sockets.get(this.hostId) : null;
        if (newHostWs) {
          this._send(newHostWs, { type: 'you_are_host', hostId: this.hostId });
        }
      }

      this._broadcastRoomState();
    }, HOST_GRACE_MS);

    this.disconnectTimers.set(playerId, timer);
  }

  handleMessage(playerId, msg) {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'set_name') {
      const p = this.players.get(playerId);
      const clean = String(msg.name || '').trim().slice(0, 14);
      if (p && clean) {
        p.name = clean;
        this._broadcastRoomState();
      }
      return;
    }

    if (msg.type === 'input') {
      const hostWs = this.hostId ? this.sockets.get(this.hostId) : null;
      if (hostWs && playerId !== this.hostId) {
        this._send(hostWs, { ...msg, from: playerId });
      }
      return;
    }

    if (msg.type === 'relay_broadcast' && playerId === this.hostId && msg.payload) {
      if (!['host_meta', 'game_started', 'game_state', 'returned_lobby'].includes(msg.payload.type)) return;
      if (msg.payload.type === 'game_started') this.lastGameStarted = msg.payload;
      else if (msg.payload.type === 'returned_lobby') this.lastGameStarted = null;
      else if (msg.payload.type === 'host_meta') this.lastHostMeta = msg.payload;

      const raw = JSON.stringify(msg.payload);
      for (const [id, ws] of this.sockets.entries()) {
        if (id === this.hostId) continue;
        if (ws.readyState === 1) {
          try { ws.send(raw); } catch { /* socket closing */ }
        }
      }
    }
  }
}

module.exports = { RelayRoom };
