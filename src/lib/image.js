// Turns an image into the tensor the model expects: 224x224, centre crop,
// CHW order, values in [-1, 1] (mean 0.5 and std 0.5 in the model card).
export async function imageToTensor(url) {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();

  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - side) / 2;
  const sy = (img.naturalHeight - side) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = 224;
  canvas.height = 224;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, 224, 224);

  const { data } = ctx.getImageData(0, 0, 224, 224);
  const plane = 224 * 224;
  const tensor = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    tensor[i] = data[i * 4] / 127.5 - 1;
    tensor[plane + i] = data[i * 4 + 1] / 127.5 - 1;
    tensor[2 * plane + i] = data[i * 4 + 2] / 127.5 - 1;
  }
  return tensor;
}
