import { describeConversionDecoderContract } from "../conversion-decoder.contract.ts";
import { FakeConversionDecoder } from "./fake-conversion-decoder.ts";

describeConversionDecoderContract("FakeConversionDecoder", () => {
  const decoder = new FakeConversionDecoder();
  return {
    decoder,
    another: () => new FakeConversionDecoder({ onDeviceOf: decoder }),
    breakDownloads: () => decoder.downloads.fail(new Error("offline")),
    mendDownloads: () => decoder.downloads.restore(),
  };
});
