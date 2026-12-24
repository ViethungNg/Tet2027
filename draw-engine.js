/**
 * ============================================================================
 * DRAW ENGINE – YEAR END PARTY TẾT 2027 | PMT CORP
 * - State Machine: IDLE | SPINNING | DECELERATING | RESULT
 * - Fair cryptographic uniform RNG (rejection sampling, zero modulo bias)
 * - Smooth requestAnimationFrame vertical slot-machine reels (no auto-stop)
 * - Web Audio API synthesized sound effects synchronized with reel velocity
 * - Gold confetti overlay (never obscures winner details)
 * ============================================================================
 */

const DrawState = Object.freeze({
  IDLE: "IDLE",
  SPINNING: "SPINNING",
  DECELERATING: "DECELERATING",
  RESULT: "RESULT"
});

/**
 * Pick a uniformly random integer in [0, maxExclusive) using Web Crypto
 * with rejection sampling so there is zero modulo bias.
 */
function pickUniformRandomIndex(maxExclusive) {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error("Không có ứng viên hợp lệ để quay thưởng.");
  }
  if (maxExclusive === 1) return 0;

  const uint32Max = 0x100000000; // 2^32
  const limit = uint32Max - (uint32Max % maxExclusive);
  const buffer = new Uint32Array(1);
  let value;
  do {
    window.crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);
  return value % maxExclusive;
}

/**
 * Sound engine using Web Audio API + syncing HTML <audio> mute state.
 */
const TetSoundEngine = (function () {
  const STORAGE_KEY = "tet2027_sound_enabled";
  let ctx = null;
  let enabled = true;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "false") enabled = false;
  } catch (e) {}

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function syncHtmlAudio() {
    ["audioSpin", "audioWin", "audioFinal"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.muted = !enabled;
    });
  }

  function updateToggleUI() {
    const btn = document.getElementById("soundToggleBtn");
    if (!btn) return;
    btn.classList.toggle("muted", !enabled);
    const label = btn.querySelector(".sound-label");
    if (label) label.textContent = enabled ? "Âm thanh: BẬT" : "Âm thanh: TẮT";
    const iconOn = btn.querySelector(".icon-sound-on");
    const iconOff = btn.querySelector(".icon-sound-off");
    if (iconOn) iconOn.style.display = enabled ? "block" : "none";
    if (iconOff) iconOff.style.display = enabled ? "none" : "block";
  }

  function setEnabled(val) {
    enabled = Boolean(val);
    try {
      localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch (e) {}
    syncHtmlAudio();
    updateToggleUI();
  }

  function toggle() {
    setEnabled(!enabled);
    if (enabled) playTick(1.1);
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  function playSpinStart() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.22);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  function playTick(pitchFactor = 1) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520 * pitchFactor, now);
    osc.frequency.exponentialRampToValueAtTime(240 * pitchFactor, now + 0.035);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function playReelStop(reelIndex = 0) {
    const c = ensureContext();
    if (!c) return;
    const freqs = [523.25, 659.25, 783.99, 987.77]; // C5, E5, G5, B5
    const freq = freqs[reelIndex % freqs.length];
    const now = c.currentTime;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  function playReelImpact(index) {
    const c = ensureContext();
    if (!c) return;
    // Hai nhịp trống ngắn, tăng nhẹ cao độ theo thứ tự ô.
    const now = c.currentTime;
    for (const beat of [0, 1]) {
      const start = now + beat * 0.145;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(235 + index * 14, start);
      osc.frequency.exponentialRampToValueAtTime(64 + index * 4, start + 0.095);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(beat ? 0.25 : 0.42, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.27);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(start);
      osc.stop(start + 0.28);
    }
  }

  function playWinFanfare() {
    const c = ensureContext();
    if (!c) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = c.currentTime;
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.095;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = idx === notes.length - 1 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  return {
    syncHtmlAudio,
    updateToggleUI,
    setEnabled,
    toggle,
    isEnabled,
    playSpinStart,
    playTick,
    playReelStop, playReelImpact,
    playWinFanfare
  };
})();

/**
 * Gold confetti + sparkle burst overlay for celebration.
 */
