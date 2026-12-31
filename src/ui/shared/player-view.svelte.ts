// What both UIs derive from the app, and what they do about it, whatever their
// layout and input are.
import { fromStore } from "svelte/store";

import type { App } from "../../core/app.ts";
import { CoveredEdges } from "./covered-edges.svelte.ts";
import type { PanelTimer } from "./panel-timer.svelte.ts";
import { followEncodingRequests } from "./subtitles-menu/encoding-requests.ts";
import { SubtitlesMenuState } from "./subtitles-menu/subtitles-menu.svelte.ts";

/** The app as the root component of a UI shows it. */
export class PlayerView {
  readonly #app: () => App;
  readonly #playbackSession = $derived.by(() =>
    fromStore(this.#app().player.playbackSession),
  );
  /** The open Playback session; null while no video is open. */
  readonly playbackSession = $derived.by(() => this.#playbackSession.current);

  readonly #playback = $derived.by(
    () => this.playbackSession && fromStore(this.playbackSession.playback),
  );
  readonly #playing = $derived.by(
    () => this.#playback?.current.paused === false,
  );

  readonly #popUp = $derived.by(
    () => this.playbackSession && fromStore(this.playbackSession.popUp),
  );
  /** The open Translation pop-up; null while there is none. */
  readonly popUp = $derived.by(() => this.#popUp?.current ?? null);

  /**
   * Whether the control panel may go away. A video that is paused, ended or
   * failed keeps it, and so does an open Translation pop-up, also until the
   * browser reports its pause, and a field in the Subtitles menu that a value is
   * typed in (PLAY-10).
   */
  readonly #mayHide = $derived.by(
    () => this.#playing && !this.popUp && !this.subtitlesMenu.openField,
  );

  readonly #openPanel = $derived.by(() => fromStore(this.#app().openPanel));
  /** The panel that is open, the app menu included; null when none is. */
  readonly openPanel = $derived.by(() => this.#openPanel.current);

  /** The panel that has a frame of its own: every panel but the app menu. */
  readonly contentPanel = $derived.by(() =>
    this.openPanel === "menu" ? null : this.openPanel,
  );

  readonly #notices = $derived.by(() => fromStore(this.#app().notices.visible));

  /** The open state of the Subtitles menu, which is part of the control panel. */
  readonly subtitlesMenu: SubtitlesMenuState;
  /** What the control panel and the Notices cover of the video area. */
  readonly covered: CoveredEdges;

  /**
   * To be called while the component starts, as it makes effects. `app` reads the
   * prop of the component, which may change; `showPanel` brings the control panel
   * in sight, whatever the UI has over it. `signAndColon` is whether the UI has
   * buttons for the sign and the colon of a typed Subtitle offset (PLAY-13).
   */
  constructor(
    app: () => App,
    panel: PanelTimer,
    showPanel: () => void,
    { signAndColon = false } = {},
  ) {
    this.#app = app;
    this.subtitlesMenu = new SubtitlesMenuState(signAndColon);
    this.covered = new CoveredEdges(
      panel,
      () => this.#notices.current.length > 0,
    );
    $effect(() => {
      if (this.#mayHide) return panel.whilePlaying();
    });
    // Opens the Encoding item that core is asked for, which a Notice over another
    // panel can do too (ERR-12).
    $effect(() => {
      if (!this.playbackSession) return;
      return followEncodingRequests(
        this.playbackSession,
        { show: showPanel },
        this.subtitlesMenu,
      );
    });
  }
}
