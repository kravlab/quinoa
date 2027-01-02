# Release checklist

Rule numbers in brackets point to the specification in [specs/](specs/mvp.md). Terms follow [GLOSSARY.md](../GLOSSARY.md).

## 1. When to use it

Use this list before every release, that is, before a push to `main` [QA-16].

On every push to `main` that changes code, CI runs these checks by itself. After any other push, to `main` or to another branch, they run only when you start them: on GitHub, open Actions, select the workflow (CI or Benchmarks), then "Run workflow", and choose the branch [QA-8, QA-19].

- The job `gate` runs `pnpm gate`.
- The job `android` runs the smoke suite in an Android emulator [QA-15].
- The benchmark jobs publish reports. No deploy waits for them [QA-19].

This list adds what automation does not cover: installing and running as an installed app, fullscreen, gestures, the import speed of a large dictionary on a real device, and old video formats: their speed, a long film, the decoder and its licences [QA-16].

For manual testing during development, use the preview of the branch over HTTPS with Chrome remote debugging [QA-16]:

- [ ] On GitHub, start CI on your branch as above and open the run. The summary of the run has the link after "Preview:", once the job `preview` has passed. Expected: the link opens the app over HTTPS.
- [ ] On the phone, open the Developer options screen and turn on USB debugging. Expected: the switch is on.
- [ ] On the computer, open `chrome://inspect/#devices` in Chrome and check "Discover USB devices". Expected: the box is checked.
- [ ] Connect the phone with a USB cable and accept the debugging prompt on the phone. Expected: the computer shows the model name of the phone.
- [ ] Open the preview's address in Chrome on the phone, then click "Inspect" next to it on the computer. Expected: DevTools opens for the page of the phone.

## 2. Set up once

Do the steps in this order: a later step needs what an earlier one made. `example.com` stands for your own domain, and `app.example.com` for the address of the app.

### Step 1. Add your domain to Cloudflare

