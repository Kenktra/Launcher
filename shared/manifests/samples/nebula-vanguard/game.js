(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const waveEl = document.getElementById('wave');
  const shieldEl = document.getElementById('shield');
  const bestEl = document.getElementById('best');

  const STORAGE_KEY = 'gl_nebula_vanguard_best';
  let bestScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
  bestEl.textContent = String(bestScore);

  const keys = new Set();
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key)) {
      e.preventDefault();
    }
    const k = e.key.toLowerCase();
    keys.add(k);
    if (k === 'p' && !state.gameOver) state.paused = !state.paused;
    if (k === 'r') resetGame();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  const stars = Array.from({ length: 95 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: Math.random() * 1.8 + 0.4,
    speed: Math.random() * 90 + 25,
  }));

  let state;

  function resetGame() {
    state = {
      score: 0,
      wave: 1,
      paused: false,
      gameOver: false,
      spawnTimer: 0,
      waveTimer: 0,
      player: {
        x: canvas.width / 2,
        y: canvas.height - 64,
        w: 36,
        h: 36,
        speed: 340,
        cooldown: 0,
        shield: 100,
        invuln: 0,
      },
      bullets: [],
      enemyBullets: [],
      enemies: [],
      particles: [],
    };
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(state.score);
    waveEl.textContent = String(state.wave);
    shieldEl.textContent = `${Math.max(0, Math.round(state.player.shield))}%`;
    if (state.score > bestScore) {
      bestScore = state.score;
      localStorage.setItem(STORAGE_KEY, String(bestScore));
      bestEl.textContent = String(bestScore);
    }
  }

  function spawnEnemy() {
    const isCruiser = Math.random() < Math.min(0.4, 0.12 + state.wave * 0.04);
    state.enemies.push({
      x: 40 + Math.random() * (canvas.width - 80),
      y: -30,
      r: isCruiser ? 22 : 15,
      hp: isCruiser ? 3 + Math.floor(state.wave / 2) : 1 + Math.floor(state.wave / 4),
      speed: (isCruiser ? 78 : 135) + state.wave * 11,
      drift: (Math.random() - 0.5) * 90,
      fireTimer: 0.9 + Math.random() * 1.4,
      type: isCruiser ? 'cruiser' : 'interceptor',
      points: isCruiser ? 250 : 100,
    });
  }

  function emitParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 180;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        color,
      });
    }
  }

  function update(dt) {
    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > canvas.height) {
        s.y = 0;
        s.x = Math.random() * canvas.width;
      }
    }

    if (state.paused || state.gameOver) return;

    const p = state.player;
    let dx = 0;
    let dy = 0;
    if (keys.has('arrowleft') || keys.has('a') || keys.has('q')) dx -= 1;
    if (keys.has('arrowright') || keys.has('d')) dx += 1;
    if (keys.has('arrowup') || keys.has('w') || keys.has('z')) dy -= 1;
    if (keys.has('arrowdown') || keys.has('s')) dy += 1;

    if (dx !== 0 && dy !== 0) {
      dx *= 0.7071;
      dy *= 0.7071;
    }

    p.x = Math.max(24, Math.min(canvas.width - 24, p.x + dx * p.speed * dt));
    p.y = Math.max(40, Math.min(canvas.height - 28, p.y + dy * p.speed * dt));
    p.cooldown = Math.max(0, p.cooldown - dt);
    p.invuln = Math.max(0, p.invuln - dt);

    if ((keys.has(' ') || keys.has('space')) && p.cooldown <= 0) {
      state.bullets.push({ x: p.x - 9, y: p.y - 18, vy: -560 });
      state.bullets.push({ x: p.x + 9, y: p.y - 18, vy: -560 });
      p.cooldown = 0.14;
    }

    state.waveTimer += dt;
    if (state.waveTimer >= 16) {
      state.waveTimer = 0;
      state.wave += 1;
      p.shield = Math.min(100, p.shield + 15);
      syncHud();
    }

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnEnemy();
      state.spawnTimer = Math.max(0.28, 1.05 - state.wave * 0.07);
    }

    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      b.y += b.vy * dt;
      if (b.y < -20) state.bullets.splice(i, 1);
    }

    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      const eb = state.enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (eb.y > canvas.height + 20 || eb.x < -20 || eb.x > canvas.width + 20) {
        state.enemyBullets.splice(i, 1);
        continue;
      }
      if (p.invuln <= 0 && Math.hypot(eb.x - p.x, eb.y - p.y) < 18) {
        state.enemyBullets.splice(i, 1);
        damagePlayer(18);
      }
    }

    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      e.y += e.speed * dt;
      e.x += e.drift * dt;
      if (e.x < 28 || e.x > canvas.width - 28) e.drift *= -1;

      e.fireTimer -= dt;
      if (e.fireTimer <= 0 && e.y > 20 && e.y < canvas.height - 140) {
        const ang = Math.atan2(p.y - e.y, p.x - e.x);
        const spd = 240 + state.wave * 14;
        state.enemyBullets.push({
          x: e.x,
          y: e.y + e.r,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
        });
        e.fireTimer = Math.max(0.65, 1.8 - state.wave * 0.08);
      }

      if (e.y > canvas.height + 35) {
        state.enemies.splice(i, 1);
        continue;
      }

      if (p.invuln <= 0 && Math.hypot(e.x - p.x, e.y - p.y) < e.r + 16) {
        emitParticles(e.x, e.y, '#f43f5e', 18);
        state.enemies.splice(i, 1);
        damagePlayer(28);
        continue;
      }

      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + 5) {
          state.bullets.splice(j, 1);
          e.hp -= 1;
          emitParticles(b.x, b.y, '#38bdf8', 5);
          if (e.hp <= 0) {
            state.score += e.points;
            emitParticles(e.x, e.y, e.type === 'cruiser' ? '#a855f7' : '#38bdf8', 20);
            state.enemies.splice(i, 1);
            syncHud();
          }
          break;
        }
      }
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
  }

  function damagePlayer(amount) {
    state.player.shield -= amount;
    state.player.invuln = 0.65;
    emitParticles(state.player.x, state.player.y, '#fb7185', 16);
    if (state.player.shield <= 0) {
      state.player.shield = 0;
      state.gameOver = true;
    }
    syncHud();
  }

  function draw() {
    ctx.fillStyle = '#040711';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (const s of stars) {
      ctx.fillStyle = `rgba(186, 230, 253, ${0.35 + (s.r / 2.2) * 0.55})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#38bdf8';
    for (const b of state.bullets) {
      ctx.fillRect(b.x - 2, b.y - 8, 4, 14);
    }

    ctx.fillStyle = '#fb7185';
    for (const eb of state.enemyBullets) {
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const e of state.enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.fillStyle = e.type === 'cruiser' ? '#8b5cf6' : '#f43f5e';
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (e.type === 'cruiser') {
        ctx.moveTo(0, e.r);
        ctx.lineTo(e.r, -e.r * 0.5);
        ctx.lineTo(e.r * 0.45, -e.r);
        ctx.lineTo(-e.r * 0.45, -e.r);
        ctx.lineTo(-e.r, -e.r * 0.5);
      } else {
        ctx.moveTo(0, e.r);
        ctx.lineTo(e.r, -e.r);
        ctx.lineTo(0, -e.r * 0.45);
        ctx.lineTo(-e.r, -e.r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (!state.gameOver) {
      const p = state.player;
      if (p.invuln <= 0 || Math.floor(p.invuln * 16) % 2 === 0) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#0ea5e9';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -20);
        ctx.lineTo(18, 16);
        ctx.lineTo(6, 10);
        ctx.lineTo(0, 18);
        ctx.lineTo(-6, 10);
        ctx.lineTo(-18, 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    if (state.paused || state.gameOver) {
      ctx.fillStyle = 'rgba(4, 7, 17, 0.78)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = state.gameOver ? '#fb7185' : '#38bdf8';
      ctx.font = 'bold 34px Segoe UI, sans-serif';
      ctx.fillText(state.gameOver ? 'VAISSEAU DÉTRUIT' : 'PAUSE TACTIQUE', canvas.width / 2, canvas.height / 2 - 18);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '17px Segoe UI, sans-serif';
      ctx.fillText(
        state.gameOver
          ? `Score final : ${state.score} — Appuyez sur R pour relancer une mission`
          : 'Appuyez sur P pour reprendre le combat',
        canvas.width / 2,
        canvas.height / 2 + 24
      );
    }
  }

  resetGame();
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
