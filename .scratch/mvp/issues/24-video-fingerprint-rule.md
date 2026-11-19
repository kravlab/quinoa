# Video fingerprint rule

Type: grilling
Status: open

## Question

[Architecture seams for requirements beyond the MVP](09-architecture-seams.md) keys every Video state by the Video fingerprint, "file size plus a hash of the start and end of the file". [Globals allowed in core](23-core-allowed-globals.md) puts the rule in `core`: `core` reads bytes through `PickedFile.read()` and hashes them through a `Hasher` seam on `crypto.subtle.digest`. What exactly is the rule? Decide the hash algorithm, how many bytes of the start and the end are read (and how a file shorter than both ranges is handled), how the size and the hashes combine into one key, and how the rule is versioned, since changing it loses every saved Video state. Weigh the read time of the ranges in Chrome on Android, the chance of two different videos sharing a fingerprint, and whether the hash that a Subtitle provider needs beyond the MVP can come from the same reads.