function launchGoldConfetti(durationMs = 4200) {
  const canvas = document.getElementById("fireworks");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  canvas.width = canvas.offsetWidth || window.innerWidth;
  canvas.height = canvas.offsetHeight || window.innerHeight;

  const colors = ["#D4AF37", "#F5DEAA", "#FFF7E8", "#C51D28", "#F0D06B"];
  const pieces = [];
  const count = 130;

  for (let i = 0; i < count; i++) {
    const fromLeft = i % 2 === 0;
    pieces.push({
      x: fromLeft ? Math.random() * canvas.width * 0.25 : canvas.width * (0.75 + Math.random() * 0.25),
      y: canvas.height * (0.2 + Math.random() * 0.35),
      vx: (fromLeft ? 1 : -1) * (3 + Math.random() * 7),
      vy: -(6 + Math.random() * 9),
      w: 6 + Math.random() * 8,
      h: 4 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.24,
      color: colors[i % colors.length],
      alpha: 1,
      gravity: 0.16 + Math.random() * 0.08
    });
  }

  const startTime = performance.now();
  let rafId = null;

  function frame(now) {
    const elapsed = now - startTime;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    let alive = 0;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.992;
      p.rot += p.vrot;
      if (elapsed > durationMs * 0.55) {
        p.alpha = Math.max(0, 1 - (elapsed - durationMs * 0.55) / (durationMs * 0.45));
      }
      if (p.alpha > 0.01 && p.y < canvas.height + 40) {
        alive++;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
    }

    if (alive > 0 && elapsed < durationMs) {
      rafId = requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      rafId = null;
    }
  }

  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(frame);
}

/**
 * Smooth vertical slot-machine reel controller powered by requestAnimationFrame.
 * Supports arbitrary reelCount & alphabet via REEL_SYSTEM_CONFIG.
 */
class SlotReelController {
  constructor(config) {
    this.reelCount = config.reelCount || 3;
    this.alphabet = config.alphabet || "0123456789";
    this.padChar = config.padChar || "0";
    this.baseSpeedPxPerSec = config.spinSpeedPxPerSec || 2600;
    this.rafId = null;
    this.lastFrameTime = 0;
    this.lastTickTime = 0;
    this.mode = "idle"; // "idle" | "spinning" | "decelerating"
    this.reels = [];
    this.decelResolve = null;
    this.initReels();
  }

  getCellHeight() {
    const val = getComputedStyle(document.documentElement)
      .getPropertyValue("--reel-cell-height")
      .trim();
    const parsed = parseFloat(val);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 180;
  }

  buildStrip(el, alphabet) {
    // Hai bản liên tiếp để cuộn qua cuối dải mà không bị hở.
    const strip = document.createDocumentFragment();
    for (const char of alphabet + alphabet) {
      const cell = document.createElement("div");
      cell.className = "reel-cell";
      cell.textContent = char;
      strip.append(cell);
    }
    el.replaceChildren(strip);
  }

  initReels(employees = []) {
    const prefixes = [new Set(), new Set()];
    for (const employee of employees) {
      const code = String(employee.maNv).padStart(this.reelCount, this.padChar);
      prefixes.forEach((set, i) => set.add(code[i]));
    }
    this.reels = [];
    for (let i = 0; i < this.reelCount; i++) {
      const el = document.getElementById(`reel${i}`);
      if (!el) continue;
      let alphabet = this.alphabet;
      if (prefixes[i]?.size) {
        const chars = [...prefixes[i]];
        for (let j = chars.length - 1; j > 0; j--) {
          const k = Math.floor(Math.random() * (j + 1));
          [chars[j], chars[k]] = [chars[k], chars[j]];
        }
        alphabet = chars.join("");
      }
      this.buildStrip(el, alphabet);
      el.style.transition = "none";
      el.style.transform = "translate3d(0, 0, 0)";

      this.reels.push({
        index: i, alphabet,
        el,
        windowEl: el.parentElement,
        offsetPx: 0,
        velocity: 0,
        stopped: true,
        decelStartTime: 0,
        decelDurationMs: 0,
        startOffsetPx: 0,
        targetOffsetPx: 0,
        targetChar: this.padChar
      });
    }
  }

  setStaticCode(code) {
    this.stopAnimation();
    this.mode = "idle";
    const cellH = this.getCellHeight();
    const chars = String(code).padStart(this.reelCount, this.padChar).split("");

    this.reels.forEach((r, idx) => {
      const charIdx = Math.max(0, r.alphabet.indexOf(chars[idx]));
      r.offsetPx = charIdx * cellH;
      r.windowEl?.classList.remove("reel-impact");
      r.velocity = 0;
      r.stopped = true;
      r.el.classList.remove("is-blurring");
      r.el.style.transform = `translate3d(0, ${-r.offsetPx}px, 0)`;
    });
  }

  startSpinning(employees = [], rampMs = 1800) {
    this.stopAnimation();
    this.initReels(employees);
    this.mode = "spinning";
    this.lastFrameTime = this.spinStartedAt = performance.now();
    this.rampMs = Math.max(1, rampMs);
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.lastTickTime = 0;

    // Slight staggered velocity variation so reels look organic & lively
    this.reels.forEach((r, i) => {
      r.stopped = false;
      r.windowEl?.classList.remove("reel-impact");
      r.velocity = this.baseSpeedPxPerSec * (1 + i * 0.06);
      r.el.classList.remove("is-blurring");
    });

    TetSoundEngine.playSpinStart();
    this.rafId = requestAnimationFrame((t) => this.tick(t));
  }

