
const socket = io();

let canvas, ctx;
let width, height;

let playerId = null;
let mapSize = 4000;

let players = {};
let foods = [];
let leaderboard = [];

let mouseWorld = { x: 0, y: 0 };
let camera = { x: 0, y: 0, zoom: 1 };

let isPlaying = false;

function resizeCanvas() {
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
}

function init() {
  canvas = document.getElementById('gameCanvas');
  ctx = canvas.getContext('2d');
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const p = players[playerId];
    if (p) {
      mouseWorld.x = (mx - width / 2) / camera.zoom + p.x;
      mouseWorld.y = (my - height / 2) / camera.zoom + p.y;
      socket.emit('input', { x: mouseWorld.x, y: mouseWorld.y });
    }
  });

  document.getElementById('playBtn').addEventListener('click', () => {
    const name = document.getElementById('nameInput').value.trim() || "Player";
    socket.emit('setName', name);
    isPlaying = true;
  });

  requestAnimationFrame(loop);
}

socket.on('init', (data) => {
  playerId = data.id;
  mapSize = data.mapSize;
});

socket.on('state', (state) => {
  players = state.players || {};
  foods = state.foods || [];
  leaderboard = state.leaderboard || [];
});

function loop() {
  updateCamera();
  draw();
  requestAnimationFrame(loop);
}

function updateCamera() {
  const p = players[playerId];
  if (p) {
    camera.x = p.x;
    camera.y = p.y;

    const targetZoom = 1.5 / Math.pow(p.mass, 0.25);
    camera.zoom += (targetZoom - camera.zoom) * 0.05;
    camera.zoom = Math.max(0.15, Math.min(1.5, camera.zoom));
  }
}

function drawGrid() {
  const spacing = 100;
  const startX = -mapSize;
  const endX = mapSize;
  const startY = -mapSize;
  const endY = mapSize;

  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;

  for (let x = startX; x <= endX; x += spacing) {
    const sx1 = (x - camera.x) * camera.zoom + width / 2;
    const sy1 = (-mapSize - camera.y) * camera.zoom + height / 2;
    const sx2 = (x - camera.x) * camera.zoom + width / 2;
    const sy2 = (mapSize - camera.y) * camera.zoom + height / 2;
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.lineTo(sx2, sy2);
    ctx.stroke();
  }

  for (let y = startY; y <= endY; y += spacing) {
    const sx1 = (-mapSize - camera.x) * camera.zoom + width / 2;
    const sy1 = (y - camera.y) * camera.zoom + height / 2;
    const sx2 = (mapSize - camera.x) * camera.zoom + width / 2;
    const sy2 = (y - camera.y) * camera.zoom + height / 2;
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.lineTo(sx2, sy2);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = '#222';
  ctx.fillRect(0, 0, width, height);

  ctx.save();

  drawGrid();

  // foods
  for (const f of foods) {
    const sx = (f.x - camera.x) * camera.zoom + width / 2;
    const sy = (f.y - camera.y) * camera.zoom + height / 2;
    const r = 3 * camera.zoom;

    ctx.beginPath();
    ctx.fillStyle = '#ffeb3b';
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // players
  for (const id in players) {
    const p = players[id];
    const sx = (p.x - camera.x) * camera.zoom + width / 2;
    const sy = (p.y - camera.y) * camera.zoom + height / 2;
    const radius = Math.sqrt(p.mass) * camera.zoom;

    ctx.beginPath();
    ctx.fillStyle = p.color || '#3498db';
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fill();

    // outline
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.stroke();

    // name
    ctx.fillStyle = '#fff';
    ctx.font = `${Math.max(10, radius * 0.6)}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.name || 'Player', sx, sy);
  }

  ctx.restore();

  // draw mini mass info
  const me = players[playerId];
  if (me) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(10, height - 40, 150, 30);
    ctx.fillStyle = '#fff';
    ctx.font = '14px Arial';
    ctx.fillText('Mass: ' + Math.round(me.mass), 20, height - 20);
  }

  // update leaderboard UI
  const lbEl = document.getElementById('leaderboardList');
  lbEl.innerHTML = '';
  leaderboard.forEach((p, i) => {
    const li = document.createElement('li');
    li.textContent = `${i + 1}. ${p.name} (${p.mass})`;
    lbEl.appendChild(li);
  });
}

window.addEventListener('load', init);
