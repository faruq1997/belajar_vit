<script>
  import {
    app,
    selectSample,
    uploadImage,
    retryModel,
    attentionRow,
    topPatches
  } from '../state.svelte.js';
  import PatchGrid from './PatchGrid.svelte';
  import VectorPanel from './VectorPanel.svelte';
  import PredictionPanel from './PredictionPanel.svelte';
  import TokenStrip from './TokenStrip.svelte';

  const GRID = 14;
  const HEADS = [0, 1, 2];
  const LAYERS = Array.from({ length: 12 }, (_, i) => i);

  let stage = $state(0);
  const stages = [
    ['Gambar', 'Gambar dipotong ke 224 × 224 piksel sebelum masuk model.'],
    ['Patch', 'Gambar dibagi menjadi 196 patch berukuran 16 × 16 piksel.'],
    ['Token', 'Setiap patch diproyeksikan ke 192 dimensi dan ditambah posisi; token [CLS] melengkapi 197 token.'],
    ['Transformer', 'Dua belas blok memperbarui token melalui attention dan jaringan feed-forward.'],
    ['Prediksi', 'Vektor [CLS] akhir menghasilkan skor untuk 1000 kelas, lalu softmax menghasilkan probabilitas.']
  ];
  let destination = $state(1);
  let row = $derived(app.result ? attentionRow(app.result, app.token, app.layer, app.head) : null);
  let headWeights = $derived(app.result ? HEADS.map((h) => attentionRow(app.result, app.token, app.layer, h)[destination]) : []);
  let max = $derived.by(() => {
    if (!row) return 1;
    let m = 0;
    for (let i = 1; i < row.length; i++) if (row[i] > m) m = row[i];
    return m || 1;
  });
  let tops = $derived(row ? topPatches(row, 5) : []);
  let marks = $derived(tops.map((t) => t.token));

  const patchLabel = (patch) =>
    `p[${String(Math.floor(patch / GRID) + 1).padStart(2, '0')},${String((patch % GRID) + 1).padStart(2, '0')}]`;
  const tokenLabel = (token) => (token === 0 ? '[CLS]' : patchLabel(token - 1));
  const pct = (v) => `${(v * 100).toFixed(1).replace('.', ',')}%`;

  function choose(token) {
    app.token = token;
    if (token > 0) app.lastPatch = token;
  }

  function onFile(event) {
    const input = event.currentTarget;
    uploadImage(input.files?.[0]);
    input.value = '';
  }

  let modelBytes = $derived(
    app.modelTotal ? `${(app.modelTotal / 1e6).toFixed(1).replace('.', ',')} MB` : '11,4 MB'
  );
  let runShare = $derived(
    app.runProgress.total ? (app.runProgress.done / app.runProgress.total) * 100 : 0
  );
  let runSeconds = $derived(
    app.result?.ms ? (app.result.ms / 1000).toFixed(1).replace('.', ',') : null
  );
</script>

