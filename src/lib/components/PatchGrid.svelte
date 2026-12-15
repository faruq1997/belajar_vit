<script>
  // 14x14 overlay on the photo. One button per patch, roving tabindex so the
  // whole grid is a single stop in the tab order, arrows to move inside it.
  let { weights = null, selected = 0, max = 1, marks = [], onselect } = $props();

  const GRID = 14;
  let cells = $state([]);
  let focusIndex = $state(0);

  $effect(() => {
    if (selected > 0) focusIndex = selected - 1;
  });

  function alpha(token) {
    if (!weights) return 0;
    return Math.min(1, Math.sqrt(Math.max(0, weights[token] / max)));
  }

  function key(event, patch) {
    const row = Math.floor(patch / GRID);
    const col = patch % GRID;
    let next = null;
    if (event.key === 'ArrowRight') next = row * GRID + Math.min(GRID - 1, col + 1);
    else if (event.key === 'ArrowLeft') next = row * GRID + Math.max(0, col - 1);
    else if (event.key === 'ArrowDown') next = Math.min(GRID * GRID - 1, patch + GRID);
    else if (event.key === 'ArrowUp') next = Math.max(0, patch - GRID);
    else if (event.key === 'Home') next = row * GRID;
    else if (event.key === 'End') next = row * GRID + GRID - 1;
    if (next === null) return;
    event.preventDefault();
    focusIndex = next;
    onselect?.(next + 1);
    cells[next]?.focus();
  }
</script>

<div class="grid" role="group" aria-label="Grid 14 kali 14 patch. Panah untuk berpindah, Enter untuk memeriksa patch.">
  {#each Array(GRID * GRID) as _, i (i)}
    {@const token = i + 1}
    {@const row = Math.floor(i / GRID) + 1}
    {@const col = (i % GRID) + 1}
    <button
      bind:this={cells[i]}
      class="cell"
      class:chosen={selected === token}
      class:marked={marks.includes(token)}
      style:--w={alpha(token)}
      tabindex={i === focusIndex ? 0 : -1}
      aria-pressed={selected === token}
      aria-label={`Patch baris ${row} kolom ${col}`}
      disabled={!weights}
      onclick={() => onselect?.(token)}
      onkeydown={(event) => key(event, i)}
    ></button>
  {/each}
</div>

<style>
  .grid {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-columns: repeat(14, 1fr);
    grid-template-rows: repeat(14, 1fr);
  }

  .cell {
    border: 0;
    border-right: 1px solid rgba(27, 25, 21, 0.14);
    border-bottom: 1px solid rgba(27, 25, 21, 0.14);
    background-color: rgba(172, 61, 29, calc(var(--w) * 0.58));
    padding: 0;
    transition: background-color 120ms ease;
  }

  .cell:nth-child(14n) {
    border-right: 0;
  }

  .cell:nth-last-child(-n + 14) {
    border-bottom: 0;
  }

  .cell:hover {
    outline: 1px solid var(--ink);
    outline-offset: -1px;
  }

  .cell.chosen {
    outline: 2px solid var(--ink);
    outline-offset: -2px;
    z-index: 2;
  }

  .cell.marked {
    box-shadow: inset 0 0 0 1px var(--surface);
  }

  .cell:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
    box-shadow: inset 0 0 0 4px var(--surface);
    z-index: 3;
  }

  .cell:disabled {
    cursor: progress;
  }
</style>
