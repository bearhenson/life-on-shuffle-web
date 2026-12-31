# Life on Shuffle Web: shared instructions for Codex and Claude

## What this is
The web version of the Life on Shuffle Mac app (separate repo: `bearhenson/life-on-shuffle`), for iPads and iPhones: a full-screen slideshow of Scott's own OneDrive photos, with any number of albums and folders shuffled together. A static page; each person signs in with their own Microsoft account and sees only their own photos.

Scott isn't a web developer, so explain changes in plain language, briefly, and say how to try them. Prefer small, focused changes.

## How to write code: Ponytail
@docs/PONYTAIL.md

`docs/PONYTAIL.md`, loaded by the line above, holds the Ponytail rules ([github.com/DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail), MIT license): solve the whole problem with the least new code, reuse what's already here, add nothing nobody asked for, and end each reply with what you skipped and any risk. Follow it for every code change. Where it and this file differ, this file wins: the README, CHANGELOG, decision records and Notion steps below are part of finishing a change, never "extra". Don't edit `docs/PONYTAIL.md` except to update it from Ponytail.

## Hard constraints
- **These are private photos.** Photos, their details and places go from OneDrive, or an iCloud shared album added by its link (`docs/adr/0006-icloud-shared-albums-by-link.md`), to the browser and nowhere else: no server, analytics, AI or other outside service. The only exceptions are a tap on the caption's map, which opens Google Maps at the photo's position, and the Share button, which hands the device's share menu a copy without its place, date or camera (`docs/adr/0007-share-without-location.md`). Place names, maps, local times and searches are worked out in the browser from `site/data`. Weather sends only the town typed in Settings, to Open-Meteo (`docs/adr/0004-places-on-the-device-weather-from-open-meteo.md`). Never add a script, font or image host from another site; the Content-Security-Policy in `site/index.html` enforces this, so don't loosen it without a decision record.
- **Read only.** The page asks Microsoft for `Files.Read` and never changes OneDrive.
- **Shuffling several albums together is the heart of it.** Any number can be ticked, and each gets a fair share.
- **No photo is stored by the page**, only photo lists (names, dates, places, cameras, descriptions), settings, ♥ and 👎.
- **No build step and no dependencies.** Plain HTML, CSS and JavaScript modules.
- **The Microsoft app ID isn't in the repo.** It isn't a secret, but it lives in the repository variable `ONEDRIVE_CLIENT_ID` (published) or the gitignored `site/config.js` (your Mac). Never print a token or an iCloud album link, or put real photos or their details in tests, screenshots or commits.
- **The photo comes first.** Text and controls stay hidden except the caption on each new photo, or after a tap or a mouse move.
- **Mixes match the Mac app** (`Sources/App/Mix.swift` and `Feed.swift` there). Change the two together.
- **No secrets in any file.** Keys and tokens come from the environment or a secret store, never from the repo.
- **Keep `README.md` current.** Every change that adds, removes or changes a feature also updates the Features list in `README.md`, in the same commit.

## Map
- `site/index.html`, `site/styles.css`: the page, its Settings panel, and the look (from Pale Blue · Web)
- `site/app.js`: the slideshow, caption, gestures and keys, Settings, album and folder picker, your own searches, "More from…", ♥ and 👎, the guide, Zen mode, night mode, sleep, corner, keeping the screen awake
- `site/mixes.js`: what plays, with no page or network in it: the mixes, fair shares (square root of each album's size) and `Feed`, which deals photos with no repeats until an album has had its turn
- `site/onedrive.js`: Microsoft sign-in (authorization code with PKCE, no MSAL), quiet renewal, albums (`/me/drive/bundles`), folders, photo lists (kept a day in IndexedDB) and screen-sized image links
- `site/icloud.js`: iCloud shared albums by link, from Apple's undocumented CloudKit requests: the album's pass, photo list (kept by `onedrive.js` with the others) and image links. Album and photo IDs start `icloud.`
- `site/places.js`, `site/data/`: town names, the drawn map and local times, all worked out in the browser; the data is made by `scripts/build-places.mjs`
- `site/sound.js`, `site/zen-sound.js`: Zen mode's sound, made as it plays (`zen-sound.js` is Pale Blue · Web's, unchanged)
- `site/weather.js`: weather from Open-Meteo, for the typed town only, at most every 30 minutes
- `site/felt.webp`: the felt of the mattes (Settings › Photo size), clear fibres over any colour, made by `scripts/build-felt.py`. The Mac app has a copy (`Resources/felt.webp`) and the same four colours; change the two together
- `site/sw.js`: keeps the page's own files for a start without a connection, never photos or a sign-in address
- `site/config.example.js`: how to give the page the Microsoft app ID on your Mac
- `site/photo.html`, `site/photo.js`: "Open in Photos" from the Mac app's Family Favorites in Notion: hands the photo ID after the # to the Mac app (`lifeonshuffle://photo/<ID>`, `PhotoLink.swift` there). The links are saved in Notion, so don't move or rename the page
- `tests/`: `node --test tests/*.test.mjs`
- `.github/workflows/publish.yml`: tests, then publishes `site/` to GitHub Pages on every push to `main`

