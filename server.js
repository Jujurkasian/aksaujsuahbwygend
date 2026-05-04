const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// rooms: { roomId: { blue: socketId, pink: socketId, gameState: null } }
const rooms = {};

function generateRoomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

io.on('connection', (socket) => {
  console.log('connected:', socket.id);

  socket.on('createRoom', () => {
    const roomId = generateRoomId();
    rooms[roomId] = { blue: socket.id, pink: null };
    socket.join(roomId);
    socket.roomId = roomId;
    socket.color = 'blue';
    socket.emit('roomCreated', { roomId, color: 'blue' });
    console.log(`Room created: ${roomId}`);
  });

  socket.on('joinRoom', (roomId) => {
    const room = rooms[roomId];

    if (!room) {
      socket.emit('error', 'Room not found');
      return;
    }
    if (room.pink) {
      socket.emit('error', 'Room is full');
      return;
    }

    room.pink = socket.id;
    socket.join(roomId);
    socket.roomId = roomId;
    socket.color = 'pink';

    socket.emit('roomJoined', { roomId, color: 'pink' });
    io.to(roomId).emit('gameStart', { message: 'Both players connected! Blue goes first.' });
    console.log(`Room ${roomId} is full, game starting`);
  });

  socket.on('move', (moveData) => {
    const roomId = socket.roomId;
    if (!roomId) return;

    // relay move to the other player
    socket.to(roomId).emit('opponentMove', moveData);
  });

  socket.on('undo', () => {
    const roomId = socket.roomId;
    if (!roomId) return;
    socket.to(roomId).emit('opponentUndo');
  });

  socket.on('resetGame', () => {
    const roomId = socket.roomId;
    if (!roomId) return;
    io.to(roomId).emit('gameReset');
  });

  socket.on('disconnect', () => {
    const roomId = socket.roomId;
    if (roomId && rooms[roomId]) {
      socket.to(roomId).emit('opponentDisconnected');
      delete rooms[roomId];
      console.log(`Room ${roomId} closed`);
    }
    console.log('disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Chess server running on port ${PORT}`);
});