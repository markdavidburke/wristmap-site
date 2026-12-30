// The language menu opens and closes by itself; this keeps your place on the page, and closes it when you're done.
const menu = document.querySelector('.languages');
menu.addEventListener('click', e => { const a = e.target.closest('a'); if (a) a.hash = location.hash; });
addEventListener('pointerdown', e => { if (!menu.contains(e.target)) menu.open = false; });
addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });

// The menu gets a dark bar behind it once the walk starts to scroll away, or as soon as a page without the walk moves.
const header = document.querySelector('.top'), walk = document.querySelector('#day');
const cover = () => header.classList.toggle('over', walk ? walk.getBoundingClientRect().bottom < innerHeight - 8 : scrollY > 8);
addEventListener('scroll', cover, { passive: true }); addEventListener('resize', cover); cover();
