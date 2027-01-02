// The Tracks element of an MKV or WebM file: what it says about the Audio tracks.
import { heardChannels } from "../codecs.ts";
import type { HeaderAudioTrack } from "../container.ts";
import { NotUnderstood } from "../../containers/header-reading.ts";
import { canonicalLanguage } from "../language.ts";
import { trackName } from "../track-name.ts";
import { zeroFilledText } from "../../containers/utf8.ts";
import { codecOf } from "./codec-ids.ts";
import {
  childrenOf,
  dataOf,
  elementsIn,
  uintOf,
  type Element,
} from "../../containers/ebml.ts";

/** The ids of the elements that are read here (RFC 9559). */
const ID = {
  entry: 0xae,
  type: 0x83,
  isDefault: 0x88,
  language: 0x22b59c,
  languageBcp47: 0x22b59d,
  name: 0x536e,
  codec: 0x86,
  codecPrivate: 0x63a2,
  audio: 0xe1,
  channels: 0x9f,
} as const;

/** The type of an Audio track. */
const AUDIO = 2;

/** The element with this id, which no entry may be without. */
function required(children: ReadonlyMap<number, Element>, id: number): Element {
  const element = children.get(id);
  if (!element) throw new NotUnderstood("An entry has no type or no codec.");
  return element;
}

/** The language of an Audio track that names none. */
const DEFAULT_LANGUAGE = "eng";

/**
 * The text that an element holds; null when there is no such element or it is not
 * UTF-8.
 */
const textOf = (bytes: Uint8Array, element: Element | undefined) =>
  element ? zeroFilledText(dataOf(bytes, element)) : null;

/**
 * The number that an element holds. One that is missing, or empty, has the
 * default of the format.
 */
const numberOf = (
  bytes: Uint8Array,
  element: Element | undefined,
  byDefault: number,
) =>
  element && element.end > element.data ? uintOf(bytes, element) : byDefault;

/** What the elements of an entry say about its Audio track, the `number`th. */
function described(
  bytes: Uint8Array,
  children: ReadonlyMap<number, Element>,
  number: number,
): HeaderAudioTrack {
  const privateData = children.get(ID.codecPrivate);
  const codecId = textOf(bytes, required(children, ID.codec));
  if (!codecId) throw new NotUnderstood("A codec has no id.");
  const codec = codecOf(
    codecId,
    privateData ? dataOf(bytes, privateData) : null,
  );
  const language = children.get(ID.languageBcp47) ?? children.get(ID.language);
  const audio = children.get(ID.audio);
  return {
    number,
    language: canonicalLanguage(
      language ? textOf(bytes, language) : DEFAULT_LANGUAGE,
    ),
    name: trackName(textOf(bytes, children.get(ID.name))),
    codec: codec.name,
    channels: heardChannels(
      codec,
      numberOf(bytes, audio && childrenOf(bytes, audio).get(ID.channels), 1),
    ),
    isDefault: numberOf(bytes, children.get(ID.isDefault), 1) !== 0,
    mimeType: codec.mimeType,
  };
}

/** An Audio track and where its entry is. */
export interface AudioEntry {
  readonly track: HeaderAudioTrack;
  readonly entry: Element;
}

/** The Audio tracks that the data of a Tracks element names, in its order. */
export function audioEntriesIn(bytes: Uint8Array): AudioEntry[] {
  const found: AudioEntry[] = [];
  for (const entry of elementsIn(bytes)) {
    if (entry.id !== ID.entry) continue;
    const children = childrenOf(bytes, entry);
    if (uintOf(bytes, required(children, ID.type)) !== AUDIO) continue;
    found.push({ track: described(bytes, children, found.length + 1), entry });
  }
  return found;
}
