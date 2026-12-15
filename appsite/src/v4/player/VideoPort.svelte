<!--
  The video, mounted once for the whole site and moved rather than rebuilt.

  The player has to survive three things: the crate opening and closing, the
  drawer opening and closing, and going to another page. Any of those would
  unmount a video that lived inside them, and unmounting is what stopped the
  sound in every earlier attempt. So the host lives here, at the top of the
  application, and is never torn down; what changes is only where it is drawn.

  It follows a target element -- the film pane in the deck on the welcome
  page, the overlay's own slot anywhere else -- by measuring that element and
  placing itself over it. With no target it parks off-screen, still playing.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { mount as mountYoutube } from "./youtube.svelte";
  import { target } from "./port.svelte";

  let host: HTMLDivElement | undefined = $state();
  let box = $state({ x: -9999, y: 0, w: 320, h: 180, shown: false });

  /*
    Never spread the old box into the new one. The first version wrote
    `box = { ...box, shown: false }`, which READS `box` while writing it;
    called from an effect that re-runs on that write, Svelte stopped the page
    with `effect_update_depth_exceeded`. Every branch below builds the whole
    object, and the write is skipped when nothing actually changed.
  */
  function place() {
    const el = target();
    const next = !el || !el.isConnected
      ? { x: -9999, y: 0, w: 320, h: 180, shown: false }
      : (() => {
          const r = el.getBoundingClientRect();
          // Scrolled off the screen: park it rather than draw it over the page.
          const off = r.bottom < -40 || r.top > innerHeight + 40;
          return { x: r.left, y: r.top, w: r.width, h: r.height, shown: !off };
        })();
    const b = box;
    if (b.x === next.x && b.y === next.y && b.w === next.w && b.h === next.h && b.shown === next.shown) return;
    box = next;
  }

  onMount(() => {
    if (host) mountYoutube(host);
    place();
    const tick = () => place();
    addEventListener("scroll", tick, { passive: true });
    addEventListener("resize", tick);
    // The target can move without either firing: a drawer opening, a font landing.
    const spin = setInterval(tick, 250);
    return () => {
      removeEventListener("scroll", tick);
      removeEventListener("resize", tick);
      clearInterval(spin);
    };
  });

  $effect(() => {
    // Re-measure whenever the chosen slot changes.
    void target();
    place();
  });
</script>

<div
  class="port"
  class:shown={box.shown}
  style:left="{box.x}px"
  style:top="{box.y}px"
  style:width="{box.w}px"
  style:height="{box.h}px"
  aria-hidden={!box.shown}
>
  <div bind:this={host}></div>
</div>

<style>
  .port {
    position: fixed;
    /*
      Under the page's own overlays, not over them. The groove picker opens at
      z-index 20 inside the deck and the video was covering it; 12 keeps the
      video above the page and below anything the deck puts on top of itself.
    */
    z-index: 12;
    overflow: hidden;
    border-radius: 10px;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.18s;
  }
  .port.shown {
    pointer-events: auto;
    opacity: 1;
  }
  .port > div,
  .port :global(iframe) {
    width: 100%;
    height: 100%;
    border: 0;
    display: block;
  }
</style>
