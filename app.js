import { Walk, clamp, mix, smooth, distance, elapsed, START } from './walk.js';
import { Terrain } from './terrain.js';
import { Watch } from './watch.js';
import { designer } from './designer.js';

const $ = s => document.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)');
designer($('.yours'));

// Where the camera is at each chapter: which way it looks, how far off and how steeply, and how much of the whole ridge it keeps in view.
const WIDE_VIEWS = [
  { azimuth: -28, distance: 5.6, pitch: 11, whole: 1, shift: [-0.08, -0.5] },
  { azimuth: -62, distance: 2.5, pitch: 19, whole: 0.1, shift: [0.12, -0.34] },
  { azimuth: -38, distance: 2.7, pitch: 15, whole: 0.15, shift: [0.0, -0.3] },
  { azimuth: 38, distance: 2.6, pitch: 15, whole: 0.12, shift: [-0.04, -0.3] },
  { azimuth: 64, distance: 1.9, pitch: 26, whole: 0, shift: [0.0, -0.22] },
  { azimuth: 214, distance: 2.7, pitch: 12, whole: 0.12, shift: [0.02, -0.38] },
  { azimuth: 238, distance: 4.4, pitch: 12, whole: 0.45, shift: [0.05, -0.36] },
  { azimuth: 262, distance: 5.6, pitch: 9, whole: 0.8, shift: [0.05, -0.5] },
];
const PLACES = [['Mam Tor', '517 m', -1.8098, 53.3492], ['Lose Hill', '476 m', -1.7712, 53.36415], ['Back Tor', '', -1.7864, 53.3601], ['Hollins Cross', '', -1.7965, 53.3573], ['Castleton', '', -1.7752, 53.3432], ['Edale', '', -1.8165, 53.3702]];

const [data, raw] = await Promise.all([fetch('data/walk.json').then(r => r.json()), fetch('data/ridge.bin').then(r => r.arrayBuffer())]);
const walk = new Walk(data), day = $('#day'), chapters = [...document.querySelectorAll('.chapter')], stops = [...chapters.map(c => +c.dataset.t), 1];
let ground = null, wanted = true;
const watch = new Watch($('#watch'), walk, () => { wanted = true; });
try { ground = new Terrain($('#ground'), walk, new Uint16Array(raw)); } catch (e) { document.body.classList.add('no-ground'); console.info('Without the 3D ground:', e.message); }

// The summary's figures come from the walk too.
const moving = walk.finish() - START, put = (n, v) => { document.querySelector(`[data-${n}]`).textContent = v; }, pace = Math.round(moving * 60 / (walk.metres / 1000));
put('moving', elapsed(moving)); put('distance', distance(walk.metres)); put('climb', `${Math.round(walk.ascent[walk.n])} m`); put('descent', `${Math.round(walk.descent[walk.n])} m`); put('pace', `${Math.floor(pace / 60)}:${String(pace % 60).padStart(2, '0')}`);

// The ridge along the bottom, which is also the way round the page.
{
  const svg = $('#ridge svg'), low = Math.min(...walk.heights) - 25, high = Math.max(...walk.heights);
  svg.setAttribute('viewBox', '0 0 1000 100');
  const d = 'M0 100L' + walk.heights.map((h, i) => `${(i / walk.n * 1000).toFixed(1)} ${(100 - (h - low) / (high - low) * 100).toFixed(1)}`).join('L') + 'L1000 100Z';
  svg.querySelectorAll('.hill').forEach(p => p.setAttribute('d', d));
  $('#ridge ol').innerHTML = chapters.slice(1).map(c => `<li style="left:${c.dataset.t * 100}%"><a href="#${c.id}">${c.dataset.name}</a></li>`).join('');
}
const links = [...document.querySelectorAll('#ridge a')], bar = $('#gone rect'), labels = ground ? PLACES.map(([name, height, lon, lat]) => {
  const el = document.createElement('span'); el.innerHTML = name + (height && `<i>${height}</i>`); $('#places').append(el);
  return { el, at: ground.world(lon, lat, 22) };
}) : [];

let tops = [];
const measure = () => { tops = [...chapters, document.querySelector('.after')].map(c => c.getBoundingClientRect().top + scrollY - (c.classList.contains('hero') ? 0 : innerHeight * 0.12)); wanted = true; };
addEventListener('resize', measure); measure(); document.fonts?.ready.then(measure);
addEventListener('scroll', () => { wanted = true; }, { passive: true });
still.addEventListener('change', () => { wanted = true; });

/** How far through the chapters the page is: 2.5 is halfway from the second to the third. */
function reading() {
  const y = scrollY; let i = tops.findLastIndex(t => y >= t); if (i < 0) return 0;
  if (i >= tops.length - 1) return tops.length - 1;
  return i + clamp((y - tops[i]) / (tops[i + 1] - tops[i]));
}

