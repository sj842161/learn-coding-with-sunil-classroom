/**
 * Optional Standalone WebSocket Signaling Server for WebRTC Live Classroom
 * Learn Coding with Sunil – Online Classroom
 *
 * NOTE: You do NOT need this server if you configure Firebase Firestore
 * (Firestore handles signaling automatically!). Use this if you want dedicated
 * ultra-low-latency WebSocket signaling alongside your own coturn TURN server.
 *
 * Setup:
 *   cd server
 *   npm init -y && npm install ws
 *   PORT=8787 node signaling-server.js
 */

const http = require('http');
let WebSocketServer;
try {
  ({ WebSocketServer } = require('ws'));
} catch {
  console.error('Missing dependency "ws". Run: npm install ws');
  process.exit(1);
}

const PORT = Number(process.env.PORT) || 8787;
const rooms = new Map(); // classId -> Map(peerId -> { ws, info, joinToken })

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Learn Coding with Sunil — WebRTC Signaling Server');
});

const wss = new WebSocketServer({ server });

function broadcastRoom(classId, senderPeerId, payload) {
  const room = rooms.get(classId);
  if (!room) return;
  const raw = JSON.stringify(payload);
  for (const [pid, client] of room.entries()) {
    if (pid !== senderPeerId && client.ws.readyState === 1) {
      client.ws.send(raw);
    }
  }
}

wss.on('connection', (ws) => {
  let joinedClassId = null;
  let joinedPeerId = null;

  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(String(data));
    } catch {
      return;
    }

    if (msg.kind === 'join' && msg.classId && msg.peerId) {
      joinedClassId = String(msg.classId).slice(0, 64);
      joinedPeerId = String(msg.peerId).slice(0, 64);

      if (!rooms.has(joinedClassId)) rooms.set(joinedClassId, new Map());
      const room = rooms.get(joinedClassId);

      // Send existing peers to the newcomer
      const existingPeers = Array.from(room.entries()).map(([peerId, c]) => ({ peerId, info: c.info }));
      ws.send(JSON.stringify({ kind: 'peers', peers: existingPeers }));

      room.set(joinedPeerId, { ws, info: msg.info || {}, joinToken: msg.joinToken || '' });
      broadcastRoom(joinedClassId, joinedPeerId, {
        kind: 'peer-joined',
        peerId: joinedPeerId,
        info: msg.info || {},
      });
    } else if (msg.kind === 'presence' && joinedClassId && joinedPeerId) {
      const room = rooms.get(joinedClassId);
      const client = room?.get(joinedPeerId);
      if (client) client.info = msg.info || client.info;
      broadcastRoom(joinedClassId, joinedPeerId, {
        kind: 'presence',
        peerId: joinedPeerId,
        info: msg.info || {},
      });
    } else if (msg.kind === 'signal' && joinedClassId && msg.toPeerId) {
      const target = rooms.get(joinedClassId)?.get(msg.toPeerId);
      if (target?.ws.readyState === 1) {
        target.ws.send(JSON.stringify(msg));
      }
    }
  });

  ws.on('close', () => {
    if (!joinedClassId || !joinedPeerId) return;
    const room = rooms.get(joinedClassId);
    if (!room) return;
    room.delete(joinedPeerId);
    broadcastRoom(joinedClassId, joinedPeerId, { kind: 'peer-left', peerId: joinedPeerId });
    if (room.size === 0) rooms.delete(joinedClassId);
  });
});

server.listen(PORT, () => {
  console.log(`[LCS Signaling] Listening on ws://localhost:${PORT} (health: http://localhost:${PORT}/health)`);
});
