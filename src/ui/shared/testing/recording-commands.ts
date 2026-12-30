// `Commands` for the tests of components that need no app behind them.
import type {
  CommandAvailability,
  CommandCall,
  Commands,
} from "../../../core/commands.ts";
import { createValue } from "../../../core/observable.ts";

/**
 * Commands that only keep what they were asked to run. A command is available as
 * its entry in `availability` says, and always without one.
 */
export function recordingCommands(availability: CommandAvailability = {}) {
  const calls: CommandCall[] = [];
  const always = createValue(true);
  const commands: Commands = {
    run: (call) => void calls.push(call),
    available: (id) => availability[id] ?? always,
  };
  return { calls, commands };
}
