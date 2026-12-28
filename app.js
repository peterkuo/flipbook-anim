'use strict';

// =========================================================================
// Flipbook Studio — Core App Engine (v001 · Beta)
// Pure client-side, zero dependencies, offline-capable, iOS Safari friendly.
// =========================================================================

const el = id => document.getElementById(id);
const langStorageKey = 'flipbook-anim.language';
const projectStorageKey = 'flipbook-anim.project';
const MAX_LAYERS = 6;
const MAX_UNDO = 30;
const MAX_IMAGE_CACHE = 180;

const INK_SWATCHES = [
  '#232629', // graphite ink
  '#5c6166', // soft pencil gray
  '#c84b31', // vermilion
  '#2d6a9f', // cobalt blue
  '#2f5d50', // studio pine
  '#d49a38', // warm ochre
  '#7d4f6a', // plum ink
  '#ffffff'  // gouache white
];

// Global flag read by site.js canApplyUpdate()
let isDirty = false;
let count = 0; // kept synchronized with dirty state for template compatibility

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(langStorageKey)); } catch {}

const language = el('language');
const helpDialog = el('helpDialog');
const exportDialog = el('exportDialog');
const projectDialog = el('projectDialog');
const renameLayerDialog = el('renameLayerDialog');
const confirmDialog = el('confirmDialog');
const toast = el('toast');
let toastTimer = 0;
let lastExportBlob = null;
let lastExportFilename = 'flipbook.gif';
let renameTargetLayerId = null;
let confirmResolver = null;

function openConfirmDialog(message, okLabel) {
  return new Promise(resolve => {
    confirmResolver = resolve;
    el('confirmMessage').textContent = message;
    el('confirmOkBtn').textContent = okLabel || ui('confirmOk');
    confirmDialog.showModal();
  });
}

function finishConfirm(result) {
  if (confirmDialog.open) confirmDialog.close();
  const r = confirmResolver;
  confirmResolver = null;
  if (r) r(result);
}

function openRenameLayerDialog(layer) {
  renameTargetLayerId = layer.id;
  const input = el('renameLayerInput');
  input.value = layer.name;
  renameLayerDialog.showModal();
  input.focus();
  input.select();
}

async function shareAppOrFile(useExportFile) {
  const shareUrl = /^https?:$/.test(location.protocol)
    ? location.origin + location.pathname
    : 'https://peterkuo.github.io/flipbook-anim/';
  const title = messages[activeLang()]?.appTitle || 'Flipbook Studio';
  if (useExportFile && lastExportBlob && typeof navigator.share === 'function') {
    try {
      const file = new File([lastExportBlob], lastExportFilename, { type: lastExportBlob.type || 'application/octet-stream' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ title, files: [file] });
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, url: shareUrl });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(shareUrl);
    showToast(ui('shareCopiedToast'));
  } catch {
    showToast(shareUrl, 3200);
  }
}

function activeLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function ui(key) {
  return getUiText(activeLang(), key);
}

function showToast(message, durationMs = 2000) {
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = String(message ?? '');
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, durationMs);
}

// ---------- Unique ID ----------
let idSeq = 1;
function uid(prefix = 'id') {
  return prefix + '_' + Date.now().toString(36) + '_' + (idSeq++).toString(36);
}

// ---------- Language Setup ----------
el('version').textContent = RELEASE + ' · Beta';
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) {
  language.add(new Option(text.name, code));
}

function translate() {
  const code = activeLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appTitle || 'Flipbook Studio';
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) {
    const node = el(id);
    if (node) node.setAttribute('aria-label', t[id]);
  }
  for (const node of document.querySelectorAll('[data-text]')) {
    node.textContent = t[node.dataset.text];
  }
  for (const node of document.querySelectorAll('[data-ui]')) {
    node.textContent = ui(node.dataset.ui);
  }
  for (const node of document.querySelectorAll('[data-ui-title]')) {
    node.title = ui(node.dataset.uiTitle);
  }
  for (const node of document.querySelectorAll('[data-ui-aria]')) {
    node.setAttribute('aria-label', ui(node.dataset.uiAria));
  }
  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'flipbook-anim', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  if (typeof syncOnionButtonText === 'function') syncOnionButtonText();
  if (typeof syncPlayButtonText === 'function') syncPlayButtonText();
  if (typeof syncVideoFormatUI === 'function') syncVideoFormatUI();
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(langStorageKey, choice);
    else localStorage.removeItem(langStorageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};
window.addEventListener('languagechange', () => { if (!choice) translate(); });

el('help').onclick = () => helpDialog.showModal();

// ---------- Bounded Image Cache (iOS Safari RAM safe) ----------
const imageCache = new Map();
const imageLoading = new Map(); // dataUrl -> Set<callback>

function getCachedImage(dataUrl, onLoad) {
  if (!dataUrl) return null;
  const hit = imageCache.get(dataUrl);
  if (hit) {
    // refresh LRU position
    imageCache.delete(dataUrl);
    imageCache.set(dataUrl, hit);
    return hit.complete && hit.naturalWidth > 0 ? hit : null;
  }
  let waiters = imageLoading.get(dataUrl);
  if (waiters) {
    if (onLoad) waiters.add(onLoad);
    return null;
  }
  waiters = new Set();
  if (onLoad) waiters.add(onLoad);
  imageLoading.set(dataUrl, waiters);
  const img = new Image();
  img.onload = () => {
    const callbacks = imageLoading.get(dataUrl);
    imageLoading.delete(dataUrl);
    imageCache.set(dataUrl, img);
    if (imageCache.size > MAX_IMAGE_CACHE) {
      const oldestKey = imageCache.keys().next().value;
      imageCache.delete(oldestKey);
    }
    if (callbacks) {
      for (const cb of callbacks) {
        try { cb(); } catch {}
      }
    }
  };
  img.onerror = () => {
    imageLoading.delete(dataUrl);
  };
  img.setAttribute('src', dataUrl);
  return null;
}

function loadImageAsync(dataUrl) {
  if (!dataUrl) return Promise.resolve(null);
  const hit = imageCache.get(dataUrl);
  if (hit && hit.complete && hit.naturalWidth > 0) return Promise.resolve(hit);
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      imageCache.set(dataUrl, img);
      if (imageCache.size > MAX_IMAGE_CACHE) {
        const oldestKey = imageCache.keys().next().value;
        imageCache.delete(oldestKey);
      }
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.setAttribute('src', dataUrl);
  });
}

// ---------- State & Project Validation ----------
let project = null;
let undoStack = [];
let redoStack = [];
let currentTool = 'pen';
let currentColor = '#232629';
let currentSize = 6;
let zoom = 1;
let playing = false;
let playRafId = 0;
let playLastTime = 0;
let playAccumMs = 0;
let saveTimer = 0;
let renderQueued = false;
let lastExportUrl = null;
let exportBusy = false;

const stageCanvas = el('stageCanvas');
const stageCtx = stageCanvas.getContext('2d');
const strokeCanvas = el('strokeCanvas');
const strokeCtx = strokeCanvas.getContext('2d');

// Reusable offscreen buffers (resized only when project dimensions change)
const workCanvas = document.createElement('canvas');
const workCtx = workCanvas.getContext('2d');
const tintCanvas = document.createElement('canvas');
const tintCtx = tintCanvas.getContext('2d');
const scratchLayerCanvas = document.createElement('canvas');
const scratchLayerCtx = scratchLayerCanvas.getContext('2d');

