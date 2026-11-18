# File access permissions of an installed PWA on Chrome Android

Type: task
Status: out-of-scope

## Question

Does an installed PWA on Chrome Android 132+ keep File System Access permissions across sessions, so that a video from the history reopens without picking it again? Chrome Android has the pickers and handles since 132, but persistence there is undocumented, and caniuse contradicts MDN for File System Access on Android. A device test with a handle stored in IndexedDB settles it; it decides whether Android history works like Chromium on desktop or like iOS (pick the file again, then restore), see [Stack choice: PWA or Kotlin Multiplatform](08-stack-choice.md).
