// The commands about the rows of the dictionary settings (Appendix B).
import type { CommandHandlers, CommandId } from "../commands.ts";
import type { DictionariesController } from "./dictionaries.ts";

/** The ids of these commands: all of "dict." but the one that opens the panel. */
type DictionaryRowCommandId = Exclude<
  Extract<CommandId, `dict.${string}`>,
  "dict.open-settings"
>;

/** What carries these commands out on `dictionaries`. */
export const dictionaryCommands = (
  dictionaries: DictionariesController,
): Pick<CommandHandlers, DictionaryRowCommandId> => ({
  "dict.import": dictionaries.importPicked,
  "dict.cancel-import": ({ dictionary }) =>
    dictionaries.cancelImport(dictionary),
  "dict.pick-again": ({ dictionary }) => dictionaries.pickAgain(dictionary),
  "dict.dismiss-failed": ({ dictionary }) =>
    dictionaries.dismissFailed(dictionary),
  "dict.set-enabled": ({ dictionary, enabled }) =>
    dictionaries.setEnabled(dictionary, enabled),
  "dict.remove": ({ dictionary }) => dictionaries.remove(dictionary),
  "dict.move": ({ dictionary, place }) => dictionaries.move(dictionary, place),
});
