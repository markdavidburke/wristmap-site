// A small version of the app's watch screen designer: drag things about, tap one to change its size and colour.
export function designer(root) {
  const face = root.querySelector('.face'), list = [...face.querySelectorAll('.piece')], bar = root.querySelector('.tools'), name = bar.querySelector('strong'), slider = bar.querySelector('input');
  let chosen = null; const hint = name.textContent;
  const box = () => face.getBoundingClientRect();
  const show = piece => {
    chosen = piece; list.forEach(p => p.classList.toggle('chosen', p === piece));
    bar.classList.toggle('on', !!piece); name.textContent = piece ? piece.dataset.name : hint;
    slider.disabled = !piece; if (piece) slider.value = piece.style.getPropertyValue('--k') || 1;
    bar.querySelectorAll('button').forEach(b => { b.disabled = !piece; b.setAttribute('aria-pressed', !!piece && piece.dataset.ink === b.dataset.ink); });
  };
  /** Kept on the screen, and clear of the clock in the corner. */
  const put = (piece, x, y) => {
    const f = box(), p = piece.getBoundingClientRect(), w = p.width / f.width, h = p.height / f.height;
    x = Math.min(Math.max(x, 0.055), 0.945 - w); y = Math.min(Math.max(y, 0.06), 0.945 - h);
    if (y < 0.17 && x + w > 0.66) y = 0.17;
    piece.style.left = `${x * 100}%`; piece.style.top = `${y * 100}%`;
  };
  const where = piece => { const f = box(), p = piece.getBoundingClientRect(); return [(p.left - f.left) / f.width, (p.top - f.top) / f.height]; };
  for (const piece of list) {
    piece.addEventListener('pointerdown', e => {
      piece.setPointerCapture(e.pointerId); show(piece); piece.classList.add('held');
      const f = box(), [x, y] = where(piece), from = [e.clientX, e.clientY];
      const move = e => put(piece, x + (e.clientX - from[0]) / f.width, y + (e.clientY - from[1]) / f.height);
      const end = () => { piece.classList.remove('held'); piece.removeEventListener('pointermove', move); };
      piece.addEventListener('pointermove', move); piece.addEventListener('pointerup', end, { once: true }); piece.addEventListener('pointercancel', end, { once: true });
    });
    piece.addEventListener('focus', () => show(piece));
    piece.addEventListener('keydown', e => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!step) return;
      e.preventDefault(); const [x, y] = where(piece); put(piece, x + step[0] * 0.03, y + step[1] * 0.03);
    });
  }
  bar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !chosen) return;
    chosen.dataset.ink = b.dataset.ink; show(chosen);
  });
  // It grows from its middle, and stays on the screen.
  slider.addEventListener('input', () => {
    if (!chosen) return;
    const size = () => { const f = box(), p = chosen.getBoundingClientRect(); return [p.width / f.width, p.height / f.height]; };
    const [x, y] = where(chosen), [w, h] = size(); chosen.style.setProperty('--k', slider.value);
    const [W, H] = size(); put(chosen, x - (W - w) / 2, y - (H - h) / 2);
  });
  show(null);
}
