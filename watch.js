// The watch, drawn live: the app's own map images, moving with the walk.
import { clamp, mix, smooth, hillColour, hhmm, distance, elapsed, mercator, metresPerWorld, START, SUNSET, DARK } from './walk.js';

const ZOOM = 2 ** 15, TILE = 512, WIDE = 205, TALL = 251;
const ARROWS = [[/^left|sharp left/i, 'M19 13H9a4 4 0 0 0-4 4v4M14 8l5 5-5 5'], [/^right|sharp right/i, 'M5 13h10a4 4 0 0 1 4 4v4M10 8l-5 5 5 5'], [/left/i, 'M18 18 7 7M7 15V7h8'], [/right/i, 'M6 18 17 7M9 7h8v8'], [/round/i, 'M7 20V9a5 5 0 0 1 10 0v6M13 12l4 4 4-4']];
const icon = (d, w = 2.6) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// Left points left: the drawing above is of the way the arrow bends.
const arrowFor = text => { const i = ARROWS.findIndex(([m]) => m.test(text)); const d = ARROWS[i < 0 ? 2 : i][1]; return `<span class="${i === 0 ? 'flip' : i === 1 ? 'flip' : ''}">${icon(d)}</span>`; };
const UP = icon('M7 17 17 7M9 7h8v8'), FLAG = icon('M6 21V4h12l-3 4 3 4H6', 2.4), BACK = icon('M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2'), WARN = icon('M12 4 3 20h18L12 4zM12 10v5', 2.4);

export class Watch {
  constructor(root, walk, onReady) {
    this.root = root; this.walk = walk; this.tiles = new Map(); this.onReady = onReady;
    this.canvas = root.querySelector('canvas'); this.c = this.canvas.getContext('2d');
    const q = s => root.querySelector(s);
    this.el = { time: q('.w-time'), dist: q('.w-dist'), clock: q('.w-clock'), turn: q('.w-turn'), smart: q('.w-smart'), climb: q('.w-climb'), climbText: q('.w-climb p'), climbPath: q('.w-climb .fill'), climbLine: q('.w-climb .edge'), climbDot: q('.w-climb i'), outlook: q('.w-outlook'), summary: q('.w-summary') };
    this.points = walk.route.map(p => mercator(p[0], p[1]).map(v => v * ZOOM));
    this.colours = walk.route.map((_, i) => `rgb(${hillColour(walk.slope(i / walk.n)).map(Math.round)})`);
    this.scale = metresPerWorld(46.504) / ZOOM / TILE; // metres for each point on the screen
    this.drawClimb(); this.drawTrack();
  }

  drawClimb() {
    const w = this.walk, a = w.foot, b = w.top, low = w.heights[a] - 12, high = w.heights[b] + 8, pts = [];
    this.climbSpot = i => [clamp((i - a) / (b - a)) * 176, 40 - (w.at(w.heights, i / w.n) - low) / (high - low) * 36];
    for (let i = a; i <= b; i += 2) pts.push(this.climbSpot(i).map(v => v.toFixed(1)).join(' '));
    this.el.climbLine.setAttribute('d', 'M' + pts.join('L'));
    this.el.climbPath.setAttribute('d', 'M' + pts.join('L') + 'L176 44L0 44Z');
  }

