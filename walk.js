// The walk itself: where it goes, how high, and what the time is at each point.
export const HILL = [[-0.16, 0x10a15f], [-0.05, 0x17bfa6], [-0.015, 0x3f83f8], [0.015, 0x3f83f8], [0.05, 0xc058e0], [0.1, 0xf0468c], [0.18, 0xe5262f]];
const parts = v => [v >> 16 & 255, v >> 8 & 255, v & 255];

/** The app's colour for a slope: pink to red uphill, blue on the level, green downhill. */
export function hillColour(slope) {
  let i = HILL.findIndex(s => slope < s[0]);
  if (i < 0) return parts(HILL[HILL.length - 1][1]);
  if (i === 0) return parts(HILL[0][1]);
  const [a, b] = [HILL[i - 1], HILL[i]], f = (slope - a[0]) / (b[0] - a[0]), p = parts(a[1]), q = parts(b[1]);
  return p.map((v, k) => v + (q[k] - v) * f);
}

export const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
export const mix = (a, b, f) => a + (b - a) * f;
export const smooth = (a, b, v) => { const f = clamp((v - a) / (b - a)); return f * f * (3 - 2 * f); };

export const START = 15 * 60 + 35, SUNSET = 19 * 60 + 6, DARK = 19 * 60 + 36;
const REST = { at: 0.482, minutes: 30 }, MOVING = 160;

export class Walk {
  constructor(data) {
    this.metres = data.metres;
    this.bounds = data.bounds;
    this.size = data.size;
    this.route = data.route;
    this.water = data.water;
    this.turns = data.turns.map(t => ({ at: t.at, text: t.text }));
    const n = this.n = data.route.length - 1, h = data.route.map(p => p[2]);
    // Evened out, as GPS and paths wobble more than the ground does.
    this.heights = h.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(i - 2, 0); k <= Math.min(i + 2, n); k++) { s += h[k]; c++; } return s / c; });
    // Where the climbing is over, though the path may wander a little higher after that.
    const most = Math.max(...this.heights); this.top = this.heights.findIndex(v => v > most - 18);
    // Naismith's rule: 600 m up takes as long as 5 km along.
    const step = this.metres / n;
    let effort = 0, up = 0, down = 0, level = this.heights[0];
    this.effort = [0]; this.ascent = [0]; this.descent = [0];
    for (let i = 1; i <= n; i++) {
      const rise = this.heights[i] - this.heights[i - 1];
      effort += step + Math.max(rise, 0) * 5000 / 600;
      // Wobbles under 3 metres don't count as climbing, the same as in the app.
      const moved = this.heights[i] - level; if (Math.abs(moved) >= 3) { up += Math.max(moved, 0); down += Math.max(-moved, 0); level = this.heights[i]; }
      this.effort.push(effort); this.ascent.push(up); this.descent.push(down);
    }
    // Where the long climb begins.
    this.foot = 0;
    for (let i = this.top; i > 0; i--) if (this.heights[i] < this.heights[0] + 14) { this.foot = i; break; }
  }

  at(list, t) {
    const x = clamp(t) * this.n, i = Math.min(Math.floor(x), this.n - 1), f = x - i;
    return mix(list[i], list[i + 1], f);
  }

  place(t) {
    const x = clamp(t) * this.n, i = Math.min(Math.floor(x), this.n - 1), f = x - i, a = this.route[i], b = this.route[i + 1];
    return [mix(a[0], b[0], f), mix(a[1], b[1], f), this.at(this.heights, t)];
  }

  slope(t) {
    const d = 50 / this.metres, a = clamp(t - d), b = clamp(t + d);
    return (this.at(this.heights, b) - this.at(this.heights, a)) / ((b - a) * this.metres);
  }

  /** Minutes since midnight. */
  clock(t) { return START + this.at(this.effort, t) / this.effort[this.n] * MOVING + smooth(REST.at - 0.004, REST.at + 0.004, t) * REST.minutes; }
  finish() { return START + MOVING + REST.minutes; }

  nextTurn(t) {
    const from = t * this.metres;
    const turn = this.turns.find(k => k.at > from - 10);
    return turn && { text: turn.text, distance: Math.max(turn.at - from, 0) };
  }
}

export const hhmm = m => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
export const distance = m => m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2)} km`;
export const elapsed = minutes => { const s = Math.floor(minutes * 60); return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const R = 40075016.686;
/** Web Mercator, from 0 to 1. */
export const mercator = (lon, lat) => { const s = Math.sin(lat * Math.PI / 180); return [lon / 360 + 0.5, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; };
export const metresPerWorld = lat => R * Math.cos(lat * Math.PI / 180);
