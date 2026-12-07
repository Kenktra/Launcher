(() => {
  const canvas = document.getElementById('gridCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('level');
  const scoreEl = document.getElementById('score');
  const timerEl = document.getElementById('timer');
  const remainingEl = document.getElementById('remaining');

  let state = {
    level: 1,
    score: 0,
    size: 5,
    grid: [],
    cursorX: 2,
    cursorY: 2,
    timeLeft: 45,
    gameOver: false,
    bannerTimer: 0,
  };

  function toggleCross(grid, size, x, y) {
    const coords = [
      [x, y],
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ];
    for (const [cx, cy] of coords) {
      if (cx >= 0 && cx < size && cy >= 0 && cy < size) {
        grid[cy][cx] = grid[cy][cx] ? 0 : 1;
      }
    }
  }

  function buildLevel(level) {
    const size = Math.min(7, 4 + Math.floor((level + 1) / 2));
    const grid = Array.from({ length: size }, () => Array(size).fill(0));
    const scrambles = 3 + level * 2;
    for (let i = 0; i < scrambles; i++) {
      const rx = Math.floor(Math.random() * size);
      const ry = Math.floor(Math.random() * size);
      toggleCross(grid, size, rx, ry);
    }
    if (countCorrupted(grid) === 0) {
      toggleCross(grid, size, Math.floor(size / 2), Math.floor(size / 2));
    }
    state.size = size;
    state.grid = grid;
    state.cursorX = Math.floor(size / 2);
    state.cursorY = Math.floor(size / 2);
    state.timeLeft = Math.max(25, 50 - level * 2);
    state.gameOver = false;
    syncHud();
  }

  function countCorrupted(grid) {
    let total = 0;
    for (const row of grid) {
      for (const cell of row) total += cell;
    }
    return total;
  }

  function activateCell(x, y) {
    if (state.gameOver) return;
    toggleCross(state.grid, state.size, x, y);
    const corrupted = countCorrupted(state.grid);
    if (corrupted === 0) {
      state.score += Math.round(250 * state.level + state.timeLeft * 15);
      state.level += 1;
      state.bannerTimer = 1.1;
      buildLevel(state.level);
    } else {
      syncHud();
    }
  }

  function syncHud() {
    levelEl.textContent = String(state.level);
    scoreEl.textContent = String(state.score);
    timerEl.textContent = `${Math.max(0, state.timeLeft).toFixed(1)}s`;
    remainingEl.textContent = String(countCorrupted(state.grid));
  }

  function getGridMetrics() {
    const pad = 48;
    const boardPx = Math.min(canvas.width - pad * 2, canvas.height - pad * 2);
    const cellPx = boardPx / state.size;
    const startX = (canvas.width - boardPx) / 2;
    const startY = (canvas.height - boardPx) / 2;
    return { cellPx, startX, startY };
  }

  canvas.addEventListener('click', (e) => {
    if (state.gameOver) {
      state.level = 1;
      state.score = 0;
      buildLevel(1);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const { cellPx, startX, startY } = getGridMetrics();
    const gx = Math.floor((mx - startX) / cellPx);
    const gy = Math.floor((my - startY) / cellPx);
    if (gx >= 0 && gx < state.size && gy >= 0 && gy < state.size) {
      state.cursorX = gx;
      state.cursorY = gy;
      activateCell(gx, gy);
    }
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'r') {
      state.level = 1;
      state.score = 0;
      buildLevel(1);
      return;
    }
    if (state.gameOver) return;
    if (k === 'arrowleft' || k === 'a' || k === 'q') state.cursorX = Math.max(0, state.cursorX - 1);
    if (k === 'arrowright' || k === 'd') state.cursorX = Math.min(state.size - 1, state.cursorX + 1);
    if (k === 'arrowup' || k === 'w' || k === 'z') state.cursorY = Math.max(0, state.cursorY - 1);
    if (k === 'arrowdown' || k === 's') state.cursorY = Math.min(state.size - 1, state.cursorY + 1);
    if (k === 'enter' || k === ' ') {
      e.preventDefault();
      activateCell(state.cursorX, state.cursorY);
    }
  });

  function draw() {
    ctx.fillStyle = '#070b17';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const { cellPx, startX, startY } = getGridMetrics();
    for (let y = 0; y < state.size; y++) {
      for (let x = 0; x < state.size; x++) {
        const corrupted = state.grid[y][x] === 1;
        const px = startX + x * cellPx + 5;
        const py = startY + y * cellPx + 5;
        const size = cellPx - 10;

        ctx.fillStyle = corrupted ? 'rgba(244, 63, 94, 0.25)' : 'rgba(14, 165, 233, 0.22)';
        ctx.strokeStyle = corrupted ? '#f43f5e' : '#38bdf8';
        ctx.lineWidth = state.cursorX === x && state.cursorY === y ? 3.2 : 1.6;
        ctx.beginPath();
        ctx.roundRect(px, py, size, size, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = corrupted ? '#fda4af' : '#7dd3fc';
        ctx.beginPath();
        ctx.arc(px + size / 2, py + size / 2, corrupted ? 10 : 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (state.bannerTimer > 0) {
      ctx.fillStyle = 'rgba(14, 165, 233, 0.2)';
      ctx.fillRect(0, 12, canvas.width, 34);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 16px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`SECTEUR SÉCURISÉ — PASSAGE AU SECTEUR ${state.level}`, canvas.width / 2, 34);
    }

    if (state.gameOver) {
      ctx.fillStyle = 'rgba(7, 11, 23, 0.85)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f43f5e';
      ctx.font = 'bold 30px Segoe UI, sans-serif';
      ctx.fillText('INTRUSION PARE-FEU DÉTECTÉE', canvas.width / 2, canvas.height / 2 - 14);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '16px Segoe UI, sans-serif';
      ctx.fillText(`Score : ${state.score} — Cliquez ou appuyez sur R pour relancer`, canvas.width / 2, canvas.height / 2 + 22);
    }
  }

  buildLevel(1);
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!state.gameOver) {
      state.timeLeft -= dt;
      state.bannerTimer = Math.max(0, state.bannerTimer - dt);
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        state.gameOver = true;
      }
      syncHud();
    }
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