  drawTrack() {
    const xs = this.points.map(p => p[0]), ys = this.points.map(p => p[1]), l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys), k = Math.min(164 / (r - l), 58 / (b - t));
    this.root.querySelector('.w-track').setAttribute('d', 'M' + this.points.filter((_, i) => i % 3 === 0).map(p => `${((p[0] - (l + r) / 2) * k + 88).toFixed(1)} ${((p[1] - (t + b) / 2) * k + 36).toFixed(1)}`).join('L') + 'Z');
  }

  tile(x, y) {
    const key = `${x}_${y}`;
    if (!this.tiles.has(key)) {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => { image.ready = true; this.onReady(); };
      image.src = new URL(`tiles/${key}.webp`, import.meta.url);
      this.tiles.set(key, image);
    }
    const image = this.tiles.get(key);
    return image.ready ? image : null;
  }

  /** Where you are, `off` metres to the right of the route. */
  spot(t, off) {
    const x = clamp(t) * this.walk.n, i = Math.min(Math.floor(x), this.walk.n - 1), a = this.points[i], b = this.points[i + 1], f = x - i;
    const p = [mix(a[0], b[0], f), mix(a[1], b[1], f)], [u, v] = [this.points[Math.max(i - 4, 0)], this.points[Math.min(i + 5, this.walk.n)]];
    const angle = Math.atan2(v[1] - u[1], v[0] - u[0]);
    if (off) { const m = off / this.scale / TILE; p[0] += Math.cos(angle + Math.PI / 2) * m; p[1] += Math.sin(angle + Math.PI / 2) * m; }
    return { p, angle };
  }

  draw(s) {
    const { c, canvas, walk } = this, wide = canvas.clientWidth, k = Math.min(devicePixelRatio || 1, 2) * wide / WIDE, W = Math.round(WIDE * k), H = Math.round(TALL * k);
    if (!wide) return;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const { p, angle } = this.spot(s.t, s.off), n = walk.n;
    if (this.angle === undefined || s.jumps) this.angle = angle;
    let turn = (angle - this.angle) % (2 * Math.PI); if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI;
    this.angle += turn * 0.16; this.isSettled = Math.abs(turn) < 0.01;
    c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = '#e4ecd4'; c.fillRect(0, 0, WIDE, TALL);
    const left = p[0] - WIDE / 2 / TILE, top = p[1] - (TALL / 2 + 4) / TILE, at = q => [(q[0] - left) * TILE, (q[1] - top) * TILE];
    c.imageSmoothingQuality = 'high';
    for (let x = Math.floor(left); x <= Math.floor(left + WIDE / TILE); x++) for (let y = Math.floor(top); y <= Math.floor(top + TALL / TILE); y++) {
      const image = this.tile(x, y); if (image) c.drawImage(image, (x - left) * TILE, (y - top) * TILE, TILE + 0.4, TILE + 0.4);
    }
    // The route, coloured by its hills, then where you've been.
    const here = clamp(s.t) * n, near = []; c.lineCap = c.lineJoin = 'round';
    const shown = q => q[0] > -60 && q[1] > -60 && q[0] < WIDE + 60 && q[1] < TALL + 60;
    for (let i = 0; i < n; i++) { const a = at(this.points[i]), b = at(this.points[i + 1]); if (shown(a) || shown(b)) near.push([i, a, b]); }
    c.strokeStyle = '#fff'; c.lineWidth = 9.5; c.beginPath(); for (const [, a, b] of near) { c.moveTo(...a); c.lineTo(...b); } c.stroke();
    c.lineWidth = 6.5; for (const [i, a, b] of near) { c.strokeStyle = this.colours[i]; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); }
    c.strokeStyle = '#fff'; c.lineWidth = 1.6;
    for (const [i, a, b] of near) if (i % 5 === 2) { const g = Math.atan2(b[1] - a[1], b[0] - a[0]); c.save(); c.translate(...a); c.rotate(g); c.beginPath(); c.moveTo(-1.4, -2.2); c.lineTo(1, 0); c.lineTo(-1.4, 2.2); c.stroke(); c.restore(); }
    for (let i = Math.floor(here), gone = 0; i >= 0 && i > here - 40; i--) {
      const a = at(i + 1 > here ? this.spot(s.t, 0).p : this.points[i + 1]), b = at(this.points[i]), length = Math.hypot(a[0] - b[0], a[1] - b[1]);
      for (; gone < length; gone += 9) { const f = gone / length, q = [mix(a[0], b[0], f), mix(a[1], b[1], f)]; if (shown(q)) { c.beginPath(); c.arc(...q, 2.6, 0, 7); c.fillStyle = '#ff8a3d'; c.fill(); c.strokeStyle = '#1b2058'; c.lineWidth = 0.8; c.stroke(); } }
      gone -= length;
    }
    const me = at(p);
    if (Math.abs(s.off) > 25) {
      const back = at(this.spot(s.t + 0.006, 0).p); c.setLineDash([0.1, 6.5]); c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath(); c.moveTo(...me); c.lineTo(...back); c.stroke();
      c.strokeStyle = '#141b3c'; c.lineWidth = 3.6; c.beginPath(); c.moveTo(...me); c.lineTo(...back); c.stroke(); c.setLineDash([]);
    }
    c.save(); c.translate(...me); c.rotate(this.angle + Math.PI / 2 + (Math.abs(s.off) > 25 ? -0.5 : 0)); c.beginPath(); c.moveTo(0, -14); c.lineTo(10, 11); c.lineTo(0, 5.5); c.lineTo(-10, 11); c.closePath();
    c.fillStyle = '#ff8a3d'; c.strokeStyle = '#fff'; c.lineWidth = 2.6; c.shadowColor = '#0004'; c.shadowBlur = 5; c.stroke(); c.shadowColor = 'transparent'; c.fill(); c.restore();
    this.text(s);
  }

  set(el, name, value) { if (el[name] !== value) el[name] = value; }

  text(s) {
    const { el, walk } = this, metres = s.t * walk.metres, i = s.t * walk.n, clock = walk.clock(s.t);
    this.set(el.time, 'textContent', elapsed(clock - START)); this.set(el.dist, 'textContent', distance(metres)); this.set(el.clock, 'textContent', hhmm(clock));
    this.root.classList.toggle('no-signal', s.noSignal);
    const isOff = Math.abs(s.off) > 40, turn = walk.nextTurn(s.t), isClimbing = i > walk.foot && i < walk.top - 2 && !(turn && turn.distance < 60);
    const badge = isOff ? { text: 'Turn round', near: 'Now' } : turn && turn.distance < 300 ? { text: turn.text, near: turn.distance < 14 ? 'Now' : `${Math.max(Math.round(turn.distance / 10), 1) * 10} m` } : null;
    el.turn.classList.toggle('on', !!badge); if (badge) this.set(el.turn, 'innerHTML', arrowFor(badge.text) + badge.near);
    el.climb.classList.toggle('on', isClimbing && !isOff); this.root.classList.toggle('climbing', isClimbing && !isOff);
    if (isClimbing) {
      const [x, y] = this.climbSpot(i), left = (walk.top - i) / walk.n * walk.metres, up = walk.heights[walk.top] - walk.at(walk.heights, s.t);
      this.set(el.climbText, 'innerHTML', `<b>${UP}${Math.round(up)} m</b> ${distance(left)} <span>${Math.round(up / Math.max(left, 1) * 100)}%</span>`);
      el.climbDot.style.transform = `translate(calc(${x.toFixed(1)} * var(--pt)), calc(${y.toFixed(1)} * var(--pt)))`;
    }
    el.smart.classList.toggle('on', !isClimbing || isOff); el.smart.classList.toggle('warn', isOff);
    this.set(el.smart, 'innerHTML', isOff ? `${WARN}${Math.round(Math.abs(s.off))} m` : `${FLAG}${distance(walk.metres - metres)}`);
    el.outlook.classList.toggle('on', s.sheet === 'outlook'); el.summary.classList.toggle('on', s.sheet === 'summary');
    if (s.sheet === 'outlook') {
      const finish = walk.finish(), spare = SUNSET - finish, from = clock - 25, span = DARK + 25 - from, x = m => (m - from) / span * 100;
      const strip = el.outlook.querySelector('.strip');
      strip.style.background = `linear-gradient(90deg,#6fb0de 0 ${x(SUNSET) - 22}%,#ff9a5a ${x(SUNSET)}%,#1b2058 ${x(DARK)}%)`;
      strip.style.setProperty('--now', `${x(clock)}%`); strip.style.setProperty('--end', `${x(finish)}%`);
      this.set(el.outlook.querySelector('strong'), 'textContent', `Yes, with ${Math.round(spare)} min to spare`);
      this.set(el.outlook.querySelector('.finish'), 'textContent', hhmm(finish));
    }
  }
}
