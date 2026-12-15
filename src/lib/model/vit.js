// ViT-tiny forward pass in plain float32 math.
// Every operation mirrors the reference implementation in Hugging Face
// `ViTForImageClassification`, so the numbers can be checked against it.
//
// The loops are written for typed arrays: weights are hoisted out of hot paths
// and every inner loop reads contiguous memory.

const scratch = new Float32Array(1);

/** Decode one IEEE-754 binary16 value to float32. */
export function halfToFloat(h) {
  const sign = (h & 0x8000) >> 15;
  const exp = (h & 0x7c00) >> 10;
  const frac = h & 0x03ff;
  if (exp === 0) {
    scratch[0] = frac * 5.960464477539063e-8;
  } else if (exp === 31) {
    scratch[0] = frac ? NaN : Infinity;
  } else {
    scratch[0] = Math.pow(2, exp - 15) * (1 + frac / 1024);
  }
  return sign ? -scratch[0] : scratch[0];
}

/**
 * Turn a float16 blob into named float32 tensors.
 * @param {any} manifest parsed manifest.json
 * @param {Uint16Array} half all tensors concatenated
 */
export function decodeWeights(manifest, half) {
  /** @type {Record<string, Float32Array>} */
  const tensors = {};
  for (const [name, meta] of Object.entries(manifest.tensors)) {
    const { offset, length } = /** @type {{offset:number,length:number}} */ (meta);
    const out = new Float32Array(length);
    for (let i = 0; i < length; i++) out[i] = halfToFloat(half[offset + i]);
    tensors[name] = out;
  }
  return tensors;
}

// Error function, Abramowitz and Stegun 7.1.26 (max abs error 1.5e-7).
// GELU in the original ViT is the exact erf form, not the tanh approximation.
function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

/** out[o..] = sum_i src[i..] * W[o*nIn + i] + b[o] for one token. */
function linear(src, src0, nIn, W, b, out, out0, nOut) {
  for (let o = 0; o < nOut; o++) {
    let acc = b ? b[o] : 0;
    const wBase = o * nIn;
    for (let i = 0; i < nIn; i++) acc += src[src0 + i] * W[wBase + i];
    out[out0 + o] = acc;
  }
}

/** Normalize one token of `n` features and write it to `out`. */
function layerNorm(src, src0, n, weight, bias, eps, out, out0) {
  let mean = 0;
  for (let i = 0; i < n; i++) mean += src[src0 + i];
  mean /= n;
  let variance = 0;
  for (let i = 0; i < n; i++) {
    const d = src[src0 + i] - mean;
    variance += d * d;
  }
  const inv = 1 / Math.sqrt(variance / n + eps);
  for (let i = 0; i < n; i++) {
    out[out0 + i] = (src[src0 + i] - mean) * inv * weight[i] + bias[i];
  }
}

function softmaxInPlace(arr, start, n) {
  let max = -Infinity;
  for (let i = 0; i < n; i++) if (arr[start + i] > max) max = arr[start + i];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const e = Math.exp(arr[start + i] - max);
    arr[start + i] = e;
    sum += e;
  }
  const inv = 1 / sum;
  for (let i = 0; i < n; i++) arr[start + i] *= inv;
}

/**
 * Run one image through the network.
 *
 * @param {Record<string, Float32Array>} w decoded tensors
 * @param {{imageSize:number,patchSize:number,hiddenSize:number,layers:number,heads:number,mlpSize:number,classes:number,layerNormEps:number}} config
 * @param {Float32Array} pixels CHW, values in [-1, 1]
 * @param {(done:number,total:number)=>void} [onProgress]
 */
