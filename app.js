/* ============================================================================
   Gesture-Controlled Particle Art
   Technologies: HTML, CSS, JavaScript, getUserMedia, MediaPipe Hands
   ----------------------------------------------------------------------------
   What this app does:
   - Uses your webcam to track your hand in real-time
   - Recognizes three gestures:
       1) Open palm → particles swarm and wander
       2) ✌ peace → particles rearrange to show text: "I LOVE YOU"
       3) 🫰 pinch (finger heart) → particles form a heart shape and show "❤️ Heart"
   - Smooth, fluid particle motion on a dark, minimal background
   - Beginner-readable, clearly commented code
   ========================================================================== */

/* ------------------------------
   Basic setup: canvas + webcam
--------------------------------*/
const video = document.getElementById('webcam');
const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const gestureLabel = document.getElementById('gesture');

// Resize the canvas to match the viewport
function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

/* ------------------------------
   Particle system (dots)
--------------------------------*/
class Particle {
  constructor(x, y, color) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.ax = 0;
    this.ay = 0;
    this.target = null; // {x, y} when forming shapes/text
    this.size = 2.0 + Math.random() * 1.5;
    this.baseColor = color || Particle.randomColor();
    this.color = this.baseColor;
    this.noiseSeed = Math.random() * 1000;
  }

  // Random pleasant color from a palette
  static randomColor() {
    const palette = [
      '#7dd3fc', '#a78bfa', '#f472b6', '#fca5a5',
      '#f59e0b', '#34d399', '#60a5fa'
    ];
    return palette[Math.floor(Math.random() * palette.length)];
  }

  // Gently move towards target (for text/heart formations)
  moveToTarget(dt) {
    if (!this.target) return;
    const stiffness = 10.0;     // spring strength
    const damping   = 0.85;     // velocity damping
    const dx = this.target.x - this.x;
    const dy = this.target.y - this.y;
    this.ax += dx * stiffness * dt;
    this.ay += dy * stiffness * dt;
    this.vx = (this.vx + this.ax) * damping;
    this.vy = (this.vy + this.ay) * damping;
    this.x += this.vx;
    this.y += this.vy;
    this.ax = 0;
    this.ay = 0;
  }

  // Wander behavior using simple time-based "noise"
  wander(time, dt) {
    const n = Math.sin(this.noiseSeed + time * 0.8) * Math.cos(this.noiseSeed * 0.5 + time * 1.1);
    const angle = n * Math.PI * 2;
    const speed = 0.6 + 0.8 * Math.abs(n);
    this.vx += Math.cos(angle) * speed * dt * 60;
    this.vy += Math.sin(angle) * speed * dt * 60;
    // Soft damping to keep motion smooth
    this.vx *= 0.96;
    this.vy *= 0.96;
    this.x += this.vx;
    this.y += this.vy;
    // Keep inside the screen by gently steering back
    const margin = 20;
    if (this.x < margin) this.vx += (margin - this.x) * 0.02;
    if (this.x > canvas.width - margin) this.vx -= (this.x - (canvas.width - margin)) * 0.02;
    if (this.y < margin) this.vy += (margin - this.y) * 0.02;
    if (this.y > canvas.height - margin) this.vy -= (this.y - (canvas.height - margin)) * 0.02;
  }

  draw(ctx) {
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Global particle manager
const particles = [];
const MAX_PARTICLES = 900; // enough to fill text nicely without killing performance

// Spawn particles randomly across the screen
function spawnParticles(count) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    particles.push(new Particle(x, y));
  }
}

/* ------------------------------------------
   Shape targets: text "I LOVE YOU" and heart
-------------------------------------------*/
// Create target points by drawing text on an offscreen canvas and sampling its pixels
function makeTextTargets(text, opts = {}) {
  const {
    fontSize = Math.min(160, Math.floor(canvas.width * 0.12)),
    step = 6, // sampling step in pixels
  } = opts;
  const off = document.createElement('canvas');
  off.width = canvas.width;
  off.height = canvas.height;
  const octx = off.getContext('2d');
  octx.clearRect(0, 0, off.width, off.height);
  octx.fillStyle = '#ffffff';
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';
  octx.font = `700 ${fontSize}px "Arial Black", Arial, Helvetica, sans-serif`;
  octx.fillText(text, off.width / 2, off.height / 2);
  const img = octx.getImageData(0, 0, off.width, off.height).data;
  const targets = [];
  for (let y = 0; y < off.height; y += step) {
    for (let x = 0; x < off.width; x += step) {
      const idx = (y * off.width + x) * 4 + 3; // alpha channel
      const a = img[idx];
      if (a > 0) {
        targets.push({ x, y });
      }
    }
  }
  return targets;
}

