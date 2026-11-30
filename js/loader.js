// Loading screen (30 Nov, Kai): a white page with one black line and a percentage, set in the
// essay's type, until every model, photo and shader is ready, so the first scroll is smooth.
// Downloads fill the line to 92 %, preparing the materials takes it to 97 %, the first frame
// to 100 %; then it fades. The markup is static in scroll.html so it shows from the first paint.
// Pages without #loader (index.html, the tunnel) just ignore all of this.
const el = document.getElementById('loader');
const line = el?.querySelector('.loader-line');
const pc = el?.querySelector('.loader-pc');
const files = new Map();   // path -> { loaded, total } in bytes
let target = 0, shown = 0, finished = false;

function paint() {
  shown += (target - shown) * 0.12;
  if (target - shown < 0.002) shown = target;
  const n = Math.floor(shown * 100);
  line.style.width = `${shown * 100}%`;
  pc.textContent = `${n}%`;
  el.setAttribute('aria-valuenow', String(n));
  if (finished && shown >= 1) {
    el.classList.add('is-done');
    setTimeout(() => el.remove(), 800);
    return;
  }
  requestAnimationFrame(paint);
}

// No scrolling underneath while it loads (without hiding the scrollbar, which would reflow the text).
const keys = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End']);
const block = (e) => { if (!finished && (e.type !== 'keydown' || keys.has(e.key))) e.preventDefault(); };

if (el) {
  requestAnimationFrame(paint);
  addEventListener('wheel', block, { passive: false });
  addEventListener('touchmove', block, { passive: false });
  addEventListener('keydown', block);
  // Never leave the essay hidden: an error, or a download that hangs, reveals the page anyway.
  addEventListener('error', () => loading.done());
  addEventListener('unhandledrejection', () => loading.done());
  setTimeout(() => loading.done(), 120000);
}

const bump = (p) => { target = Math.max(target, Math.min(p, 1)); };

export const loading = {
  // Register a file before it starts, with a guess at its size (replaced once the server says).
  expect(path, guess) { if (!files.has(path)) files.set(path, { loaded: 0, total: guess }); },
  file(path, loaded, total) {
    const f = files.get(path) || { loaded: 0, total: total || 1 };
    if (total) f.total = total;
    f.loaded = Math.min(loaded, f.total);
    files.set(path, f);
    let l = 0, t = 0;
    for (const v of files.values()) { l += v.loaded; t += v.total; }
    if (!finished) bump(0.92 * l / t);
  },
  fileDone(path) {
    const f = files.get(path);
    if (f) loading.file(path, f.total, f.total);
  },
  step(p) { if (!finished) bump(p); },
  done() {
    if (finished) return;
    finished = true;
    bump(1);
    removeEventListener('wheel', block);
    removeEventListener('touchmove', block);
    removeEventListener('keydown', block);
  },
};
