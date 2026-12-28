# Release checklist

Rule numbers in brackets point to the specification in [specs/](specs/mvp.md). Terms follow [GLOSSARY.md](../GLOSSARY.md).

## 1. When to use it

Use this list before every release, that is, before a push to `main` [QA-16].

On every push, CI runs these checks by itself:

- The job `gate` runs `pnpm gate`.
- The job `android` runs the smoke suite in an Android emulator [QA-15].
- The benchmark jobs publish reports. No deploy waits for them [QA-19].

This list adds what automation does not cover: installing and running as an installed app, fullscreen, gestures, and the import speed of a large dictionary on a real device [QA-16].

For manual testing during development, use the preview of the branch over HTTPS with Chrome remote debugging [QA-16]:

- [ ] On GitHub, open the CI run of your push. The summary of the run has the link after "Preview:", once the job `preview` has passed. Expected: the link opens the app over HTTPS.
- [ ] On the phone, open the Developer options screen and turn on USB debugging. Expected: the switch is on.
- [ ] On the computer, open `chrome://inspect/#devices` in Chrome and check "Discover USB devices". Expected: the box is checked.
- [ ] Connect the phone with a USB cable and accept the debugging prompt on the phone. Expected: the computer shows the model name of the phone.
- [ ] Open the preview's address in Chrome on the phone, then click "Inspect" next to it on the computer. Expected: DevTools opens for the page of the phone.

## 2. Set up once

### Cloudflare

- [ ] Have a Cloudflare account. Expected: you can open its dashboard.
- [ ] Add the project's own domain to the account. Expected: the domain shows as an active zone.
- [ ] Choose one subdomain for the app, such as `app.example.com` [BUILD-2]. Expected: the DNS records of the domain hold no record for it, and no other Worker uses it. In CI, `wrangler` takes the name over from an existing record or Worker without asking.
- [ ] Accept that this host name becomes public: its certificate appears in Certificate Transparency logs. Expected: the name reveals nothing that must stay private.
- [ ] Open Workers & Pages and look at your subdomain of `workers.dev`, where the previews live. Expected: a subdomain is shown.
- [ ] Open the Account API tokens page and select Create Token. Under Permission policies, open Custom and select "Edit Cloudflare Workers". Expected: the permissions of the template are filled in.
- [ ] Restrict the token to the one account and the one zone, then create it. Expected: the token is shown. Copy it now.
- [ ] In the dashboard, select Search, enter `Copy account ID` and select the result. Expected: the account ID is copied.

### GitHub

In the repository, open Settings, then Secrets and variables, then Actions. On the Secrets tab, select New repository secret, fill in Name and Secret, and select Add secret.

- [ ] Add `QUINOA_CLOUDFLARE_API_TOKEN`, the API token. Expected: the name is in the list of secrets.
- [ ] Add `QUINOA_CLOUDFLARE_ACCOUNT_ID`, the account ID. Expected: the name is in the list of secrets.
- [ ] Add `QUINOA_DOMAIN`, the bare host name such as `app.example.com`, without `https://`. Expected: the name is in the list of secrets.

**Warning:** never change `QUINOA_DOMAIN` after the first release. All user data belongs to the address of the app, so every user would lose it [BUILD-2].

### What happens then

- A push to a branch other than `main` publishes a preview [BUILD-22].
- A push to `main` publishes production, after the jobs `gate` and `android` have passed [QA-8, BUILD-22].
- Both jobs then compare the published files and headers with the build (`scripts/check-origin.ts`). They wait up to 5 minutes for the address to answer, and fail when anything differs.
- Without the secrets, the jobs `preview` and `production` fail and name the missing ones.
- Previews are public. Their `workers.dev` addresses are not indexed by search engines.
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

### Update to a new version

- [ ] Close the app. Push a new commit to the same branch and wait for the job `preview` to pass. Expected: the job is green.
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

- [ ] In the repository, with Node 24.12 or later, run `node scripts/benchmark-data.ts --out <dir> --entries 100000 --cues 5000`. Expected: `<dir>` holds the files named `benchmark.*` and `manifest.json`.
- [ ] Copy to the phone every `benchmark.*` file except `benchmark.srt`. Expected: the files are visible on the phone.
- [ ] In the installed app, open Dictionaries. If "Quinoa benchmark" is listed, tap Remove, then "Confirm remove". Expected: it is not listed.
- [ ] Note the phone model, the Android version and the Chrome version.
- [ ] Tap "Add dictionaries", select all the copied files, and start a stopwatch as you confirm the selection. Expected: a progress bar with Cancel.
- [ ] Stop the stopwatch when the progress bar gives way to the row "Quinoa benchmark" with "Enabled". Expected: no note "Imported without word forms" and no error Notice. With either one, the time does not count.
- [ ] Write the seconds into the table below.

## 5. After the deploy

- [ ] On GitHub, open the CI run of the push to `main`. Expected: the job `production` is green, so the published files and headers are those of the build.
- [ ] Open the app at its address, then About in the app menu. Expected: the build version is the hash of the released commit [BUILD-23].

## 6. Record of runs

| Date | Commit | Phone and Android version | Chrome version | Import time | Result |
|---|---|---|---|---|---|
| | | | | | |
