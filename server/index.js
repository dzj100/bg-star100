import { createServer } from 'node:http';
import { Server } from 'socket.io';

const PORT = Number(process.env.PORT) || 3000;
const CORS_ORIGIN = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
  : '*';

const httpServer = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, online: io.engine.clientsCount }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const io = new Server(httpServer, {
  cors: { origin: CORS_ORIGIN },
  transports: ['websocket', 'polling'],
});

const roomOf = (socket) => socket.data.room;

io.on('connection', (socket) => {
  socket.on('join', (payload = {}, ack = () => {}) => {
    const code = String(payload.room || '').trim().toUpperCase();
    if (!code || code.length > 32) {
      ack({ ok: false, error: 'invalid room' });
      return;
    }
    const prev = roomOf(socket);
    if (prev && prev !== code) {
      socket.leave(prev);
      socket.to(prev).emit('peer:leave', { id: socket.id });
    }
    socket.join(code);
    socket.data.room = code;
    const peers = [...(io.sockets.adapter.rooms.get(code) ?? [])].filter((id) => id !== socket.id);
    ack({ ok: true, id: socket.id, room: code, peers });
    socket.to(code).emit('peer:join', { id: socket.id });
  });

  socket.on('action', (payload = {}, ack = () => {}) => {
    const room = roomOf(socket);
    if (!room) {
      ack({ ok: false, error: 'not in room' });
      return;
    }
    socket.to(room).emit('action', { from: socket.id, data: payload });
    ack({ ok: true });
  });

  const leave = () => {
    const room = roomOf(socket);
    if (!room) return;
    socket.data.room = undefined;
    socket.leave(room);
    socket.to(room).emit('peer:leave', { id: socket.id });
  };

  socket.on('leave', (ack = () => {}) => {
    leave();
    ack({ ok: true });
  });

  socket.on('disconnect', leave);
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`socket server listening on :${PORT}`);
});
