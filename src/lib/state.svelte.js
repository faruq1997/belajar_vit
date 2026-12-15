import { imageToTensor } from './image.js';

// One shared state object for the whole page. The board writes to it, the
// article reads from it through anchor links.
export const app = $state({
  modelStatus: 'loading', // loading | ready | error
  modelStage: '',
  modelProgress: 0,
  modelReceived: 0,
  modelTotal: 0,
  modelError: '',
  config: null,

  credits: [],
  labels: [],
  activeSample: null,
  imageUrl: '',
  imageAlt: '',
  imageCredit: null,
  uploadError: '',

  pixels: null, // Float32Array CHW of the current image, kept for patch previews
  result: null,
  running: false,
  error: '',
  runProgress: { done: 0, total: 12 },

  token: 0, // 0 = [CLS], 1..196 = patch
  lastPatch: 105,
  layer: 11,
  head: 'all' // 'all' or 0..2
});

const cache = new Map();
let worker = null;
let requestId = 0;
let busy = false;
let currentKey = '';
let pending = null;
let uploadUrl = '';

const assetUrl = (path) => new URL(path, document.baseURI).href;

export function boot() {
  if (worker) return;
  loadAssets();

  worker = new Worker(new URL('./model/worker.js', import.meta.url), { type: 'module' });
  worker.addEventListener('message', onMessage);
  worker.addEventListener('error', (event) => {
    app.modelStatus = 'error';
    app.modelError = event.message || 'Worker gagal dijalankan.';
  });
  worker.postMessage({ type: 'init', baseUrl: assetUrl('model/') });
}

async function loadAssets() {
  try {
    const [credits, labels] = await Promise.all([
      fetch(assetUrl('samples/credits.json')).then((r) => r.json()),
      fetch(assetUrl('model/labels.json')).then((r) => r.json())
    ]);
    app.credits = credits;
    app.labels = labels;
    if (!app.imageUrl && credits.length) selectSample(credits[0].id);
  } catch {
    app.error = 'Daftar gambar contoh atau nama kelas gagal dimuat. Muat ulang halaman.';
  }
}

function onMessage(event) {
  const msg = event.data;
  switch (msg.type) {
    case 'stage':
      app.modelStage = msg.stage;
      app.modelProgress = msg.value;
      if (msg.total) {
        app.modelReceived = msg.received;
        app.modelTotal = msg.total;
      }
      break;
    case 'ready':
      app.config = msg.config;
      app.modelStatus = 'ready';
      if (pending) {
        const next = pending;
        pending = null;
        start(next);
      }
      break;
    case 'progress':
      if (msg.requestId === requestId) app.runProgress = { done: msg.done, total: msg.total };
      break;
    case 'result':
      if (msg.requestId !== requestId) return;
      finish(
        {
          ms: msg.ms,
          probs: msg.probs,
          logits: msg.logits,
          attention: msg.attention,
          clsTrail: msg.clsTrail,
          initialPatches: msg.initialPatches,
          finalNorm: msg.finalNorm
        },
        currentKey
      );
      break;
    case 'error':
      app.error = msg.message;
      app.running = false;
      busy = false;
      break;
  }
}

function finish(result, key) {
  app.result = result;
  if (key) cache.set(key, { result, pixels: app.pixels });
  app.running = false;
  busy = false;
  const next = pending;
  pending = null;
  if (next && next.key !== key) start(next);
}

function start(request) {
  if (app.modelStatus !== 'ready' || busy) {
    pending = request;
    return;
  }
  app.activeSample = request.sampleId;
  app.imageUrl = request.url;
  app.imageAlt = request.alt;
  app.imageCredit = request.credit;
  app.token = 0;
  app.error = '';
  app.uploadError = '';

  const cached = cache.get(request.key);
  if (cached) {
    app.result = cached.result;
    app.pixels = cached.pixels;
    return;
  }

  busy = true;
  app.running = true;
  app.result = null;
  app.runProgress = { done: 0, total: 12 };
  currentKey = request.key;
  requestId += 1;
  const id = requestId;

  imageToTensor(request.url)
    .then((pixels) => {
      app.pixels = pixels;
      // A copy travels to the worker so the main thread keeps its own pixels.
      const sent = pixels.slice();
      worker.postMessage({ type: 'run', pixels: sent, requestId: id }, [sent.buffer]);
    })
    .catch(() => {
      if (id !== requestId) return;
      app.error = 'Gambar tidak bisa dibaca. Coba berkas PNG atau JPG.';
      app.running = false;
      busy = false;
    });
}

export function selectSample(id) {
  const sample = app.credits.find((c) => c.id === id);
  if (!sample) return;
  app.uploadError = '';
  start({
    sampleId: id,
    url: assetUrl(`samples/${id}.jpg`),
    alt: sample.alt,
    credit: sample,
    key: `sample:${id}`
  });
}

export function uploadImage(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    app.uploadError = 'Berkas harus berupa gambar (PNG, JPG, atau WebP).';
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    app.uploadError = 'Ukuran gambar melebihi 8 MB.';
    return;
  }
  if (uploadUrl) URL.revokeObjectURL(uploadUrl);
  uploadUrl = URL.createObjectURL(file);
  start({
    sampleId: null,
    url: uploadUrl,
    alt: `Gambar yang diunggah: ${file.name}`,
    credit: null,
    key: `upload:${file.name}:${file.size}:${file.lastModified}`
  });
}

export function retryModel() {
  app.modelStatus = 'loading';
  app.modelError = '';
  app.modelProgress = 0;
  app.modelStage = '';
  worker?.postMessage({ type: 'init', baseUrl: assetUrl('model/') });
}

/** Attention row for the inspected token, averaged over heads when asked. */
export function attentionRow(result, token, layer, head) {
  const T = 197;
  const weights = result.attention[layer];
  const row = new Float32Array(T);
  if (head === 'all') {
    const H = 3;
    for (let h = 0; h < H; h++) {
      const offset = h * T * T + token * T;
      for (let k = 0; k < T; k++) row[k] += weights[offset + k] / H;
    }
  } else {
    const offset = head * T * T + token * T;
    for (let k = 0; k < T; k++) row[k] = weights[offset + k];
  }
  return row;
}

/** Top-k entries of row[1..196] (patches only), descending. */
export function topPatches(row, k = 5) {
  const idx = [];
  for (let i = 1; i < row.length; i++) idx.push(i);
  idx.sort((a, b) => row[b] - row[a]);
  return idx.slice(0, k).map((token) => ({ token, patch: token - 1, weight: row[token] }));
}
