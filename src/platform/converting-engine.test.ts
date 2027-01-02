// The engine that converts, in Chrome, on the old containers of discs and DivX (ADR 0005).
import { describeConvertedContract } from "./testing/converted-contract.ts";
import { repeatedProgramStream } from "./testing/repeated-program-stream.ts";

describeConvertedContract("clock-xvid-mp3.avi");
// The clip alone states 1.87 s, as a program stream has no duration but what its times
// tell, and the contract takes a video of 2 s at least: so it plays twice.
describeConvertedContract("mpeg1-mp2.mpg", {
  playable: (clip) => repeatedProgramStream(clip, { times: 2, every: 2 }),
});
describeConvertedContract("mpeg2-lpcm.vob");
