const scene = document.querySelector('[data-scene]');
const viewport = scene.querySelector('.revision-viewport');
const canvas = viewport.querySelector('canvas');
const posters = [...viewport.querySelectorAll('[data-poster]')];
const controls = scene.querySelector('[data-controls]');
const open = scene.querySelector('[data-open]');
const live = scene.querySelector('[data-live]');
const explode = scene.querySelector('[data-explode]');
const reset = scene.querySelector('[data-reset-view]');
const parts = scene.querySelector('[data-parts]');
const measurement = scene.querySelector('[data-measurement]');
const status = scene.querySelector('[data-scene-status]');
const versions = [...scene.querySelectorAll('[data-version]')];
const partButtons = [...parts.querySelectorAll('[data-part]')];
const view = { revision: 'before', part: 'stand', exploded: false };
const explodeLabel = explode.textContent;
const lifetime = new AbortController();
let renderer;
let gesture;

function draw() {
  versions.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.version === view.revision)));
  partButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.part === view.part)));
  const active = partButtons.find((button) => button.dataset.part === view.part);
  measurement.textContent = active.dataset[view.revision];
  posters.forEach((poster) => { poster.hidden = Boolean(renderer) || poster.dataset.poster !== view.revision; });
  renderer?.update(view);
}

function setVersion(revision) {
  view.revision = revision;
  draw();
}

function setPart(part) {
  view.part = part;
  draw();
}

function useStill(retry = false) {
  const restoreFocus = document.activeElement === canvas || live.contains(document.activeElement) ||
    parts.contains(document.activeElement) || document.activeElement === open;
  renderer?.dispose();
  renderer = undefined;
  view.part = 'stand';
  canvas.hidden = true;
  live.hidden = true;
  parts.hidden = true;
  open.hidden = !retry;
  open.removeAttribute('aria-disabled');
  open.textContent = open.dataset.retry;
  scene.dataset.mode = 'still';
  status.textContent = status.dataset.fallback;
  draw();
  if (restoreFocus && !retry) {
    versions.find((button) => button.dataset.version === view.revision).focus({ preventScroll: true });
  }
}

open.addEventListener('click', async () => {
  if (open.getAttribute('aria-disabled') === 'true') return;
  open.setAttribute('aria-disabled', 'true');
  status.textContent = open.dataset.loading;
  try {
    if (!canvas.getContext('webgl2', { alpha: true, antialias: true })) {
      useStill();
      return;
    }
    const { createTableViewer } = await import('./shtrikhpara/viewer.js');
    const url = new URL('./shtrikhpara/table.glb', import.meta.url);
    const candidate = await createTableViewer(canvas, viewport, url.href, () => view, lifetime.signal);
    if (lifetime.signal.aborted) {
      candidate.dispose();
      return;
    }
    renderer = candidate;
    const restoreFocus = document.activeElement === open;
    canvas.hidden = false;
    live.hidden = false;
    parts.hidden = false;
    open.hidden = true;
    scene.dataset.mode = 'live';
    status.textContent = status.dataset.ready;
    draw();
    if (restoreFocus) canvas.focus({ preventScroll: true });
  } catch {
    if (!lifetime.signal.aborted) useStill(true);
  }
});

for (const button of versions) button.addEventListener('click', () => setVersion(button.dataset.version));
for (const button of partButtons) button.addEventListener('click', () => setPart(button.dataset.part));
explode.addEventListener('click', () => {
  view.exploded = !view.exploded;
  explode.setAttribute('aria-pressed', String(view.exploded));
  explode.textContent = view.exploded ? explode.dataset.assemble : explodeLabel;
  draw();
});
reset.addEventListener('click', () => renderer?.reset());
canvas.addEventListener('webglcontextlost', () => {
  lifetime.abort();
  useStill();
});
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  lifetime.abort();
  renderer?.dispose();
});

canvas.addEventListener('pointerdown', (event) => {
  if (!renderer || !event.isPrimary || event.button !== 0) return;
  renderer.holdOrbit();
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (gesture?.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  if (!gesture.moved && Math.hypot(dx, dy) < 5) return;
  gesture.moved = true;
  gesture.x = event.clientX;
  gesture.y = event.clientY;
  renderer?.rotate(dx * .010, dy * .009);
});
canvas.addEventListener('pointerup', (event) => {
  if (gesture?.id !== event.pointerId) return;
  const part = !gesture.moved && renderer?.pick(event.clientX, event.clientY);
  if (part) setPart(part);
});
canvas.addEventListener('lostpointercapture', () => { gesture = undefined; });
const directions = new Map([
  ['ArrowLeft', [-.16, 0]], ['ArrowRight', [.16, 0]], ['ArrowUp', [0, .13]], ['ArrowDown', [0, -.13]],
]);
canvas.addEventListener('keydown', (event) => {
  if (event.key === 'Home') renderer?.reset();
  else if (directions.has(event.key)) renderer?.rotate(...directions.get(event.key));
  else return;
  event.preventDefault();
});
controls.hidden = false;

const review = document.querySelector('[data-review]');
const steps = review.querySelector('[data-steps]');
const choices = [...steps.querySelectorAll('[data-review-choice]')];
const sheets = [...review.querySelectorAll('[data-review-sheet]')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function showStep(index, animate = false) {
  choices.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  sheets.forEach((sheet, i) => { sheet.hidden = i !== index; });
  if (animate && !reduced.matches) {
    sheets[index].animate([{ opacity: .62, transform: 'translateY(3px)' }, { opacity: 1 }], {
      duration: 170, easing: 'ease-out',
    });
  }
}
choices.forEach((button, i) => button.addEventListener('click', () => {
  if (button.getAttribute('aria-pressed') !== 'true') showStep(i, true);
}));
const showAfter = review.querySelector('[data-show-after]');
showAfter.addEventListener('click', () => setVersion('after'));
showAfter.hidden = false;
showStep(0);
steps.hidden = false;
