<!--
@component An icon in the colour of the text around it. It has no name of its
own: what it stands on or beside says what it means.
-->
<script lang="ts" module>
  /** The outlines of the icons, on a square of 24 by 24. */
  const PATHS = {
    play: "M7 4v16l13-8z",
    pause: "M6 4h4v16H6zM14 4h4v16h-4z",
    stop: "M6 6h12v12H6z",
    back: "M11 6v12l-8.5-6zM21 6v12l-8.5-6z",
    forward: "M3 6l8.5 6L3 18zM13 6l8.5 6-8.5 6z",
    "previous-cue": "M5 6h2.5v12H5zM19 6v12l-9.5-6z",
    "next-cue": "M16.5 6H19v12h-2.5zM5 6l9.5 6L5 18z",
    "cue-start":
      "M9 4 3 9l6 5v-3.5h6a3.25 3.25 0 0 1 0 6.5H8v3h7a6.25 6.25 0 0 0 0-12.5H9z",
    volume:
      "M3 9h4l5-4.5v15L7 15H3zM14.5 8.5a5 5 0 0 1 0 7l-1.2-1.4a3.1 3.1 0 0 0 0-4.2zM17.2 5.5a9 9 0 0 1 0 13l-1.2-1.4a7.1 7.1 0 0 0 0-10.2z",
    muted:
      "M3 9h4l5-4.5v15L7 15H3zM14.3 9.7l1.4-1.4 2.3 2.3 2.3-2.3 1.4 1.4-2.3 2.3 2.3 2.3-1.4 1.4-2.3-2.3-2.3 2.3-1.4-1.4 2.3-2.3z",
    fullscreen:
      "M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z",
    "leave-fullscreen":
      "M8 4h2v6H4V8h4zM14 4h2v4h4v2h-6zM4 14h6v6H8v-4H4zM14 14h6v2h-4v4h-2z",
    close: "M5.6 7 7 5.6l5 5 5-5L18.4 7l-5 5 5 5-1.4 1.4-5-5-5 5L5.6 17l5-5z",
    menu: "M4 6h16v2H4zM4 11h16v2H4zM4 16h16v2H4z",
    minus: "M5 11h14v2H5z",
    plus: "M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z",
    "plus-minus": "M11 4h2v5h5v2h-5v5h-2v-5H6V9h5zM6 18h12v2H6z",
    colon: "M10.5 6h3v3h-3zM10.5 15h3v3h-3z",
    up: "M12 4l7 7-1.4 1.4L13 7.8V20h-2V7.8l-4.6 4.6L5 11z",
    down: "M12 20l-7-7 1.4-1.4 4.6 4.6V4h2v12.2l4.6-4.6L19 13z",
    left: "M4 12l7 7 1.4-1.4L7.8 13H20v-2H7.8l4.6-4.6L11 5z",
    on: "M4 4h16v16H4zM6 6v12h12V6zM10.5 16.2 7 12.7l1.4-1.4 2.1 2.1 5.1-5.1 1.4 1.4z",
    off: "M4 4h16v16H4zM6 6v12h12V6z",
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
