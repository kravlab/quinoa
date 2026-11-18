# Download from OpenSubtitles with a JWT in the browser

Type: prototype
Status: out-of-scope

## Question

Can a PWA served from its own origin download a subtitle from the opensubtitles.com REST API as a logged-in user, in Chromium and in Safari on iOS? Search needs only the `Api-Key` header, while `POST /download` with a user's JWT also sends `Authorization`; the preflight answers `Access-Control-Allow-Headers: *`, which by the Fetch rules does not cover `Authorization`, and the temporary download link's CORS headers are unknown. A browser prototype with a real API key settles it. If the logged-in download is blocked, decide between anonymous downloads only (5 per day per IP, needs "allow anonymous downloads" on the key) and a proxy, given that [Stack choice: PWA or Kotlin Multiplatform](08-stack-choice.md) dropped DeepL to stay without a server.
