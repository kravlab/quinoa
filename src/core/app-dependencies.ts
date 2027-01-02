// What createApp is given: the seams behind which the platform stands (ARCH-3).
import type { AppInstaller } from "./app-installer.ts";
import type { AppStorage } from "./app-storage.ts";
import type { AppUpdates } from "./app-updates.ts";
import type { CharsetDetector } from "./charset-detector.ts";
import type { Clock } from "./clock.ts";
import type { ConversionDecoder } from "./conversion-decoder.ts";
import type { DictionaryStore } from "./dictionaries/dictionary-store.ts";
import type { FileAccess, PickedFile } from "./file-access.ts";
import type { Fullscreen } from "./fullscreen.ts";
import type { Hasher } from "./hasher.ts";
import type { IdGenerator } from "./id-generator.ts";
import type { Logger } from "./logger.ts";
import type { OtherTabs } from "./other-tabs.ts";
import type { PlayerEngine } from "./player-engine.ts";
import type { ReloadMemory } from "./reload-memory.ts";
import type { StorageQuota } from "./storage-quota.ts";
import type { TextDecoding } from "./text-decoding.ts";
import type { TranslationSourceType } from "./translation/translation-source.ts";

/** What core needs from outside. */
export interface AppDependencies {
  readonly fileAccess: FileAccess;
  /** Picks the engine for a file (ARCH-11). Every call gives a new engine. */
  createEngine(file: PickedFile): PlayerEngine;
  /** The decoder of old video formats, which the user downloads (ADR 0005). */
  readonly conversionDecoder: ConversionDecoder;
  /** Reads the bytes of subtitle files as text (ARCH-15). */
  readonly textDecoding: TextDecoding;
  /** Guesses the encoding of a subtitle file (ARCH-15). */
  readonly charsetDetector: CharsetDetector;
  /**
   * What the registry of ARCH-16 has besides the imported dictionaries, whose Tabs
   * come first; in the order of the Tabs.
   */
  readonly translationSourceTypes: readonly TranslationSourceType[];
  /** Imports dictionaries and keeps them between visits (ARCH-24). */
  readonly dictionaryStore: DictionaryStore;
  /** What the browser lets the app keep (ARCH-19). */
  readonly storageQuota: StorageQuota;
  readonly fullscreen: Fullscreen;
  /** Installs the app where the browser offers it (BUILD-19). */
  readonly appInstaller: AppInstaller;
  /** New versions of the app that the browser has downloaded (BUILD-12). */
  readonly appUpdates: AppUpdates;
  /** Where the app records are kept between visits (STORE-1). */
  readonly storage: AppStorage;
  /** The other Browser tabs with the app, which share its storage (ARCH-25). */
  readonly otherTabs: OtherTabs;
  /** Digests what tells one video from another (OPEN-9). */
  readonly hasher: Hasher;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
  readonly logger: Logger;
  /** The commit that was built, for About and the log (BUILD-23). */
  readonly buildVersion: string;
  /**
   * Loads the app anew, which drops all of its state. A further call, made when the
   * page still lives, gives up the reload before and reloads again (BUILD-13).
   */
  reloadPage(): void;
  /** What this tab remembers over that (BUILD-15). */
  readonly reloadMemory: ReloadMemory;
}