  stopToCode(targetCode, options = {}) {
    if (this.mode !== "spinning") {
      return Promise.resolve();
    }

    const cellH = this.getCellHeight();

    this.reelImpact = !!options.reelImpact;
    const duration = options.slowDownTime ?? 5000;
    const gap = options.stopDelay ?? 1200;
    const now = performance.now();
    const chars = String(targetCode).padStart(this.reelCount, this.padChar).split("");

    // Chỉ chọn ô cho hiệu ứng sau khi đã xác định mã trúng thưởng.
    let reverseIndex = -1;
    if (options.reelReverse && Math.random() < 0.4) {
      const digits = this.reels.filter(r => r.index >= 1 && r.index <= 5 && r.alphabet === this.alphabet && /^[0-9]$/.test(chars[r.index]));
      if (digits.length) reverseIndex = digits[Math.floor(Math.random() * digits.length)].index;
    }
    this.mode = "decelerating";

    this.reels.forEach((r, i) => {
      r.targetChar = chars[i] || this.padChar;
      r.decelStartTime = now + i * (duration + gap);
      r.decelDurationMs = duration;
      r.reverseMs = i === reverseIndex ? Math.min(1150, duration * 0.38) : 0;
      r.waitingToBrake = true;
      r.stopped = false;
    });

    return new Promise((resolve) => {
      this.decelResolve = resolve;
    });
  }

  easeOutQuint(t) {
    return 1 - Math.pow(1 - t, 5);
  }

  tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    const cellH = this.getCellHeight();

    let activeCount = 0;
    let maxVelocityRatio = 0;

    if (this.mode === "spinning") {
      activeCount = this.reels.length;
      const ramp = Math.max(0, Math.min(1, (now-this.spinStartedAt)/this.rampMs));
      maxVelocityRatio = 0.035 + 0.965 * ramp * ramp * (3 - 2 * ramp);
      for (let i = 0; i < this.reels.length; i++) {
        const r = this.reels[i];
        const loopHeight = r.alphabet.length * cellH;
        r.el.classList.toggle("is-blurring", maxVelocityRatio > 0.45);
        r.offsetPx = (r.offsetPx + r.velocity * maxVelocityRatio * dt) % loopHeight;
        r.el.style.transform = `translate3d(0, ${-r.offsetPx}px, 0)`;
      }
    } else if (this.mode === "decelerating") {
      for (let i = 0; i < this.reels.length; i++) {
        const r = this.reels[i];
        const loopHeight = r.alphabet.length * cellH;
        if (r.stopped) continue;

        const elapsed = now - r.decelStartTime;
        if (elapsed < 0) {
          // Các ô chưa đến lượt vẫn quay đều, kể cả lúc chờ giữa hai ô.
          r.offsetPx = (r.offsetPx + r.velocity * dt) % loopHeight;
          r.el.style.transform = `translate3d(0, ${-r.offsetPx}px, 0)`;
          activeCount++;
          maxVelocityRatio = 1;
          continue;
        }
        if (r.waitingToBrake) {
          r.waitingToBrake = false;
          const index = Math.max(0, r.alphabet.indexOf(r.targetChar));
          for (const offset of [0, r.alphabet.length]) {
            r.el.children[offset + index].textContent = r.targetChar;
            if (r.reverseMs) {
              // Sau số 9 phải là 0, kể cả khi lần trước ô này từng hiện chữ.
              const next = (index + 1) % r.alphabet.length;
              r.el.children[offset + next].textContent = r.alphabet[next];
            }
          }
          r.startOffsetPx = r.offsetPx;
          let distance = index * cellH - r.startOffsetPx;
          if (distance <= 0) distance += loopHeight;
          if (r.reverseMs) distance += cellH;
          const ideal = r.velocity * (r.decelDurationMs - r.reverseMs) / 5000;
          distance += Math.max(0, Math.round((ideal-distance)/loopHeight)) * loopHeight;
          r.targetOffsetPx = r.startOffsetPx + distance;
        }
        const progress = Math.min(1, elapsed / r.decelDurationMs);
        const forwardMs = r.decelDurationMs - r.reverseMs;
        const eased = this.easeOutQuint(Math.min(1, elapsed / forwardMs));
        let currentPos = r.startOffsetPx + (r.targetOffsetPx - r.startOffsetPx) * eased;
        if (r.reverseMs && elapsed > forwardMs) {
          // Chờ ô gần đứng yên, nhích lên nhẹ rồi lùi đúng một số trước khi khóa.
          const t = Math.min(1, (elapsed - forwardMs) / r.reverseMs);
          // Giữ số mồi, hẩy lên, lùi một nấc rồi nhún nhẹ khi chạm đích.
          const slide = Math.min(1, Math.max(0, (t - 0.38) / 0.50));
          const lift = t > 0.22 && t < 0.38 ? 0.055 * Math.sin(Math.PI * (t-0.22)/0.16) ** 2 : 0;
          const settle = t > 0.88 ? 0.026 * Math.sin(Math.PI * (t-0.88)/0.12) ** 2 : 0;
          currentPos += cellH * (lift - slide * slide * (3 - 2 * slide) - settle);
          if (r.windowEl && !this.reduceMotion && t > 0.30) {
            const phase = (t - 0.30) / 0.70;
            const wobble = Math.sin(phase * Math.PI * 6) * Math.sin(phase * Math.PI) * (1-phase);
            r.windowEl.style.translate = (wobble * 7)+'px 0';
            r.windowEl.style.rotate = (wobble * 3)+'deg';
          }
        }
        const wrappedPos = ((currentPos % loopHeight) + loopHeight) % loopHeight;
        r.offsetPx = wrappedPos;
        r.el.style.transform = `translate3d(0, ${-wrappedPos}px, 0)`;

        // Remove blur smoothly as reel slows down
        if (progress > 0.45) {
          r.el.classList.remove("is-blurring");
        }

        const velRatio = Math.max(0, 1 - progress);
        if (velRatio > maxVelocityRatio) maxVelocityRatio = velRatio;

        if (progress >= 1) {
          r.stopped = true;
          this.clearWobble(r);
          const exactIdx = Math.max(0, r.alphabet.indexOf(r.targetChar));
          const exactY = exactIdx * cellH;
          r.offsetPx = exactY;
          r.el.style.transform = `translate3d(0, ${-exactY}px, 0)`;
          r.el.classList.remove("is-blurring");

          // Subtle gold flash when each reel locks
          if (r.windowEl) {
            r.windowEl.classList.remove("stopping");
            void r.windowEl.offsetWidth;
            r.windowEl.classList.add(this.reelImpact ? "reel-impact" : "stopping");
            setTimeout(() => r.windowEl.classList.remove("stopping"), 520);
          }

          if (this.reelImpact) TetSoundEngine.playReelImpact(i);
          else TetSoundEngine.playReelStop(i);
        } else {
          activeCount++;
        }
      }
    }

