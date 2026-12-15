<script>
  import { onMount } from 'svelte';
  import { app, boot } from './lib/state.svelte.js';
  import Board from './lib/components/Board.svelte';
  import Article from './lib/components/Article.svelte';

  onMount(boot);
</script>

<a class="skip-link" href="#papan">Lompat ke papan</a>

<header class="top">
  <div class="shell top__inner">
    <a class="brand" href="#papan">
      <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true">
        <rect x="0.5" y="0.5" width="6" height="6" fill="currentColor" />
        <rect x="9.5" y="0.5" width="6" height="6" fill="var(--accent)" />
        <rect x="0.5" y="9.5" width="6" height="6" fill="currentColor" />
        <rect x="9.5" y="9.5" width="6" height="6" fill="currentColor" />
      </svg>
      <span>ViT Explainer</span>
    </a>
    <nav aria-label="Bagian halaman">
      <a href="#papan">Papan</a>
      <a href="#artikel">Penjelasan</a>
      <a href="#sumber">Sumber</a>
    </nav>
  </div>
</header>

<main>
  <section class="hero">
    <div class="shell">
      <h1>Melihat cara Vision Transformer membaca gambar</h1>
      <p class="lede">
        ViT tidak memindai gambar dengan jendela kecil. Ia memotong gambar menjadi 196 patch,
        mengubah tiap patch menjadi vektor 192 angka, lalu membiarkan patch-patch itu saling memberi
        tahu isinya. Papan di bawah menjalankan ViT-Tiny sungguhan di peramban Anda: pilih gambar,
        pilih patch, pilih blok.
      </p>
      <p class="facts">
        ViT-Tiny, 5.717.416 parameter, dilatih pada ImageNet-1k. 12 blok, 3 head, patch 16 × 16.
      </p>
    </div>
  </section>

  <div class="shell">
    <Board />
  </div>

  <Article />

  <section class="sources" id="sumber" aria-labelledby="sumber-title">
    <div class="shell">
      <h2 id="sumber-title">Sumber</h2>
      <div class="sources__grid">
        <div>
          <h3>Model dan makalah</h3>
          <ul>
            <li>
              <a href="https://huggingface.co/WinKawaks/vit-tiny-patch16-224" rel="noreferrer noopener" target="_blank">
                WinKawaks/vit-tiny-patch16-224
              </a>
              di Hugging Face. Bobot asli dalam float32, dikonversi ke float16 oleh skrip di repositori ini.
            </li>
            <li>
              Dosovitskiy dkk.,
              <a href="https://arxiv.org/abs/2010.11929" rel="noreferrer noopener" target="_blank">
                An Image is Worth 16x16 Words
              </a>
              (2020). Makalah asal Vision Transformer.
            </li>
            <li>
              Jain dan Wallace,
              <a href="https://arxiv.org/abs/1908.04626" rel="noreferrer noopener" target="_blank">
                Attention is not Explanation
              </a>
              (2019). Kritik terhadap peta perhatian sebagai penjelasan.
            </li>
          </ul>
        </div>
        <div>
          <h3>Pustaka visual</h3>
          <ul>
            <li>
              <a href="https://poloclub.github.io/cnn-explainer/" rel="noreferrer noopener" target="_blank">CNN Explainer</a>
              (Wang dkk., 2020). Pola interaksi yang dipakai papan ini, yaitu memilih satu patch lalu
              melihat isinya.
            </li>
            <li>
              <a href="https://poloclub.github.io/transformer-explainer/" rel="noreferrer noopener" target="_blank">Transformer Explainer</a>
              (Cho dkk., 2026). Contoh penjelasan Transformer yang berjalan langsung di peramban.
            </li>
          </ul>
        </div>
        <div>
          <h3>Foto contoh</h3>
          <ul class="credits">
            {#each app.credits as sample (sample.id)}
              <li>
                <a href={sample.sourceUrl} rel="noreferrer noopener" target="_blank">{sample.author}</a>,
                <a href={sample.licenseUrl} rel="noreferrer noopener" target="_blank">{sample.license}</a>
                melalui Lorem Picsum.
              </li>
            {:else}
              <li>Daftar foto belum termuat.</li>
            {/each}
          </ul>
        </div>
      </div>
      <p class="colophon">
        Kode halaman ini berlisensi MIT. Gambar yang Anda unggah tidak dikirim ke mana pun: semua
        perhitungan terjadi di peramban, di dalam Web Worker.
      </p>
    </div>
  </section>
</main>

<footer class="foot">
  <div class="shell foot__inner">
    <span>ViT Explainer</span>
    <span>Dibuat dengan Svelte. Inferensi memakai JavaScript murni.</span>
  </div>
</footer>

<style>
  .skip-link {
    position: fixed;
    top: 8px;
    left: 8px;
    z-index: 100;
    padding: 12px 16px;
    color: var(--ink);
    background: var(--paper);
    border: 2px solid currentColor;
    transform: translateY(-200%);
  }

  .skip-link:focus {
    transform: translateY(0);
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .top {
    border-bottom: 1px solid var(--rule);
  }

  .top__inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 54px;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ink);
    text-decoration: none;
  }

  nav {
    display: flex;
    gap: 18px;
  }

  nav a {
    font-size: 0.8125rem;
    color: var(--ink-2);
    text-decoration: none;
    padding: 6px 0;
  }

  @media (pointer: coarse) {
    .brand,
    nav a {
      min-height: 44px;
      display: inline-flex;
      align-items: center;
    }
  }

  nav a:hover {
    color: var(--ink);
    text-decoration: underline;
    text-decoration-color: var(--accent);
  }

  .hero {
    padding: 46px 0 30px;
  }

  .hero h1 {
    max-width: 17ch;
    font-family: var(--font-serif);
    font-size: clamp(2.1rem, 5.4vw, 3.5rem);
    font-weight: 500;
    line-height: 1.04;
    letter-spacing: -0.022em;
  }

  .lede {
    max-width: 62ch;
    margin-top: 18px;
    font-family: var(--font-serif);
    font-size: 1.1875rem;
    line-height: 1.55;
    color: var(--ink);
  }

  .facts {
    margin-top: 14px;
    font-size: 0.8125rem;
    color: var(--ink-2);
  }

  .sources {
    margin-top: 76px;
    padding: 34px 0 40px;
    border-top: 1px solid var(--rule-strong);
    background: var(--surface);
  }

  .sources h2 {
    font-family: var(--font-serif);
    font-size: 1.75rem;
    font-weight: 500;
  }

  .sources__grid {
    display: grid;
    gap: 26px 40px;
    margin-top: 18px;
  }

  .sources h3 {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--ink-2);
    margin-bottom: 8px;
  }

  .sources ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
    font-size: 0.875rem;
    line-height: 1.5;
    color: var(--ink-2);
    max-width: 44ch;
  }

  .credits li {
    font-size: 0.8125rem;
  }

  .colophon {
    margin-top: 28px;
    padding-top: 14px;
    border-top: 1px solid var(--rule);
    font-size: 0.75rem;
    color: var(--ink-2);
    max-width: 70ch;
  }

  .foot {
    border-top: 1px solid var(--rule);
    padding: 16px 0 22px;
  }

  .foot__inner {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 6px 16px;
    font-size: 0.75rem;
    color: var(--ink-2);
  }

  @media (min-width: 860px) {
    .sources__grid {
      grid-template-columns: 1fr 1fr 1fr;
    }
  }
</style>