function sanitizeProject(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const width = Number(raw.width);
  const height = Number(raw.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) ||
      width < 128 || width > 1280 || height < 128 || height > 1280) return null;
  if (!Array.isArray(raw.layers) || raw.layers.length < 1 || raw.layers.length > MAX_LAYERS) return null;
  if (!Array.isArray(raw.frames) || raw.frames.length < 1 || raw.frames.length > 200) return null;

  const layers = [];
  const layerIds = new Set();
  for (const l of raw.layers) {
    if (!l || typeof l.id !== 'string' || !l.id.trim() || layerIds.has(l.id)) return null;
    layerIds.add(l.id);
    layers.push({
      id: l.id,
      name: typeof l.name === 'string' && l.name.trim() ? l.name.trim().slice(0, 40) : 'Layer',
      visible: l.visible !== false,
      locked: l.locked === true,
      opacity: Math.max(0, Math.min(1, Number.isFinite(Number(l.opacity)) ? Number(l.opacity) : 1))
    });
  }

  const frames = [];
  const frameIds = new Set();
  for (const f of raw.frames) {
    if (!f || typeof f !== 'object') return null;
    const fid = typeof f.id === 'string' && f.id.trim() && !frameIds.has(f.id) ? f.id : uid('frame');
    frameIds.add(fid);
    const cells = {};
    if (f.cells && typeof f.cells === 'object') {
      for (const l of layers) {
        const val = f.cells[l.id];
        if (typeof val === 'string' && val.startsWith('data:image/')) {
          cells[l.id] = val;
        }
      }
    }
    frames.push({ id: fid, cells });
  }

  const validPapers = new Set(['#ffffff', '#fbf7ec', '#ece6d8', 'transparent']);
  const paperColor = validPapers.has(raw.paperColor) ? raw.paperColor : '#fbf7ec';
  const fps = Math.max(1, Math.min(24, Math.round(Number(raw.fps) || 8)));
  const activeLayerId = layerIds.has(raw.activeLayerId) ? raw.activeLayerId : layers[layers.length - 1].id;
  const activeFrameIndex = Math.max(0, Math.min(frames.length - 1, Math.round(Number(raw.activeFrameIndex) || 0)));

  const onionRaw = raw.onion && typeof raw.onion === 'object' ? raw.onion : {};
  const onion = {
    enabled: onionRaw.enabled !== false,
    prevCount: Math.max(0, Math.min(3, Math.round(Number(onionRaw.prevCount ?? 2)))),
    nextCount: Math.max(0, Math.min(3, Math.round(Number(onionRaw.nextCount ?? 2)))),
    opacity: Math.max(0.08, Math.min(0.8, Number.isFinite(Number(onionRaw.opacity)) ? Number(onionRaw.opacity) : 0.32))
  };

  return {
    version: 1,
    width,
    height,
    fps,
    paperColor,
    loop: raw.loop !== false,
    grid: raw.grid === true,
    onion,
    layers,
    activeLayerId,
    activeFrameIndex,
    frames
  };
}

function cloneProjectState(p) {
  return {
    version: 1,
    width: p.width,
    height: p.height,
    fps: p.fps,
    paperColor: p.paperColor,
    loop: p.loop,
    grid: p.grid,
    onion: { ...p.onion },
    layers: p.layers.map(l => ({ ...l })),
    activeLayerId: p.activeLayerId,
    activeFrameIndex: p.activeFrameIndex,
    frames: p.frames.map(f => ({ id: f.id, cells: { ...f.cells } }))
  };
}

function createBlankProject(width, height) {
  const layerId = uid('layer');
  return {
    version: 1,
    width,
    height,
    fps: 8,
    paperColor: '#fbf7ec',
    loop: true,
    grid: false,
    onion: { enabled: true, prevCount: 2, nextCount: 2, opacity: 0.32 },
    layers: [{ id: layerId, name: ui('newLayerName') + ' 1', visible: true, locked: false, opacity: 1 }],
    activeLayerId: layerId,
    activeFrameIndex: 0,
    frames: [
      { id: uid('frame'), cells: {} },
      { id: uid('frame'), cells: {} },
      { id: uid('frame'), cells: {} }
    ]
  };
}

function markDirty() {
  isDirty = true;
  count = 1;
  scheduleAutoSave();
}

function pushUndoSnapshot() {
  undoStack.push(cloneProjectState(project));
  if (undoStack.length > MAX_UNDO) undoStack.shift();
  redoStack = [];
  syncHistoryButtons();
}

function syncHistoryButtons() {
  el('undoBtn').disabled = undoStack.length === 0;
  el('redoBtn').disabled = redoStack.length === 0;
}

function undo() {
  if (undoStack.length === 0) return;
  stopPlayback();
  redoStack.push(cloneProjectState(project));
  project = undoStack.pop();
  resizeBuffers();
  syncAllUI();
  markDirty();
}

function redo() {
  if (redoStack.length === 0) return;
  stopPlayback();
  undoStack.push(cloneProjectState(project));
  project = redoStack.pop();
  resizeBuffers();
  syncAllUI();
  markDirty();
}

let baseRaw = null;
let storageAvailable = false;
let damaged = false;
let savePending = false;
let unsaved = false;
let stale = false;
let lastWrite = null;
const settle = () => new Promise(resolve => setTimeout(resolve, 15));

function warnStorage() {
  unsaved = true;
  showToast(ui('saveFailed'), 5200);
}

function showCopies() {
  const box = el('conflictCopies');
  box.replaceChildren();
  try {
    const raw = localStorage.getItem(projectStorageKey);
    const copies = raw ? JSON.parse(raw).conflicts : null;
    box.hidden = !Array.isArray(copies) || !copies.length;
    if (box.hidden) return;
    const note = document.createElement('p');
    note.textContent = ui('copyHint');
    box.append(note);
    for (const [i, copy] of copies.entries()) {
      const data = sanitizeProject(copy);
      if (!data) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ghost-btn full-btn';
      button.textContent = ui('copyBackup') + ' ' + (i + 1) + ' · ' + data.frames.length + ' × ' + data.layers.length;
      button.onclick = () => downloadBackupJson(data);
      box.append(button);
    }
  } catch { showToast(t('storageWarn')); }
}

function saveSnapshot() {
  try {
    const raw = localStorage.getItem(projectStorageKey);
    if (!raw && (baseRaw || stale)) { warnStorage(); return; }
    const disk = raw && !(damaged && raw === baseRaw) ? JSON.parse(raw) : null;
    const previous = disk && sanitizeProject(disk);
    if (disk && !previous) { warnStorage(); return; }
    const copies = Array.isArray(disk?.conflicts) ? disk.conflicts.slice() : [];
    const changed = raw !== baseRaw && previous &&
      JSON.stringify(previous) !== JSON.stringify(sanitizeProject(project));
    // A frame and its layer planes are one unit. Keep both complete
    // projects instead of combining incompatible layer and frame indices.
    if (changed) copies.unshift(previous);
    const revision = crypto.randomUUID();
    const parent = disk?.revision || '';
    const next = JSON.stringify({ ...project, revision, parent, conflicts: copies });
    localStorage.setItem(projectStorageKey, next);
    lastWrite = { revision, parent, base: baseRaw };
    baseRaw = next;
    unsaved = stale = damaged = false;
    if (changed) {
      showToast(ui('copySaved'), 5000);
      if (projectDialog.open) showCopies();
    }
  } catch { warnStorage(); }
}

async function flushProject() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  if (savePending) return;
  if (!navigator.locks?.request || !storageAvailable) { warnStorage(); return; }
  savePending = true;
  try {
    await navigator.locks.request(projectStorageKey, async () => {
      // Renderer storage events can trail the Web Lock handoff.
      await settle();
      saveSnapshot();
      await settle();
    });
  } catch { warnStorage(); }
  finally {
    savePending = false;
    if (unsaved && !saveTimer && retryPending) {
      retryPending = false;
      scheduleAutoSave();
    }
  }
}

let retryPending = false;
function scheduleAutoSave() {
  unsaved = true;
  retryPending = savePending;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushProject, 450);
}

window.addEventListener('storage', event => {
  if (event.key !== projectStorageKey && event.key !== null) return;
  try {
    if (event.newValue !== localStorage.getItem(projectStorageKey) || event.newValue === baseRaw) return;
    const own = lastWrite;
    lastWrite = null;
    stale = true;
    if (projectDialog.open) showCopies();
    showToast(ui('tabChanged'), 4200);
    if (!own || !event.newValue) return;
    const incoming = JSON.parse(event.newValue);
    if (incoming.revision && incoming.revision !== own.revision && incoming.parent === own.parent) {
      baseRaw = own.base;
      scheduleAutoSave();
    }
  } catch { warnStorage(); }
});

window.addEventListener('beforeunload', event => {
  if (!unsaved) return;
  event.preventDefault();
  event.returnValue = true;
});



function loadInitialProject() {
  try {
    baseRaw = localStorage.getItem(projectStorageKey);
    storageAvailable = true;
    if (baseRaw) {
      const parsed = sanitizeProject(JSON.parse(baseRaw));
      if (parsed) return parsed;
      damaged = true;
    }
  } catch {
    // Only replace damaged data on an edit if the stored bytes still match.
    damaged = storageAvailable;
  }
  return createSampleProject(uid);
}

// ---------- Buffers & Viewport Layout ----------
function resizeBuffers() {
  const w = project.width, h = project.height;
  for (const c of [stageCanvas, strokeCanvas, workCanvas, tintCanvas, scratchLayerCanvas]) {
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
  }
  el('stageDim').textContent = w + '×' + h;
  fitStageCanvas();
}

function fitStageCanvas() {
  const vp = el('stageViewport');
  const stack = el('canvasStack');
  if (!vp || !stack || !project) return;
  const padX = window.innerWidth <= 600 ? 20 : 36;
  const padY = window.innerWidth <= 600 ? 54 : 62;
  const availW = Math.max(180, vp.clientWidth - padX);
  const availH = Math.max(160, vp.clientHeight - padY);
  const ratio = project.width / project.height;

  let drawW = availW;
  let drawH = drawW / ratio;
  if (drawH > availH) {
    drawH = availH;
    drawW = drawH * ratio;
  }

  stack.style.width = Math.round(drawW * zoom) + 'px';
  stack.style.height = Math.round(drawH * zoom) + 'px';
  el('zoomResetBtn').textContent = Math.round(zoom * 100) + '%';
}

