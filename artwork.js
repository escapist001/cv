
const artwork = document.querySelector('[data-cut]');
const button = artwork.querySelector('[data-cut-toggle]');
const frame = artwork.querySelector('[data-cut-frame]');
const still = artwork.querySelector('[data-cut-still]');
const canvas = artwork.querySelector('canvas');
const status = artwork.querySelector('[role="status"]');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let viewer;
let expanded = false;
let loading = false;
let staticOnly = false;
let stillRequest = 0;

function updateControl(open) {
  expanded = open;
  artwork.dataset.cutExpanded = String(open);
  button.setAttribute('aria-expanded', String(open));
  button.setAttribute('aria-label', open ? button.dataset.close : button.dataset.open);
  button.querySelector('span').textContent = open ? button.dataset.close : button.dataset.open;
}

function stopViewer() {
  viewer?.destroy();
  viewer = undefined;
  delete artwork.dataset.cutMode;
}

async function showStill(open) {
  const request = ++stillRequest;
  if (!open) {
    delete artwork.dataset.cutMode;
    updateControl(false);
    return;
  }
  try {
    if (!still.hasAttribute('src')) still.src = still.dataset.src;
    await still.decode();
    if (request !== stillRequest) return;
    artwork.dataset.cutMode = 'still';
    updateControl(true);
    status.textContent = button.dataset.materials;
  } catch {
    if (request !== stillRequest) return;
    still.removeAttribute('src');
    artwork.dataset.cutError = '';
    updateControl(false);
    status.textContent = button.dataset.error;
  }
}

function fallback() {
  staticOnly = true;
  stopViewer();
  void showStill(expanded);
}

button.addEventListener('click', async () => {
  if (loading) return;
  const open = !expanded;
  status.textContent = '';
  delete artwork.dataset.cutError;
  if (viewer) {
    updateControl(open);
    viewer.show(open);
    if (open) status.textContent = button.dataset.materials;
    return;
  }
  if (staticOnly || reduce.matches || navigator.connection?.saveData) {
    loading = true;
    await showStill(open);
    loading = false;
    return;
  }
  loading = true;
  button.setAttribute('aria-disabled', 'true');
  artwork.setAttribute('aria-busy', 'true');
  status.textContent = button.dataset.loading;
  try {
    // Картинка доступна сразу. Движок и модель нужны только посетителю, который решил её открыть.
    const { makeCutViewer } = await import('./media/cut/viewer.js?v=6');
    viewer = await makeCutViewer(canvas, frame, fallback);
    if (reduce.matches) {
      stopViewer();
      await showStill(open);
    } else {
      updateControl(open);
      artwork.dataset.cutMode = 'live';
      viewer.show(open);
      status.textContent = button.dataset.materials;
    }
  } catch {
    staticOnly = true;
    await showStill(open);
  } finally {
    loading = false;
    button.removeAttribute('aria-disabled');
    artwork.removeAttribute('aria-busy');
  }
});

reduce.addEventListener('change', () => {
  if (!reduce.matches || !viewer) return;
  stopViewer();
  void showStill(expanded);
});

updateControl(false);
button.hidden = false;
