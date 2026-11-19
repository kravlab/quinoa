# Subtitle parsing and active Cue lookup

Type: grilling
Status: open

## Question

[Architecture seams for requirements beyond the MVP](09-architecture-seams.md) fixed an immutable, format-neutral Cue model with a parser registry, and [MVP persistence model](16-mvp-persistence-model.md) rebuilds tracks from the stored SRT bytes on every open. How does the app turn SRT text into that model and use it quickly during playback: how the active Cues at a playback time are found (including overlapping and out-of-order Cues) under Frame rate correction and Subtitle offset, whether parsing runs on the main thread or in a Worker, whether the parsed form is cached or parsed again on each open, and how the SRT parser treats broken or malformed blocks?
