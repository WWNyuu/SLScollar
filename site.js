/* shared by all pages: the phone menu and the chapter mark in the manuals */
{
  const b = document.querySelector('.top button'), n = document.getElementById('menu');
  const set = o => { n.classList.toggle('open', o); b.setAttribute('aria-expanded', o); };
  b.addEventListener('click', () => set(!n.classList.contains('open')));
  n.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  const links = [...document.querySelectorAll('.toc a[href^="#"]')], heads = links.map(a => document.getElementById(a.hash.slice(1)));
  if (links.length) {
    let wait = false;
    const mark = () => {
      wait = false; let k = 0;
      heads.forEach((h, i) => { if (h && h.getBoundingClientRect().top < 140) k = i; });
      links.forEach((a, i) => a.classList.toggle('now', i === k));
    };
    addEventListener('scroll', () => { if (!wait) { wait = true; requestAnimationFrame(mark); } }, { passive: true });
    mark();
  }
}