// Create heart shape targets using a parametric heart curve
function makeHeartTargets(opts = {}) {
  const {
    count = 800, // number of points along the curve/fill
    scale = Math.min(canvas.width, canvas.height) * 0.025,
  } = opts;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const pts = [];
  // Parametric heart curve (nice classic)
  // x = 16 sin^3(t), y = 13 cos(t) - 5 cos(2t) - 2 cos(3t) - cos(4t)
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2;
    const x = cx + scale * (16 * Math.pow(Math.sin(t), 3));
    const y = cy - scale * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    pts.push({ x, y });
  }
  // Lightly fill the inside by jittering around curve points for more density
  const filled = [];
  for (let p of pts) {
    for (let j = 0; j < 1; j++) {
      filled.push({
        x: p.x + (Math.random() - 0.5) * scale * 0.3,
        y: p.y + (Math.random() - 0.5) * scale * 0.3,
      });
    }
  }
  return filled.length > pts.length ? filled : pts;
}

// Assign targets to particles (add/remove particles if needed)
function assignTargets(targets) {
  const needed = Math.min(targets.length, MAX_PARTICLES);
  // Grow/shrink particle pool to match needed count
  if (particles.length < needed) {
    spawnParticles(needed - particles.length);
  } else if (particles.length > needed) {
    particles.length = needed;
  }
  // Map each particle to a target (one-to-one by index)
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const t = targets[Math.floor((i / particles.length) * targets.length)];
    p.target = { x: t.x, y: t.y };
  }
}

/* ------------------------------------
   Gesture detection helper functions
-------------------------------------*/
// Utility to compute bounding box and scale from landmarks
function bboxFromLandmarks(landmarks) {
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (const pt of landmarks) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const diag = Math.hypot(w, h);
  return { minX, minY, maxX, maxY, w, h, diag };
}

// Finger indices for MediaPipe Hands
const FINGER = {
  THUMB_TIP: 4, THUMB_IP: 3, THUMB_MCP: 2,
  INDEX_TIP: 8, INDEX_PIP: 6,
  MIDDLE_TIP: 12, MIDDLE_PIP: 10,
  RING_TIP: 16, RING_PIP: 14,
  PINKY_TIP: 20, PINKY_PIP: 18,
  WRIST: 0
};

// Check if a finger is "extended" (tip above PIP in image coords; y goes downward)
function isFingerExtended(landmarks, tip, pip, threshold = 0.02) {
  return landmarks[tip].y < landmarks[pip].y - threshold;
}

// Detect "open palm": all four fingers (index/middle/ring/pinky) extended
function isOpenPalm(landmarks) {
  const i = isFingerExtended(landmarks, FINGER.INDEX_TIP, FINGER.INDEX_PIP);
  const m = isFingerExtended(landmarks, FINGER.MIDDLE_TIP, FINGER.MIDDLE_PIP);
  const r = isFingerExtended(landmarks, FINGER.RING_TIP, FINGER.RING_PIP);
  const p = isFingerExtended(landmarks, FINGER.PINKY_TIP, FINGER.PINKY_PIP);
  return i && m && r && p;
}

// Detect "peace" ✌: index and middle extended, ring and pinky folded
function isPeace(landmarks) {
  const iUp = isFingerExtended(landmarks, FINGER.INDEX_TIP, FINGER.INDEX_PIP);
  const mUp = isFingerExtended(landmarks, FINGER.MIDDLE_TIP, FINGER.MIDDLE_PIP);
  const rUp = isFingerExtended(landmarks, FINGER.RING_TIP, FINGER.RING_PIP);
  const pUp = isFingerExtended(landmarks, FINGER.PINKY_TIP, FINGER.PINKY_PIP);
  return iUp && mUp && !rUp && !pUp;
}

// Detect finger-heart 🫰: pinch between index tip and thumb tip
function isFingerHeart(landmarks) {
  const bb = bboxFromLandmarks(landmarks);
  const tipIndex = landmarks[FINGER.INDEX_TIP];
  const tipThumb = landmarks[FINGER.THUMB_TIP];
  const d = Math.hypot(tipIndex.x - tipThumb.x, tipIndex.y - tipThumb.y);
  // Normalize by bounding box diagonal for scale invariance
  return d < Math.max(0.06, bb.diag * 0.25);
}

// Robust gesture decision (prioritize pinch → peace → open palm)
function classifyGesture(landmarks) {
  if (!landmarks) return 'NONE';
  if (isFingerHeart(landmarks)) return 'HEART';
  if (isPeace(landmarks)) return 'PEACE';
  if (isOpenPalm(landmarks)) return 'OPEN';
  return 'NONE';
}

