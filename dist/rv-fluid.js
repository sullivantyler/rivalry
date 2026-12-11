// Fluidity layer: scroll-aware chrome, page-change choreography and light haptics.
// Purely presentational; it never touches application state.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// 1. Chrome thickens once content scrolls beneath it.
let ticking = false;
addEventListener('scroll', () => {
  if (ticking) return; ticking = true;
  requestAnimationFrame(() => { document.body.classList.toggle('rv-scrolled', scrollY > 8); ticking = false; });
}, { passive: true });

// 2. Animate a page in only when the visible page really changed (not on every re-render).
let lastScreen = '';
const stamp = () => {
  const main = document.querySelector('main.screen');
  if (!main) { lastScreen = ''; return; }
  const key = [...main.classList].find((c) => c.startsWith('screen-')) || '';
  if (key && key !== lastScreen && lastScreen !== '' && !calm) {
    main.classList.add('rv-enter');
    setTimeout(() => main.classList.remove('rv-enter'), 900);
  }
  lastScreen = key || lastScreen;
};
new MutationObserver(() => requestAnimationFrame(stamp)).observe(document.body, { childList: true, subtree: true });

// 3. Tiny haptic tick on deliberate controls (Android/Chromium; silently ignored elsewhere).
document.addEventListener('click', (e) => {
  if (calm || !navigator.vibrate) return;
  const b = e.target.closest?.('button[data-page],button[data-lab-tab],.rv-wk button,.segmented button,.toggle-row button,.week-buttons button,[aria-pressed]');
  if (b && !b.disabled) navigator.vibrate(6);
}, { passive: true });
