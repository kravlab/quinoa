// The `trak` boxes of an MP4 or QuickTime file: what they say about the Audio tracks.
import type { HeaderAudioTrack } from "../container.ts";
import {
  NotUnderstood,
  numberIn,
  typeIn,
} from "../../containers/header-reading.ts";
import { canonicalLanguage } from "../language.ts";
import { trackName } from "../track-name.ts";
import { zeroFilledText } from "../../containers/utf8.ts";
import type { Box, BoxReader, Children } from "../../containers/mp4-boxes.ts";
import { languageOfCode } from "./languages.ts";
import { soundIn } from "./sample-descriptions.ts";
import type { Sound } from "./sound.ts";

/** The box of this type, which no Audio track may be without. */
function required(children: Children, type: string): Box {
  const box = children.get(type);
  if (!box) throw new NotUnderstood(`A track has no ${type} box.`);
  return box;
}

/** An Audio track and the byte of the file that has its "enabled" flag. */
export interface AudioTrak {
  readonly track: HeaderAudioTrack;
  readonly flagsAt: number;
  /** What the byte holds. */
  readonly flags: number;
}

/** The handler type of an Audio track. */
const AUDIO = "soun";

/** The bytes of the version and the flags that many boxes start with. */
const VERSION_BYTES = 4;

/** The bit of the flags that says that a track is enabled. */
export const ENABLED = 1;

/** The language of an Audio track: `elng`, where it is one, goes before `mdhd`. */
async function languageOf(
  reader: BoxReader,
  media: Children,
): Promise<string | null> {
  const extended = media.get("elng");
  if (extended) {
    const text = (await reader.contentOf(extended)).subarray(VERSION_BYTES);
    const language = canonicalLanguage(zeroFilledText(text));
    if (language) return language;
  }
  const header = required(media, "mdhd");
  const [version] = await reader.startOf(header, 1);
  // The times in front of it take 64 bits each in version 1.
  const at = version === 1 ? 32 : 20;
  const start = await reader.startOf(header, at + 2);
  return languageOfCode(numberIn(start.subarray(at)));
}

/** The name in the user data of an Audio track; null for none. */
async function nameOf(
  reader: BoxReader,
  children: Children,
): Promise<string | null> {
  const userData = children.get("udta");
  const name = userData && (await reader.childrenOf(userData)).get("name");
  return name ? trackName(zeroFilledText(await reader.contentOf(name))) : null;
}

/** The codec and the channels of an Audio track. */
async function soundOf(reader: BoxReader, media: Children): Promise<Sound> {
  const information = await reader.childrenOf(required(media, "minf"));
  const table = await reader.childrenOf(required(information, "stbl"));
  return soundIn(reader, required(table, "stsd"));
}

/** The Audio track in a `trak` box, the `number`th of the file; null for another track. */
export async function audioTrakIn(
  reader: BoxReader,
  trak: Box,
  number: number,
): Promise<AudioTrak | null> {
  const children = await reader.childrenOf(trak);
  const media = await reader.childrenOf(required(children, "mdia"));
  const handler = await reader.startOf(required(media, "hdlr"), 12);
  if (typeIn(handler.subarray(8)) !== AUDIO) return null;
  const header = required(children, "tkhd");
  const flags = (await reader.startOf(header, 4))[3]!;
  const { codec, channels } = await soundOf(reader, media);
  return {
    track: {
      number,
      language: await languageOf(reader, media),
      name: await nameOf(reader, children),
      codec: codec.name,
      channels,
      isDefault: (flags & ENABLED) !== 0,
      mimeType: codec.mimeType,
    },
    flagsAt: header.data + 3,
    flags,
  };
}
