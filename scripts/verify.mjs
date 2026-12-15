// Runs the same float32 forward pass the browser uses, on raw pixels that
// scripts/fetch-samples.ps1 exported. Prints top-5 so the labels can be checked
// against what is actually in each photo.
//
//   node scripts/verify.mjs            tmp/raw, 224 straight from the 900px source
//   node scripts/verify.mjs raw448     the 448px page image scaled down again,
//                                      which is what the canvas in the browser sees
import { readFile } from 'node:fs/promises';
import { decodeWeights, runViT, topK } from '../src/lib/model/vit.js';

const rawDir = process.argv[2] ?? 'raw';

const manifest = JSON.parse(await readFile('public/model/manifest.json', 'utf8'));
const labels = JSON.parse(await readFile('public/model/labels.json', 'utf8'));
const file = await readFile('public/model/vit-tiny.fp16.bin');
// Copy into a fresh buffer so the Uint16 view starts at an aligned offset.
const halves = new Uint16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

const t0 = performance.now();
const weights = decodeWeights(manifest, halves);
console.log(`weights decoded in ${(performance.now() - t0).toFixed(0)} ms`);

const credits = JSON.parse(await readFile('public/samples/credits.json', 'utf8'));
const config = { ...manifest.model, layerNormEps: manifest.model.layerNormEps };

for (const sample of credits) {
  let rgb;
  try {
    rgb = await readFile(`tmp/${rawDir}/${sample.id}.rgb`);
  } catch {
    continue; // export only the samples you are checking
  }
  const pixels = new Float32Array(3 * 224 * 224);
  for (let i = 0; i < 224 * 224; i++) {
    for (let c = 0; c < 3; c++) pixels[c * 224 * 224 + i] = rgb[i * 3 + c] / 127.5 - 1;
  }
  const start = performance.now();
  const out = runViT(weights, config, pixels);
  const ms = performance.now() - start;
  const best = topK(out.probs, 5);
  console.log(`\n${sample.id}  (${ms.toFixed(0)} ms, forward pass)`);
  for (const i of best) {
    console.log(`  ${(out.probs[i] * 100).toFixed(1).padStart(5)}%  ${labels[i]}`);
  }
}
