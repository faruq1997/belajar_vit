// Inference worker. It owns the weights so the main thread stays free to paint
// progress while the forward pass runs.
import { decodeWeights, runViT } from './vit.js';

let weights = null;
let config = null;

const post = (message, transfer) => self.postMessage(message, transfer ?? []);

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (msg.type === 'init') init(msg.baseUrl);
  else if (msg.type === 'run') run(msg.pixels, msg.requestId);
});

async function init(baseUrl) {
  try {
    post({ type: 'stage', stage: 'manifest', value: 0 });
    const manifest = await fetchJson(baseUrl + 'manifest.json');

    post({ type: 'stage', stage: 'download', value: 0 });
    const response = await fetch(baseUrl + 'vit-tiny.fp16.bin');
    if (!response.ok) throw new Error(`bobot tidak ditemukan (${response.status})`);
    const total = Number(response.headers.get('content-length')) || 0;
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      post({ type: 'stage', stage: 'download', value: total ? received / total : 0, received, total });
    }
    const bytes = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }

    post({ type: 'stage', stage: 'decode', value: 0 });
    weights = decodeWeights(manifest, new Uint16Array(bytes.buffer));
    config = manifest.model;
    post({ type: 'ready', config });
  } catch (error) {
    post({ type: 'error', message: error?.message ?? String(error) });
  }
}

function run(pixels, requestId) {
  try {
    const started = performance.now();
    const out = runViT(weights, config, pixels, (done, total) =>
      post({ type: 'progress', requestId, done, total })
    );
    const ms = performance.now() - started;
    const { attention, clsTrail, initialPatches, finalNorm, probs, logits } = out;
    post(
      { type: 'result', requestId, ms, probs, logits, attention, clsTrail, initialPatches, finalNorm },
      [
        probs.buffer,
        logits.buffer,
        initialPatches.buffer,
        finalNorm.buffer,
        ...attention.map((a) => a.buffer),
        ...clsTrail.map((c) => c.buffer)
      ]
    );
  } catch (error) {
    post({ type: 'error', message: error?.message ?? String(error) });
  }
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} gagal dimuat (${response.status})`);
  return response.json();
}
