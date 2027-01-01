// The watch you can swipe: music, the map, then the figures. The buttons beside it do the same.
export function pages(root) {
  const strip = root.querySelector('.pages'), watch = root.querySelector('.watch'), buttons = [...root.querySelectorAll('[data-page]')], still = matchMedia('(prefers-reduced-motion: reduce)');
  let now = 1;
  const go = (i, glide = true) => strip.scrollTo({ left: i * strip.clientWidth, behavior: glide && !still.matches ? 'smooth' : 'instant' });
  const mark = () => {
    if (strip.clientWidth) now = Math.round(strip.scrollLeft / strip.clientWidth);
    watch.dataset.page = now; buttons.forEach(b => b.setAttribute('aria-pressed', +b.dataset.page === now));
  };
  strip.addEventListener('scroll', mark, { passive: true });
  buttons.forEach(b => b.addEventListener('click', () => go(+b.dataset.page)));
  // Fingers swipe it by themselves. A mouse needs help.
  strip.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return;
    e.preventDefault(); strip.setPointerCapture(e.pointerId);
    const x = e.clientX, from = now, left = strip.scrollLeft; let gone = 0; strip.classList.add('held');
    const move = e => { gone = x - e.clientX; strip.scrollLeft = left + gone; };
    const end = () => {
      strip.removeEventListener('pointermove', move);
      const far = Math.abs(gone) > strip.clientWidth / 5; go(Math.min(Math.max(from + (far ? Math.sign(gone) : 0), 0), 2));
      setTimeout(() => strip.classList.remove('held'), still.matches ? 0 : 450);
    };
    strip.addEventListener('pointermove', move); strip.addEventListener('pointerup', end, { once: true }); strip.addEventListener('pointercancel', end, { once: true });
  });
  // Opens on the map, and keeps its page when the watch changes size.
  new ResizeObserver(() => { const keep = now; go(keep, false); now = keep; mark(); }).observe(strip);
}