export function runViT(w, config, pixels, onProgress) {
  const { imageSize, patchSize, hiddenSize: D, layers: L, heads: H, mlpSize, layerNormEps: eps } = config;
  const grid = imageSize / patchSize;
  const patchDim = 3 * patchSize * patchSize;
  const T = grid * grid + 1; // + CLS token
  const headDim = D / H;
  const scale = 1 / Math.sqrt(headDim);

  const tokens = new Float32Array(T * D);

  // Patch embedding. A 16x16 stride-16 convolution equals flattening each
  // patch to 768 numbers and running one linear layer per patch position.
  const patchW = w['patch.weight'];
  const patchB = w['patch.bias'];
  const patch = new Float32Array(patchDim);
  for (let py = 0; py < grid; py++) {
    for (let px = 0; px < grid; px++) {
      let k = 0;
      for (let c = 0; c < 3; c++) {
        const plane = c * imageSize * imageSize;
        for (let ky = 0; ky < patchSize; ky++) {
          const row = plane + (py * patchSize + ky) * imageSize + px * patchSize;
          for (let kx = 0; kx < patchSize; kx++) patch[k++] = pixels[row + kx];
        }
      }
      const outBase = (1 + py * grid + px) * D;
      for (let o = 0; o < D; o++) {
        let acc = patchB[o];
        const wBase = o * patchDim;
        for (let i = 0; i < patchDim; i++) acc += patch[i] * patchW[wBase + i];
        tokens[outBase + o] = acc;
      }
    }
  }

  // CLS token and positional embedding.
  const cls = w['emb.cls_token'];
  for (let i = 0; i < D; i++) tokens[i] = cls[i];
  const pos = w['emb.position_embeddings'];
  for (let i = 0; i < T * D; i++) tokens[i] += pos[i];

  const initialPatches = tokens.slice(D);

  /** @type {Float32Array[]} one attention tensor per layer: heads * T * T */
  const attention = [];
  /** @type {Float32Array[]} CLS vector as it enters each layer */
  const clsTrail = [];

  const normed = new Float32Array(T * D);
  const Q = new Float32Array(T * D);
  const K = new Float32Array(T * D);
  const V = new Float32Array(T * D);
  const attnOut = new Float32Array(T * D);
  const projected = new Float32Array(T * D);
  const mlpHidden = new Float32Array(T * mlpSize);
  const scores = new Float32Array(T);
  const row = new Float32Array(D);

  for (let layer = 0; layer < L; layer++) {
    const p = `L${layer}`;
    clsTrail.push(tokens.slice(0, D));

    const ln1w = w[`${p}.ln1.weight`];
    const ln1b = w[`${p}.ln1.bias`];
    const qw = w[`${p}.attn.query.weight`];
    const qb = w[`${p}.attn.query.bias`];
    const kw = w[`${p}.attn.key.weight`];
    const kb = w[`${p}.attn.key.bias`];
    const vw = w[`${p}.attn.value.weight`];
    const vb = w[`${p}.attn.value.bias`];
    const ow = w[`${p}.attn.proj.weight`];
    const ob = w[`${p}.attn.proj.bias`];
    const ln2w = w[`${p}.ln2.weight`];
    const ln2b = w[`${p}.ln2.bias`];
    const f1w = w[`${p}.mlp.fc1.weight`];
    const f1b = w[`${p}.mlp.fc1.bias`];
    const f2w = w[`${p}.mlp.fc2.weight`];
    const f2b = w[`${p}.mlp.fc2.bias`];

    // LayerNorm is per token: each row of 192 numbers is normalized alone.
    for (let t = 0; t < T; t++) {
      layerNorm(tokens, t * D, D, ln1w, ln1b, eps, normed, t * D);
      linear(normed, t * D, D, qw, qb, Q, t * D, D);
      linear(normed, t * D, D, kw, kb, K, t * D, D);
      linear(normed, t * D, D, vw, vb, V, t * D, D);
    }

    const layerAttn = new Float32Array(H * T * T);
    for (let h = 0; h < H; h++) {
      const hOff = h * headDim;
      const base = h * T * T;
      for (let t = 0; t < T; t++) {
        const qBase = t * D + hOff;
        for (let s = 0; s < T; s++) {
          const kBase = s * D + hOff;
          let dot = 0;
          for (let d = 0; d < headDim; d++) dot += Q[qBase + d] * K[kBase + d];
          scores[s] = dot * scale;
        }
        softmaxInPlace(scores, 0, T);
        layerAttn.set(scores, base + t * T);
        for (let d = 0; d < headDim; d++) row[d] = 0;
        for (let s = 0; s < T; s++) {
          const weight = scores[s];
          const vBase = s * D + hOff;
          for (let d = 0; d < headDim; d++) row[d] += weight * V[vBase + d];
        }
        for (let d = 0; d < headDim; d++) attnOut[t * D + hOff + d] = row[d];
      }
    }
    attention.push(layerAttn);

    for (let t = 0; t < T; t++) {
      linear(attnOut, t * D, D, ow, ob, projected, t * D, D);
      for (let i = 0; i < D; i++) tokens[t * D + i] += projected[t * D + i];
    }

    for (let t = 0; t < T; t++) {
      layerNorm(tokens, t * D, D, ln2w, ln2b, eps, normed, t * D);
      const hiddenBase = t * mlpSize;
      for (let j = 0; j < mlpSize; j++) {
        let acc = f1b[j];
        const wBase = j * D;
        for (let i = 0; i < D; i++) acc += normed[t * D + i] * f1w[wBase + i];
        mlpHidden[hiddenBase + j] = 0.5 * acc * (1 + erf(acc * 0.7071067811865476));
      }
      for (let k = 0; k < D; k++) {
        let acc = f2b[k];
        const wBase = k * mlpSize;
        for (let j = 0; j < mlpSize; j++) acc += mlpHidden[hiddenBase + j] * f2w[wBase + j];
        tokens[t * D + k] += acc;
      }
    }
    onProgress?.(layer + 1, L);
  }

  const finalNorm = new Float32Array(D);
  layerNorm(tokens, 0, D, w['norm.weight'], w['norm.bias'], eps, finalNorm, 0);

  const logits = new Float32Array(config.classes);
  linear(finalNorm, 0, D, w['classifier.weight'], w['classifier.bias'], logits, 0, config.classes);
  const probs = logits.slice();
  softmaxInPlace(probs, 0, config.classes);

  return { logits, probs, attention, clsTrail, finalNorm, initialPatches, config };
}

/** Top-k class indices by probability, descending. */
export function topK(probs, k = 5) {
  const idx = Array.from(probs.keys());
  idx.sort((a, b) => probs[b] - probs[a]);
  return idx.slice(0, k);
}
