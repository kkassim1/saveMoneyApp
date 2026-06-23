// ============================================================
//  COMPOUND QUEST — Three.js 3D Game
//  Catch ETF coins with the vault, dodge inflation balls.
//  30 real-time seconds = 30 years of investing.
// ============================================================

(function () {
  // ── DOM refs ────────────────────────────────────────────────
  const canvas       = document.getElementById('gameCanvas');
  const overlay      = document.getElementById('gameOverlay');
  const endScreen    = document.getElementById('gameEndScreen');
  const startBtn     = document.getElementById('startGameBtn');
  const restartBtn   = document.getElementById('restartBtn');
  const hudCaught    = document.getElementById('hudCaught');
  const hudCompound  = document.getElementById('hudCompound');
  const hudYear      = document.getElementById('hudYear');
  const hudScore     = document.getElementById('hudScore');
  const endStats     = document.getElementById('endStats');

  // ── Three.js core ───────────────────────────────────────────
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene  = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 200);

  // ── Game state ──────────────────────────────────────────────
  let state = {
    running:          false,
    savings:          0,
    startAmount:      1000,
    yearFloat:        0,
    score:            0,
    mouseX:           0,
    vaultX:           0,
    lastSpawn:        0,
    coins:            [],
    vaultScaleTarget: 1.0,   // desired width (1 = default)
    vaultScale:       1.0,   // current (smoothed toward target)
    combo:            0,     // consecutive ETF catches
    multiplier:       1,     // 1x or 2x
  };

  // ── Coin type definitions ───────────────────────────────────
  const COIN_TYPES = [
    { label: 'VOO',       color: 0xffd700, value:  100, inflation: false },
    { label: 'QQQ',       color: 0x00aaff, value:  150, inflation: false },
    { label: 'VTI',       color: 0x00ff87, value:   80, inflation: false },
    { label: 'BND',       color: 0xaaaaaa, value:   50, inflation: false },
    { label: 'INFLATION', color: 0xff2244, value:  -80, inflation: true  },
  ];

  // ── Scene objects ────────────────────────────────────────────
  let vault, stars, gridHelper, ground;
  let floatingCoins = []; // decorative only (start screen)

  function buildScene() {
    scene.background = new THREE.Color(0x060918);
    scene.fog = new THREE.FogExp2(0x060918, 0.025);

    // Starfield
    const stPos = [];
    for (let i = 0; i < 600; i++) {
      stPos.push(
        (Math.random() - 0.5) * 120,
        (Math.random() - 0.5) * 120,
        (Math.random() - 0.5) * 120
      );
    }
    const stGeo = new THREE.BufferGeometry();
    stGeo.setAttribute('position', new THREE.Float32BufferAttribute(stPos, 3));
    stars = new THREE.Points(stGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.2 }));
    scene.add(stars);

    // Ground
    ground = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 14),
      new THREE.MeshLambertMaterial({ color: 0x071407 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -4;
    ground.receiveShadow = true;
    scene.add(ground);

    // Grid overlay on ground
    gridHelper = new THREE.GridHelper(30, 30, 0x00ff44, 0x003300);
    gridHelper.position.y = -3.98;
    scene.add(gridHelper);

    // Lights
    const ambient = new THREE.AmbientLight(0x223344, 4);
    scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(5, 10, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.width  = 1024;
    sun.shadow.mapSize.height = 1024;
    scene.add(sun);

    const glow = new THREE.PointLight(0x00ff44, 3, 20);
    glow.position.set(0, -2, 3);
    scene.add(glow);

    // Vault
    vault = buildVault();
    vault.position.set(0, -3.4, 0);
    scene.add(vault);

    // Camera
    camera.position.set(0, 2.5, 11);
    camera.lookAt(0, -0.5, 0);
  }

  function buildVault() {
    const group = new THREE.Group();
    const gold  = new THREE.MeshPhongMaterial({ color: 0xffd700, shininess: 150, specular: 0xffffff });
    const dark  = new THREE.MeshPhongMaterial({ color: 0x444400, shininess: 40 });

    // Base plate
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 1.1), gold);
    base.castShadow = true;
    group.add(base);

    // Left wall
    const lw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.9, 1.1), gold);
    lw.position.set(-1.19, 0.6, 0);
    lw.castShadow = true;
    group.add(lw);

    // Right wall
    const rw = lw.clone();
    rw.position.set(1.19, 0.6, 0);
    group.add(rw);

    // Dollar sign on front face (just a bright sphere)
    const sig = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 12),
      new THREE.MeshPhongMaterial({ color: 0xffee00, emissive: 0xffcc00, emissiveIntensity: 0.5 })
    );
    sig.position.set(0, 0.15, 0.58);
    group.add(sig);

    // Glow light inside vault
    const inner = new THREE.PointLight(0xffd700, 1.5, 3);
    inner.position.set(0, 0.4, 0);
    group.add(inner);

    return group;
  }

  // ── Coin spawning ────────────────────────────────────────────

  function pickCoinType(year) {
    const infProb = 0.28 + (year / 30) * 0.22; // more inflation over time
    if (Math.random() < infProb) return COIN_TYPES[4]; // inflation
    const idx = Math.floor(Math.random() * 4);
    return COIN_TYPES[idx];
  }

  function spawnCoin(year) {
    const type = pickCoinType(year);
    const x    = (Math.random() - 0.5) * 8.5;
    const z    = (Math.random() - 0.5) * 0.8;

    const geo = new THREE.CylinderGeometry(0.36, 0.36, 0.13, 20);
    const mat = new THREE.MeshPhongMaterial({
      color:    type.color,
      shininess: 160,
      emissive: new THREE.Color(type.color).multiplyScalar(0.08),
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x  = Math.PI / 2;
    mesh.position.set(x, 8, z);
    mesh.castShadow = true;

    mesh.userData = {
      type,
      vy:   0.07 + Math.random() * 0.04 + (year / 30) * 0.055,
      vx:   (Math.random() - 0.5) * 0.05,   // sideways drift
      spin: (Math.random() - 0.5) * 0.12,
      alive: true,
    };

    // Label sprite (text canvas texture)
    const labelMesh = makeLabelSprite(type.label, type.inflation);
    labelMesh.position.set(0, 0.55, 0);
    mesh.add(labelMesh);

    scene.add(mesh);
    state.coins.push(mesh);
  }

  function makeLabelSprite(text, isInflation) {
    const c   = document.createElement('canvas');
    c.width   = 128;
    c.height  = 48;
    const cx  = c.getContext('2d');
    cx.fillStyle = isInflation ? '#ff2244' : '#ffd700';
    cx.font      = 'bold 28px monospace';
    cx.textAlign = 'center';
    cx.fillText(text, 64, 34);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp  = new THREE.Sprite(mat);
    sp.scale.set(0.8, 0.3, 1);
    return sp;
  }

  function removeCoin(coin) {
    scene.remove(coin);
    const i = state.coins.indexOf(coin);
    if (i > -1) state.coins.splice(i, 1);
    coin.geometry.dispose();
    coin.material.dispose();
  }

  // Burst of small spheres on catch
  function spawnBurst(x, y, color) {
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 6, 6),
        new THREE.MeshBasicMaterial({ color })
      );
      b.position.set(x + (Math.random() - 0.5) * 0.6, y, 0);
      b.userData.vy  = 0.06 + Math.random() * 0.08;
      b.userData.life = 1.0;
      scene.add(b);
      // auto-remove after brief time
      const tick = () => {
        if (!b.parent) return;
        b.position.y += b.userData.vy;
        b.position.x += (Math.random() - 0.5) * 0.04;
        b.userData.vy -= 0.004;
        b.userData.life -= 0.04;
        b.material.opacity = b.userData.life;
        b.material.transparent = true;
        if (b.userData.life <= 0) { scene.remove(b); return; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  // ── High score (persisted across sessions) ───────────────────

  const HS_KEY = 'compoundQuest_highScore';

  function getHighScore() {
    return parseInt(localStorage.getItem(HS_KEY) || '0');
  }

  function saveHighScore(score) {
    const prev = getHighScore();
    if (score > prev) {
      localStorage.setItem(HS_KEY, score);
      return true; // new record
    }
    return false;
  }

  function renderHighScore() {
    const hs = getHighScore();
    document.getElementById('hudHighScore').textContent = hs > 0 ? hs : '—';
  }

  // ── Update loop ──────────────────────────────────────────────

  const GAME_SECS = 30;

  function updateGame(dt) {
    // Advance year
    state.yearFloat += dt;

    // Spawn
    state.lastSpawn += dt;
    const interval = Math.max(0.15, 0.65 - state.yearFloat * 0.018);
    if (state.lastSpawn >= interval) {
      spawnCoin(state.yearFloat);
      state.lastSpawn = 0;
    }

    // Smooth vault to mouse + smooth width change
    state.vaultX += (state.mouseX - state.vaultX) * 0.14;
    state.vaultScale += (state.vaultScaleTarget - state.vaultScale) * 0.12;
    vault.position.x = state.vaultX;
    vault.scale.x    = state.vaultScale;

    // Catch zone width tracks vault scale (base half-width = 1.45)
    const catchHalf = 1.45 * state.vaultScale;

    // Update coin positions
    for (let i = state.coins.length - 1; i >= 0; i--) {
      const coin = state.coins[i];
      coin.position.y -= coin.userData.vy;
      coin.position.x += coin.userData.vx;   // sideways drift
      coin.rotation.z += coin.userData.spin;

      // Bounce off screen edges
      if (coin.position.x > 5.5 || coin.position.x < -5.5) {
        coin.userData.vx *= -1;
      }

      // Catch zone
      if (coin.position.y < -2.9) {
        const dist = Math.abs(coin.position.x - vault.position.x);
        if (dist < catchHalf) {
          const isInf = coin.userData.type.inflation;
          const baseVal = coin.userData.type.value;

          if (isInf) {
            // Inflation hit — shrink vault, break combo
            state.savings = Math.max(0, state.savings + baseVal);
            state.score   = Math.max(0, state.score - 1);
            state.combo   = 0;
            state.multiplier = 1;
            state.vaultScaleTarget = Math.max(0.4, state.vaultScaleTarget - 0.18);
          } else {
            // ETF coin caught — apply multiplier, grow vault slightly, build combo
            const points = state.multiplier;
            state.savings += baseVal;
            state.score   += points;
            state.combo   += 1;
            state.vaultScaleTarget = Math.min(1.5, state.vaultScaleTarget + 0.03);
            if (state.combo >= 5) state.multiplier = 2;
          }

          spawnBurst(coin.position.x, -3, coin.userData.type.color);
          flashHud(isInf);
        }
        removeCoin(coin);
        continue;
      }

      if (coin.position.y < -7) removeCoin(coin);
    }

    // Stars drift
    stars.rotation.y += 0.0003;
    gridHelper.position.z = (gridHelper.position.z - 0.02) % 1;

    // HUD
    updateHUD();

    // End?
    if (state.yearFloat >= GAME_SECS) {
      endGame();
    }
  }

  function flashHud(isInflation) {
    hudCaught.style.color = isInflation ? '#ef233c' : '#00ff87';
    setTimeout(() => { hudCaught.style.color = ''; }, 280);
  }

  function updateHUD() {
    const total = state.startAmount + state.savings;
    const yr    = Math.floor(state.yearFloat);
    const remaining = Math.max(1, GAME_SECS - yr);
    const ci = window.appCalc
      ? window.appCalc.compoundInterest(total, 0, 7, remaining)
      : null;

    hudCaught.textContent   = window.appCalc ? window.appCalc.formatMoney(total) : `$${total}`;
    hudCompound.textContent = ci && window.appCalc
      ? window.appCalc.formatMoney(ci.total)
      : '...';
    hudYear.textContent  = `${yr} / ${GAME_SECS}`;
    hudScore.textContent = state.score;

    const comboEl = document.getElementById('hudCombo');
    if (comboEl) {
      comboEl.textContent = state.multiplier === 2
        ? `${state.combo} 🔥 2x`
        : state.combo;
      comboEl.style.color = state.multiplier === 2 ? '#ffd700' : '';
    }
  }

  // ── End game ─────────────────────────────────────────────────

  function endGame() {
    state.running = false;

    const isNewRecord    = saveHighScore(state.score);
    const totalInvested  = state.startAmount + state.savings;
    const withETF        = window.appCalc
      ? window.appCalc.compoundInterest(totalInvested, 0, 7, 30)
      : { total: Math.round(totalInvested * Math.pow(1.07, 30)) };
    const cashValue      = Math.round(totalInvested * Math.pow(1 - 0.03, 30));
    const fmt            = window.appCalc ? window.appCalc.formatMoney : (n => `$${n}`);
    const gained         = withETF.total - totalInvested;

    endStats.innerHTML = `
      ${isNewRecord ? '<div class="new-record">🏆 NEW HIGH SCORE!</div>' : `<div class="prev-best">Best: ${getHighScore()} coins — can you beat it?</div>`}
      <div class="end-stat">
        <span class="stat-label">Coins caught</span>
        <span class="stat-value">${state.score}</span>
      </div>
      <div class="end-stat">
        <span class="stat-label">Total invested</span>
        <span class="stat-value">${fmt(totalInvested)}</span>
      </div>
      <div class="end-stat">
        <span class="stat-label">Left in cash (−3% inflation/yr)</span>
        <span class="stat-value" style="color:#ef233c">${fmt(cashValue)}</span>
      </div>
      <div class="end-stat">
        <span class="stat-label">Market earned you</span>
        <span class="stat-value">${fmt(gained)}</span>
      </div>
      <div class="end-stat big">
        <span class="stat-label">With 7% ETF returns 🚀</span>
        <span class="stat-value">${fmt(withETF.total)}</span>
      </div>
    `;

    renderHighScore();
    endScreen.classList.remove('hidden');
  }

  // ── Start / Restart ──────────────────────────────────────────

  function startGame() {
    const raw = parseInt(document.getElementById('gameStartAmount').value) || 1000;

    // Clear old coins
    [...state.coins].forEach(c => removeCoin(c));

    state = {
      running:          true,
      savings:          0,
      startAmount:      Math.max(100, raw),
      yearFloat:        0,
      score:            0,
      mouseX:           0,
      vaultX:           0,
      lastSpawn:        0,
      coins:            [],
      vaultScaleTarget: 1.0,
      vaultScale:       1.0,
      combo:            0,
      multiplier:       1,
    };
    vault.scale.x = 1.0;

    overlay.classList.add('hidden');
    endScreen.classList.add('hidden');
  }

  startBtn.addEventListener('click', startGame);

  restartBtn.addEventListener('click', () => {
    endScreen.classList.add('hidden');
    overlay.classList.remove('hidden');
  });

  // ── Mouse / touch input ──────────────────────────────────────

  canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    state.mouseX = nx * 4.8;
  });

  canvas.addEventListener('touchmove', e => {
    e.preventDefault();
    const t    = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const nx   = ((t.clientX - rect.left) / rect.width) * 2 - 1;
    state.mouseX = nx * 4.8;
  }, { passive: false });

  // ── Resize ───────────────────────────────────────────────────

  function resize() {
    const w = canvas.parentElement.clientWidth;
    const h = canvas.parentElement.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  window.addEventListener('resize', resize);

  // ── Main render loop ─────────────────────────────────────────

  let lastTs = 0;

  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;

    if (state.running) {
      updateGame(dt);
    } else {
      // Idle: slowly rotate stars
      stars.rotation.y += 0.0004;
    }

    renderer.render(scene, camera);
  }

  // ── Boot ─────────────────────────────────────────────────────
  buildScene();
  resize();
  renderHighScore();
  requestAnimationFrame(loop);

})();
