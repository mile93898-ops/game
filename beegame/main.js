(() => {
  /** 蜜蜂移動速度基準（每個約 60fps 影格的像素位移，會依實際影格時間換算） */
  const INITIAL_BEE_SPEED = 10;
  let beeSpeed = INITIAL_BEE_SPEED;
  let berryBoostApplied = false;
  let scallionDebuffApplied = false;

  const MS_PER_60HZ_FRAME = 1000 / 60;

  const CODE_TO_DIR = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
  };

  const playfield = document.getElementById("playfield");
  const bee = document.getElementById("bee");
  const dpad = document.querySelector(".dpad");
  const dragonflyEl = document.getElementById("dragonfly");
  const berryEl = document.getElementById("berry");
  const scallionEl = document.getElementById("scallion");
  const flowerA = document.getElementById("flowerA");
  const flowerB = document.getElementById("flowerB");
  const flowerOkA = document.getElementById("flowerOkA");
  const flowerOkB = document.getElementById("flowerOkB");
  const pollinationSuccess = document.getElementById("pollinationSuccess");

  let flowerAVisited = false;
  let flowerBVisited = false;
  let pollinationCompleteShown = false;
  let onDragonfly = false;
  let lastMoveClickMs = 0;

  if (!playfield || !bee || !dpad) return;

  function playSfx(src) {
    try {
      const a = new Audio(src);
      a.play().catch(() => {});
    } catch {
      /* ignore */
    }
  }

  const keyboard = { up: false, down: false, left: false, right: false };
  const padPressCount = { up: 0, down: 0, left: 0, right: 0 };

  let cx = 0;
  let cy = 0;
  let facing = 1;
  let lastT = performance.now();
  let loopStarted = false;

  function dirActive(dir) {
    return keyboard[dir] || padPressCount[dir] > 0;
  }

  function measure() {
    const pr = playfield.getBoundingClientRect();
    const br = bee.getBoundingClientRect();
    return {
      pw: playfield.clientWidth,
      ph: playfield.clientHeight,
      bw: br.width,
      bh: br.height,
      pr,
      dpad: dpad.getBoundingClientRect(),
    };
  }

  function clampToPlayfield() {
    const { pw, ph, bw, bh } = measure();
    const minX = bw / 2;
    const maxX = Math.max(minX, pw - bw / 2);
    const minY = bh / 2;
    const maxY = Math.max(minY, ph - bh / 2);
    cx = Math.min(maxX, Math.max(minX, cx));
    cy = Math.min(maxY, Math.max(minY, cy));
  }

  function rectsOverlap(a, b) {
    return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
  }

  /** 若版面誤差導致蜜蜂與方向鍵區塊重疊，將其推離（正常情況下不會進入該區） */
  function resolveDpadOverlap() {
    for (let i = 0; i < 6; i++) {
      applyBeeTransform();
      const { pr, dpad: dRect } = measure();
      const b = bee.getBoundingClientRect();
      if (!rectsOverlap(b, dRect)) return;

      const scaleX = playfield.clientWidth / pr.width;
      const scaleY = playfield.clientHeight / pr.height;

      if (b.bottom > dRect.top) cy -= (b.bottom - dRect.top + 0.5) * scaleY;
      if (b.right > dRect.left && b.left < dRect.left) cx -= (b.right - dRect.left + 0.5) * scaleX;
      if (b.left < dRect.right && b.right > dRect.right) cx += (dRect.right - b.left + 0.5) * scaleX;

      clampToPlayfield();
    }
    applyBeeTransform();
  }

  function applyBeeTransform() {
    bee.style.left = `${cx}px`;
    bee.style.top = `${cy}px`;
    bee.style.transform = `translate(-50%, -50%) scaleX(${facing})`;
  }

  function resetBeeToStart() {
    const { pw, ph, bw, bh } = measure();
    cx = bw / 2;
    cy = ph / 2;
    facing = 1;
    clampToPlayfield();
    applyBeeTransform();
  }

  function checkFlowerPollination() {
    const beeR = bee.getBoundingClientRect();

    if (!flowerAVisited && flowerA && rectsOverlap(beeR, flowerA.getBoundingClientRect())) {
      flowerAVisited = true;
      if (flowerOkA) flowerOkA.hidden = false;
      playSfx("rightse.mp3");
    }

    if (!flowerBVisited && flowerB && rectsOverlap(beeR, flowerB.getBoundingClientRect())) {
      flowerBVisited = true;
      if (flowerOkB) flowerOkB.hidden = false;
      playSfx("rightse.mp3");
    }

    if (flowerAVisited && flowerBVisited && !pollinationCompleteShown && pollinationSuccess) {
      pollinationCompleteShown = true;
      pollinationSuccess.hidden = false;
      playSfx("winse.mp3");
    }
  }

  function checkItemCollisions() {
    const beeR = bee.getBoundingClientRect();

    const dragonflyHit = dragonflyEl && rectsOverlap(beeR, dragonflyEl.getBoundingClientRect());
    if (dragonflyHit) {
      if (!onDragonfly) {
        playSfx("errorse.mp3");
        onDragonfly = true;
      }
      resetBeeToStart();
      return;
    }
    onDragonfly = false;

    if (!berryBoostApplied && berryEl && rectsOverlap(beeR, berryEl.getBoundingClientRect())) {
      berryBoostApplied = true;
      beeSpeed += 10;
    }

    if (!scallionDebuffApplied && scallionEl && rectsOverlap(beeR, scallionEl.getBoundingClientRect())) {
      scallionDebuffApplied = true;
      beeSpeed = Math.max(1, beeSpeed - 5);
    }
  }

  function tick(now) {
    const dt = now - lastT;
    lastT = now;
    const factor = dt / MS_PER_60HZ_FRAME;

    let dx = 0;
    let dy = 0;
    if (dirActive("left")) dx -= beeSpeed * factor;
    if (dirActive("right")) dx += beeSpeed * factor;
    if (dirActive("up")) dy -= beeSpeed * factor;
    if (dirActive("down")) dy += beeSpeed * factor;

    if (dx !== 0 && dy !== 0) {
      dx *= Math.SQRT1_2;
      dy *= Math.SQRT1_2;
    }

    if (dx !== 0) facing = dx < 0 ? -1 : 1;

    const prevCx = cx;
    const prevCy = cy;
    cx += dx;
    cy += dy;
    clampToPlayfield();
    applyBeeTransform();
    resolveDpadOverlap();
    checkItemCollisions();
    checkFlowerPollination();

    const moved = cx !== prevCx || cy !== prevCy;
    const steering = dirActive("up") || dirActive("down") || dirActive("left") || dirActive("right");
    if (moved && steering && now - lastMoveClickMs > 95) {
      lastMoveClickMs = now;
      playSfx("click.mp3");
    }

    requestAnimationFrame(tick);
  }

  function startLoop() {
    if (loopStarted) return;
    loopStarted = true;
    resetBeeToStart();
    lastT = performance.now();
    requestAnimationFrame(tick);
  }

  window.addEventListener(
    "keydown",
    (e) => {
      const dir = CODE_TO_DIR[e.code];
      if (!dir) return;
      e.preventDefault();
      keyboard[dir] = true;
    },
    { passive: false }
  );

  window.addEventListener("keyup", (e) => {
    const dir = CODE_TO_DIR[e.code];
    if (!dir) return;
    keyboard[dir] = false;
  });

  window.addEventListener("blur", () => {
    keyboard.up = keyboard.down = keyboard.left = keyboard.right = false;
  });

  dpad.querySelectorAll(".dpad__btn[data-dir]").forEach((btn) => {
    const dir = btn.dataset.dir;
    if (!Object.prototype.hasOwnProperty.call(padPressCount, dir)) return;

    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      padPressCount[dir] += 1;
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    });

    btn.addEventListener("pointerup", (e) => {
      padPressCount[dir] = Math.max(0, padPressCount[dir] - 1);
      try {
        btn.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    });

    btn.addEventListener("pointercancel", () => {
      padPressCount[dir] = 0;
    });
  });

  const ro = new ResizeObserver(() => {
    if (!loopStarted) return;
    clampToPlayfield();
    applyBeeTransform();
    resolveDpadOverlap();
  });
  ro.observe(playfield);
  ro.observe(bee);

  const scheduleStart =
    document.readyState === "complete"
      ? () => requestAnimationFrame(startLoop)
      : () => window.addEventListener("load", () => requestAnimationFrame(startLoop), { once: true });

  scheduleStart();
})();
