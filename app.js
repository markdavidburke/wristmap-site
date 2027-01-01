import { Walk, clamp, mix, smooth, distance, elapsed, START } from './walk.js';
import { Terrain } from './terrain.js';
import { Watch } from './watch.js';
import { designer } from './designer.js';
import { pages } from './pages.js';

// Files sit beside this script, whichever language's folder the page is in.
const file = path => new URL(path, import.meta.url).href, $ = s => document.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)');
designer($('.yours')); pages($('.during'));

// Where the camera is at each chapter: which way it looks, how far off and how steeply, and how much of the whole walk it keeps in view.
// It eases round to look over the lake at the high path, then stays facing that way, so the trail and the lake are always in sight and it's never behind a mountain.
const WIDE_VIEWS = [
  { azimuth: 96, distance: 4.8, pitch: 13, whole: 1, shift: [0.0, -0.5] },
  { azimuth: 84, distance: 2.6, pitch: 10, whole: 0.12, shift: [0.04, -0.52] },
  { azimuth: 54, distance: 3.0, pitch: 14, whole: 0.16, shift: [-0.04, -0.5] },
  { azimuth: 24, distance: 3.4, pitch: 19, whole: 0.1, shift: [0.06, -0.22] },
  { azimuth: 24, distance: 3.4, pitch: 25, whole: 0.25, shift: [0.02, -0.25] },
  { azimuth: 24, distance: 3.4, pitch: 25, whole: 0.3, shift: [0.08, -0.3] },
  { azimuth: 24, distance: 3.6, pitch: 25, whole: 0.7, shift: [0.1, -0.3] },
  { azimuth: 24, distance: 4.0, pitch: 25, whole: 0.8, shift: [0.1, -0.3] },
];
// On a phone, the words are above the walk instead of beside it, so the trail has to stay lower at first.
const TALL_VIEWS = WIDE_VIEWS.map((v, i) => ({ ...v, ...{ 1: { azimuth: 96, distance: 2.9, pitch: 5 }, 2: { pitch: 8, distance: 3.3 } }[i] }));
const PLACES = [['Blüemlisalphorn', 3663, 7.77251, 46.4889], ['Doldenhorn', 3638, 7.73496, 46.46856], ['Fründenhorn', 3368, 7.75746, 46.47669], ['Dündenhorn', 2862, 7.72953, 46.52013], ['Ober Bergli', 0, 7.73494, 46.50877], ['Oeschinensee', 0, 7.7255, 46.4984], [$('#turns').dataset.name, 0, 7.69725, 46.50214]];
// The wrong turn goes left, where the real path bends right.
const WRONG = -128;
// On a small phone the button can take the middle of the screen, so you walk to the right of it.
const SIDE = 0.62;

const [data, raw] = await Promise.all([fetch(file('data/walk.json')).then(r => r.json()), fetch(file('data/ground.bin')).then(r => r.arrayBuffer())]);
const walk = new Walk(data), day = $('#day'), chapters = [...document.querySelectorAll('.chapter')], stops = [...chapters.map(c => +c.dataset.t), 1];
let ground = null, wanted = true;
const watch = new Watch($('#watch'), walk, () => { wanted = true; });
try { ground = new Terrain($('#ground'), walk, new Uint16Array(raw)); } catch (e) { document.body.classList.add('no-ground'); console.info('Without the 3D ground:', e.message); }

// The page works without the photo, so it comes last, and not at all for anyone saving data.
if (ground && !navigator.connection?.saveData) {
  const photo = new Image(); photo.src = file(ground.isSmall ? 'images/land-small.webp' : 'images/land.webp');
  photo.decode().then(() => { ground.drape(photo); document.body.classList.add('real'); wanted = true; }, () => {});
}