// ---------- Compositing & Onion Skin ----------
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    renderStage();
  });
}

function drawFrameToContext(ctx, frame, opts = {}) {
  const { width, height, layers } = project;
  const skipLayerId = opts.skipLayerId || null;
  const liveLayerId = opts.liveLayerId || null;
  const liveCanvas = opts.liveCanvas || null;
  const onMissing = opts.onMissing || null;

  for (const layer of layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    if (layer.id === liveLayerId && liveCanvas) {
      ctx.drawImage(liveCanvas, 0, 0, width, height);
    } else if (layer.id !== skipLayerId) {
      const dataUrl = frame.cells[layer.id];
      if (dataUrl) {
        const img = getCachedImage(dataUrl, onMissing);
        if (img) ctx.drawImage(img, 0, 0, width, height);
      }
    }
    ctx.restore();
  }
}

function drawTintedOnion(frameIdx, tintHex, alpha) {
  const frame = project.frames[frameIdx];
  if (!frame) return;
  const { width, height } = project;

  workCtx.clearRect(0, 0, width, height);
  drawFrameToContext(workCtx, frame, { onMissing: scheduleRender });

  tintCtx.clearRect(0, 0, width, height);
  tintCtx.globalCompositeOperation = 'source-over';
  tintCtx.drawImage(workCanvas, 0, 0);
  tintCtx.globalCompositeOperation = 'source-in';
  tintCtx.fillStyle = tintHex;
  tintCtx.fillRect(0, 0, width, height);
  tintCtx.globalCompositeOperation = 'source-over';

  stageCtx.save();
  stageCtx.globalAlpha = alpha;
  stageCtx.drawImage(tintCanvas, 0, 0);
  stageCtx.restore();
}

function drawGridOverlay(ctx) {
  const { width, height } = project;
  ctx.save();
  ctx.strokeStyle = 'rgba(47, 93, 80, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  // Rule of thirds + light center crosshairs
  for (let i = 1; i <= 2; i++) {
    const gx = Math.round((width * i) / 3) + 0.5;
    const gy = Math.round((height * i) / 3) + 0.5;
    ctx.moveTo(gx, 0); ctx.lineTo(gx, height);
    ctx.moveTo(0, gy); ctx.lineTo(width, gy);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(47, 93, 80, 0.25)';
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(Math.round(width / 2) + 0.5, 0);
  ctx.lineTo(Math.round(width / 2) + 0.5, height);
  ctx.moveTo(0, Math.round(height / 2) + 0.5);
  ctx.lineTo(width, Math.round(height / 2) + 0.5);
  ctx.stroke();
  ctx.restore();
}

let liveEraseActive = false;

function renderStage() {
  if (!project) return;
  const { width, height, paperColor, onion, grid, activeFrameIndex, frames } = project;
  const frame = frames[activeFrameIndex];
  if (!frame) return;

  stageCtx.clearRect(0, 0, width, height);
  if (paperColor !== 'transparent') {
    stageCtx.fillStyle = paperColor;
    stageCtx.fillRect(0, 0, width, height);
  }

  // Draw onion skin ghosts beneath active frame (never during playback)
  if (!playing && onion.enabled) {
    const falloffs = [1, 0.56, 0.32];
    for (let d = onion.prevCount; d >= 1; d--) {
      const idx = activeFrameIndex - d;
      if (idx >= 0) {
        drawTintedOnion(idx, '#c84b31', onion.opacity * falloffs[d - 1]);
      }
    }
    for (let d = onion.nextCount; d >= 1; d--) {
      const idx = activeFrameIndex + d;
      if (idx < frames.length) {
        drawTintedOnion(idx, '#2d6a9f', onion.opacity * falloffs[d - 1]);
      }
    }
  }

  // Draw active frame layers
  if (liveEraseActive) {
    drawFrameToContext(stageCtx, frame, {
      liveLayerId: project.activeLayerId,
      liveCanvas: scratchLayerCanvas,
      onMissing: scheduleRender
    });
  } else {
    drawFrameToContext(stageCtx, frame, { onMissing: scheduleRender });
  }

  if (!playing && grid) {
    drawGridOverlay(stageCtx);
  }
}

// ---------- Thumbnails ----------
function drawFrameThumbnail(canvas, frameIdx) {
  const frame = project.frames[frameIdx];
  if (!frame) return;
  const tw = canvas.width;
  const th = canvas.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, tw, th);
  if (project.paperColor !== 'transparent') {
    ctx.fillStyle = project.paperColor;
    ctx.fillRect(0, 0, tw, th);
  }
  const onMissing = () => drawFrameThumbnail(canvas, frameIdx);
  for (const layer of project.layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    const dataUrl = frame.cells[layer.id];
    if (!dataUrl) continue;
    const img = getCachedImage(dataUrl, onMissing);
    if (!img) continue;
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.drawImage(img, 0, 0, tw, th);
    ctx.restore();
  }
}

function renderFilmstrip() {
  const strip = el('filmstrip');
  const existing = strip.querySelectorAll('.frame-card');
  const needRebuild = existing.length !== project.frames.length;

  if (needRebuild) {
    strip.replaceChildren();
    project.frames.forEach((f, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'frame-card';
      btn.setAttribute('role', 'option');
      btn.dataset.frameIndex = String(idx);
      const num = document.createElement('span');
      num.className = 'frame-num';
      num.textContent = String(idx + 1);
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = Math.max(48, Math.round(96 * project.height / project.width));
      btn.append(c, num);
      btn.onclick = () => selectFrame(idx);
      strip.append(btn);
    });
  }

  const cards = strip.querySelectorAll('.frame-card');
  cards.forEach((card, idx) => {
    const active = idx === project.activeFrameIndex;
    card.classList.toggle('active', active);
    card.setAttribute('aria-selected', String(active));
    const c = card.querySelector('canvas');
    if (c) drawFrameThumbnail(c, idx);
  });

  const activeCard = cards[project.activeFrameIndex];
  if (activeCard && typeof activeCard.scrollIntoView === 'function') {
    activeCard.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
  }
  syncFrameCounter();
}

function refreshActiveFrameThumbnail() {
  const card = el('filmstrip').querySelector(`.frame-card[data-frame-index="${project.activeFrameIndex}"]`);
  const c = card?.querySelector('canvas');
  if (c) drawFrameThumbnail(c, project.activeFrameIndex);
}

function syncFrameCounter() {
  const pad = n => String(n).padStart(2, '0');
  el('frameCounter').textContent = pad(project.activeFrameIndex + 1) + ' / ' + pad(project.frames.length);
  el('moveLeftBtn').disabled = project.activeFrameIndex <= 0;
  el('moveRightBtn').disabled = project.activeFrameIndex >= project.frames.length - 1;
  el('delFrameBtn').disabled = project.frames.length <= 1;
}

// ---------- Layers Inspector ----------
function activeLayer() {
  return project.layers.find(l => l.id === project.activeLayerId) || project.layers[project.layers.length - 1];
}

function createEyeSvg(visible) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const p1 = document.createElementNS(ns, 'path');
  p1.setAttribute('d', 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z');
  svg.append(p1);
  if (visible) {
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', '12'); c.setAttribute('cy', '12'); c.setAttribute('r', '2.5');
    svg.append(c);
  } else {
    const slash = document.createElementNS(ns, 'path');
    slash.setAttribute('d', 'M4 4l16 16');
    svg.append(slash);
  }
  return svg;
}

function createLockSvg(locked) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const rect = document.createElementNS(ns, 'rect');
  rect.setAttribute('x', '5'); rect.setAttribute('y', '11'); rect.setAttribute('width', '14'); rect.setAttribute('height', '9'); rect.setAttribute('rx', '2');
  const sh = document.createElementNS(ns, 'path');
  sh.setAttribute('d', locked ? 'M8 11V7a4 4 0 0 1 8 0v4' : 'M8 11V7a4 4 0 0 1 7.6-1.6');
  svg.append(rect, sh);
  return svg;
}