/* ------------------------------------
   Gesture state & transitions
-------------------------------------*/
let currentGesture = 'NONE';
let stableCounter = 0;
let lastGesture = 'NONE';

// Color palette controller
let colorMode = 'cool'; // 'cool' | 'warm' | 'heart'
function setColors(mode) {
  colorMode = mode;
  for (const p of particles) {
    if (mode === 'cool') {
      p.color = ['#7dd3fc','#60a5fa','#a78bfa','#34d399'][Math.floor(Math.random()*4)];
    } else if (mode === 'warm') {
      p.color = ['#fb7185','#f472b6','#f59e0b','#fca5a5'][Math.floor(Math.random()*4)];
    } else {
      p.color = ['#ef4444','#f97316','#fb7185','#f43f5e'][Math.floor(Math.random()*4)];
    }
  }
}

function setGesture(gesture) {
  if (gesture !== lastGesture) {
    stableCounter = 0;
    lastGesture = gesture;
  } else {
    stableCounter++;
  }
  // Require a few consecutive frames to avoid flicker
  if (stableCounter < 5) return;
  if (gesture === currentGesture) return;
  currentGesture = gesture;
  gestureLabel.textContent = currentGesture;

  if (currentGesture === 'OPEN') {
    // Swarm mode: ensure many particles and free movement
    if (particles.length < MAX_PARTICLES) spawnParticles(MAX_PARTICLES - particles.length);
    for (const p of particles) p.target = null;
    setColors('cool');
  } else if (currentGesture === 'PEACE') {
    // Text mode: "I LOVE YOU"
    setColors('warm');
    const targets = makeTextTargets('I LOVE YOU', { step: 6 });
    assignTargets(targets);
  } else if (currentGesture === 'HEART') {
    // Heart mode
    setColors('heart');
    const targets = makeHeartTargets({ count: 900 });
    assignTargets(targets);
  } else {
    // NONE → fall back to gentle swarm
    for (const p of particles) p.target = null;
    setColors('cool');
  }
}

/* ------------------------------------
   Render loop
-------------------------------------*/
let lastTime = performance.now();
function draw() {
  const now = performance.now();
  const dt = Math.min(0.033, (now - lastTime) / 1000); // clamp dt for stability
  lastTime = now;
  // Subtle vignette background
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const grd = ctx.createRadialGradient(
    canvas.width * 0.5, canvas.height * 0.4, canvas.height * 0.1,
    canvas.width * 0.5, canvas.height * 0.5, Math.max(canvas.width, canvas.height) * 0.7
  );
  grd.addColorStop(0, '#0b0f14');
  grd.addColorStop(1, '#070a0f');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // If current gesture creates targets, move to them; otherwise wander
  const time = now * 0.001;
  for (const p of particles) {
    if (p.target) {
      p.moveToTarget(dt);
    } else {
      p.wander(time, dt);
    }
    p.draw(ctx);
  }

  // Overlay text when in HEART mode
  if (currentGesture === 'HEART') {
    ctx.fillStyle = '#e5e7eb';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${Math.floor(canvas.width * 0.035)}px "Segoe UI Emoji", Segoe UI, Arial`;
    ctx.fillText('❤️ Heart', canvas.width / 2, canvas.height * 0.15);
  }

  requestAnimationFrame(draw);
}

/* ------------------------------------
   Webcam + MediaPipe Hands
-------------------------------------*/
// Initialize MediaPipe Hands
const hands = new Hands({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
});
hands.setOptions({
  maxNumHands: 1,
  modelComplexity: 1,
  minDetectionConfidence: 0.6,
  minTrackingConfidence: 0.6,
});

// Receive results every frame and classify gesture
hands.onResults((results) => {
  const hand = results.multiHandLandmarks && results.multiHandLandmarks[0];
  const gesture = classifyGesture(hand);
  setGesture(gesture);
});

// Start webcam with getUserMedia and feed frames to MediaPipe
async function startWebcam() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    // Process frames with backpressure control (avoid overlapping sends)
    let processing = false;
    async function processFrame() {
      if (!processing) {
        processing = true;
        await hands.send({ image: video });
        processing = false;
      }
      requestAnimationFrame(processFrame);
    }
    processFrame();
  } catch (err) {
    console.error('Webcam error:', err);
    gestureLabel.textContent = 'Camera blocked';
  }
}

/* ------------------------------------
   Boot
-------------------------------------*/
// Initial particles for a pleasant idle state
spawnParticles(Math.floor(MAX_PARTICLES * 0.7));
setColors('cool');
draw();
startWebcam();
