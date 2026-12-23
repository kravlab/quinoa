<!--
@component An icon in the colour of the text around it. It has no name of its
own: what it stands on or beside says what it means.
-->
<script lang="ts" module>
  /** The outlines of the icons, on a square of 24 by 24. */
  const PATHS = {
    play: "M7 4v16l13-8z",
    pause: "M6 4h4v16H6zM14 4h4v16h-4z",
    close: "M5.6 7 7 5.6l5 5 5-5L18.4 7l-5 5 5 5-1.4 1.4-5-5-5 5L5.6 17l5-5z",
    error:
      "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM11 6.5h2v7h-2zM11 15.5h2v2h-2z",
    warning: "M12 2.5 1 21.5h22zM11 9.5h2v6h-2zM11 17h2v2h-2z",
  };
</script>

<script lang="ts">
  let { name }: { name: keyof typeof PATHS } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d={PATHS[name]} />
</svg>

<style>
  svg {
    display: block;
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    fill: currentColor;
    /* Leaves the mark inside a sign open. */
    fill-rule: evenodd;
  }
</style>
