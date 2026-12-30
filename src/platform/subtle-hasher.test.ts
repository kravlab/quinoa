// The Hasher of platform in Chrome.
import { describeHasherContract } from "../core/hasher.contract.ts";
import { createHasher } from "./subtle-hasher.ts";

describeHasherContract("createHasher", createHasher);
