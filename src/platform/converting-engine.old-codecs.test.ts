// As converting-engine.test.ts, on old codecs in containers that browsers play.
import { describeConvertedContract } from "./testing/converted-contract.ts";

describeConvertedContract("mpeg2-mlp.mkv");
describeConvertedContract("mpeg4-eac3.mp4");
describeConvertedContract("mpeg4-adpcm-ima-qt.mov");
describeConvertedContract("h263-aac.3gp", {
  playableSize: { width: 176, height: 144 },
});
describeConvertedContract("theora-vorbis.ogv");