    // Rhythmic tick sound synchronized to current speed
    if (activeCount > 0) {
      const tickIntervalMs = this.mode === "spinning"
        ? 78 + (1 - maxVelocityRatio) * 215
        : 85 + (1 - maxVelocityRatio) * 320;
      if (now - this.lastTickTime >= tickIntervalMs) {
        this.lastTickTime = now;
        TetSoundEngine.playTick(0.85 + maxVelocityRatio * 0.35);
      }
      this.rafId = requestAnimationFrame((t) => this.tick(t));
    } else {
      this.rafId = null;
      const done = this.decelResolve;
      this.decelResolve = null;
      this.mode = "idle";
      if (typeof done === "function") done();
    }
  }

  pauseTurn() {
    if (this.rafId === null) return;
    cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.pausedAt = performance.now();
  }

  resumeTurn() {
    if (this.pausedAt == null) return;
    const now = performance.now();
    if (this.mode === 'spinning') this.spinStartedAt += now - this.pausedAt;
    for (const reel of this.reels) reel.decelStartTime += now - this.pausedAt;
    this.lastFrameTime = now;
    this.pausedAt = null;
    this.rafId = requestAnimationFrame(t => this.tick(t));
  }

  cancelTurn() {
    const done = this.decelResolve;
    this.stopAnimation();
    this.mode = 'idle';
    done?.();
  }

  clearWobble(reel) {
    if (!reel.windowEl || !reel.reverseMs) return;
    reel.windowEl.style.removeProperty('translate');
    reel.windowEl.style.removeProperty('rotate');
  }

  stopAnimation() {
    this.pausedAt = null;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.decelResolve = null;
    this.reels.forEach((r) => {
      this.clearWobble(r);
      r.el.classList.remove("is-blurring");
    });
  }
}

window.DrawState = DrawState;
window.pickUniformRandomIndex = pickUniformRandomIndex;
window.TetSoundEngine = TetSoundEngine;
window.launchGoldConfetti = launchGoldConfetti;
window.SlotReelController = SlotReelController;







