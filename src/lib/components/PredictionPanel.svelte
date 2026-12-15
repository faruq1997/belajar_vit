<script>
  // Softmax output over the 1000 ImageNet classes, top five only.
  let { probs = null, labels = [] } = $props();

  let top = $derived.by(() => {
    if (!probs || !labels.length) return [];
    const idx = Array.from(probs.keys()).sort((a, b) => probs[b] - probs[a]).slice(0, 5);
    const lead = probs[idx[0]] || 1;
    return idx.map((i, rank) => ({
      rank: rank + 1,
      name: labels[i].split(',')[0],
      full: labels[i],
      pct: formatPct(probs[i]),
      width: Math.max(1.5, (probs[i] / lead) * 100)
    }));
  });

  function formatPct(p) {
    if (p < 0.001) return '<0,1%';
    return `${(p * 100).toFixed(1).replace('.', ',')}%`;
  }
</script>

{#if top.length}
  <ol class="preds">
    {#each top as row (row.rank)}
      <li class="pred" class:lead={row.rank === 1}>
        <div class="head">
          <span class="rank mono">{String(row.rank).padStart(2, '0')}</span>
          <span class="name" title={row.full}>{row.name}</span>
          <span class="pct mono">{row.pct}</span>
        </div>
        <div class="bar" aria-hidden="true"><span style:width="{row.width}%"></span></div>
      </li>
    {/each}
  </ol>
{:else}
  <div class="waiting" role="status">Menunggu hasil prediksi.</div>
{/if}

<style>
  .preds {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }

  .head {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) auto;
    align-items: baseline;
    gap: 8px;
  }

  .rank {
    font-size: 0.6875rem;
    color: var(--ink-2);
  }

  .name {
    font-size: 0.9375rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .lead .name {
    font-weight: 600;
  }

  .pct {
    font-size: 0.8125rem;
    color: var(--ink-2);
  }

  .lead .pct {
    color: var(--accent-ink);
    font-weight: 600;
  }

  .bar {
    height: 4px;
    margin: 5px 0 0 30px;
    background: var(--rule);
  }

  .bar span {
    display: block;
    height: 100%;
    background: var(--ink);
    transition: width 240ms ease;
  }

  .lead .bar span {
    background: var(--accent);
  }

  .waiting {
    font-size: 0.875rem;
    color: var(--ink-2);
    padding: 8px 0;
  }
</style>
