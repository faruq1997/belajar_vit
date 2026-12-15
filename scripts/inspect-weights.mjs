// Dump safetensors tensor names, shapes and dtypes of the ViT-tiny checkpoint.
const URL = 'https://huggingface.co/WinKawaks/vit-tiny-patch16-224/resolve/main/model.safetensors';

const res = await fetch(URL);
if (!res.ok) throw new Error(`download failed: ${res.status}`);
const buf = Buffer.from(await res.arrayBuffer());
const headerLen = Number(buf.readBigUInt64LE(0));
const header = JSON.parse(buf.subarray(8, 8 + headerLen).toString('utf8'));

const keys = Object.keys(header).filter((k) => k !== '__metadata__').sort();
for (const k of keys) {
  const { dtype, shape } = header[k];
  console.log(`${k.padEnd(58)} ${dtype} [${shape.join(', ')}]`);
}
console.log(`\n${keys.length} tensors, file ${(buf.length / 1e6).toFixed(1)} MB`);
