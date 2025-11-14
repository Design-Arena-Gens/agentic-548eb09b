(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const scoreEl = document.getElementById('score');
  const bestScoreEl = document.getElementById('bestScore');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlaySubtitle = document.getElementById('overlaySubtitle');
  const resumeBtn = document.getElementById('resumeBtn');
  const restartBtn = document.getElementById('restartBtn');
  const btnUp = document.getElementById('btnUp');
  const btnDown = document.getElementById('btnDown');
  const btnLeft = document.getElementById('btnLeft');
  const btnRight = document.getElementById('btnRight');
  const btnPause = document.getElementById('btnPause');
  const speedInput = document.getElementById('speed');
  const speedValue = document.getElementById('speedValue');

  const devicePixelRatioSafe = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  const GRID_SIZE = 24; // logical grid cells per side
  const BASE_CANVAS_PX = 480; // css pixels; scaled by DPR under the hood

  // Colors
  const COLORS = {
    bg1: '#0b1421',
    bg2: '#0e1a2a',
    grid: '#132134',
    snake: '#80ffdb',
    snakeHead: '#64dfdf',
    food: '#fca311',
    dead: '#ff6b6b'
  };

  // Game state
  let snake = [];
  let direction = { x: 1, y: 0 }; // moving right initially
  let nextDirection = { x: 1, y: 0 };
  let food = { x: 10, y: 10 };
  let isPaused = false;
  let isGameOver = false;
  let score = 0;
  let bestScore = Number(localStorage.getItem('snake_best_score') || '0');
  bestScoreEl.textContent = String(bestScore);

  // Timing
  let lastFrameTimeMs = 0;
  let tickAccumulatorMs = 0;
  let msPerTick = speedToMsPerTick(Number(speedInput.value));
  speedValue.textContent = String(Number(speedInput.value));

  function speedToMsPerTick(speed) {
    const clamped = Math.max(1, Math.min(10, speed));
    // Higher slider -> faster game; map 1..10 -> 220..60ms
    return Math.round(240 - (clamped - 1) * 20);
  }

  function resizeCanvasForDPR() {
    // Maintain square canvas with CSS width, scale backing store by DPR for crispness
    const cssSide = Math.min(canvas.clientWidth || BASE_CANVAS_PX, BASE_CANVAS_PX);
    const dpr = devicePixelRatioSafe;
    canvas.width = Math.floor(cssSide * dpr);
    canvas.height = Math.floor(cssSide * dpr);
    // We'll scale drawing operations to logical grid units
  }

  function initGame() {
    snake = [
      { x: 8, y: 12 },
      { x: 7, y: 12 },
      { x: 6, y: 12 }
    ];
    direction = { x: 1, y: 0 };
    nextDirection = { x: 1, y: 0 };
    food = spawnFood(snake);
    isPaused = false;
    isGameOver = false;
    score = 0;
    scoreEl.textContent = '0';
    hideOverlay();
  }

  function spawnFood(snakeBody) {
    const occupied = new Set(snakeBody.map(p => p.x + "," + p.y));
    let x, y;
    do {
      x = Math.floor(Math.random() * GRID_SIZE);
      y = Math.floor(Math.random() * GRID_SIZE);
    } while (occupied.has(x + "," + y));
    return { x, y };
  }

  function update() {
    if (isPaused || isGameOver) return;

    // Apply nextDirection atomically per tick to prevent double-turns within one frame
    direction = nextDirection;

    const newHead = {
      x: (snake[0].x + direction.x + GRID_SIZE) % GRID_SIZE,
      y: (snake[0].y + direction.y + GRID_SIZE) % GRID_SIZE
    };

    // Self-collision check
    if (snake.some((seg) => seg.x === newHead.x && seg.y === newHead.y)) {
      isGameOver = true;
      showGameOver();
      return;
    }

    snake.unshift(newHead);

    if (newHead.x === food.x && newHead.y === food.y) {
      score += 1;
      scoreEl.textContent = String(score);
      if (score > bestScore) {
        bestScore = score;
        bestScoreEl.textContent = String(bestScore);
        localStorage.setItem('snake_best_score', String(bestScore));
      }
      food = spawnFood(snake);
    } else {
      snake.pop(); // move forward: remove tail
    }
  }

  function draw() {
    const dpr = devicePixelRatioSafe;
    const cellSize = Math.floor(Math.min(canvas.width, canvas.height) / GRID_SIZE);
    const size = cellSize * GRID_SIZE;

    // Center the grid if canvas dimension not multiple of cell size
    const offsetX = Math.floor((canvas.width - size) / 2);
    const offsetY = Math.floor((canvas.height - size) / 2);

    // Background
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, COLORS.bg2);
    grad.addColorStop(1, COLORS.bg1);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Grid dots for subtle depth
    ctx.fillStyle = COLORS.grid;
    const step = Math.max(1, Math.floor(cellSize / 3));
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const cx = offsetX + x * cellSize + Math.floor(cellSize / 2);
        const cy = offsetY + y * cellSize + Math.floor(cellSize / 2);
        ctx.fillRect(cx, cy, 1, 1);
      }
    }

    // Food
    ctx.fillStyle = COLORS.food;
    roundedRect(
      offsetX + food.x * cellSize + 2,
      offsetY + food.y * cellSize + 2,
      cellSize - 4,
      cellSize - 4,
      Math.floor(cellSize * 0.25)
    );
    ctx.fill();

    // Snake
    for (let i = snake.length - 1; i >= 0; i--) {
      const seg = snake[i];
      const x = offsetX + seg.x * cellSize + 1;
      const y = offsetY + seg.y * cellSize + 1;
      const w = cellSize - 2;
      const h = cellSize - 2;
      ctx.fillStyle = i === 0 ? COLORS.snakeHead : COLORS.snake;
      roundedRect(x, y, w, h, Math.max(4, Math.floor(cellSize * 0.25)));
      ctx.fill();
    }

    // If game over, tint
    if (isGameOver) {
      ctx.fillStyle = 'rgba(255, 107, 107, 0.08)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  function roundedRect(x, y, w, h, r) {
    const rr = Math.min(r, Math.floor(Math.min(w, h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function showOverlay(title, subtitle) {
    overlayTitle.textContent = title;
    overlaySubtitle.textContent = subtitle;
    overlay.classList.remove('hidden');
  }
  function hideOverlay() {
    overlay.classList.add('hidden');
  }
  function showPaused() {
    showOverlay('Paused', 'Press Space or tap Resume');
  }
  function showGameOver() {
    showOverlay('Game Over', 'Press R or tap Restart');
  }

  function setDirection(dx, dy) {
    // Prevent reversal when length > 1
    const isReverse = (snake.length > 1) && (snake[0].x + dx === snake[1].x) && (snake[0].y + dy === snake[1].y);
    if (isReverse) return;
    nextDirection = { x: dx, y: dy };
  }

  // Input: keyboard
  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (key === 'arrowup' || key === 'w') { setDirection(0, -1); }
    else if (key === 'arrowdown' || key === 's') { setDirection(0, 1); }
    else if (key === 'arrowleft' || key === 'a') { setDirection(-1, 0); }
    else if (key === 'arrowright' || key === 'd') { setDirection(1, 0); }
    else if (key === ' ' || key === 'spacebar') { togglePause(); }
    else if (key === 'r') { restart(); }
  });

  // Input: buttons
  btnUp.addEventListener('click', () => setDirection(0, -1));
  btnDown.addEventListener('click', () => setDirection(0, 1));
  btnLeft.addEventListener('click', () => setDirection(-1, 0));
  btnRight.addEventListener('click', () => setDirection(1, 0));
  btnPause.addEventListener('click', () => togglePause());
  resumeBtn.addEventListener('click', () => { isPaused = false; hideOverlay(); });
  restartBtn.addEventListener('click', () => restart());

  // Swipe input for touch
  let touchStart = null;
  window.addEventListener('touchstart', (e) => {
    if (!e.touches || e.touches.length === 0) return;
    const t = e.touches[0];
    touchStart = { x: t.clientX, y: t.clientY, time: Date.now() };
  }, { passive: true });

  window.addEventListener('touchend', (e) => {
    if (!touchStart) return;
    const t = (e.changedTouches && e.changedTouches[0]) || null;
    if (!t) return;
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    const dt = Date.now() - touchStart.time;
    const minDist = 24; // px
    if (dt < 500) {
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > minDist) {
        setDirection(dx > 0 ? 1 : -1, 0);
      } else if (Math.abs(dy) > minDist) {
        setDirection(0, dy > 0 ? 1 : -1);
      }
    }
    touchStart = null;
  }, { passive: true });

  // Speed control
  speedInput.addEventListener('input', () => {
    speedValue.textContent = String(Number(speedInput.value));
  });
  speedInput.addEventListener('change', () => {
    msPerTick = speedToMsPerTick(Number(speedInput.value));
  });

  // Pause/Resume
  function togglePause() {
    if (isGameOver) return;
    isPaused = !isPaused;
    if (isPaused) showPaused(); else hideOverlay();
  }

  function restart() {
    initGame();
  }

  // Main loop
  function gameLoop(timestampMs) {
    if (!lastFrameTimeMs) lastFrameTimeMs = timestampMs;
    const deltaMs = timestampMs - lastFrameTimeMs;
    lastFrameTimeMs = timestampMs;
    tickAccumulatorMs += deltaMs;

    while (tickAccumulatorMs >= msPerTick) {
      tickAccumulatorMs -= msPerTick;
      update();
    }

    draw();
    requestAnimationFrame(gameLoop);
  }

  // Initialize
  resizeCanvasForDPR();
  window.addEventListener('resize', resizeCanvasForDPR);
  initGame();
  requestAnimationFrame(gameLoop);
})();
