<script>
  // Shows what one token is made of: the 768 raw numbers of a patch and the
  // 192-number embedding that enters the first block.
  let { token = 0, layer = 11, result = null, pixels = null } = $props();

  const GRID = 14;

  let patchCells = $derived.by(() => {
    if (token === 0 || !pixels) return [];
    const patch = token - 1;
    const py = Math.floor(patch / GRID) * 16;
    const px = (patch % GRID) * 16;
    const plane = 224 * 224;
    const cells = [];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const i = (py + y) * 224 + px + x;
        const r = Math.round((pixels[i] + 1) * 127.5);
        const g = Math.round((pixels[plane + i] + 1) * 127.5);
        const b = Math.round((pixels[2 * plane + i] + 1) * 127.5);
        cells.push(`rgb(${r} ${g} ${b})`);
      }
    }
    return cells;
  });

  let embedding = $derived.by(() => {
    if (!result) return null;
    if (token === 0) return result.clsTrail[Math.min(layer, result.clsTrail.length - 1)];
    const start = (token - 1) * 192;
    return result.initialPatches.subarray(start, start + 192);
  });

  let dimension = $state(0);
  let stats = $derived.by(() => {
    if (!embedding?.length) return null;
    let sum = 0, squares = 0, min = Infinity, max = -Infinity;
    for (const value of embedding) {
      sum += value;
      squares += value * value;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    return { mean: sum / embedding.length, norm: Math.sqrt(squares), min, max };
  });

  let scale = $derived.by(() => {
    if (!embedding) return 1;
    let max = 0;
    for (const v of embedding) max = Math.max(max, Math.abs(v));
    return max || 1;
  });

  function cellColor(value) {
    // Square root so the small values stay visible next to the outliers.
    const t = Math.sqrt(Math.min(1, Math.abs(value) / scale));
    const alpha = (0.08 + 0.92 * t).toFixed(2);
    return value >= 0 ? `rgba(172, 61, 29, ${alpha})` : `rgba(27, 25, 21, ${alpha})`;
  }
</script>

<div class="vectors">
  {#if token > 0}
    <div class="raw">
      <div class="thumb" aria-hidden="true">
        {#each patchCells as color, i (i)}
          <span style:background-color={color}></span>
        {/each}
      </div>
      <p class="meta">16 × 16 × 3<br /><span class="mono">768</span> angka</p>
    </div>
  {/if}

  <div class="projected">
    <p class="meta">
      {#if token > 0}
        proyeksi 768 ke 192 dimensi, ditambah bias dan embedding posisi
      {:else}
        vektor <span class="mono">[CLS]</span>, tanpa piksel
      {/if}
    </p>
    {#if embedding}
      <div class="strip" aria-hidden="true">
        {#each Array(192) as _, i (i)}
          <span style:background-color={cellColor(embedding[i])}></span>
        {/each}
      </div>
      <p class="meta meta--wide">
        <span class="mono">192</span> angka, warna merah positif dan gelap negatif; intensitas memakai akar dari nilai absolut relatif terhadap maksimum {scale.toFixed(4)}.
        {#if token === 0}Vektor saat masuk blok {layer + 1}.{:else}Vektor patch saat masuk blok pertama, bukan blok terpilih.{/if}
      </p>
      <label for="vector-dimension">Indeks dimensi (0–191)</label>
      <input id="vector-dimension" type="range" min="0" max="191" step="1" bind:value={dimension} />
      <p class="value" aria-live="polite">v[{dimension}] = <span class="mono">{embedding[dimension]}</span></p>
      {#if stats}
        <p class="meta">Minimum {stats.min.toFixed(6)} · maksimum {stats.max.toFixed(6)} · rata-rata {stats.mean.toFixed(6)} · norma L2 {stats.norm.toFixed(6)}</p>
        <details>
          <summary>Rumus dan seluruh nilai</summary>
          {#if token > 0}
            <p class="meta">Untuk dimensi j: v[j] = bias[j] + Σᵢ x[i] × W[j, i] + posisi[j]. x berisi piksel ternormalisasi, urut kanal R, G, B.</p>
          {:else}
            <p class="meta">[CLS] awal adalah token terpelajar ditambah embedding posisi. Nilai berikutnya adalah hasil blok sebelumnya.</p>
          {/if}
          <p class="meta">Rata-rata = Σv[i] / 192; norma L2 = √(Σv[i]²). Nilai di bawah berasal langsung dari hasil model.</p>
          <ol class="values" start="0">
            {#each embedding as value, i (i)}<li><span class="mono">{value}</span></li>{/each}
          </ol>
        </details>
      {/if}
    {:else}
      <div class="strip strip--empty" aria-hidden="true"></div>
      <p class="meta">Menunggu hasil model.</p>
    {/if}
  </div>
</div>

<style>
  .vectors {
    display: grid;
    gap: 14px;
  }

  .raw {
    display: flex;
    align-items: flex-end;
    gap: 12px;
  }

  .thumb {
    display: grid;
    grid-template-columns: repeat(16, 1fr);
    width: 96px;
    height: 96px;
    border: 1px solid var(--rule-strong);
    flex: none;
  }

  .meta {
    font-size: 0.75rem;
    line-height: 1.4;
    color: var(--ink-2);
  }

  .strip {
    display: grid;
    grid-template-columns: repeat(192, 1fr);
    height: 34px;
    margin: 6px 0 5px;
    border: 1px solid var(--rule-strong);
  }

  .strip span {
    display: block;
  }

  label, summary { font-size: 0.8rem; cursor: pointer; }
  input[type='range'] { display: block; width: 100%; min-height: 44px; }
  .value { font-size: 0.85rem; overflow-wrap: anywhere; }
  details { margin-top: 8px; }
  summary { min-height: 44px; display: flex; align-items: center; text-decoration: underline; }
  summary::before { content: '▸'; margin-right: 6px; }
  details[open] summary::before { content: '▾'; }
  .values { max-height: 220px; overflow: auto; padding-left: 3rem; font-size: 0.75rem; }
  .strip--empty {
    background: repeating-linear-gradient(
      90deg,
      var(--paper) 0 2px,
      var(--surface) 2px 4px
    );
  }

  @media (max-width: 480px) {
    .strip {
      height: 26px;
    }
  }
</style>
