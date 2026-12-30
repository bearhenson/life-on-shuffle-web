# Life on Shuffle · Web

A full-screen slideshow of **your own photos** for iPads and iPhones, played from OneDrive in a shuffled order. It's the web version of the [Life on Shuffle](https://github.com/bearhenson/life-on-shuffle) Mac app, with the slideshow from [Pale Blue · Web](https://github.com/bearhenson/pale-blue-web).

## Features

### What to show
- **Albums I choose:** tick **as many OneDrive albums and folders as you like**, and they're shuffled together. Find one by name, or open folders to look inside. A folder brings its subfolders.
- **iCloud albums**, once the Mac app can copy them to OneDrive (being built there): each one shows in the list by itself. Apple gives web pages no way to read iCloud Photos directly.
- **Fair shares:** a big album comes up more often than a small one, by the square root of its size, so it doesn't drown the rest. No photo repeats until the rest of its album has had a turn.
- **Or a mix**, as on the Mac: **Life on Shuffle** (a bit of everything), **This week, years ago**, **The best ones** (your ♥ Favorites and the albums you chose), **Lately**, **Long ago** and **Away from home**. Mixes draw on your Camera Roll and the albums you chose.
- Videos and very small pictures are left out.

### The slideshow
- Photos fill the screen with a slow drift and a cross-fade. Upright photos on a wide screen show whole, on a soft, blurred copy of themselves; wide photos on an upright screen pan slowly across.
- **The caption** says which album or mix, the date taken and how long ago, then fades. Tap for links to **where it was taken** (Google Maps) and the photo **in OneDrive**.
- **Swipe** for the next or previous photo, **tap** for the buttons, **double-tap** to add to ♥ Favorites, **press and hold** for Settings. With a keyboard: ← →, Space, L and F.
- **♥ Favorites** and **👎 Not for me** (never show this photo again). Nothing changes in OneDrive.
- **Time on each photo** from 10 seconds to 30 minutes, and an optional **clock**.
- The screen stays on while photos play. On an iPhone or iPad this starts with your first tap.
- Add it to the Home Screen (Safari › Share › Add to Home Screen) and it opens full screen, like an app.

### Private
- Photos go straight from OneDrive to your device. There's no server in between, and nothing is sent anywhere else.
- It only reads. Photo lists, settings, ♥ and 👎 stay in that browser, and **Sign out** clears them, except the time on each photo and the clock.
- Microsoft ends a web page's sign-in after a day. The page renews it by itself when it can; now and then you may need to tap **Sign in** again.

## Setting it up
You need the Microsoft app made for the Mac version ([its setup](https://github.com/bearhenson/life-on-shuffle#onedrive-setup)). Then, once:

1. In the [Microsoft Entra admin center](https://entra.microsoft.com), open **App registrations › Life on Shuffle › Authentication**. Add a platform, choose **Single-page application**, and enter `https://bearhenson.github.io/life-on-shuffle-web/` exactly, with the last slash. To try it on your Mac, add `http://localhost:8000/` too. Leave the rest as it is, so the Mac app keeps working.
2. In this repo on GitHub, go to **Settings › Secrets and variables › Actions › Variables** and add `ONEDRIVE_CLIENT_ID` with the app's **Application (client) ID**.
3. Make the repo public (**Settings › General**), then choose **GitHub Actions** as the source in **Settings › Pages**.
4. Run **Publish** in the **Actions** tab. After that, every merge to `main` publishes by itself.

## Trying it on your Mac
```
cp site/config.example.js site/config.js   # then paste the client ID in
python3 -m http.server 8000 --directory site
```
Open http://localhost:8000/. Run the tests with `node --test tests/*.test.mjs`.

## Docs
`CLAUDE.md` (shared instructions), `AGENTS.md`, `DESIGN.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `CHANGELOG.md`, `CREDITS.md` and `docs/adr/` (the big decisions). They're mastered in Notion (Claude Projects › Project Docs, Project **Life on Shuffle Web**).