function renderLayerList() {
  const list = el('layerList');
  list.replaceChildren();
  const frame = project.frames[project.activeFrameIndex];
  const curIdx = project.layers.findIndex(l => l.id === project.activeLayerId);

  // Display top layer first (standard studio order)
  for (let i = project.layers.length - 1; i >= 0; i--) {
    const layer = project.layers[i];
    const li = document.createElement('li');
    li.className = 'layer-item' +
      (layer.id === project.activeLayerId ? ' active' : '') +
      (!layer.visible ? ' hidden-layer' : '');
    li.onclick = () => {
      project.activeLayerId = layer.id;
      renderLayerList();
    };
    li.ondblclick = () => {
      openRenameLayerDialog(layer);
    };

    const thumb = document.createElement('canvas');
    thumb.className = 'layer-thumb';
    thumb.width = 48;
    thumb.height = Math.max(28, Math.round(48 * project.height / project.width));
    const dataUrl = frame?.cells[layer.id];
    if (dataUrl) {
      const tCtx = thumb.getContext('2d');
      const paint = () => {
        const img = getCachedImage(dataUrl, paint);
        if (img) {
          tCtx.clearRect(0, 0, thumb.width, thumb.height);
          tCtx.drawImage(img, 0, 0, thumb.width, thumb.height);
        }
      };
      paint();
    }

    const meta = document.createElement('div');
    meta.className = 'layer-meta';
    const nameEl = document.createElement('span');
    nameEl.className = 'layer-name';
    nameEl.textContent = layer.name;
    const opTag = document.createElement('span');
    opTag.className = 'layer-opacity-tag';
    opTag.textContent = Math.round(layer.opacity * 100) + '%';
    meta.append(nameEl, opTag);

    const flags = document.createElement('div');
    flags.className = 'layer-flags';

    const visBtn = document.createElement('button');
    visBtn.type = 'button';
    visBtn.className = 'flag-btn' + (layer.visible ? ' on' : '');
    visBtn.title = ui('layerVisible');
    visBtn.setAttribute('aria-label', ui('layerVisible'));
    visBtn.setAttribute('aria-pressed', String(layer.visible));
    visBtn.append(createEyeSvg(layer.visible));
    visBtn.onclick = ev => {
      ev.stopPropagation();
      pushUndoSnapshot();
      layer.visible = !layer.visible;
      renderLayerList();
      renderStage();
      renderFilmstrip();
      markDirty();
    };

    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = 'flag-btn' + (layer.locked ? ' on' : '');
    lockBtn.title = ui('layerLock');
    lockBtn.setAttribute('aria-label', ui('layerLock'));
    lockBtn.setAttribute('aria-pressed', String(layer.locked));
    lockBtn.append(createLockSvg(layer.locked));
    lockBtn.onclick = ev => {
      ev.stopPropagation();
      pushUndoSnapshot();
      layer.locked = !layer.locked;
      renderLayerList();
      markDirty();
    };

    flags.append(visBtn, lockBtn);
    li.append(thumb, meta, flags);
    list.append(li);
  }

  const cur = activeLayer();
  if (cur) {
    el('layerOpacity').value = String(Math.round(cur.opacity * 100));
    el('layerOpacityLabel').textContent = Math.round(cur.opacity * 100) + '%';
  }
  el('addLayerBtn').disabled = project.layers.length >= MAX_LAYERS;
  el('dupLayerBtn').disabled = project.layers.length >= MAX_LAYERS;
  el('delLayerBtn').disabled = project.layers.length <= 1;
  el('layerUpBtn').disabled = curIdx >= project.layers.length - 1;
  el('layerDownBtn').disabled = curIdx <= 0;
  el('mergeLayerBtn').disabled = curIdx <= 0;
}

// ---------- Sync All Controls ----------
function syncOnionButtonText() {
  const on = project ? project.onion.enabled : true;
  const btn = el('onionToggleBtn');
  btn.classList.toggle('active', on);
  btn.setAttribute('aria-pressed', String(on));
  btn.textContent = on ? 'ON' : 'OFF';
  const mob = el('mobileOnionBtn');
  if (mob) {
    mob.classList.toggle('active', on);
    mob.setAttribute('aria-pressed', String(on));
  }
}

function syncPlayButtonText() {
  el('playIcon').hidden = playing;
  el('pauseIcon').hidden = !playing;
  const btn = el('playBtn');
  const label = ui(playing ? 'pause' : 'play');
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.setAttribute('aria-pressed', String(playing));
}

function syncAllUI() {
  el('fpsSelect').value = String(project.fps);
  el('loopBtn').classList.toggle('active', project.loop);
  el('loopBtn').setAttribute('aria-pressed', String(project.loop));
  el('gridToggleBtn').classList.toggle('active', project.grid);
  el('gridToggleBtn').setAttribute('aria-pressed', String(project.grid));
  el('onionPrevSelect').value = String(project.onion.prevCount);
  el('onionNextSelect').value = String(project.onion.nextCount);
  const opPct = Math.round(project.onion.opacity * 100);
  el('onionOpacity').value = String(opPct);
  el('onionOpacityLabel').textContent = opPct + '%';

  for (const chip of document.querySelectorAll('.paper-chip')) {
    chip.classList.toggle('active', chip.dataset.paper === project.paperColor);
  }

  syncOnionButtonText();
  syncPlayButtonText();
  syncHistoryButtons();
  renderLayerList();
  renderFilmstrip();
  renderStage();
}

// ---------- Tool Palette ----------
function initSwatches() {
  const wrap = el('swatches');
  wrap.replaceChildren();
  INK_SWATCHES.forEach(hex => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch-btn' + (hex.toLowerCase() === currentColor.toLowerCase() ? ' active' : '');
    b.style.setProperty('--swatch', hex);
    b.setAttribute('aria-label', hex);
    b.dataset.color = hex;
    b.onclick = () => setColor(hex);
    wrap.append(b);
  });
  updateBrushPreview();
}

function setColor(hex) {
  currentColor = hex;
  el('colorPicker').value = hex;
  el('colorPreview').style.background = hex;
  for (const b of document.querySelectorAll('.swatch-btn')) {
    b.classList.toggle('active', b.dataset.color.toLowerCase() === hex.toLowerCase());
  }
  updateBrushPreview();
}

function setTool(tool) {
  currentTool = tool;
  for (const b of document.querySelectorAll('[data-tool]')) {
    const active = b.dataset.tool === tool;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  }
  strokeCanvas.classList.toggle('tool-fill', tool === 'fill');
}

function updateBrushPreview() {
  const dot = el('brushDot');
  const px = Math.max(4, Math.min(28, Math.round(currentSize * 0.7 + 3)));
  dot.style.width = px + 'px';
  dot.style.height = px + 'px';
  dot.style.background = currentTool === 'eraser' ? '#b0a99c' : currentColor;
  el('brushSizeLabel').textContent = String(currentSize);
}

// ---------- Pointer Events Drawing Engine ----------
let activePointerId = null;
let strokePoints = [];
let strokeStartedOnLocked = false;
let currentEraseRadius = 6;

function getCanvasPoint(e) {
  const rect = strokeCanvas.getBoundingClientRect();
  const sx = project.width / (rect.width || 1);
  const sy = project.height / (rect.height || 1);
  const pressure = e.pointerType === 'pen' && e.pressure > 0 ? Math.max(0.2, Math.min(1.4, e.pressure * 1.35)) : 1;
  return {
    x: (e.clientX - rect.left) * sx,
    y: (e.clientY - rect.top) * sy,
    p: pressure
  };
}

function toolAlpha() {
  if (currentTool === 'marker') return 0.4;
  if (currentTool === 'pencil') return 0.68;
  return 1;
}

function strokeWidthFor(p) {
  if (currentTool === 'marker') return currentSize * 2.2 * (0.85 + p * 0.15);
  if (currentTool === 'pencil') return Math.max(1, currentSize * 0.78 * (0.65 + p * 0.45));
  if (currentTool === 'eraser') return currentSize * 1.6 * (0.8 + p * 0.2);
  return Math.max(1, currentSize * (0.55 + p * 0.65));
}

function drawSmoothDot(ctx, pt) {
  const w = strokeWidthFor(pt.p);
  ctx.beginPath();
  if (currentTool === 'marker') {
    ctx.roundRect(pt.x - w / 2, pt.y - w * 0.32, w, w * 0.64, w * 0.2);
  } else {
    ctx.arc(pt.x, pt.y, w / 2, 0, Math.PI * 2);
  }
  ctx.fill();
}

function drawSmoothSegment(ctx, p0, p1, p2) {
  const mx1 = (p0.x + p1.x) / 2;
  const my1 = (p0.y + p1.y) / 2;
  const mx2 = (p1.x + p2.x) / 2;
  const my2 = (p1.y + p2.y) / 2;
  ctx.lineWidth = strokeWidthFor(p1.p);
  ctx.beginPath();
  ctx.moveTo(mx1, my1);
  ctx.quadraticCurveTo(p1.x, p1.y, mx2, my2);
  ctx.stroke();
}

