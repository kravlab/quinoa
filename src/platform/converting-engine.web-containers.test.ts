// As converting-engine.test.ts, on the old containers of the web: FLV and ASF.
import { describeConvertedContract } from "./testing/converted-contract.ts";

describeConvertedContract("flv1-adpcm.flv");
describeConvertedContract("wmv1-wmav1.wmv");
describeConvertedContract("wmv2-wmav2.asf");
