const crypto = require('crypto');
const { RelayRoom } = require('../cloudflare-worker/src/relayRoom.cjs');

class RoomManager {
  constructor() {
    this.rooms = new Map();
  }

  getRoom(roomKey = 'local-wifi') {
    if (!this.rooms.has(roomKey)) {
      this.rooms.set(roomKey, new RelayRoom(roomKey, crypto.randomUUID));
    }
    return this.rooms.get(roomKey);
  }
}

module.exports = {
  RoomManager,
  RelayRoom,
};