function applyFloodFill(pt) {
  const layer = activeLayer();
  if (!layer || layer.locked) {
    showToast(ui('layerLockedToast'));
    return;
  }
  stopPlayback();
  const frame = project.frames[project.activeFrameIndex];
  const { width, height } = project;
  const startX = Math.max(0, Math.min(width - 1, Math.floor(pt.x)));
  const startY = Math.max(0, Math.min(height - 1, Math.floor(pt.y)));

  // Prepare layer pixels
  scratchLayerCtx.clearRect(0, 0, width, height);
  const existing = frame.cells[layer.id];
  const img = existing ? getCachedImage(existing) : null;
  if (img) scratchLayerCtx.drawImage(img, 0, 0, width, height);

  const imgData = scratchLayerCtx.getImageData(0, 0, width, height);
  const d = imgData.data;

  // Parse fill hex color
  const hex = currentColor.replace('#', '');
  const fillR = parseInt(hex.slice(0, 2), 16) || 0;
  const fillG = parseInt(hex.slice(2, 4), 16) || 0;
  const fillB = parseInt(hex.slice(4, 6), 16) || 0;
  const fillA = 255;

  const startIdx = (startY * width + startX) * 4;
  const tR = d[startIdx], tG = d[startIdx + 1], tB = d[startIdx + 2], tA = d[startIdx + 3];
  if (Math.abs(tR - fillR) < 3 && Math.abs(tG - fillG) < 3 && Math.abs(tB - fillB) < 3 && Math.abs(tA - fillA) < 3) {
    return;
  }

  const tol = 38;
  const matches = idx =>
    Math.abs(d[idx] - tR) <= tol &&
    Math.abs(d[idx + 1] - tG) <= tol &&
    Math.abs(d[idx + 2] - tB) <= tol &&
    Math.abs(d[idx + 3] - tA) <= tol;

  const stack = [[startX, startY]];
  const visited = new Uint8Array(width * height);
  while (stack.length > 0) {
    const [sx, sy] = stack.pop();
    let x = sx;
    while (x >= 0 && !visited[sy * width + x] && matches((sy * width + x) * 4)) x--;
    x++;
    let spanUp = false, spanDown = false;
    while (x < width) {
      const pIdx = sy * width + x;
      if (visited[pIdx] || !matches(pIdx * 4)) break;
      visited[pIdx] = 1;
      const o = pIdx * 4;
      d[o] = fillR; d[o + 1] = fillG; d[o + 2] = fillB; d[o + 3] = fillA;

      if (sy > 0) {
        const up = (sy - 1) * width + x;
        if (!visited[up] && matches(up * 4)) {
          if (!spanUp) { stack.push([x, sy - 1]); spanUp = true; }
        } else { spanUp = false; }
      }
      if (sy < height - 1) {
        const dn = (sy + 1) * width + x;
        if (!visited[dn] && matches(dn * 4)) {
          if (!spanDown) { stack.push([x, sy + 1]); spanDown = true; }
        } else { spanDown = false; }
      }
      x++;
    }
  }

  scratchLayerCtx.putImageData(imgData, 0, 0);
  pushUndoSnapshot();
  frame.cells[layer.id] = scratchLayerCanvas.toDataURL('image/png');
  renderStage();
  refreshActiveFrameThumbnail();
  renderLayerList();
  markDirty();
}

strokeCanvas.addEventListener('pointerdown', e => {
  if (e.button === 2 || activePointerId !== null) return;
  const layer = activeLayer();
  if (!layer) return;
  if (layer.locked) {
    showToast(ui('layerLockedToast'));
    strokeStartedOnLocked = true;
    return;
  }
  strokeStartedOnLocked = false;
  stopPlayback();
  if (!layer.visible) {
    layer.visible = true;
    renderLayerList();
  }

  const pt = getCanvasPoint(e);
  if (currentTool === 'fill') {
    applyFloodFill(pt);
    return;
  }

  activePointerId = e.pointerId;
  try { strokeCanvas.setPointerCapture(e.pointerId); } catch {}
  strokePoints = [pt];

  const frame = project.frames[project.activeFrameIndex];
  const { width, height } = project;

  if (currentTool === 'eraser') {
    liveEraseActive = true;
    scratchLayerCtx.clearRect(0, 0, width, height);
    const existing = frame.cells[layer.id];
    const img = existing ? getCachedImage(existing) : null;
    if (img) scratchLayerCtx.drawImage(img, 0, 0, width, height);
    scratchLayerCtx.save();
    scratchLayerCtx.globalCompositeOperation = 'destination-out';
    scratchLayerCtx.fillStyle = '#000';
    scratchLayerCtx.strokeStyle = '#000';
    scratchLayerCtx.lineCap = 'round';
    scratchLayerCtx.lineJoin = 'round';
    drawSmoothDot(scratchLayerCtx, pt);
    scratchLayerCtx.restore();
    scheduleRender();
  } else {
    strokeCtx.clearRect(0, 0, width, height);
    strokeCanvas.style.opacity = String(toolAlpha() * layer.opacity);
    strokeCtx.fillStyle = currentColor;
    strokeCtx.strokeStyle = currentColor;
    strokeCtx.lineCap = currentTool === 'marker' ? 'butt' : 'round';
    strokeCtx.lineJoin = 'round';
    drawSmoothDot(strokeCtx, pt);
  }
});

strokeCanvas.addEventListener('pointermove', e => {
  if (strokeStartedOnLocked || e.pointerId !== activePointerId) return;
  const pt = getCanvasPoint(e);
  strokePoints.push(pt);
  const len = strokePoints.length;

  if (currentTool === 'eraser') {
    scratchLayerCtx.save();
    scratchLayerCtx.globalCompositeOperation = 'destination-out';
    scratchLayerCtx.strokeStyle = '#000';
    scratchLayerCtx.lineCap = 'round';
    scratchLayerCtx.lineJoin = 'round';
    if (len >= 3) {
      drawSmoothSegment(scratchLayerCtx, strokePoints[len - 3], strokePoints[len - 2], strokePoints[len - 1]);
    } else {
      scratchLayerCtx.lineWidth = strokeWidthFor(pt.p);
      scratchLayerCtx.beginPath();
      scratchLayerCtx.moveTo(strokePoints[0].x, strokePoints[0].y);
      scratchLayerCtx.lineTo(pt.x, pt.y);
      scratchLayerCtx.stroke();
    }
    scratchLayerCtx.restore();
    scheduleRender();
  } else {
    if (len >= 3) {
      drawSmoothSegment(strokeCtx, strokePoints[len - 3], strokePoints[len - 2], strokePoints[len - 1]);
    } else {
      strokeCtx.lineWidth = strokeWidthFor(pt.p);
      strokeCtx.beginPath();
      strokeCtx.moveTo(strokePoints[0].x, strokePoints[0].y);
      strokeCtx.lineTo(pt.x, pt.y);
      strokeCtx.stroke();
    }
    if (currentTool === 'pencil') {
      // Subtle paper-tooth stipple along pencil path
      const w = Math.max(1, currentSize * 0.5);
      strokeCtx.save();
      strokeCtx.globalAlpha = 0.25;
      strokeCtx.fillRect(pt.x + (Math.random() - 0.5) * w, pt.y + (Math.random() - 0.5) * w, 1.4, 1.4);
      strokeCtx.restore();
    }
  }
});

function finishStroke(e) {
  if (e.pointerId !== activePointerId) return;
  try { strokeCanvas.releasePointerCapture(e.pointerId); } catch {}
  activePointerId = null;

  const layer = activeLayer();
  const frame = project.frames[project.activeFrameIndex];
  const { width, height } = project;
  if (!layer || !frame) return;

  pushUndoSnapshot();

  if (currentTool === 'eraser') {
    liveEraseActive = false;
    frame.cells[layer.id] = scratchLayerCanvas.toDataURL('image/png');
  } else {
    scratchLayerCtx.clearRect(0, 0, width, height);
    const existing = frame.cells[layer.id];
    const img = existing ? getCachedImage(existing) : null;
    if (img) scratchLayerCtx.drawImage(img, 0, 0, width, height);
    scratchLayerCtx.save();
    scratchLayerCtx.globalAlpha = toolAlpha();
    scratchLayerCtx.drawImage(strokeCanvas, 0, 0, width, height);
    scratchLayerCtx.restore();
    strokeCtx.clearRect(0, 0, width, height);
    strokeCanvas.style.opacity = '1';
    frame.cells[layer.id] = scratchLayerCanvas.toDataURL('image/png');
  }

  strokePoints = [];
  renderStage();
  refreshActiveFrameThumbnail();
  renderLayerList();
  markDirty();
}

strokeCanvas.addEventListener('pointerup', finishStroke);
strokeCanvas.addEventListener('pointercancel', finishStroke);

