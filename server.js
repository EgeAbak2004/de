
const express = require('express');
const app = express();
const http = require('http').createServer(app);
const { Server } = require('socket.io');
const io = new Server(http);

const PORT = process.env.PORT || 3000;

app.use(express.static('public'));

const TICK_RATE = 30;
const dt = 1 / TICK_RATE;
const MAP_SIZE = 4000;
const FOOD_COUNT = 400;

const players = {};
let foods = [];

function randRange(min, max) {
  return Math.random() * (max - min) + min;
}

function randomColor() {
  const h = Math.floor(Math.random() * 360);
  return `hsl(${h}, 80%, 60%)`;
}

function spawnFood(n) {
  for (let i = 0; i < n; i++) {
    foods.push({
      id: 'f_' + Math.random().toString(36).substr(2, 9),
      x: randRange(-MAP_SIZE, MAP_SIZE),
      y: randRange(-MAP_SIZE, MAP_SIZE),
      mass: 1
    });
  }
}

function distance2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx*dx + dy*dy;
}

io.on('connection', (socket) => {
  console.log('User connected', socket.id);

  const player = {
    id: socket.id,
    x: randRange(-MAP_SIZE/2, MAP_SIZE/2),
    y: randRange(-MAP_SIZE/2, MAP_SIZE/2),
    mass: 20,
    targetX: 0,
    targetY: 0,
    color: randomColor(),
    name: "Player"
  };

  players[socket.id] = player;

  socket.emit('init', { 
    id: socket.id,
    mapSize: MAP_SIZE 
  });

  socket.on('input', (data) => {
    if (!players[socket.id]) return;
    players[socket.id].targetX = data.x;
    players[socket.id].targetY = data.y;
  });

  socket.on('setName', (name) => {
    if (!players[socket.id]) return;
    if (typeof name === 'string' && name.length <= 16) {
      players[socket.id].name = name.trim() || "Player";
    }
  });

  socket.on('disconnect', () => {
    console.log('User disconnected', socket.id);
    delete players[socket.id];
  });
});

function gameLoop() {
  // keep food count
  if (foods.length < FOOD_COUNT) {
    spawnFood(FOOD_COUNT - foods.length);
  }

  // update players
  const playerList = Object.values(players);

  for (const p of playerList) {
    const dirX = p.targetX - p.x;
    const dirY = p.targetY - p.y;
    const len = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / len;
    const ny = dirY / len;

    const baseSpeed = 300; // world units per second
    const speed = baseSpeed / Math.pow(p.mass, 0.35); // mass arttıkça yavaşla

    p.x += nx * speed * dt;
    p.y += ny * speed * dt;

    // map sınırı
    const radius = Math.sqrt(p.mass);
    p.x = Math.max(-MAP_SIZE + radius, Math.min(MAP_SIZE - radius, p.x));
    p.y = Math.max(-MAP_SIZE + radius, Math.min(MAP_SIZE - radius, p.y));
  }

  // food collision
  for (const p of Object.values(players)) {
    const pr = Math.sqrt(p.mass);
    const pr2 = pr * pr;

    foods = foods.filter(food => {
      const rSum = pr + 3;
      const r2 = rSum * rSum;
      if (distance2(p, food) < r2) {
        p.mass += food.mass;
        return false; // eaten
      }
      return true;
    });
  }

  // player vs player (simple)
  const toRemove = new Set();
  const pArr = Object.values(players);
  for (let i = 0; i < pArr.length; i++) {
    for (let j = i + 1; j < pArr.length; j++) {
      const a = pArr[i];
      const b = pArr[j];
      if (toRemove.has(a.id) || toRemove.has(b.id)) continue;
      const ra = Math.sqrt(a.mass);
      const rb = Math.sqrt(b.mass);
      const rSum = Math.max(ra, rb) * 0.9; // biraz tolerans
      const r2 = rSum * rSum;
      if (distance2(a, b) < r2) {
        if (a.mass > b.mass * 1.1) {
          a.mass += b.mass * 0.8;
          toRemove.add(b.id);
        } else if (b.mass > a.mass * 1.1) {
          b.mass += a.mass * 0.8;
          toRemove.add(a.id);
        }
      }
    }
  }

  for (const id of toRemove) {
    delete players[id];
  }

  // leaderboard
  const leaderboard = Object.values(players)
    .sort((a, b) => b.mass - a.mass)
    .slice(0, 10)
    .map(p => ({ name: p.name, mass: Math.round(p.mass) }));

  // send state
  io.emit('state', {
    players,
    foods,
    leaderboard
  });
}

setInterval(gameLoop, 1000 / TICK_RATE);

http.listen(PORT, () => {
  console.log('Server listening on port', PORT);
});
