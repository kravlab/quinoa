import type { Clock } from "./clock.ts";
import type { LiveRecord } from "./records.ts";
import { SCHEMA_VERSION } from "./schema.ts";

/**
 * A record in use as it is written now: in the current schema, and changed at
 * the time of `clock` (STORE-1, STORE-5).
 */
export function liveRecord<Content>(
  clock: Clock,
  { id, key, content }: Pick<LiveRecord<Content>, "id" | "key" | "content">,
): LiveRecord<Content> {
  return {
    id,
    key,
    schemaVersion: SCHEMA_VERSION,
    modifiedAt: clock.now(),
    deleted: false,
    content,
  };
}