<section class="board" id="papan" aria-labelledby="board-title">
  <h2 class="board__title" id="board-title">Papan uji</h2>
  <section class="panel" aria-labelledby="flow-title">
    <h3 id="flow-title">Perjalanan gambar hingga prediksi</h3>
    <div class="layers" role="group" aria-label="Tahap alur model">
      {#each stages as item, i}
        <button class="chip" aria-pressed={stage === i} onclick={() => (stage = i)}>{i + 1}. {item[0]}</button>
      {/each}
    </div>
    <p aria-live="polite"><strong>{stages[stage][0]}.</strong> {stages[stage][1]}</p>
    <div class="layers">
      <button class="chip" disabled={stage === 0} onclick={() => stage--}>Sebelumnya</button>
      <button class="chip" disabled={stage === stages.length - 1} onclick={() => stage++}>Berikutnya</button>
    </div>
  </section>

  <div class="bar">
    <div class="picker">
      <span class="picker__label">Gambar</span>
      <div class="thumbs" role="group" aria-label="Pilih gambar contoh">
        {#each app.credits as sample (sample.id)}
          <button
            class="thumb"
            class:active={app.activeSample === sample.id}
            aria-pressed={app.activeSample === sample.id}
            onclick={() => selectSample(sample.id)}
          >
            <img
              src={`${import.meta.env.BASE_URL}samples/t-${sample.id}.jpg`}
              alt=""
              width="128"
              height="128"
              loading="lazy"
            />
            <span>{sample.label}</span>
          </button>
        {/each}
      </div>
      <label class="upload">
        <span>Unggah gambar</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" onchange={onFile} />
      </label>
    </div>

    <p class="status" aria-live="polite">
      {#if app.modelStatus === 'loading'}
        {#if app.modelStage === 'decode'}
          Menyiapkan 5.717.416 parameter.
        {:else}
          Memuat bobot {modelBytes} ({Math.round(app.modelProgress * 100)}%).
        {/if}
      {:else if app.modelStatus === 'error'}
        Model gagal dimuat.
      {:else if app.running}
        Menghitung blok {app.runProgress.done} dari {app.runProgress.total}.
      {:else if app.result}
        {#if runSeconds}
          Siap. 12 blok dihitung dalam {runSeconds} detik.
        {:else}
          Siap. ViT-Tiny, 12 blok, 3 head.
        {/if}
      {:else}
        Siap.
      {/if}
    </p>
  </div>

  {#if app.uploadError}
    <p class="alert" role="alert">{app.uploadError}</p>
  {/if}

  {#if app.modelStatus === 'error'}
    <div class="failure" role="alert">
      <p>Bobot model tidak bisa dimuat: {app.modelError}</p>
      <p class="note">
        Berkas model ada di <code>public/model/</code>. Jalankan <code>npm run prepare:model</code> lalu
        muat ulang.
      </p>
      <button class="chip" onclick={retryModel}>Coba muat ulang</button>
    </div>
  {:else}
    <div class="body">
      <figure class="frame">
        <div class="stage">
          {#if app.imageUrl}
            <img src={app.imageUrl} alt={app.imageAlt} width="448" height="448" fetchpriority="high" />
            <PatchGrid
              weights={row}
              selected={app.token}
              {max}
              {marks}
              onselect={choose}
            />
          {:else}
            <div class="stage__empty">Belum ada gambar.</div>
          {/if}

          {#if app.running}
            <div class="scrim">
              <p class="scrim__text">Blok {app.runProgress.done} / {app.runProgress.total}</p>
              <div
                class="scrim__track"
                role="progressbar"
                aria-label="Kemajuan inferensi"
                aria-valuemin="0"
                aria-valuemax="12"
                aria-valuenow={app.runProgress.done}
              >
                <span style:width="{runShare}%"></span>
              </div>
            </div>
          {/if}
        </div>
        {#if app.imageUrl}
          <div class="patch-controls" role="group" aria-label="Pilih patch berurutan">
            <button class="chip" disabled={!row || app.token === 1} onclick={() => choose(app.token === 0 ? 1 : app.token - 1)}>‹ Patch sebelumnya</button>
            <button class="chip" disabled={!row || app.token === GRID * GRID} onclick={() => choose(app.token === 0 ? 1 : app.token + 1)}>Patch berikutnya ›</button>
          </div>
        {/if}
        <figcaption>
          <span>14 × 14 patch, tiap kotak 16 × 16 piksel.</span>
          {#if app.imageCredit}
            <span>
              Foto:
              <a href={app.imageCredit.sourceUrl} rel="noreferrer noopener" target="_blank">
                {app.imageCredit.author}
              </a>
              ({app.imageCredit.license}).
            </span>
          {:else}
            <span>Gambar unggahan Anda, dipotong tengah ke 224 × 224.</span>
          {/if}
        </figcaption>
      </figure>

      <div class="readout">
        <div class="stack">
          <section class="panel" aria-labelledby="token-title">
            <div class="panel__head">
              <h3 id="token-title">Token</h3>
              <span class="mono now">{tokenLabel(app.token)}</span>
            </div>
            <div class="chips">
              <button
                class="chip"
                aria-pressed={app.token === 0}
                onclick={() => choose(0)}
              >[CLS]</button>
              <button
                class="chip"
                aria-pressed={app.token > 0}
                onclick={() => choose(app.token > 0 ? app.token : (app.lastPatch ?? 105))}
              >
                {patchLabel((app.lastPatch ?? 105) - 1)}
              </button>
            </div>
            <TokenStrip token={app.token} />
            <p class="note">
              197 token: satu <span class="mono">[CLS]</span> di depan, lalu 196 patch urut baris demi baris.
              Klik kotak pada foto atau pakai tombol panah di dalam grid.
            </p>
          </section>

        </div>

        <div class="stack">
          <section class="panel" aria-labelledby="attn-title">
            <div class="panel__head">
              <h3 id="attn-title">Perhatian</h3>
              <span class="mono">blok {app.layer + 1} · {app.head === 'all' ? '3 head' : `head ${app.head + 1}`}</span>
            </div>

            <div class="control">
              <span class="control__label" id="layer-label">Blok</span>
              <div class="layers" role="group" aria-labelledby="layer-label">
                {#each LAYERS as l (l)}
                  <button
                    class="chip chip--tight"
                    aria-pressed={app.layer === l}
                    onclick={() => (app.layer = l)}
                  >{l + 1}</button>
                {/each}
              </div>
            </div>

            <div class="control">
              <span class="control__label" id="head-label">Head</span>
              <div class="heads" role="group" aria-labelledby="head-label">
                <button
                  class="chip chip--tight"
                  aria-pressed={app.head === 'all'}
                  onclick={() => (app.head = 'all')}
                >Semua</button>
                {#each HEADS as h (h)}
                  <button
                    class="chip chip--tight"
                    aria-pressed={app.head === h}
                    onclick={() => (app.head = h)}
                  >H{h + 1}</button>
                {/each}
              </div>
            </div>

            <div class="control">
              <label for="attention-destination">Bandingkan perhatian ke patch tujuan</label>
              <select id="attention-destination" bind:value={destination}>
                {#each Array.from({ length: 196 }, (_, i) => i + 1) as token (token)}
                  <option value={token}>{tokenLabel(token)}</option>
                {/each}
              </select>
              {#if row}
                <p class="note">Dari {tokenLabel(app.token)} ke {tokenLabel(destination)} pada blok {app.layer + 1}:</p>
                <p class="note">{#each headWeights as weight, h}Head {h + 1}: {pct(weight)}{h < 2 ? ' · ' : ''}{/each}</p>
                <p class="note">Bobot perhatian bukan bukti sebab prediksi. Pilih patch sumber pada gambar dan tujuan pada daftar untuk membandingkan arah hubungan.</p>
              {/if}
            </div>

            <div class="legend" aria-hidden="true">
              <span class="legend__bar"></span>
              <span class="legend__end">0</span>
              <span class="legend__end">{pct(max)}</span>
            </div>
            <p class="note">
              Warna pada foto menunjukkan bobot perhatian dari {tokenLabel(app.token)} ke tiap patch,
              dengan skala relatif terhadap patch terkuat{#if row} ({pct(max)}){/if}. Intensitas mengikuti akar kuadrat bobot relatif.
              {#if row}Bobot ke <span class="mono">[CLS]</span>: {pct(row[0])}.{/if}
            </p>

            <ol class="tops">
              {#each tops as t (t.token)}
                <li>
                  <button class="top" onclick={() => choose(t.token)}>
                    <span class="mono">{tokenLabel(t.token)}</span>
                    <span class="top__bar"><span style:width="{(t.weight / max) * 100}%"></span></span>
                    <span class="mono top__pct">{pct(t.weight)}</span>
                  </button>
                </li>
              {:else}
                <li class="note">Menunggu hasil model.</li>
              {/each}
            </ol>
          </section>

          <section class="panel" aria-labelledby="pred-title">
            <div class="panel__head">
              <h3 id="pred-title">Prediksi</h3>
              <span class="mono">5 dari 1000</span>
            </div>
            <PredictionPanel probs={app.result?.probs ?? null} labels={app.labels} />
            <p class="note">
              Keluaran token <span class="mono">[CLS]</span> setelah blok terakhir, diubah softmax menjadi
              probabilitas per kelas ImageNet.
            </p>
          </section>
        </div>
      </div>
      <section class="panel vector" aria-labelledby="vec-title">
        <div class="panel__head">
          <h3 id="vec-title">Vektor</h3>
          <span class="mono">{tokenLabel(app.token)}</span>
        </div>
        <VectorPanel token={app.token} layer={app.layer} result={app.result} pixels={app.pixels} />
      </section>
    </div>
  {/if}
</section>

<style>
  .board {
    border: 1px solid var(--rule-strong);
    background: var(--surface);
    padding: 18px 18px 22px;
  }

  .board__title {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px 20px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--rule);
  }

  .picker {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .picker__label {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--ink-2);
  }

  .thumbs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .thumb {
    display: grid;
    justify-items: center;
    gap: 4px;
    padding: 3px;
    width: 52px;
    background: transparent;
    border: 1px solid transparent;
  }

  .thumb img {
    width: 44px;
    height: 44px;
    object-fit: cover;
    border: 1px solid var(--rule-strong);
  }

  .thumb span {
    font-size: 0.625rem;
    line-height: 1.2;
    color: var(--ink-2);
    text-align: center;
  }

  .thumb:hover img,
  .thumb.active img {
    border-color: var(--ink);
  }

  .thumb.active {
    border-color: var(--accent);
  }

  .thumb.active span {
    color: var(--accent-ink);
    font-weight: 600;
  }

  .upload {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    padding: 0 12px;
    border: 1px solid var(--ink);
    font-size: 0.8125rem;
    font-weight: 500;
    overflow: hidden;
    cursor: pointer;
  }

  .upload input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }

  .upload:has(input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .status {
    font-size: 0.8125rem;
    color: var(--ink-2);
    font-variant-numeric: tabular-nums;
  }

  .alert,
  .failure {
    margin-top: 14px;
    padding: 10px 12px;
    border-left: 2px solid var(--accent);
    background: var(--accent-wash);
    font-size: 0.875rem;
  }

  .failure {
    display: grid;
    gap: 8px;
    justify-items: start;
  }

  .body {
    display: grid;
    gap: 24px;
    padding-top: 18px;
  }

  .frame {
    display: grid;
    gap: 10px;
    margin: 0;
  }

  .stage {
    position: relative;
    aspect-ratio: 1 / 1;
    border: 1px solid var(--rule-strong);
    background: var(--paper);
    overflow: hidden;
  }

  .stage img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .stage__empty {
    display: grid;
    place-items: center;
    height: 100%;
    font-size: 0.875rem;
    color: var(--ink-2);
  }

  .scrim {
    position: absolute;
    inset: auto 0 0 0;
    padding: 10px 12px;
    background: rgba(27, 25, 21, 0.88);
    color: var(--surface);
    display: grid;
    gap: 6px;
  }

  .scrim__text {
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
  }

  .scrim__track {
    height: 3px;
    background: rgba(245, 242, 234, 0.25);
  }

  .scrim__track span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 160ms linear;
  }

  figcaption {
    display: grid;
    gap: 2px;
    font-size: 0.75rem;
    line-height: 1.45;
    color: var(--ink-2);
  }

  .readout {
    display: grid;
    gap: 22px;
    align-content: start;
  }

  .stack {
    display: grid;
    gap: 22px;
    align-content: start;
  }

  .panel {
    display: grid;
    gap: 10px;
    align-content: start;
  }

  .panel__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--rule);
  }

  .panel__head h3 {
    font-family: var(--font-sans);
    font-size: 0.8125rem;
    font-weight: 600;
    letter-spacing: 0.01em;
  }

  .panel__head span {
    font-size: 0.75rem;
    color: var(--ink-2);
  }

  .now {
    color: var(--accent-ink) !important;
  }

  .chips {
    display: flex;
    gap: 6px;
  }

  .chip {
    min-height: 30px;
    padding: 0 10px;
    border: 1px solid var(--rule-strong);
    background: var(--paper);
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
  }

  .chip:hover {
    border-color: var(--ink);
  }

  .chip[aria-pressed='true'] {
    border-color: var(--accent);
    background: var(--accent-wash);
    color: var(--accent-ink);
    font-weight: 600;
  }

  .chip--tight {
    min-height: 26px;
    padding: 0 6px;
    font-size: 0.75rem;
  }

  .control {
    display: grid;
    gap: 6px;
  }

  .control__label {
    font-size: 0.6875rem;
    color: var(--ink-2);
  }

  .layers {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 4px;
  }

  .heads {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 4px;
  }

  .legend {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .legend__bar {
    flex: 1;
    height: 8px;
    background: linear-gradient(90deg, rgba(172, 61, 29, 0), rgba(172, 61, 29, 0.58));
    border: 1px solid var(--rule);
  }

  .legend__end {
    font-size: 0.6875rem;
    color: var(--ink-2);
    font-variant-numeric: tabular-nums;
  }

  .note {
    font-size: 0.75rem;
    line-height: 1.5;
    color: var(--ink-2);
    max-width: 46ch;
  }

  .tops {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 2px;
  }

  .top {
    display: grid;
    grid-template-columns: 62px minmax(0, 1fr) 52px;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 28px;
    padding: 0 4px;
    border: 0;
    background: transparent;
    font-size: 0.75rem;
    text-align: left;
  }

  .top:hover {
    background: var(--paper);
  }

  .top__bar {
    height: 3px;
    background: var(--rule);
  }

  .top__bar span {
    display: block;
    height: 100%;
    background: var(--accent);
  }

  .top__pct {
    text-align: right;
    color: var(--ink-2);
  }

  .patch-controls {
    display: none;
  }

  @media (max-width: 699px) {
    .thumbs {
      display: grid;
      grid-template-columns: repeat(3, 52px);
    }
  }

  @media (min-width: 900px) {
    .vector {
      grid-column: 1 / -1;
    }

    .body {
      grid-template-columns: minmax(0, 360px) minmax(0, 1fr);
      align-items: start;
    }
  }

  @media (min-width: 700px) and (max-width: 899px) {
    .frame,
    .readout {
      width: 100%;
      max-width: 560px;
      margin-inline: auto;
    }
  }

  @media (min-width: 1180px) {
    .readout {
      grid-template-columns: 1fr 1fr;
      gap: 22px 28px;
    }
  }

  @media (pointer: coarse) {
    .patch-controls {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .chip,
    .chip--tight {
      min-height: 44px;
    }

    .upload {
      min-height: 44px;
    }

    .top {
      min-height: 44px;
    }
  }
</style>