// The summary's figures come from the walk too.
const moving = walk.finish() - START, put = (n, v) => { document.querySelector(`[data-${n}]`).textContent = v; }, pace = Math.round(moving * 60 / (walk.metres / 1000));
put('moving', elapsed(moving)); put('distance', distance(walk.metres)); put('climb', `${Math.round(walk.ascent[walk.n])} m`); put('descent', `${Math.round(walk.descent[walk.n])} m`); put('pace', `${Math.floor(pace / 60)}:${String(pace % 60).padStart(2, '0')}`);

// The hills along the bottom, which is also the way round the page.
{
  const svg = $('#ridge svg'), low = Math.min(...walk.heights) - 25, high = Math.max(...walk.heights);
  svg.setAttribute('viewBox', '0 0 1000 100');
  const d = 'M0 100L' + walk.heights.map((h, i) => `${(i / walk.n * 1000).toFixed(1)} ${(100 - (h - low) / (high - low) * 100).toFixed(1)}`).join('L') + 'L1000 100Z';
  svg.querySelectorAll('.hill').forEach(p => p.setAttribute('d', d));
  $('#ridge ol').innerHTML = chapters.slice(1).map(c => `<li style="left:${c.dataset.t * 100}%"><a href="#${c.id}">${c.dataset.name}</a></li>`).join('');
}
const links = [...document.querySelectorAll('#ridge a')], bar = $('#gone rect'), labels = ground ? PLACES.map(([name, height, lon, lat]) => {
  const el = document.createElement('span'); el.innerHTML = name + (height ? `<i>${height.toLocaleString(document.documentElement.lang)} m</i>` : ''); el.classList.toggle('peak', !!height); $('#places').append(el);
  return { el, at: ground.world(lon, lat, 22) };
}) : [];

// The words all share one place on the screen, so that they fade from one chapter to the next instead of pushing past each other.
const copies = chapters.map(c => { const copy = c.querySelector('.copy'); copy.dataset.chapter = c.id; return copy; });
{
  const words = document.createElement('div'); words.className = 'words'; words.append(...copies); $('.wrist').after(words);
  // Someone moving through the page by keyboard gets the chapter they've reached.
  words.addEventListener('focusin', e => { const copy = e.target.closest('.copy'); if (!copy.classList.contains('now')) document.getElementById(copy.dataset.chapter).scrollIntoView(); });
}
/** The old words have gone before the next arrive. The button only changes its name, and stays. */
function fade(s) {
  copies.forEach((copy, i) => {
    const f = s - i; copy.style.setProperty('--shown', (f < 0 ? smooth(-0.32, -0.1, f) : 1 - smooth(0.36, 0.6, f)).toFixed(3));
    copy.classList.toggle('now', f >= -0.36 && f < 0.64);
  });
}

// Whether the button reaches down to where you'd be walking, about halfway down a phone's screen.
let isTight = false;
/** Puts every chapter's button at the same place on the screen, as low as the longest words need, with the words just above it. */
function lineUp() {
  const all = copies.map(copy => { const b = copy.querySelector('.button'); copy.style.top = ''; return { copy, top: parseFloat(getComputedStyle(copy).top), end: b.offsetTop + b.offsetHeight }; });
  const low = Math.max(...all.map(a => a.top + a.end));
  for (const a of all) a.copy.style.top = `${low - a.end}px`;
  isTight = low > innerHeight * 0.468 - 28;
}

