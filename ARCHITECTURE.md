# Life on Shuffle Web architecture

How Life on Shuffle Web is put together, as of 30 December 2026. The README describes the features and CLAUDE.md has the file map; this page is how the parts fit. Big choices and why we made them are in `docs/adr/`.

## The big picture
A static page of plain HTML, CSS and JavaScript modules on GitHub Pages. The browser signs in to Microsoft and reads OneDrive directly, and iCloud shared albums added by link. There's no server.

## Parts
| Part | Files | What it does |
| --- | --- | --- |
| Page | `site/index.html`, `site/styles.css`, `site/app.js` | The slideshow, caption, gestures, Settings, and the album and folder picker |
| What plays | `site/mixes.js` | Mixes, fair shares, and dealing photos without repeats |
| OneDrive | `site/onedrive.js` | Sign-in and renewal, albums, folders, photo lists, image links |
| iCloud | `site/icloud.js` | Shared albums by link: photo lists and image links. `onedrive.js` keeps the lists |
| Places | `site/places.js`, `site/data/` | Nearest town, a drawn map and the time there, without asking anyone |
| Sound and weather | `site/sound.js`, `site/zen-sound.js`, `site/weather.js` | Zen mode's sound, made as it plays; the weather in the corner |
| Open in Photos | `site/photo.html`, `site/photo.js` | Hands an iCloud photo's ID from a Notion link to the Mac app |
| Opening offline | `site/sw.js`, `site/manifest.webmanifest` | Keeps the page's own files; Home Screen app |
| Publishing | `.github/workflows/publish.yml` | Tests, adds the Microsoft app ID, publishes `site/` |

## How a photo reaches the screen
1. You sign in on Microsoft's page, which sends you back with a one-time code. The page trades it for a sign-in.
2. For each album or folder ticked, `loadList` reads its photo list, subfolders too, three requests at a time in random order. Photos can play as soon as the first ones are found. A finished list is used for a day.
3. `Feed` picks an album by its share, then a random photo from it that hasn't been shown lately.
4. OneDrive makes a screen-sized copy, and the browser loads it from Microsoft. The next photo is always loaded ahead. In Zen and night mode the page first looks at the colour of OneDrive's small copy, and tries up to six more photos if one doesn't suit; if the browser can't read the colour, the photo plays.

## What it keeps
In the browser, under names starting `life-on-shuffle-web`: the sign-in, settings, searches and iCloud album links, the last weather, ♥ Favorites, 👎 hidden photos and days, and recently shown IDs (local storage), and photo lists (IndexedDB). No images, beyond the browser's own temporary cache.

## Outside services
| Service | Used for | What's sent |
| --- | --- | --- |
| Microsoft sign-in | Signing in | The app's ID and the usual sign-in exchange |
| Microsoft Graph and OneDrive | Lists and images, read only | Requests for your own files |
| iCloud | Shared albums added by link, read only | The album's link code |
| The device's share menu | Only when Share is tapped | A copy of that photo without its hidden details, to the app you pick |
| Google Maps | Only when the caption's map is tapped | That photo's position |
| Open-Meteo | Weather, if turned on | The town typed in Settings |
| AccuWeather | Only when the weather is tapped | That town |

## Limits worth knowing
- At most 400 requests and 50,000 photos for each album or folder; when Microsoft asks it to slow down, it waits.
- iCloud shared albums use Apple's undocumented web requests (`docs/adr/0006-icloud-shared-albums-by-link.md`). A big one reads slowly, a page at a time.
- Microsoft's list of albums (`bundles`) has been reported as incomplete or empty for some accounts, so folders are always offered too.

## Dependencies
None to run. Node 22 for the tests.