/** Rests at each chapter while it's read, then walks on to the next. */
const rest = f => smooth(0.34, 1, f);
const between = (list, s) => { const i = Math.min(Math.floor(s), list.length - 2), f = rest(s - i); return [list[i], list[i + 1], f]; };

let now = null, past = -1, frame = 0;
function draw() {
  requestAnimationFrame(draw);
  const goal = still.matches ? Math.round(reading() * 1) : reading();
  if (now === null) now = goal;
  const gap = goal - now;
  // A long jump, such as from a link, goes straight there.
  now = Math.abs(gap) > 1.6 || still.matches ? goal : now + gap * 0.13;
  if (Math.abs(goal - now) < 0.0004) now = goal;
  if (!wanted && now === past && watch.isSettled) return;
  if (day.getBoundingClientRect().bottom < -80) { document.querySelector('.top').style.setProperty('--page-ink', '#f6f3ff'); return; }
  wanted = false; past = now;

  const s = now, [ta, tb, tf] = between(stops, s), t = mix(ta, tb, tf), [va, vb, vf] = between(WIDE_VIEWS, s);
  const near = 1 - clamp(Math.abs(s - 4) * 2.2 - 0.35), off = 128 * near * near * (3 - 2 * near);
  const sheet = s > 5.72 ? 'summary' : s > 4.8 && s < 5.45 ? 'outlook' : '';
  const hour = s >= 6 ? mix(walk.finish() / 60, 17.2, smooth(6.15, 7, s)) : walk.clock(t) / 60;
  watch.draw({ t, off, sheet, noSignal: s > 2.7, jumps: still.matches });

  const isDusk = hour > 16.05; day.classList.toggle('dusk', isDusk);
  document.querySelector('.top').style.setProperty('--page-ink', isDusk || day.getBoundingClientRect().bottom < 60 ? '#f6f3ff' : '#121a3d');
  document.body.classList.toggle('low-sun', hour > 14.7);
  bar.setAttribute('width', t * 1000);
  const current = clamp(Math.round(s), 0, 6); links.forEach((a, i) => { if (i + 1 === current) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  if (!ground) return;

  const isTall = innerWidth <= 820, view = {}; for (const k of ['azimuth', 'distance', 'pitch', 'whole']) view[k] = mix(va[k], vb[k], vf);
  view.shift = isTall ? [0, mix(-0.34, 0.02, clamp(s))] : va.shift.map((v, i) => mix(v, vb.shift[i], vf));
  if (isTall) { view.distance *= 1.25; view.pitch += 5; }
  else if (innerHeight < 720) view.shift[1] -= 0.09;
  // Follows a smoothed version of the walk, so that the camera doesn't jump about with the path.
  let sum = [0, 0, 0], count = 0;
  for (let k = -8; k <= 8; k++) { const p = walk.place(clamp(t + k * 0.004)), w = ground.world(p[0], p[1]); sum = sum.map((v, i) => v + w[i]); count++; }
  const middle = ground.world(-1.792, 53.3535); middle[1] = 0.42;
  view.target = sum.map((v, i) => mix(v / count, middle[i], view.whole));
  ground.draw(view, hour, t);

  // You, a little off the path if you've gone wrong.
  const p = walk.place(t), side = walk.place(clamp(t + 0.004)), q = walk.place(clamp(t - 0.004)), dx = (side[0] - q[0]) * 66.4, dy = (side[1] - q[1]) * 111.2, l = Math.hypot(dx, dy) || 1;
  const spot = ground.project(ground.world(p[0] + dy / l * off / 66400, p[1] - dx / l * off / 111200, 10)), me = $('#me');
  me.style.opacity = spot && s > 0.02 ? 1 : 0; if (spot) me.style.transform = `translate(${spot[0]}px,${spot[1]}px)`;
  const copy = isTall ? null : innerWidth * (s < 0.6 ? 0.56 : 0.42);
  for (const { el, at } of labels) {
    const c = ground.project(at); if (!c) { el.style.opacity = 0; continue; }
    const clear = isTall ? smooth(innerHeight * 0.4, innerHeight * 0.44, c[1]) * (1 - smooth(innerHeight * 0.6, innerHeight * 0.64, c[1])) : Math.max(smooth(copy, copy + 60, c[0]), smooth(innerHeight * 0.67, innerHeight * 0.72, c[1])) * (1 - smooth(innerWidth * 0.93, innerWidth * 0.97, c[0]));
    el.style.opacity = clear * (1 - smooth(5.5, 7.5, c[2])) * (1 - smooth(6.3, 6.8, s));
    el.style.transform = `translate(${c[0]}px,${c[1] - 34}px) translate(-50%,-100%)`;
  }
}
draw();