// ---------- Playback Engine ----------
function togglePlayback() {
  if (playing) stopPlayback();
  else startPlayback();
}

function startPlayback() {
  if (project.frames.length < 2) return;
  playing = true;
  playLastTime = performance.now();
  playAccumMs = 0;
  syncPlayButtonText();
  renderStage();

  const step = now => {
    if (!playing) return;
    const dt = Math.min(200, now - playLastTime);
    playLastTime = now;
    playAccumMs += dt;
    const frameDur = 1000 / Math.max(1, project.fps);
    if (playAccumMs >= frameDur) {
      playAccumMs %= frameDur;
      let next = project.activeFrameIndex + 1;
      if (next >= project.frames.length) {
        if (project.loop) {
          next = 0;
        } else {
          stopPlayback();
          return;
        }
      }
      project.activeFrameIndex = next;
      syncFrameCounter();
      highlightActiveThumbOnly();
      renderStage();
    }
    playRafId = requestAnimationFrame(step);
  };
  playRafId = requestAnimationFrame(step);
}

function highlightActiveThumbOnly() {
  el('filmstrip').querySelectorAll('.frame-card').forEach((card, idx) => {
    const active = idx === project.activeFrameIndex;
    card.classList.toggle('active', active);
    card.setAttribute('aria-selected', String(active));
  });
}

function stopPlayback() {
  if (!playing) return;
  playing = false;
  cancelAnimationFrame(playRafId);
  syncPlayButtonText();
  renderStage();
  renderLayerList();
}

// ---------- Frame Actions ----------
function selectFrame(idx) {
  stopPlayback();
  const clamped = Math.max(0, Math.min(project.frames.length - 1, idx));
  project.activeFrameIndex = clamped;
  renderFilmstrip();
  renderLayerList();
  renderStage();
}

function addFrame() {
  stopPlayback();
  pushUndoSnapshot();
  const insertAt = project.activeFrameIndex + 1;
  project.frames.splice(insertAt, 0, { id: uid('frame'), cells: {} });
  project.activeFrameIndex = insertAt;
  renderFilmstrip();
  renderLayerList();
  renderStage();
  markDirty();
}

function dupFrame() {
  stopPlayback();
  pushUndoSnapshot();
  const cur = project.frames[project.activeFrameIndex];
  const insertAt = project.activeFrameIndex + 1;
  project.frames.splice(insertAt, 0, { id: uid('frame'), cells: { ...cur.cells } });
  project.activeFrameIndex = insertAt;
  renderFilmstrip();
  renderLayerList();
  renderStage();
  markDirty();
}

function delFrame() {
  if (project.frames.length <= 1) {
    showToast(ui('frameMinToast'));
    return;
  }
  stopPlayback();
  pushUndoSnapshot();
  project.frames.splice(project.activeFrameIndex, 1);
  if (project.activeFrameIndex >= project.frames.length) {
    project.activeFrameIndex = project.frames.length - 1;
  }
  renderFilmstrip();
  renderLayerList();
  renderStage();
  markDirty();
}

function moveFrame(dir) {
  const from = project.activeFrameIndex;
  const to = from + dir;
  if (to < 0 || to >= project.frames.length) return;
  stopPlayback();
  pushUndoSnapshot();
  const [moved] = project.frames.splice(from, 1);
  project.frames.splice(to, 0, moved);
  project.activeFrameIndex = to;
  renderFilmstrip();
  markDirty();
}

// ---------- Layer Actions ----------
function addLayer() {
  if (project.layers.length >= MAX_LAYERS) {
    showToast(ui('layerMaxToast'));
    return;
  }
  pushUndoSnapshot();
  const id = uid('layer');
  project.layers.push({
    id,
    name: ui('newLayerName') + ' ' + (project.layers.length + 1),
    visible: true,
    locked: false,
    opacity: 1
  });
  project.activeLayerId = id;
  renderLayerList();
  renderStage();
  markDirty();
}

function dupLayer() {
  if (project.layers.length >= MAX_LAYERS) {
    showToast(ui('layerMaxToast'));
    return;
  }
  const sourceLayer = activeLayer();
  if (!sourceLayer) return;
  pushUndoSnapshot();
  const id = uid('layer');
  const idx = project.layers.findIndex(l => l.id === sourceLayer.id);
  project.layers.splice(idx + 1, 0, {
    id,
    name: sourceLayer.name + ' +',
    visible: sourceLayer.visible,
    locked: false,
    opacity: sourceLayer.opacity
  });
  for (const f of project.frames) {
    if (f.cells[sourceLayer.id]) f.cells[id] = f.cells[sourceLayer.id];
  }
  project.activeLayerId = id;
  renderLayerList();
  renderStage();
  renderFilmstrip();
  markDirty();
}

async function mergeLayerDown() {
  const idx = project.layers.findIndex(l => l.id === project.activeLayerId);
  if (idx <= 0) return;
  const upper = project.layers[idx];
  const lower = project.layers[idx - 1];
  if (lower.locked) {
    showToast(ui('layerLockedToast'));
    return;
  }
  pushUndoSnapshot();
  const { width, height } = project;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');

  for (const f of project.frames) {
    const uData = f.cells[upper.id];
    const lData = f.cells[lower.id];
    if (!uData && !lData) continue;
    ctx.clearRect(0, 0, width, height);
    if (lData) {
      const lImg = await loadImageAsync(lData);
      if (lImg) {
        ctx.save();
        ctx.globalAlpha = lower.opacity;
        ctx.drawImage(lImg, 0, 0, width, height);
        ctx.restore();
      }
    }
    if (uData && upper.visible) {
      const uImg = await loadImageAsync(uData);
      if (uImg) {
        ctx.save();
        ctx.globalAlpha = upper.opacity;
        ctx.drawImage(uImg, 0, 0, width, height);
        ctx.restore();
      }
    }
    f.cells[lower.id] = c.toDataURL('image/png');
    delete f.cells[upper.id];
  }
  lower.opacity = 1;
  project.layers.splice(idx, 1);
  project.activeLayerId = lower.id;
  renderLayerList();
  renderStage();
  renderFilmstrip();
  showToast(ui('mergedToast'));
  markDirty();
}

function moveLayer(dir) {
  const idx = project.layers.findIndex(l => l.id === project.activeLayerId);
  const to = idx + dir;
  if (idx < 0 || to < 0 || to >= project.layers.length) return;
  pushUndoSnapshot();
  const [moved] = project.layers.splice(idx, 1);
  project.layers.splice(to, 0, moved);
  renderLayerList();
  renderStage();
  renderFilmstrip();
  markDirty();
}

function delLayer() {
  if (project.layers.length <= 1) {
    showToast(ui('layerMinToast'));
    return;
  }
  pushUndoSnapshot();
  const idx = project.layers.findIndex(l => l.id === project.activeLayerId);
  const removed = project.layers[idx];
  project.layers.splice(idx, 1);
  for (const f of project.frames) delete f.cells[removed.id];
  project.activeLayerId = project.layers[Math.max(0, idx - 1)].id;
  renderLayerList();
  renderStage();
  renderFilmstrip();
  markDirty();
}

function clearActiveCell() {
  const layer = activeLayer();
  if (!layer) return;
  if (layer.locked) {
    showToast(ui('layerLockedToast'));
    return;
  }
  const frame = project.frames[project.activeFrameIndex];
  if (!frame.cells[layer.id]) return;
  stopPlayback();
  pushUndoSnapshot();
  delete frame.cells[layer.id];
  renderStage();
  refreshActiveFrameThumbnail();
  renderLayerList();
  showToast(ui('clearedToast'));
  markDirty();
}

// ---------- Export (GIF89a, Native MP4/WebM Video, PNG / Sprite Sheet) ----------
function detectVideoMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  const testCanvas = document.createElement('canvas');
  if (typeof testCanvas.captureStream !== 'function') return null;
  const candidates = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4', label: 'MP4 (H.264)' },
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4', label: 'MP4 (H.264)' },
    { mime: 'video/mp4', ext: 'mp4', label: 'MP4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm', label: 'WebM (VP9)' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm', label: 'WebM (VP8)' },
    { mime: 'video/webm', ext: 'webm', label: 'WebM' }
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    } catch {}
  }
  return null;
}

let detectedVideo = null;
function syncVideoFormatUI() {
  detectedVideo = detectVideoMime();
  el('videoFormatLabel').textContent = detectedVideo ? detectedVideo.label : '—';
  el('videoNoteText').textContent = detectedVideo ? ui('videoNote') : ui('videoUnsupported');
  el('doExportVideoBtn').disabled = !detectedVideo;
}

