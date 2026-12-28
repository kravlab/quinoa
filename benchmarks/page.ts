// The page of the benchmarks (QA-19). It measures the code of core and platform as
// the app wires it, without the app and its UI. scripts/benchmark-run.ts opens the
// page and calls its one global function.
import type { BenchmarkManifest } from "../scripts/benchmark/manifest.ts";
import type {
  BenchmarkMeasurements,
  BenchmarkPage,
  BenchmarkRequest,
} from "../scripts/benchmark/measurements.ts";
import { WorkerDictionaryStore } from "../src/platform/dictionary-store.ts";
import { fetchFile, fetchFrom } from "./data.ts";
import { measureImport } from "./import.ts";
import { measureLookups } from "./lookups.ts";
import { measureParses } from "./parses.ts";

/** Downloads the data, which is not measured, and then measures one by one. */
async function runBenchmarks({
  data,
  parseRepeats,
}: BenchmarkRequest): Promise<BenchmarkMeasurements> {
  const response = await fetchFrom(data, "manifest.json");
  const manifest = (await response.json()) as BenchmarkManifest;
  const { hunspell, samples, parameters } = manifest;
  const [aff, dic, srt, ...files] = await Promise.all(
    [hunspell.aff, hunspell.dic, manifest.srt, ...manifest.dictionaryFiles].map(
      (name) => fetchFile(data, name),
    ),
  );
  const store = new WorkerDictionaryStore({ onUncaughtError: reportError });
  await store.open();
  const { dictionary, storage, ...times } = await measureImport(store, {
    files,
    hunspell: { aff: aff!, dic: dic! },
    name: manifest.bookname,
  });
  const lookups = await measureLookups(store, dictionary, samples);
  store.close();
  const parses = await measureParses(srt!, {
    repeats: parseRepeats,
    cues: parameters.cues,
  });
  return { import: times, lookups, parses, storage };
}

Object.assign(globalThis, { runBenchmarks } satisfies BenchmarkPage);
