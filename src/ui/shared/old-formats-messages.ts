// The part of the message catalog about the decoder of old video formats and its
// licences (ADR 0005). Only `messages.ts` reads it. The build runs both in Node,
// so this one too imports nothing and keeps to erasable syntax.

/** English texts by key; `{name}` stands for a parameter. */
export const oldFormatsMessages = {
  // The commands an action of a code can run: the second also opens the video.
  "command.app.download-decoder": "Download",
  "command.app.download-decoder-and-open": "Download",
  // The question of the empty video area, asked until it is answered.
  "old-formats.offer":
    "To play videos in old formats such as AVI, MPG or WMV, and sound such as AC-3, Quinoa needs a decoder. It is a download of about 2\u00a0MB.",
  "old-formats.decline": "Not now",
  "old-formats.downloading": "Downloading…",
  // The part of Settings, with what it says about each state of the decoder.
  "settings.decoder": "Old video formats",
  "settings.decoder-note":
    "The decoder plays videos in old formats such as AVI, MPG and WMV, and sound such as AC-3.",
  "settings.decoder.absent": "Not downloaded (about 2\u00a0MB)",
  "settings.decoder.downloading": "Downloading the decoder…",
  "settings.decoder.present": "Downloaded (about 2\u00a0MB)",
  "settings.decoder-remove": "Remove",
  // About the licences and the source of the decoder. The first sentence is the
  // one FFmpeg asks for, word for word.
  "about.licences": "Open-source licences",
  "about.ffmpeg":
    "This software uses libraries from the FFmpeg project under the LGPLv2.1",
  "about.decoded-by":
    "The sound and picture of old video formats are decoded by FFmpeg.",
  "about.third-party": "Third-party software",
  "about.lgpl": "LGPL 2.1 licence text",
  "about.decoder-source": "Source code of the decoder",
  "code.open.needs-decoder":
    "“{file}” cannot be opened without the decoder for old formats. Download it (about 2\u00a0MB).",
  "code.app.decoder-not-downloaded":
    "The decoder for old formats could not be downloaded. Check your internet connection and try again.",
  "code.play.sound-needs-decoder":
    "“{file}” plays without sound: its sound needs the decoder for old formats. Download it (about 2\u00a0MB).",
} as const;