function setExportTab(tab) {
  const map = { gif: ['tabGifBtn', 'paneGif'], video: ['tabVideoBtn', 'paneVideo'], png: ['tabPngBtn', 'panePng'] };
  for (const [key, [btnId, paneId]] of Object.entries(map)) {
    const active = key === tab;
    el(btnId).classList.toggle('active', active);
    el(btnId).setAttribute('aria-selected', String(active));
    el(paneId).hidden = !active;
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function showExportResult(blob, filename, previewable) {
  if (lastExportUrl) URL.revokeObjectURL(lastExportUrl);
  lastExportBlob = blob;
  lastExportFilename = filename;
  lastExportUrl = URL.createObjectURL(blob);
  const link = el('exportDownloadLink');
  link.setAttribute('href', lastExportUrl);
  link.download = filename;
  const img = el('exportPreviewImg');
  if (previewable) {
    img.setAttribute('src', lastExportUrl);
    img.hidden = false;
  } else {
    img.hidden = true;
  }
  el('exportResultText').textContent = ui('exportDone') + ' ' + filename + ' (' + formatBytes(blob.size) + ')';
  el('exportResultWrap').hidden = false;
  link.click();
}

async function renderCompositeCanvas(frameIdx, targetW, targetH, bgMode) {
  const c = document.createElement('canvas');
  c.width = targetW;
  c.height = targetH;
  const ctx = c.getContext('2d');
  if (bgMode !== 'transparent') {
    const fill = project.paperColor === 'transparent' ? '#ffffff' : project.paperColor;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, targetW, targetH);
  }
  const frame = project.frames[frameIdx];
  for (const layer of project.layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    const dataUrl = frame.cells[layer.id];
    if (!dataUrl) continue;
    const img = await loadImageAsync(dataUrl);
    if (!img) continue;
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.drawImage(img, 0, 0, targetW, targetH);
    ctx.restore();
  }
  return c;
}

const nextTick = () => new Promise(resolve => setTimeout(resolve, 16));

async function exportGif() {
  if (exportBusy) return;
  exportBusy = true;
  el('exportResultWrap').hidden = true;
  el('exportProgressWrap').hidden = false;
  el('exportProgress').value = 5;
  el('exportStatus').textContent = ui('exporting');
  el('doExportGifBtn').disabled = true;

  try {
    const scale = Number(el('gifScaleSelect').value) || 1;
    const loop = Number(el('gifLoopSelect').value) === 1 ? 1 : 0;
    const transparent = el('gifBgSelect').value === 'transparent';
    const w = Math.max(64, Math.round(project.width * scale));
    const h = Math.max(64, Math.round(project.height * scale));
    const frameRgbas = [];

    for (let i = 0; i < project.frames.length; i++) {
      const c = await renderCompositeCanvas(i, w, h, transparent ? 'transparent' : 'paper');
      frameRgbas.push(c.getContext('2d').getImageData(0, 0, w, h).data);
      el('exportProgress').value = Math.round(((i + 1) / project.frames.length) * 45);
      await nextTick();
    }

    const bytes = GifEncoder.encode({
      width: w,
      height: h,
      frames: frameRgbas,
      delayMs: Math.round(1000 / Math.max(1, project.fps)),
      loop,
      transparent,
      onProgress: p => {
        el('exportProgress').value = Math.round(45 + p * 55);
      }
    });
    const blob = new Blob([bytes], { type: 'image/gif' });
    showExportResult(blob, 'flipbook-' + w + 'x' + h + '.gif', true);
    el('exportProgressWrap').hidden = true;
  } catch {
    el('exportStatus').textContent = ui('exportFailed');
  } finally {
    exportBusy = false;
    el('doExportGifBtn').disabled = false;
  }
}

async function exportVideo() {
  if (exportBusy || !detectedVideo) return;
  exportBusy = true;
  el('exportResultWrap').hidden = true;
  el('exportProgressWrap').hidden = false;
  el('exportProgress').value = 5;
  el('exportStatus').textContent = ui('exporting');
  el('doExportVideoBtn').disabled = true;

  try {
    const repeats = Number(el('videoLoopsSelect').value) || 2;
    const { width, height, fps } = project;
    const totalFrames = project.frames.length * repeats;
    const preRendered = [];
    for (let i = 0; i < project.frames.length; i++) {
      preRendered.push(await renderCompositeCanvas(i, width, height, 'paper'));
    }

    const recCanvas = document.createElement('canvas');
    recCanvas.width = width;
    recCanvas.height = height;
    const recCtx = recCanvas.getContext('2d');
    recCtx.drawImage(preRendered[0], 0, 0);

    const stream = recCanvas.captureStream(fps);
    const recorder = new MediaRecorder(stream, { mimeType: detectedVideo.mime, videoBitsPerSecond: 2500000 });
    const chunks = [];
    recorder.ondataavailable = ev => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };

    const done = new Promise((resolve, reject) => {
      recorder.onstop = resolve;
      recorder.onerror = reject;
    });

    recorder.start();
    const frameMs = Math.round(1000 / Math.max(1, fps));
    for (let i = 0; i < totalFrames; i++) {
      const fIdx = i % preRendered.length;
      recCtx.drawImage(preRendered[fIdx], 0, 0);
      el('exportProgress').value = Math.round(((i + 1) / totalFrames) * 100);
      await new Promise(r => setTimeout(r, frameMs));
    }
    recorder.stop();
    await done;
    stream.getTracks().forEach(t => t.stop());

    const blob = new Blob(chunks, { type: detectedVideo.mime });
    showExportResult(blob, 'flipbook-' + fps + 'fps.' + detectedVideo.ext, false);
    el('exportProgressWrap').hidden = true;
  } catch {
    el('exportStatus').textContent = ui('exportFailed');
  } finally {
    exportBusy = false;
    syncVideoFormatUI();
  }
}

async function exportCurrentPng() {
  const bg = el('pngBgSelect').value;
  const c = await renderCompositeCanvas(project.activeFrameIndex, project.width, project.height, bg);
  c.toBlob(blob => {
    if (!blob) return showToast(ui('exportFailed'));
    showExportResult(blob, 'flipbook-frame-' + String(project.activeFrameIndex + 1).padStart(2, '0') + '.png', true);
  }, 'image/png');
}

async function exportSpriteSheet() {
  const bg = el('pngBgSelect').value;
  const countF = project.frames.length;
  const cols = Math.min(countF, Math.ceil(Math.sqrt(countF * 1.4)));
  const rows = Math.ceil(countF / cols);
  const w = project.width, h = project.height;
  const sheet = document.createElement('canvas');
  sheet.width = cols * w;
  sheet.height = rows * h;
  const ctx = sheet.getContext('2d');
  for (let i = 0; i < countF; i++) {
    const fc = await renderCompositeCanvas(i, w, h, bg);
    const col = i % cols;
    const row = Math.floor(i / cols);
    ctx.drawImage(fc, col * w, row * h);
  }
  sheet.toBlob(blob => {
    if (!blob) return showToast(ui('exportFailed'));
    showExportResult(blob, 'flipbook-sheet-' + countF + 'f.png', true);
  }, 'image/png');
}

// ---------- Project JSON Backup / Restore / New ----------
function downloadBackupJson(data = project) {
  const payload = JSON.stringify({
    app: 'flipbook-anim',
    exportedAt: new Date().toISOString(),
    project: data
  });
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.download = 'flipbook-backup-' + new Date().toISOString().slice(0, 10) + '.flipbook.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(ui('savedBackupToast'));
}

function restoreBackupFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ''));
      const candidate = sanitizeProject(parsed.project || parsed);
      if (!candidate) throw Error('Invalid schema');
      stopPlayback();
      pushUndoSnapshot();
      project = candidate;
      resizeBuffers();
      syncAllUI();
      markDirty();
      projectDialog.close();
      showToast(ui('loadedBackupToast'));
    } catch {
      showToast(ui('badBackupToast'), 2600);
    }
  };
  reader.readAsText(file);
}

// ---------- Mobile Drawer ----------
function setInspectorOpen(open) {
  const panel = el('inspectorPanel');
  const backdrop = el('drawerBackdrop');
  panel.classList.toggle('open', open);
  backdrop.hidden = !open;
  el('mobileLayersBtn').setAttribute('aria-expanded', String(open));
}

// ---------- Wire Controls ----------
el('undoBtn').onclick = undo;
el('redoBtn').onclick = redo;
el('projectBtn').onclick = () => { showCopies(); projectDialog.showModal(); };
el('exportBtn').onclick = () => {
  stopPlayback();
  syncVideoFormatUI();
  el('exportResultWrap').hidden = true;
  el('exportProgressWrap').hidden = true;
  exportDialog.showModal();
};

el('toolPen').onclick = () => { setTool('pen'); updateBrushPreview(); };
el('toolPencil').onclick = () => { setTool('pencil'); updateBrushPreview(); };
el('toolMarker').onclick = () => { setTool('marker'); updateBrushPreview(); };
el('toolEraser').onclick = () => { setTool('eraser'); updateBrushPreview(); };
el('toolFill').onclick = () => { setTool('fill'); updateBrushPreview(); };

