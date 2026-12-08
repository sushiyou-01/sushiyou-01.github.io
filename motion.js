// SushiYou motion layer: hero entrance, brush underlines, parallax photos and the WhatsApp nudge.
// Everything here is skipped when the visitor's device asks for reduced motion (html.anim is not set).
(() => {
  const root = document.documentElement;
  if (!root.classList.contains('anim')) return;
  const en = root.lang === 'en';

  // 2 · Hero entrance: the headline appears word by word.
  const h1 = document.querySelector('.hero h1');
  if (h1) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const parts = child.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            const span = document.createElement('span');
            span.className = 'w';
            span.style.setProperty('--d', `${0.15 + i++ * 0.08}s`);
            span.textContent = part;
            frag.appendChild(span);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === Node.ELEMENT_NODE) walk(child);
      });
    };
    walk(h1);
    h1.classList.add('split');
    root.style.setProperty('--hero-words-end', `${0.15 + i * 0.08 + 0.3}s`);
  }

  // 9 · Brush underline that draws itself under the red words of each title.
  const underlined = document.querySelectorAll('.hero h1 em, main h2 em');
  const drawObserver = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    drawObserver.unobserve(entry.target);
    entry.target.classList.add('is-drawn');
  }), { threshold: 1, rootMargin: '0px 0px -8% 0px' }) : null;
  underlined.forEach((em) => {
    em.classList.add('u-draw');
    if (em.closest('.hero')) em.style.setProperty('--u-delay', 'var(--hero-words-end, 1s)');
    em.insertAdjacentHTML('beforeend', '<svg class="u-stroke" viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path pathLength="1" d="M3 13 C 50 4, 110 3, 197 10"/></svg>');
    if (drawObserver) drawObserver.observe(em); else em.classList.add('is-drawn');
  });

  // 8 · Parallax: large photos move a little slower than the page.
  const layers = [...document.querySelectorAll('.hero-photo img, .moment-photo, .final-image img, .visit-visual img')];
  let ticking = false;
  const update = () => {
    ticking = false;
    const vh = window.innerHeight;
    layers.forEach((img) => {
      const box = (img.parentElement || img).getBoundingClientRect();
      if (box.bottom < -100 || box.top > vh + 100) return;
      const progress = (box.top + box.height / 2 - vh / 2) / (vh / 2 + box.height / 2);
      const shift = Math.max(-1, Math.min(1, progress)) * Math.min(box.height * 0.06, 34);
      img.style.setProperty('--py', `${shift.toFixed(1)}px`);
    });
  };
  const onScroll = () => { if (!ticking) { ticking = true; window.requestAnimationFrame(update); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  update();

  // 6 · WhatsApp nudge: a small bubble next to the floating button, once per visit.
  const actions = document.querySelector('.float-actions');
  const wa = document.querySelector('.float-whatsapp');
  let seen = false;
  try { seen = sessionStorage.getItem('sushiyou-wa-tip') === '1'; } catch { /* private mode */ }
  if (actions && wa && !seen) {
    const tip = document.createElement('button');
    tip.type = 'button';
    tip.className = 'wa-tip';
    tip.textContent = en ? 'Order here 👋' : 'Commandez ici 👋';
    tip.addEventListener('click', () => wa.click());
    actions.appendChild(tip);
    window.setTimeout(() => {
      if (document.body.classList.contains('cart-open')) return;
      tip.classList.add('is-visible');
      try { sessionStorage.setItem('sushiyou-wa-tip', '1'); } catch { /* ignore */ }
      window.setTimeout(() => tip.classList.remove('is-visible'), 7000);
    }, 6000);
  }
})();
