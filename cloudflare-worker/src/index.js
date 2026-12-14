import relay from './relayRoom.cjs';

async function sha256Short(input) {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes.slice(0, 5))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response(
        JSON.stringify({ ok: true, service: 'tabletop-ar-relay', wsPath: '/ws' }),
        {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
        }
      );
    }

    const explicitRoom = (url.searchParams.get('room') || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 32);

    let roomKey = explicitRoom;
    if (!roomKey) {
      const clientIp = request.headers.get('CF-Connecting-IP') || 'shared-public';
      const hash = await sha256Short(`tabletop-ar:${clientIp}`);
      roomKey = `wifi-${hash}`;
    }

    const id = env.ROOMS.idFromName(roomKey);
    const stub = env.ROOMS.get(id);
    const forwardUrl = new URL(request.url);
    forwardUrl.searchParams.set('roomKey', roomKey);
    return stub.fetch(new Request(forwardUrl.toString(), request));
  },
};

export class TabletopRoom {
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }
    const roomKey = new URL(request.url).searchParams.get('roomKey') || 'default';
    this.room ??= new relay.RelayRoom(roomKey);
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    this.room.attach(server);
    return new Response(null, { status: 101, webSocket: client });
  }
}
