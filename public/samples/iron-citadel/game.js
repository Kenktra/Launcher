(() => {
  const canvas = document.getElementById('citadelCanvas');
  const ctx = canvas.getContext('2d');
  const goldEl = document.getElementById('gold');
  const hpEl = document.getElementById('hp');
  const waveEl = document.getElementById('wave');
  const scoreEl = document.getElementById('score');

  const path = [
    { x: 40, y: 120 },
    { x: 260, y: 120 },
    { x: 260, y: 380 },
    { x: 560, y: 380 },
    { x: 560, y: 180 },
    { x: 820, y: 180 },
  ];

  const pads = [
    { x: 150, y: 210 },
    { x: 350, y: 240 },
    { x: 460, y: 290 },
    { x: 460, y: 120 },
    { x: 670, y: 260 },
    { x: 680, y: 105 },
  ];

  let state;

  function reset() {
    state = {
      gold: 120,
      hp: 100,
      wave: 1,
      score: 0,
      spawnTimer: 0.6,
      waveClock: 0,
      turrets: [],
      enemies: [],
      beams: [],
      gameOver: false,
    };
    syncHud();
  }

  function syncHud() {
    goldEl.textContent = String(state.gold);
    hpEl.textContent = String(Math.max(0, state.hp));
    waveEl.textContent = String(state.wave);
    scoreEl.textContent = String(state.score);
  }

  canvas.addEventListener('click', (e) => {
    if (state.gameOver) {
      reset();
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;

    for (const pad of pads) {
      if (Math.hypot(mx - pad.x, my - pad.y) < 26) {
        const existing = state.turrets.find((t) => t.x === pad.x && t.y === pad.y);
        if (!existing && state.gold >= 50) {
          state.gold -= 50;
          state.turrets.push({ x: pad.x, y: pad.y, cooldown: 0, range: 175 });
          syncHud();
        }
        break;
      }
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'r') reset();
  });

  function spawnEnemy() {
    const maxHp = 45 + state.wave * 18;
    state.enemies.push({
      x: path[0].x,
      y: path[0].y,
      waypoint: 1,
      hp: maxHp,
      maxHp,
      speed: 68 + state.wave * 7,
    });
  }

  function update(dt) {
    if (state.gameOver) return;

    state.waveClock += dt;
    if (state.waveClock >= 15) {
      state.waveClock = 0;
      state.wave += 1;
      syncHud();
    }

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnEnemy();
      state.spawnTimer = Math.max(0.45, 1.5 - state.wave * 0.08);
    }

    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      const target = path[e.waypoint];
      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 6) {
        e.waypoint += 1;
        if (e.waypoint >= path.length) {
          state.enemies.splice(i, 1);
          state.hp -= 15;
          if (state.hp <= 0) state.gameOver = true;
          syncHud();
          continue;
        }
      } else {
        e.x += (dx / dist) * e.speed * dt;
        e.y += (dy / dist) * e.speed * dt;
      }
    }

    for (const t of state.turrets) {
      t.cooldown = Math.max(0, t.cooldown - dt);
      if (t.cooldown <= 0) {
        const target = state.enemies.find((e) => Math.hypot(e.x - t.x, e.y - t.y) <= t.range);
        if (target) {
          target.hp -= 22;
          t.cooldown = 0.42;
          state.beams.push({ x1: t.x, y1: t.y, x2: target.x, y2: target.y, life: 0.12 });
          if (target.hp <= 0) {
            const idx = state.enemies.indexOf(target);
            if (idx >= 0) state.enemies.splice(idx, 1);
            state.gold += 16;
            state.score += 120;
            syncHud();
          }
        }
      }
    }

    for (let i = state.beams.length - 1; i >= 0; i--) {
      state.beams[i].life -= dt;
      if (state.beams[i].life <= 0) state.beams.splice(i, 1);
    }
  }

  function draw() {
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(51, 65, 85, 0.9)';
    ctx.lineWidth = 32;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    path.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    const citadel = path[path.length - 1];
    ctx.fillStyle = '#6366f1';
    ctx.strokeStyle = '#c7d2fe';
    ctx.lineWidth = 2;
    ctx.fillRect(citadel.x - 22, citadel.y - 28, 44, 56);
    ctx.strokeRect(citadel.x - 22, citadel.y - 28, 44, 56);

    for (const pad of pads) {
      const built = state.turrets.find((t) => t.x === pad.x && t.y === pad.y);
      ctx.strokeStyle = built ? '#38bdf8' : 'rgba(148, 163, 184, 0.5)';
      ctx.fillStyle = built ? 'rgba(14, 165, 233, 0.35)' : 'rgba(30, 41, 59, 0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (built) {
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(pad.x, pad.y, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const e of state.enemies) {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(e.x, e.y, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(e.x - 14, e.y - 20, 28, 4);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(e.x - 14, e.y - 20, 28 * Math.max(0, e.hp / e.maxHp), 4);
    }

    for (const b of state.beams) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
    }

    if (state.gameOver) {
      ctx.fillStyle = 'rgba(9, 13, 22, 0.84)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fb7185';
      ctx.font = 'bold 32px Segoe UI, sans-serif';
      ctx.fillText('LA CITADELLE EST TOMBÉE', canvas.width / 2, canvas.height / 2 - 14);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '16px Segoe UI, sans-serif';
      ctx.fillText(`Score : ${state.score} — Cliquez ou appuyez sur R pour défendre à nouveau`, canvas.width / 2, canvas.height / 2 + 22);
    }
  }

  reset();
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