let tops = [];
const measure = () => { lineUp(); tops = [...chapters, document.querySelector('.after')].map(c => c.getBoundingClientRect().top + scrollY - (c.classList.contains('hero') ? 0 : innerHeight * 0.12)); wanted = true; };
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
  fade(now);
  if (day.getBoundingClientRect().bottom < -80) { document.querySelector('.top').style.setProperty('--page-ink', '#f6f3ff'); return; }
  wanted = false; past = now;
  if (ground?.draped && ground.real < 1) { ground.real = still.matches ? 1 : smooth(0, 900, performance.now() - ground.draped); wanted = true; }

  const s = now, [ta, tb, tf] = between(stops, s), t = mix(ta, tb, tf), isTall = innerWidth <= 820, [va, vb, vf] = between(isTall ? TALL_VIEWS : WIDE_VIEWS, s);
  const near = 1 - clamp(Math.abs(s - 4) * 2.2 - 0.35), off = WRONG * near * near * (3 - 2 * near);
  const sheet = s > 5.72 ? 'summary' : s > 4.8 && s < 5.45 ? 'outlook' : '';
  const hour = s >= 6 ? mix(walk.finish() / 60, 20.37, smooth(6.15, 7, s)) : walk.clock(t) / 60;
  watch.draw({ t, off, sheet, noSignal: s > 2.7, jumps: still.matches });

  const isDusk = hour > 19.22; day.classList.toggle('dusk', isDusk);
  document.querySelector('.top').style.setProperty('--page-ink', isDusk || day.getBoundingClientRect().bottom < 60 ? '#f6f3ff' : '#121a3d');
  document.body.classList.toggle('low-sun', hour > 17.87);
  bar.setAttribute('width', t * 1000);
  const current = clamp(Math.round(s), 0, 6); links.forEach((a, i) => { if (i + 1 === current) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  if (!ground) return;

  const view = {}; for (const k of ['azimuth', 'distance', 'pitch', 'whole']) view[k] = mix(va[k], vb[k], vf);
  view.shift = isTall ? [isTight ? mix(0, SIDE - 0.12 * near, clamp(s)) : 0, mix(-0.34, 0.02, clamp(s))] : va.shift.map((v, i) => mix(v, vb.shift[i], vf));
  if (isTall) { view.distance *= 1.25; view.pitch += 5; }
  else if (innerHeight < 720) view.shift[1] -= 0.09;
  // Follows a smoothed version of the walk, so that the camera doesn't jump about with the path.
  let sum = [0, 0, 0], count = 0;
  for (let k = -8; k <= 8; k++) { const p = walk.place(clamp(t + k * 0.004)), w = ground.world(p[0], p[1]); sum = sum.map((v, i) => v + w[i]); count++; }
  const middle = ground.world(7.7185, 46.5025); middle[1] = 1.95;
  view.target = sum.map((v, i) => mix(v / count, middle[i], view.whole));
  ground.draw(view, hour, t);

  // You, a little off the path if you've gone wrong.
  const p = walk.place(t), side = walk.place(clamp(t + 0.004)), q = walk.place(clamp(t - 0.004)), dx = (side[0] - q[0]) * 76.6, dy = (side[1] - q[1]) * 111.2, l = Math.hypot(dx, dy) || 1;
  const spot = ground.project(ground.world(p[0] + dy / l * off / 76600, p[1] - dx / l * off / 111200, 10)), me = $('#me');
  me.style.opacity = spot && s > 0.02 ? 1 : 0; if (spot) me.style.transform = `translate(${spot[0]}px,${spot[1]}px)`;
  const copy = isTall ? null : innerWidth * (s < 0.6 ? 0.56 : 0.42);
  for (const { el, at } of labels) {
    const c = ground.project(at); if (!c || !ground.sees(at)) { el.style.opacity = 0; continue; }
    const clear = isTall ? smooth(innerHeight * (s < 0.7 ? 0.56 : 0.4), innerHeight * (s < 0.7 ? 0.6 : 0.44), c[1]) * (1 - smooth(innerHeight * 0.6, innerHeight * 0.64, c[1])) : Math.max(smooth(copy, copy + 60, c[0]), smooth(innerHeight * 0.67, innerHeight * 0.72, c[1])) * (1 - smooth(innerWidth * 0.93, innerWidth * 0.97, c[0]));
    el.style.opacity = clear * smooth(96, 116, c[1]) * (1 - smooth(11, 13, c[2])) * (1 - smooth(6.3, 6.8, s));
    el.style.transform = `translate(${c[0]}px,${c[1] - 34}px) translate(-50%,-100%)`;
  }
}
draw();
