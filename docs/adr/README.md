# Decision records

Short notes on the big choices in Life on Shuffle Web: what we decided, why, and what it costs us. One file per decision, numbered in order. When a decision changes, write a new record that replaces the old one, and mark the old one "Replaced by" the new number rather than deleting it.

| No. | Decision | Status |
| --- | --- | --- |
| 0001 | `0001-docs-in-notion.md`: the docs are mastered in Notion and the standard set is kept current | Accepted |
| 0002 | `0002-onedrive-in-the-browser.md`: the browser signs in and reads OneDrive directly, with no server | Accepted |
| 0003 | `0003-icloud-albums-through-onedrive.md`: iCloud albums reach the web through a OneDrive folder the Mac app fills | Accepted |
| 0004 | `0004-places-on-the-device-weather-from-open-meteo.md`: places and maps are worked out on the device; weather comes from Open-Meteo | Accepted |
| 0005 | `0005-ponytail-coding-rules.md`: follow the Ponytail coding rules in `docs/PONYTAIL.md` | Accepted |
| 0006 | `0006-icloud-shared-albums-by-link.md`: iCloud shared albums play from their link, read by the browser | Accepted as a trial |
| 0007 | `0007-share-without-location.md`: the Share button hands over a copy without its location, date or camera | Accepted |

## Writing a new one

Name it `docs/adr/NNNN-short-title.md` with the next number, create its Project Docs page in Notion first, and add a row above. Each record has:
- a title with its number, and a line with the date and status (Proposed, Accepted, or Replaced by NNNN)
- **Context:** the problem and what pushed us to decide
- **Decision:** what we chose, in a sentence or two
- **Consequences:** what gets easier, what gets harder, and what we gave up
