<script>
  // Visual only: 197 slots, [CLS] first, then the 196 patches in reading order.
  // It answers "what is a token sequence?" without adding 197 tab stops.
  let { token = 0 } = $props();
</script>

<div class="strip" aria-hidden="true">
  <span class="cls" class:on={token === 0} title="[CLS]"></span>
  {#each Array(196) as _, i (i)}
    <span class:on={token === i + 1}></span>
  {/each}
</div>

<style>
  .strip {
    display: grid;
    grid-template-columns: 1.1fr repeat(196, 1fr);
    gap: 1px;
    height: 18px;
  }

  .strip span {
    background: var(--rule);
  }

  .strip .cls {
    background: var(--ink);
  }

  .strip .on {
    background: var(--accent);
  }

  @media (max-width: 699px) {
    .strip {
      grid-template-columns: repeat(99, minmax(0, 1fr));
      grid-template-rows: repeat(2, 1fr);
      gap: 0;
    }
  }
</style>
