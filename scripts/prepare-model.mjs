// Downloads the ViT-tiny checkpoint and repacks it into a flat float16 blob
// that the browser can memory-map in one fetch.
//
// Output:
//   public/model/vit-tiny.fp16.bin   all tensors, concatenated
//   public/model/manifest.json       tensor offsets, shapes, model config
//   public/model/labels.json         ImageNet-1k class names
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const REPO = 'WinKawaks/vit-tiny-patch16-224';
const BASE = `https://huggingface.co/${REPO}/resolve/main`;
const CACHE = 'tmp/model.safetensors';
const OUT_DIR = 'public/model';

const floatView = new Float32Array(1);
const int32View = new Int32Array(floatView.buffer);

function toHalf(val) {
  floatView[0] = val;
  const x = int32View[0];
  let bits = (x >> 16) & 0x8000;
  let m = (x >> 12) & 0x07ff;
  const e = (x >> 23) & 0xff;
  if (e < 103) return bits;
  if (e > 142) {
    bits |= 0x7c00;
    bits |= (e === 255 ? 0 : 1) && x & 0x007fffff;
    return bits;
  }
  if (e < 113) {
    m |= 0x0800;
    bits |= (m >> (114 - e)) + ((m >> (113 - e)) & 1);
    return bits;
  }
  bits |= ((e - 112) << 10) | (m >> 1);
  bits += m & 1;
  return bits;
}

async function checkpoint() {
  if (existsSync(CACHE)) {
    console.log(`using cached ${CACHE}`);
    return readFile(CACHE);
  }
  console.log(`downloading ${REPO} (23 MB, once)`);
  const res = await fetch(`${BASE}/model.safetensors`);
  if (!res.ok) throw new Error(`download failed: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await mkdir('tmp', { recursive: true });
  await writeFile(CACHE, buf);
  return buf;
}

// The flat blob keeps the checkpoint's row-major order, so a Linear weight
// stays [out][in] and the matvec in the browser can read it contiguously.
const TENSORS = [
  'vit.embeddings.patch_embeddings.projection.weight',
  'vit.embeddings.patch_embeddings.projection.bias',
  'vit.embeddings.cls_token',
  'vit.embeddings.position_embeddings',
  'vit.layernorm.weight',
  'vit.layernorm.bias',
  'classifier.weight',
  'classifier.bias'
];

for (let i = 0; i < 12; i++) {
  const p = `vit.encoder.layer.${i}`;
  TENSORS.push(
    `${p}.layernorm_before.weight`,
    `${p}.layernorm_before.bias`,
    `${p}.attention.attention.query.weight`,
    `${p}.attention.attention.query.bias`,
    `${p}.attention.attention.key.weight`,
    `${p}.attention.attention.key.bias`,
    `${p}.attention.attention.value.weight`,
    `${p}.attention.attention.value.bias`,
    `${p}.attention.output.dense.weight`,
    `${p}.attention.output.dense.bias`,
    `${p}.layernorm_after.weight`,
    `${p}.layernorm_after.bias`,
    `${p}.intermediate.dense.weight`,
    `${p}.intermediate.dense.bias`,
    `${p}.output.dense.weight`,
    `${p}.output.dense.bias`
  );
}

// Short names keep the manifest readable and the browser code terse.
function shortName(name) {
  return name
    .replace('vit.embeddings.patch_embeddings.projection', 'patch')
    .replace('vit.embeddings.', 'emb.')
    .replace('vit.encoder.layer.', 'L')
    .replace('vit.layernorm', 'norm')
    .replace('.attention.attention', '.attn')
    .replace('.attention.output.dense', '.attn.proj')
    .replace('.intermediate.dense', '.mlp.fc1')
    .replace('.output.dense', '.mlp.fc2')
    .replace('.layernorm_before', '.ln1')
    .replace('.layernorm_after', '.ln2');
}

const buf = await checkpoint();
const headerLen = Number(buf.readBigUInt64LE(0));
const header = JSON.parse(buf.subarray(8, 8 + headerLen).toString('utf8'));
const dataStart = 8 + headerLen;
const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

const chunks = [];
const manifest = { tensors: {} };
let offset = 0;
let params = 0;

for (const name of TENSORS) {
  const entry = header[name];
  if (!entry) throw new Error(`tensor missing from checkpoint: ${name}`);
  if (entry.dtype !== 'F32') throw new Error(`unexpected dtype ${entry.dtype} for ${name}`);
  const [start, end] = entry.data_offsets;
  const count = (end - start) / 4;
  const half = new Uint16Array(count);
  for (let i = 0; i < count; i++) half[i] = toHalf(view.getFloat32(dataStart + start + i * 4, true));
  chunks.push(Buffer.from(half.buffer, half.byteOffset, half.byteLength));

  const key = shortName(name);
  manifest.tensors[key] = { offset, length: half.length, shape: entry.shape };
  offset += half.length;
  params += half.length;
}

await mkdir(OUT_DIR, { recursive: true });
const blob = Buffer.concat(chunks);
await writeFile(path.join(OUT_DIR, 'vit-tiny.fp16.bin'), blob);

const config = await (await fetch(`${BASE}/config.json`)).json();
manifest.model = {
  name: REPO,
  architecture: config.architectures[0],
  imageSize: config.image_size,
  patchSize: config.patch_size,
  hiddenSize: config.hidden_size,
  layers: config.num_hidden_layers,
  heads: config.num_attention_heads,
  mlpSize: config.intermediate_size,
  classes: Object.keys(config.id2label).length,
  layerNormEps: config.layer_norm_eps,
  activation: config.hidden_act
};
manifest.dtype = 'float16';
manifest.paramCount = params;
manifest.generatedFrom = `https://huggingface.co/${REPO}`;
await writeFile(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

const labels = [];
for (let i = 0; i < manifest.model.classes; i++) labels.push(config.id2label[String(i)]);
await writeFile(path.join(OUT_DIR, 'labels.json'), JSON.stringify(labels));

console.log(`tensors   ${Object.keys(manifest.tensors).length}`);
console.log(`params    ${params.toLocaleString('en-US')}`);
console.log(`blob      ${(blob.length / 1e6).toFixed(2)} MB (float16)`);
console.log(`labels    ${labels.length}`);
