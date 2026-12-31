# Life on Shuffle · Web

A full-screen slideshow of **your own photos** for iPads and iPhones, played from OneDrive in a shuffled order. It's the web version of the [Life on Shuffle](https://github.com/bearhenson/life-on-shuffle) Mac app, with the slideshow from [Pale Blue · Web](https://github.com/bearhenson/pale-blue-web).

## Features

### What to show
- **Albums I choose:** tick **as many OneDrive albums and folders as you like**, and they're shuffled together. Find one by name, or open folders to look inside. A folder brings its subfolders. Settings lists them in two sections, **Apple Photos** and **OneDrive**, as in the Mac app, each saying how many are ticked; tap a section's name to open or close it.
- **iCloud shared albums:** paste an album's link and it joins the shuffle, straight from Apple Photos. In Photos on iOS 27 or macOS 27, share an album with **Anyone with the link** and copy its link. Anyone who has that link can see the album and where its photos were taken. Older shared albums need upgrading in Photos first. The steps for iPhone, iPad and Mac are under the link box and in the guide. Apple doesn't document this, so it's a trial and could stop working.
- **Other iCloud albums**, through the Mac app: tick them there, in Settings › OneDrive › Albums for the web version, and it copies them to your OneDrive. Each one then shows in the list by itself. Apple gives web pages no way to read albums that aren't shared.
- **Fair shares:** a big album comes up more often than a small one, by the square root of its size, so it doesn't drown the rest. No photo repeats until the rest of its album has had a turn.
- **Your own searches:** type a place, year, month, season, folder or word ("Paris", "summer 2019") and your matching photos join the shuffle. Everything is matched on your device.
- **Tidy the list:** Edit list takes off the albums you never play.
- **Or a mix**, as on the Mac: **Life on Shuffle** (a bit of everything), **This week, years ago**, **The best ones** (your ♥ Favorites and the albums you chose), **Lately**, **Long ago** and **Away from home**, plus **Right now** (this time of year, from any year). Mixes draw on your Camera Roll and the albums you chose.
- Videos and very small pictures are left out.

### The slideshow
- Photos fill the screen edge to edge with a slow drift. Choose the **transition** (cross-fade, Fade to Black, Slide, Push or Zoom) and a **filter** (Original, Ansel Adams, Sepia, Moody, Faded Film or Vintage). Photos that aren't the screen's shape are zoomed in: tall ones are cropped a little above the middle, where faces usually are, and wide ones pan slowly across.
- **Or see every photo whole, in a felt matte.** In Settings › Photos, set **Photo size** to **Original shape** and pick the felt: dark **green**, **purple**, **black** or **red**, with a pale bevelled edge. A photo in a matte holds still, and a filter changes the photo but not its matte.
- **The caption** says which album or mix and folder, the date taken, whether it's from **Apple Photos or OneDrive** and how long ago, and the description if the photo has one. Photos with a location show the **nearest town, a small map and the time there now**. Tap to see the camera (where there's room), or tap the map for Google Maps.
- **Open the original.** Use the button under the caption. A OneDrive photo opens in OneDrive. An Apple Photos one opens its shared album in iCloud, because Apple has no link to a single photo.
- **More from this day** and **More from around here** (within 25 km) play those photos next, from your chosen albums, the Camera Roll and your shared albums together, then go back to the shuffle. Each button says how many photos will play and where they are, such as “3 in Apple Photos, 12 on OneDrive”. A photo in both plays once.
- **Zen mode:** at least 30 seconds a photo, a slow 4-second fade, a gentler drift, and calming **sound** made in the browser (ocean, rain, birds, soft tones or lo-fi beats). It passes over very dark and loud red photos when the browser can tell. The sound can play outside Zen mode too.
- **Night mode** dims the photos and prefers darker ones, and **Sleep overnight** shows a black screen between the hours you choose.
- **Swipe** for the next or previous photo, **tap** to show or hide the buttons, **double-tap** to add to ♥ Favorites, **press and hold** for Settings, **swipe up** to rest (pause, sound off). With a keyboard: ← →, Space, L, F and ?.
- **♥ Favorites**, which you can play like an album and move to another browser with a file, and **👎 Not for me** (one tap, and that photo never shows again). Nothing changes in OneDrive or Apple Photos.
- **Download** the original photo from OneDrive, or the largest copy in a shared album.
- **Share** a photo with the apps on your device, such as Messages, Mail or WhatsApp. People get a JPEG at most 2,400 pixels wide or tall, **without the location, date or camera details** kept inside the photo. On a slow connection it may ask you to tap Share a second time, because browsers open the share menu only within seconds of a tap. The button is hidden in browsers that can't share photos, such as Firefox.
- **Time on each photo** from 10 seconds to 30 minutes, and an optional **clock** and **weather** for a town you type, which can fade after a few seconds.
- **How to use Life on Shuffle** opens the first time and from **?**, with a guide to every button and to opening it full screen on your device.
- The screen stays on while photos play, or for a time you choose. On an iPhone or iPad this starts with your first tap.
- The layout suits any iPhone or iPad, upright or on its side, and small windows too, and text follows the text size chosen in the device's Settings.
- Add it to the Home Screen (Safari › Share › Add to Home Screen) and it opens full screen, like an app.

### Open in Photos
- The Mac app's Family Favorites in Notion link here (`photo.html`) for iCloud photos, and the page has the Mac show the photo in Photos. The photo's ID stays in the browser. It works only on the Mac where Life on Shuffle is installed.

### Private
- Photos go straight from OneDrive, or from iCloud for shared albums, to your device. There's no server in between. Places, maps, local times and searches are worked out on your device, so **where a photo was taken isn't sent anywhere** unless you tap its map, which opens Google Maps.
- A photo goes to someone else only when you share it, and then without its location.
- The weather sends only the town you type, to Open-Meteo. Tapping it opens the forecast on AccuWeather.
- It only reads. Photo lists, settings, ♥ and 👎 stay in that browser, and **Sign out** clears them, except how the slideshow looks and sounds.
- Microsoft ends a web page's sign-in after a day. The page renews it by itself when it can; now and then you may need to tap **Sign in** again.

### Different from Pale Blue
OneDrive gives a photo's date, place, size, camera, folder and description, but no tags, people or what's in the picture. So there are no tag links, and searches go by what OneDrive does give. Photos aren't kept for playing offline.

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
