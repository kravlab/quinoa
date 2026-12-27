// What the actions of a code run: the calls of their commands, made from the
// parameters of a report (ERR-2, Appendix A).
import { CODES, type CodeActionId, type Report } from "./codes.ts";
import type { CommandCall } from "./commands.ts";
import type { TrackNumber } from "./subtitles/track-number.ts";

/** The call of the command of an action. */
export type ActionCall = Extract<CommandCall, { readonly id: CodeActionId }>;

/**
 * The call of the command `id` for a report, about `track` or `dictionary` if it
 * has one.
 */
function actionCall(
  id: CodeActionId,
  track: TrackNumber | undefined,
  dictionary: string | undefined,
): ActionCall {
  switch (id) {
    case "sub.open-encoding":
    case "sub.unload":
      // CODES names these only for codes whose parameters have a track.
      return { id, args: { track: track! } };
    case "dict.pick-again":
    case "dict.dismiss-failed":
    case "pop.retry-lookup":
      // And these only for codes whose parameters have a dictionary.
      return { id, args: { dictionary: dictionary! } };
    default:
      return { id };
  }
}

/**
 * The commands that the actions of a report run, in the order of the catalog. The
 * one to install the app is among them only if `installAvailable`, which is
 * `App.installAvailable` (BUILD-19).
 */
export function actionsOf(
  { code, params }: Report,
  installAvailable = false,
): readonly ActionCall[] {
  const track = "track" in params ? params.track : undefined;
  const dictionary = "dictionary" in params ? params.dictionary : undefined;
  return CODES[code].actions
    .filter((id) => id !== "app.install" || installAvailable)
    .map((id) => actionCall(id, track, dictionary));
}
