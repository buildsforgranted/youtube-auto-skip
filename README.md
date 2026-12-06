# YouTube Auto Skip

A free, small script that takes care of YouTube ads for you, so you can watch in the background without tapping "Skip" every few minutes.

- **Skips instantly.** The moment YouTube offers a Skip button, the ad ends and your video comes back.
- **Shortens the wait.** Until Skip appears, and for ads that never offer Skip, the ad plays muted at 4x speed.
- **Skips sponsor reads.** Sponsor reads, self-promotion, "like and subscribe" reminders and intros inside videos are skipped, using timestamps marked by [SponsorBlock](https://sponsor.ajay.app) users.
- **Your choice.** A small settings panel lets you change speeds, mute, and which sections to skip.
- **Puts things back.** Your own video always returns at its normal sound and speed.

It doesn't block ads or collect any data.

Free to use. If it saves you some time, you can [buy me a coffee on Ko-fi](https://ko-fi.com/buildsforgranted) ☕

## Install

### 👉 [Tap here to install](https://raw.githubusercontent.com/buildsforgranted/youtube-auto-skip/main/youtube-auto-skip.user.js)

You need a free userscript app first (one-time setup, below). After that, the link above installs the script, and it keeps itself up to date.

### iPhone and iPad (Safari)

1. Install the free **[Userscripts](https://apps.apple.com/app/id1463298887)** app from the App Store and open it once.
2. Turn it on: **Settings → Apps → Safari → Extensions → Userscripts → Allow Extension** (on older iOS, Settings → Safari → Extensions).
3. Open **youtube.com** in Safari. Tap the **page menu** (the icon at the left end of the address bar; **AA** on older iOS). If Userscripts isn't listed, tap the puzzle-piece **More Extensions** and switch **Userscripts** on. Then tap **Userscripts** → **Always Allow on This Website**.
4. Open the **install link** above in Safari. With the code page showing, tap the **page menu** → **Userscripts** (allow it on this page if asked) and tap **Install**.
   - No Install button? Save the file instead: download [youtube-auto-skip.user.js](https://raw.githubusercontent.com/buildsforgranted/youtube-auto-skip/main/youtube-auto-skip.user.js) into **Files → On My iPhone (or iPad) → Userscripts**. It still updates itself.
5. In the Userscripts menu, delete or switch off the sample **Demo** script.
6. Reload YouTube. A small faint **AS** button near the bottom-left means it's running.

Works on youtube.com in Safari only, not in the YouTube app (Apple doesn't allow add-ons there).

### Computer (Chrome, Edge, Brave, Firefox)

1. Install the free **[Tampermonkey](https://www.tampermonkey.net/)** or **Violentmonkey** extension.
2. In Chrome, you may need to switch on **Allow user scripts** for that extension (Extensions → Details).
3. Click the **install link** above and choose **Install**.
4. Reload YouTube.

## Settings

Tap the small faint **AS** button near the bottom-left of a YouTube page.

| Setting | Default |
| --- | --- |
| Ad speed until Skip appears | 4x (choices: 1x, 2x, 4x) |
| Mute ads | On |
| Sections inside videos | Skip (or speed up, or off) |
| Sponsor reads, self-promotion, reminders, intros | On |
| Outros | Off (skipping them can jump to the next video) |
| Status label | Off (for troubleshooting) |
| AS button | On (switch off once you're happy) |

Hid the AS button? Open **youtube.com/#autoskip** to get the settings back.

## Good to know

- When Safari is in the background or the screen is locked, the page pauses and so does the script.
- Now and then an ad shows a still "Visit site" card with a small countdown circle. The script can't dismiss these; they clear on their own in about 6 seconds, or you can tap Skip.
- YouTube changes its player from time to time. Updates arrive automatically through the userscript app.
- Privacy: to find sponsor sections, the script sends SponsorBlock only the first 4 characters of a scrambled (hashed) video ID, never your account or the exact video.
- The script only ends ads after YouTube itself offers Skip, and never blocks them. Speeding up and auto-skipping ads is still a gray area under YouTube's terms; use it at your own discretion. YouTube Premium is the official way to go ad-free and support creators directly.

Shared free. Not for sale. Tips welcome at [ko-fi.com/buildsforgranted](https://ko-fi.com/buildsforgranted).
