(() => {
  const canvas = document.getElementById('tunnelCanvas');
  const ctx = canvas.getContext('2d');
  const distEl = document.getElementById('dist');
  const spdEl = document.getElementById('spd');
  const scoreEl = document.getElementById('score');

  const LANES = 8;
  const FOV = 320;
  const TUNNEL_RADIUS = 190;
  const keys = new Set();

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', ' ', 'space'].includes(k)) e.preventDefault();
    keys.add(k);
    if (k === 'r') reset();
    if ((k === ' ' || k === 'arrowup' || k === 'w' || k === 'z') && state && state.jumpY <= 0.01 && !state.gameOver) {
      state.jumpVel = 3.6;
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  let state;

  function reset() {
    state = {
      angle: 0,
      speed: 14,
      distance: 0,
      score: 0,
      jumpY: 0,
      jumpVel: 0,
      spawnZ: 18,
      rings: [],
      obstacles: [],
      gameOver: false,
    };
    for (let z = 2; z <= 38; z += 2) {
      state.rings.push(z);
    }
    for (let z = 14; z <= 38; z += 6) {
      spawnObstacleRow(z);
    }
  }

  function spawnObstacleRow(z) {
    const blockedCount = Math.random() < 0.45 ? 3 : 2;
    const startLane = Math.floor(Math.random() * LANES);
    for (let i = 0; i < blockedCount; i++) {
      state.obstacles.push({
        lane: (startLane + i * 2) % LANES,
        z,
        passed: false,
      });
    }
  }

  function project3D(x, y, z) {
    const scale = FOV / Math.max(0.4, z);
    return {
      sx: canvas.width / 2 + x * scale,
      sy: canvas.height / 2 + y * scale,
      scale,
    };
  }

  function update(dt) {
    if (state.gameOver) return;

    const rotSpeed = 3.1;
    if (keys.has('arrowleft') || keys.has('a') || keys.has('q')) state.angle -= rotSpeed * dt;
    if (keys.has('arrowright') || keys.has('d')) state.angle += rotSpeed * dt;

    state.speed = Math.min(34, state.speed + dt * 0.48);
    const dz = state.speed * dt;
    state.distance += dz * 6;
    state.score += Math.round(dz * 22);

    if (state.jumpY > 0 || state.jumpVel > 0) {
      state.jumpY += state.jumpVel * dt;
      state.jumpVel -= 9.5 * dt;
      if (state.jumpY <= 0) {
        state.jumpY = 0;
        state.jumpVel = 0;
      }
    }

    for (let i = 0; i < state.rings.length; i++) {
      state.rings[i] -= dz;
      if (state.rings[i] < 0.8) state.rings[i] += 36;
    }

    for (let i = state.obstacles.length - 1; i >= 0; i--) {
      const obs = state.obstacles[i];
      obs.z -= dz;

      if (!obs.passed && obs.z < 1.8 && obs.z > 0.75) {
        const obsAngle = (obs.lane / LANES) * Math.PI * 2 - state.angle;
        const norm = Math.atan2(Math.sin(obsAngle - Math.PI / 2), Math.cos(obsAngle - Math.PI / 2));
        if (Math.abs(norm) < (Math.PI / LANES) * 0.82 && state.jumpY < 0.42) {
          state.gameOver = true;
        }
      }

      if (obs.z <= 0.7) {
        state.obstacles.splice(i, 1);
        state.score += 50;
      }
    }

    const maxObsZ = state.obstacles.reduce((m, o) => Math.max(m, o.z), 0);
    if (maxObsZ < 34) {
      spawnObstacleRow(38);
    }

    distEl.textContent = `${Math.floor(state.distance)} m`;
    spdEl.textContent = `${Math.round(state.speed * 30)} km/h`;
    scoreEl.textContent = String(state.score);
  }

  function draw() {
    ctx.fillStyle = '#030612';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const sortedRings = [...state.rings].sort((a, b) => b - a);

    for (let l = 0; l < LANES; l++) {
      const a = (l / LANES) * Math.PI * 2 - state.angle;
      const pNear = project3D(Math.cos(a) * TUNNEL_RADIUS, Math.sin(a) * TUNNEL_RADIUS, 1);
      const pFar = project3D(Math.cos(a) * TUNNEL_RADIUS, Math.sin(a) * TUNNEL_RADIUS, 36);
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.26)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pNear.sx, pNear.sy);
      ctx.lineTo(pFar.sx, pFar.sy);
      ctx.stroke();
    }

    for (const z of sortedRings) {
      const alpha = Math.max(0.08, 1 - z / 38);
      ctx.strokeStyle = `rgba(56, 189, 248, ${alpha * 0.55})`;
      ctx.lineWidth = Math.max(1, (1 - z / 38) * 2.5);
      ctx.beginPath();
      for (let l = 0; l <= LANES; l++) {
        const a = ((l % LANES) / LANES) * Math.PI * 2 - state.angle;
        const p = project3D(Math.cos(a) * TUNNEL_RADIUS, Math.sin(a) * TUNNEL_RADIUS, z);
        if (l === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
    }

    const sortedObs = [...state.obstacles].sort((a, b) => b.z - a.z);
    for (const obs of sortedObs) {
      const a1 = ((obs.lane - 0.42) / LANES) * Math.PI * 2 - state.angle;
      const a2 = ((obs.lane + 0.42) / LANES) * Math.PI * 2 - state.angle;
      const zBack = obs.z + 1.1;

      const p1 = project3D(Math.cos(a1) * TUNNEL_RADIUS, Math.sin(a1) * TUNNEL_RADIUS, obs.z);
      const p2 = project3D(Math.cos(a2) * TUNNEL_RADIUS, Math.sin(a2) * TUNNEL_RADIUS, obs.z);
      const p3 = project3D(Math.cos(a2) * (TUNNEL_RADIUS * 0.68), Math.sin(a2) * (TUNNEL_RADIUS * 0.68), zBack);
      const p4 = project3D(Math.cos(a1) * (TUNNEL_RADIUS * 0.68), Math.sin(a1) * (TUNNEL_RADIUS * 0.68), zBack);

      ctx.fillStyle = 'rgba(244, 63, 94, 0.82)';
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.lineTo(p3.sx, p3.sy);
      ctx.lineTo(p4.sx, p4.sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const shipY = canvas.height - 76 - state.jumpY * 95;
    ctx.save();
    ctx.translate(canvas.width / 2, shipY);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(24, 14);
    ctx.lineTo(0, 7);
    ctx.lineTo(-24, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (state.gameOver) {
      ctx.fillStyle = 'rgba(3, 6, 18, 0.82)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fb7185';
      ctx.font = 'bold 34px Segoe UI, sans-serif';
      ctx.fillText('COLLISION DANS LE VORTEX', canvas.width / 2, canvas.height / 2 - 14);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '17px Segoe UI, sans-serif';
      ctx.fillText(`Distance : ${Math.floor(state.distance)} m · Score : ${state.score} — Appuyez sur R`, canvas.width / 2, canvas.height / 2 + 24);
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