## Design, usability and accessibility
Follow Scott's shared standard: master Notion Project Docs, Project **All projects**, Path **DESIGN-STANDARD.md** ([master page](https://app.notion.com/p/43cf3e505ea381c89983da87c3dcc117)); the Mac mirror is `~/Projects/DESIGN-STANDARD.md`. Read it before interface work, including in cloud sessions. If access is unavailable, report that limitation and apply the expectations below.

Aim for senior Apple-level interaction judgment and visual craft, informed by the relevant Human Interface Guidelines. Make core actions discoverable, adapt to real screen space and input, and treat accessibility as part of design. Games must remain fun, whimsical and lively; preserve product personality while making play clear and comfortable. Inspect rendered flows and relevant accessibility states, record evidence and remaining checks in `DESIGN.md`, and follow Scott's review process before release. Do not claim usability or accessibility conformance from code tests alone.

At project creation, fill in `DESIGN.md` with actual users, personality, key flows, device targets and acceptance criteria. Create its Notion master page before finalizing the local file. Review all Markdown and update affected docs before each handoff. Scott uses one assistant at a time.

## Workflow
1. Start from an up-to-date `main` and create a branch named for the change.
2. Make the change, update the README, CHANGELOG and docs it affects, and run the tests.
3. Commit with a clear message and open a pull request.

## Docs live in Notion
Notion is the master copy of every Markdown file in this project: README, CLAUDE.md, ROADMAP, `docs/` and any other `.md` file. Scott reads and edits them in his **Claude Projects › Project Docs** database in Notion (data source `collection://438f3e50-5ea3-81b5-bf59-000bbbfe8aa9`): one page per file, with **Project** set to **Life on Shuffle Web** and **Path** set to the file's path in this repo.
- **Start of a session that changes this project:** bring in Scott's Notion edits first. Query Project Docs for this project and update any file whose page changed since the file's last commit.
- **New Markdown file** (a ROADMAP, a plan, notes, anything `.md`): create its Project Docs page first, then write the file to match it. A new `.md` file isn't done until its page exists, and it's never committed without one.
- **Changed Markdown file:** update its Notion page before you commit, then commit the file with the work. Never commit a doc change that isn't in Notion.
- If Notion can't be reached, tell Scott and leave the doc uncommitted until it's in Notion.
- **Keep `CHANGELOG.md` and the decision records in `docs/adr/` current.** In the same commit as the work, add a line to the CHANGELOG (under today's date, or the next version) for every change people will notice, and add a decision record, listed in `docs/adr/README.md`, for every big choice, such as a new host, dependency, data source or rule. Both go to Notion first, like every other doc. The **Changelog** check fails a pull request that changes code without touching `CHANGELOG.md`; for a change nobody will notice (a refactor, a test), add the `no changelog` label instead.
- On Scott's Mac, `~/Projects/.notion-sync/SYNC.md` has the steps and a helper that does them. In a cloud session, use the Notion connector.

## Documentation handoff

Codex and Claude follow the same Notion-first workflow for every current and future project. At project creation, register its folder and GitHub repository in the shared sync configuration and Projects table, and create a Project Docs master page for every applicable Markdown file before finalizing its Mac mirror.

Before every commit, review all applicable docs against the work: README, CLAUDE.md, AGENTS.md, ROADMAP.md, ARCHITECTURE.md, DESIGN.md, CHANGELOG.md and decision records, plus TESTING.md, a runbook and security docs where applicable. Update affected Notion masters first, then their Mac mirrors, and commit them with the work. Respect configured exclusions for private Notion-only docs and generated files.

Before handoff, follow `~/Projects/.notion-sync/SYNC.md`: query Project Docs again, resolve the sync plan, and verify the intended commit reached the GitHub branch under the project's review rules. Report Notion/Mac sync status, the branch and commit, whether its PR is merged, and any unavailable source or pending sync. A local commit or matching sync snapshot alone does not prove GitHub is current. If Notion is unavailable, leave affected doc changes uncommitted and report the blocker. This is a session workflow; no background sync is implied.

## Hosting
**This project:** Tier 0: GitHub Pages, at https://bearhenson.github.io/life-on-shuffle-web/ once published. Everything happens in the browser.

Scott's hosting strategy applies (Notion: Project Docs › Notion Claude Projects › `docs/HOSTING.md`). When this project needs something its host can't do, pick the lowest tier that works:
1. Everything happens in the browser: GitHub Pages (Tier 0).
2. API data that needs a key: fetch it ahead of time with a scheduled GitHub Action (Tier 1).
3. A key, shared data or live play at the moment someone uses it: add a Cloudflare Worker (Tier 2).
4. Accounts, payments or a business: plan it with Scott first (Tier 3).
5. A desktop app: an installable web app first; otherwise Swift (Mac) or Tauri (Mac and Windows), shipped on GitHub Releases and signed before it goes beyond Scott.

Keep the "This project" line current when the host changes.
