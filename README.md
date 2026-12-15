# ViT Explainer

Penjelasan interaktif Vision Transformer dalam Bahasa Indonesia. Model ViT-Tiny
(5.717.416 parameter, ImageNet-1k) berjalan sepenuhnya di peramban: bobot 11,4 MB
diunduh sekali, lalu forward pass dihitung dengan JavaScript biasa di dalam Web
Worker. Tidak ada server inferensi dan tidak ada pustaka ONNX/WASM.

**Yang bisa dilakukan di halaman:**

- memilih enam foto contoh atau mengunggah foto sendiri (dipotong tengah ke 224 × 224);
- mengklik salah satu dari 196 patch untuk memeriksa token itu;
- memilih blok 1–12 dan head 1–3, atau rata-rata ketiganya, untuk melihat peta perhatian;
- melihat isi vektor 768 angka sebelum dan 192 angka sesudah proyeksi patch;
- membaca lima kelas ImageNet teratas beserta probabilitasnya.

## Menjalankan

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # hasil di dist/, siap untuk hosting statis
npm run preview    # menyajikan dist/
```

`public/model/` dan `public/samples/` sudah berisi berkas hasil olahan, jadi
langkah di bawah ini hanya perlu diulang kalau ingin membangun ulang asetnya.

### Model

```bash
npm run prepare:model   # safetensors → public/model/vit-tiny.fp16.bin + manifest.json
```

Skrip ini mengunduh `WinKawaks/vit-tiny-patch16-224` dari Hugging Face
(22,9 MB float32), menyimpan cache di `tmp/`, lalu menulis ulang bobotnya sebagai
float16 (11,4 MB) plus `manifest.json` yang memuat offset tiap tensor. Nama tensor
dipendekkan (`L0.attn.query.weight` dan seterusnya) supaya loader di peramban tetap
sederhana. `labels.json` berisi 1000 nama kelas ImageNet.

### Foto contoh dan font

```bash
npm run fetch:samples   # butuh PowerShell + System.Drawing (Windows)
npm run fetch:fonts
```

`fetch:samples` mengunduh enam foto dari Lorem Picsum, memotongnya menjadi
persegi, lalu menulis tiga berkas per foto: `<id>.jpg` 448 × 448 untuk papan,
`t-<id>.jpg` 128 × 128 untuk pemilih, dan `tmp/raw/<id>.rgb` (224 × 224 RGB mentah)
untuk verifikasi Node. `fetch:fonts` mengunduh Newsreader dan Public Sans ke
`public/fonts/` dan menulis ulang CSS-nya agar tidak ada permintaan ke Google Fonts
saat halaman dibuka.

### Memeriksa model tanpa peramban

```bash
npm run verify            # memakai tmp/raw/       (224 langsung dari sumber 900 px)
node scripts/verify.mjs rawbox   # memakai tmp/rawbox/ (pengecilan rata-rata 2 × 2)
```

Skrip ini menjalankan `src/lib/model/vit.js`, berkas yang sama dengan yang dipakai
Worker di peramban, di atas piksel mentah, lalu mencetak lima kelas teratas tiap
foto. Inilah cara memastikan label yang ditampilkan papan masuk akal.

## Struktur

```
src/lib/model/vit.js       forward pass ViT-Tiny, float32, tanpa dependensi
src/lib/model/worker.js    Web Worker: unduh bobot, dekode float16, jalankan model
src/lib/state.svelte.js    state bersama, cache hasil per gambar, pilihan token/blok/head
src/lib/image.js           gambar → tensor CHW 3 × 224 × 224, nilai [-1, 1]
src/lib/components/        papan uji, grid patch, panel vektor, panel prediksi, artikel
scripts/prepare-model.mjs  konversi safetensors → float16 + manifest
scripts/verify.mjs         uji numerik lewat Node
public/model/              bobot float16, manifest, label
public/samples/            foto contoh + credits.json
public/fonts/              Newsreader, Public Sans
```

Catatan teknis singkat: `imageSize` 224, `patchSize` 16, grid 14 × 14 (196 patch +
satu token `[CLS]`), `hiddenSize` 192, 12 blok, 3 head (64 dimensi per head),
MLP 768, `layerNormEps` 1e-12, GELU bentuk erf eksak, normalisasi gambar
`(v − 127,5) / 127,5`, dan classifier ke 1000 kelas.

## Atribusi

**Model.** Bobot dari
[WinKawaks/vit-tiny-patch16-224](https://huggingface.co/WinKawaks/vit-tiny-patch16-224)
di Hugging Face, turunan dari `google/vit-base-patch16-224-in21k` yang dilatih ulang
pada ImageNet-1k. Lisensi model: Apache-2.0.

**Makalah.**

- Dosovitskiy dkk., *An Image is Worth 16x16 Words: Transformers for Image
  Recognition at Scale*, 2020. <https://arxiv.org/abs/2010.11929>
- Jain dan Wallace, *Attention is not Explanation*, 2019.
  <https://arxiv.org/abs/1908.04626>

**Pustaka visual.** Pola interaksi memilih satu patch lalu memeriksa isinya
mengikuti [CNN Explainer](https://poloclub.github.io/cnn-explainer/) (Wang dkk.,
2020) dan
[Transformer Explainer](https://poloclub.github.io/transformer-explainer/)
(Cho dkk., 2026), keduanya dari Polo Club of Data Science, Georgia Tech.
Proyek ini tidak menyalin kode atau aset keduanya.

**Foto.** Enam foto contoh berasal dari Unsplash melalui Lorem Picsum, masing-masing
dengan lisensi Unsplash. Daftar lengkap penulis dan tautan sumber ada di
[`public/samples/credits.json`](public/samples/credits.json) dan ditampilkan pula di
bagian Sumber pada halaman.

**Font.** Newsreader (Production Type) dan Public Sans (US Web Design System),
keduanya di bawah SIL Open Font License 1.1.

## Lisensi

Kode dalam repositori ini berlisensi MIT. Lihat [LICENSE](LICENSE). Lisensi itu
tidak mencakup bobot model (Apache-2.0), foto (Unsplash License), maupun font
(OFL 1.1).
