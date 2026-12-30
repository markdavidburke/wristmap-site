// The language menu opens and closes by itself; this keeps your place on the page, and closes it when you're done.
const menu = document.querySelector('.languages');
menu.addEventListener('click', e => { const a = e.target.closest('a'); if (a) a.hash = location.hash; });
addEventListener('pointerdown', e => { if (!menu.contains(e.target)) menu.open = false; });
addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