el('colorPicker').oninput = e => setColor(e.target.value);
el('brushSize').oninput = e => {
  currentSize = Number(e.target.value) || 6;
  updateBrushPreview();
};
el('clearCellBtn').onclick = () => {
  if (activeLayer()?.locked) {
    showToast(ui('layerLockedToast'));
    return;
  }
  clearActiveCell();
};

el('zoomOutBtn').onclick = () => { zoom = Math.max(0.5, Math.round((zoom - 0.25) * 100) / 100); fitStageCanvas(); };
el('zoomResetBtn').onclick = () => { zoom = 1; fitStageCanvas(); };
el('zoomInBtn').onclick = () => { zoom = Math.min(2.5, Math.round((zoom + 0.25) * 100) / 100); fitStageCanvas(); };

el('addLayerBtn').onclick = addLayer;
el('dupLayerBtn').onclick = dupLayer;
el('mergeLayerBtn').onclick = mergeLayerDown;
el('layerUpBtn').onclick = () => moveLayer(1);
el('layerDownBtn').onclick = () => moveLayer(-1);
el('delLayerBtn').onclick = delLayer;

el('layerOpacity').oninput = e => {
  const layer = activeLayer();
  if (!layer) return;
  const pct = Number(e.target.value);
  layer.opacity = Math.max(0, Math.min(1, pct / 100));
  el('layerOpacityLabel').textContent = pct + '%';
  renderStage();
  refreshActiveFrameThumbnail();
  markDirty();
};

el('onionToggleBtn').onclick = () => {
  project.onion.enabled = !project.onion.enabled;
  syncOnionButtonText();
  renderStage();
  markDirty();
};
el('mobileOnionBtn').onclick = () => {
  project.onion.enabled = !project.onion.enabled;
  syncOnionButtonText();
  renderStage();
  markDirty();
};
el('onionPrevSelect').onchange = e => {
  project.onion.prevCount = Number(e.target.value) || 0;
  renderStage();
  markDirty();
};
el('onionNextSelect').onchange = e => {
  project.onion.nextCount = Number(e.target.value) || 0;
  renderStage();
  markDirty();
};
el('onionOpacity').oninput = e => {
  const pct = Number(e.target.value) || 32;
  project.onion.opacity = pct / 100;
  el('onionOpacityLabel').textContent = pct + '%';
  renderStage();
  markDirty();
};

el('gridToggleBtn').onclick = () => {
  project.grid = !project.grid;
  el('gridToggleBtn').classList.toggle('active', project.grid);
  el('gridToggleBtn').setAttribute('aria-pressed', String(project.grid));
  renderStage();
  markDirty();
};

for (const id of ['paperWhiteBtn', 'paperCreamBtn', 'paperNewsBtn', 'paperClearBtn']) {
  el(id).onclick = () => {
    project.paperColor = el(id).dataset.paper;
    for (const chip of document.querySelectorAll('.paper-chip')) {
      chip.classList.toggle('active', chip.dataset.paper === project.paperColor);
    }
    renderStage();
    renderFilmstrip();
    markDirty();
  };
}

el('prevFrameBtn').onclick = () => selectFrame(project.activeFrameIndex - 1);
el('nextFrameBtn').onclick = () => selectFrame(project.activeFrameIndex + 1);
el('playBtn').onclick = togglePlayback;
el('loopBtn').onclick = () => {
  project.loop = !project.loop;
  el('loopBtn').classList.toggle('active', project.loop);
  el('loopBtn').setAttribute('aria-pressed', String(project.loop));
  markDirty();
};
el('fpsSelect').onchange = e => {
  project.fps = Math.max(1, Math.min(24, Number(e.target.value) || 8));
  markDirty();
};
el('addFrameBtn').onclick = addFrame;
el('dupFrameBtn').onclick = dupFrame;
el('delFrameBtn').onclick = delFrame;
el('moveLeftBtn').onclick = () => moveFrame(-1);
el('moveRightBtn').onclick = () => moveFrame(1);

el('mobileLayersBtn').onclick = () => setInspectorOpen(true);
el('closeInspectorBtn').onclick = () => setInspectorOpen(false);
el('drawerBackdrop').onclick = () => setInspectorOpen(false);

el('tabGifBtn').onclick = () => setExportTab('gif');
el('tabVideoBtn').onclick = () => setExportTab('video');
el('tabPngBtn').onclick = () => setExportTab('png');
el('doExportGifBtn').onclick = exportGif;
el('doExportVideoBtn').onclick = exportVideo;
el('doExportPngBtn').onclick = exportCurrentPng;
el('doExportSheetBtn').onclick = exportSpriteSheet;

el('saveBackupBtn').onclick = () => downloadBackupJson();
el('loadBackupBtn').onclick = () => el('backupFileInput').click();
el('backupFileInput').onchange = e => {
  const file = e.target.files?.[0];
  e.target.value = '';
  restoreBackupFile(file);
};
el('helpShareBtn').onclick = () => shareAppOrFile(false);
el('shareBtn').onclick = () => shareAppOrFile(true);
el('renameLayerForm').onsubmit = e => {
  e.preventDefault();
  const nextName = el('renameLayerInput').value.trim().slice(0, 40);
  const target = project.layers.find(l => l.id === renameTargetLayerId);
  renameTargetLayerId = null;
  renameLayerDialog.close();
  if (target && nextName && nextName !== target.name) {
    pushUndoSnapshot();
    target.name = nextName;
    renderLayerList();
    markDirty();
  }
};
el('renameLayerCancelBtn').onclick = () => {
  renameTargetLayerId = null;
  renameLayerDialog.close();
};
el('confirmOkBtn').onclick = () => finishConfirm(true);
el('confirmCancelBtn').onclick = () => finishConfirm(false);
confirmDialog.addEventListener('close', () => {
  if (confirmResolver) finishConfirm(false);
});
el('loadDemoBtn').onclick = async () => {
  if (!(await openConfirmDialog(ui('confirmDemo'), ui('loadDemoBtn')))) return;
  stopPlayback();
  pushUndoSnapshot();
  project = createSampleProject(uid);
  resizeBuffers();
  syncAllUI();
  markDirty();
  projectDialog.close();
};
el('newCanvasBtn').onclick = async () => {
  if (!(await openConfirmDialog(ui('confirmNew'), ui('newCanvasBtn')))) return;
  const [w, h] = el('presetSelect').value.split('x').map(Number);
  stopPlayback();
  pushUndoSnapshot();
  project = createBlankProject(w || 640, h || 480);
  resizeBuffers();
  syncAllUI();
  markDirty();
  projectDialog.close();
};

// Keyboard shortcuts (ignored when typing in inputs or modal open)
document.addEventListener('keydown', e => {
  if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (helpDialog.open || exportDialog.open || projectDialog.open || renameLayerDialog.open || confirmDialog.open) return;

  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) redo();
    else undo();
    return;
  }
  if (mod && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    redo();
    return;
  }
  if (mod || e.altKey) return;

  const k = e.key.toLowerCase();
  if (e.code === 'Space') { e.preventDefault(); togglePlayback(); }
  else if (k === 'arrowleft' || k === ',') { e.preventDefault(); selectFrame(project.activeFrameIndex - 1); }
  else if (k === 'arrowright' || k === '.') { e.preventDefault(); selectFrame(project.activeFrameIndex + 1); }
  else if (k === 'b') { setTool('pen'); updateBrushPreview(); }
  else if (k === 'p') { setTool('pencil'); updateBrushPreview(); }
  else if (k === 'm') { setTool('marker'); updateBrushPreview(); }
  else if (k === 'e') { setTool('eraser'); updateBrushPreview(); }
  else if (k === 'g') { setTool('fill'); updateBrushPreview(); }
  else if (k === 'o') {
    project.onion.enabled = !project.onion.enabled;
    syncOnionButtonText();
    renderStage();
    markDirty();
  } else if (k === '[') {
    currentSize = Math.max(1, currentSize - 2);
    el('brushSize').value = String(currentSize);
    updateBrushPreview();
  } else if (k === ']') {
    currentSize = Math.min(42, currentSize + 2);
    el('brushSize').value = String(currentSize);
    updateBrushPreview();
  }
});

// Resize listener
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(() => fitStageCanvas()).observe(el('stageViewport'));
}
window.addEventListener('resize', () => {
  fitStageCanvas();
  if (window.innerWidth > 960) setInspectorOpen(false);
});

// ---------- Boot ----------
project = loadInitialProject();
initSwatches();
setTool('pen');
resizeBuffers();
translate();
syncAllUI();