- [ ] Open [Domains](https://dash.cloudflare.com/?to=/:account/domains/overview). If your domain is in the list as Active, go to step 2.
- [ ] Otherwise select the button that adds a domain ("Onboard a domain" or "Add a domain"), enter `example.com` and follow the steps on the screen. Expected: after a while the list shows the domain as Active.

### Step 2. Choose the address of the app

- [ ] Think of one word and put it before your domain: `app` and `example.com` give `app.example.com` [BUILD-2]. Write the address down; steps 4 and 6 need it. There is nothing to create yet.
- [ ] Open your domain in Cloudflare, then DNS, then Records. Expected: no record has this name. If one has, choose another word.

**Warning:** choose it for good. All user data belongs to the address of the app, so after a change every user would lose it [BUILD-2]. The address also becomes public, as its certificate appears in Certificate Transparency logs.

### Step 3. Create the Worker

A Worker is the place at Cloudflare that the app is published to. CI cannot create it: its token may only change a Worker that exists.

- [ ] Open [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) and select Create application, then the Hello World template. Do not connect GitHub.
- [ ] Enter the name `quinoa`, exactly as in `wrangler.jsonc`, and select Deploy. Expected: `quinoa` is in the list of Workers & Pages. The first release replaces its sample page.

### Step 4. Connect the address to the Worker

CI does not do this either: it would take a token for all Workers of the account.

- [ ] In Workers & Pages, open `quinoa`, then the Domains tab, and select "+ Add Domain". In another version of the dashboard this is Settings, Domains & Routes, Add, Custom Domain.
- [ ] Enter `app.example.com`. If there is a field "Enable for", select "Production and Preview". Confirm. Expected: the address is in the list of the Worker's domains.

### Step 5. Create the token for CI

- [ ] Open [Account API tokens](https://dash.cloudflare.com/?to=/:account/settings/api-tokens) and select Create token.
- [ ] Under Permission policies, select "Start from scratch".
- [ ] As the scope, select "Specified Workers", then `quinoa`.
- [ ] In the row "Individual Workers", select Editor. Select nothing else. The token then reaches no other Worker, no domain and nothing else of the account.
- [ ] Select "Review token", then "Create token". Expected: a token that starts with `cfat_`. Copy it now, as it is shown only once.
- [ ] Select Search in the dashboard, enter `Copy account ID` and select the result. Expected: the account ID is copied. Step 6 needs it too.

### Step 6. Give the values to GitHub

- [ ] In the repository on GitHub, open Settings, then Secrets and variables, then Actions, and stay on the Secrets tab.
- [ ] Select New repository secret, fill in Name and Secret from the first row of the table, and select Add secret. Do the same for the other two rows. Expected: all three names are in the list.

| Name | Secret |
| --- | --- |
| `QUINOA_CLOUDFLARE_API_TOKEN` | the token of step 5 |
| `QUINOA_CLOUDFLARE_ACCOUNT_ID` | the account ID of step 5 |
| `QUINOA_DOMAIN` | the address of step 2, such as `app.example.com`, without `https://` and without `/` at the end |

### Step 7. Check it

- [ ] On GitHub, start CI on a branch other than `main` (section 1) and open the run. Expected: the job `preview` is green, and the summary of the run has a link after "Preview:" that opens the app.

If `preview` is red, open its log:

| The log says | What to do |
| --- | --- |
| `missing variables: …` | Add the named secrets (step 6). |
| `No access to the specified resource` | The Worker `quinoa` does not exist (step 3), or the token does not cover it (step 5). |

### What happens then

- A CI run that you start on a branch other than `main` publishes a preview [BUILD-22]. A push to such a branch starts nothing. With "Production and Preview" of step 4, its address is `<branch>.app.example.com`.
- A push to `main` that changes code, or a CI run that you start on `main`, publishes production at `app.example.com`, after the jobs `gate` and `android` have passed [QA-8, BUILD-22].
- Both jobs then compare the published files and headers with the build (`scripts/check-origin.ts`). They wait up to 5 minutes for the address to answer, and fail when anything differs.
- Previews are public: anyone who has the link can open them.
- The data of a preview is apart from the data of production [BUILD-22].

## 3. Before a release, on a real Android phone

Test the preview of the commit that you will release. Copy to the phone: two videos, an SRT file for the first one, and a StarDict dictionary with long articles that has words of the subtitles.

### Install and run as an installed app

- [ ] Open the preview in Chrome and tap the app menu button. Expected: the menu has Open file, Dictionaries, Settings, Install and About [UI-9].
- [ ] Tap Install and confirm in the browser's prompt. Expected: an icon named "Quinoa" appears on the phone [BUILD-17, BUILD-19].
- [ ] Look at the icon on the home screen or in the app list. Expected: it is not cut off and not a generic letter icon [BUILD-17].
- [ ] Open the app from the icon. Expected: it opens without the address bar of the browser and shows "Quinoa" and "Open file" [BUILD-17].
- [ ] Tap "Open file" and pick the video and its SRT file together. Expected: the video opens paused with its subtitles [OPEN-1, OPEN-16].
- [ ] In the app menu, tap Dictionaries, then "Add dictionaries", and pick all files of the dictionary. Expected: a progress bar, then the row of the dictionary with "Enabled" [DICT-7].

### Offline start

- [ ] Close the app, turn on airplane mode with Wi-Fi off, and open the app from the icon. Expected: the app starts [BUILD-7].
- [ ] Open the video and the SRT file, play, and tap a Word. Expected: the video pauses and the bottom sheet shows the translation [BUILD-7, POP-7].
- [ ] Turn airplane mode off.

### Old video formats and the decoder

Copy to the phone a film in an old format that is longer than an hour, such as an AVI or a VOB file of a DVD, an SRT file for it, and an MKV whose only sound is AC-3. The first two steps need a phone on which the question about the decoder was never answered: if needed, delete the data of the preview's site in Chrome before you start section 3.

- [ ] Open the installed app. Expected: the empty video area asks about the decoder, with "Download" and "Not now" [UI-14].
- [ ] Tap "Not now", close the app and open it again. Expected: the question is gone [UI-14].
- [ ] Tap "Open file" and pick the old film and its SRT file. Expected: a message and a Notice say that it cannot be opened without the decoder, with "Download" [OPEN-19].
- [ ] Tap "Download". Expected: the film opens with its subtitles [OPEN-19].
- [ ] In the app menu, tap Settings. Expected: "Old video formats" says "Downloaded" and has "Remove" [UI-13].
- [ ] Close the app, turn on airplane mode with Wi-Fi off, open the app, the film and its SRT file, and play. Expected: picture, sound and subtitles [BUILD-7, BUILD-25]. Turn airplane mode off.
- [ ] In Settings, tap "Remove". Expected: "Not downloaded" [UI-13, BUILD-25].
- [ ] Open the MKV. Expected: it plays without sound, with a Notice that offers "Download" [PLAY-30]. A phone with an AC-3 decoder of its own plays it with sound; then skip the next step.
- [ ] Tap "Download" in the Notice. Expected: the film goes on from the same place, with sound [PLAY-30].

Speed and a long film:

- [ ] Open the old film and play it at speed 1.0 for ten minutes. Expected: it starts without waiting for the whole file, does not stop, and picture and sound stay in step [PLAY-29].
- [ ] In the Speed menu, choose 2.0 and play for two minutes. Expected: speech keeps its pitch [PLAY-4]. Playback may have to wait; note in the record of runs whether it did.
- [ ] Drag the time slider far ahead, then back. Expected: each time the picture of the asked position comes up [PLAY-29].
- [ ] Play the film to its end without leaving the app. Expected: it reaches the end with no error and no reload of the app [PLAY-29].

Codecs of the decoder that no clip covers, so that no test opens them [OPEN-18, QA-24]. WMV 3 and VC-1 are not in the decoder at all [BUILD-24].

- [ ] For each of these of which you have a file, open the file. Expected: picture and sound.
  - Picture: MS MPEG-4 version 1, Intel H.263, and MPEG-4 in AVI with packed B-frames.
  - Sound: WMA Pro, WMA Lossless, WMA Voice.

### Update to a new version

- [ ] Close the app. Push a new commit to the same branch, start CI on it (section 1) and wait for the job `preview` to pass. Expected: the job is green.
- [ ] Open the installed app and wait. Expected: the Notice "New version available." with Reload, which does not hide by itself [BUILD-11, BUILD-12].
- [ ] Open the video while the Notice is shown. Expected: the text adds "After the reload you will have to pick the video again." [BUILD-12].
- [ ] Tap Reload. Then tap About in the app menu. Expected: the build version is the hash of the new commit [BUILD-13, BUILD-23].
- [ ] Tap Dictionaries in the app menu. Expected: the dictionary is still there.

### Fullscreen

- [ ] With a video open, tap the fullscreen button of the control panel. Expected: the app fills the screen [PLAY-5].
- [ ] Tap a Word, then close the sheet. Expected: subtitles and the sheet work in fullscreen [PLAY-5].
- [ ] Tap "Open" and pick both videos together. Expected: an error Notice is shown in fullscreen and can be closed [PLAY-5, OPEN-2].
- [ ] Tap the fullscreen button again. Expected: the app leaves fullscreen.

### Gestures

- [ ] Play, do not touch for 3 seconds, then tap the video beside the Words. Expected: the control panel hides and comes back [PLAY-10].
- [ ] Tap a Word. Expected: one tap opens the bottom sheet; no long press is needed [POP-9].
- [ ] Tap outside the sheet. Expected: the sheet closes [POP-19].
- [ ] Open the sheet and swipe it down. Expected: the sheet closes [POP-19].

### System Back

Do each step once outside fullscreen and once in fullscreen. In fullscreen, the first Back may only leave fullscreen [UI-12].

- [ ] Open the Speed menu, then use Back. Expected: only the menu closes [UI-12].
- [ ] Open the Subtitles menu, then use Back. Expected: only the menu closes [UI-12].
- [ ] In the Subtitles menu, open the Encoding list, then use Back twice. Expected: first the list closes, then the menu [UI-12].
- [ ] Repeat the step above with the lists "Source frame rate" and "Target frame rate". Expected: the same [UI-12].
- [ ] Open the app menu, then use Back. Expected: only the menu closes [UI-12].
- [ ] Tap a Word, then use Back. Expected: only the bottom sheet closes [UI-12, POP-19].
- [ ] Open Dictionaries, then use Back. Expected: only the dictionary settings close [UI-12].
- [ ] Open Settings, then use Back. Repeat with About. Expected: only that view closes [UI-12].

### Long press in an article

- [ ] Tap a Word with a long article. Press and hold on the text of the article. Expected: the text is selected.
- [ ] Without lifting the finger, move it down. Expected: the selection grows and the sheet does not move.

### Feel of the swipes

To get a Notice that stays, tap "Open" and pick both videos together [OPEN-2].

- [ ] Swipe the Notice a short way sideways and let go. Expected: it follows the finger and returns to its place.
- [ ] Swipe it far, or flick it, to the left. Get it again and do the same to the right. Expected: it leaves smoothly each time [ERR-8].
- [ ] Open the sheet, drag it down a short way and let go. Expected: it follows the finger and returns.
- [ ] Drag it down far. Open it again and flick it down. Expected: it closes each time, with no jump [POP-19].
- [ ] In a long article, scroll down, then drag downwards. Expected: the article scrolls back first and the sheet stays.
- [ ] Right after a flick, tap a button. Expected: the first tap works.

### Rotation

- [ ] Turn the rotation lock off and turn the phone. Expected: the app turns with it, and subtitles and controls fit the screen [PLAY-6].
- [ ] Do the same with the sheet open. Expected: the sheet is still open and takes at most half the screen [PLAY-6, POP-18].
- [ ] Turn the rotation lock on and turn the phone. Expected: the app does not turn [PLAY-6].
- [ ] With the lock on, enter and leave fullscreen. Expected: the orientation does not change [PLAY-6].
- [ ] With the lock off, hold the phone upright, then enter and leave fullscreen. Expected: the orientation does not change [PLAY-6].

## 4. Import speed of a large dictionary on the phone

The first result is the reference. Compare later runs on the same phone with it. There is no pass or fail limit.

- [ ] In the repository, with Node 24.12 or later, run `pnpm fixtures:benchmark --out <dir> --entries 100000 --cues 5000`. Expected: `<dir>` holds the files named `benchmark.*` and `manifest.json`.
- [ ] Copy to the phone every `benchmark.*` file except `benchmark.srt`. Expected: the files are visible on the phone.
- [ ] In the installed app, open Dictionaries. If "Quinoa benchmark" is listed, tap Remove, then "Confirm remove". Expected: it is not listed.
- [ ] Note the phone model, the Android version and the Chrome version.
- [ ] Tap "Add dictionaries", select all the copied files, and start a stopwatch as you confirm the selection. Expected: a progress bar with Cancel.
- [ ] Stop the stopwatch when the progress bar gives way to the row "Quinoa benchmark" with "Enabled". Expected: no note "Imported without word forms" and no error Notice. With either one, the time does not count.
- [ ] Write the seconds into the table below.

## 5. After the deploy

- [ ] On GitHub, open the CI run of the push to `main`. Expected: the job `production` is green, so the published files and headers are those of the build.
- [ ] Open the app at its address, then About in the app menu. Expected: the build version is the hash of the released commit [BUILD-23].
- [ ] In About, open each link about the licences: the third-party notices, the text of LGPL 2.1 and the source of the decoder. Expected: each opens from the address of the app [UI-4].
- [ ] Open `https://app.example.com/decoder-source/ffmpeg-9.0.2.tar.xz`, and the same for `libav.js-6.11.9.0.2.tar.xz` and `emfiberthreads-1.3.tar.gz`. Expected: each file downloads [BUILD-24].

## 6. Record of runs

| Date | Commit | Phone and Android version | Chrome version | Import time | Result |
|---|---|---|---|---|---|
| | | | | | |
