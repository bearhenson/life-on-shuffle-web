# 0002. The browser reads OneDrive directly, from a page on GitHub Pages

Date: 2026-12-30 · Status: Accepted

## Context
Life on Shuffle needed a version for iPads and iPhones. The photos are private family photos, so where the page lives and what sees them matter more than usual.

## Decision
A static page on GitHub Pages, in its own public repo, as Pale Blue · Web is (Scott's choice). The browser signs in with Microsoft (authorization code with PKCE, read-only `Files.Read`) and fetches lists and images straight from OneDrive. There's no server, no MSAL library and no other outside service. The Microsoft app is the Mac app's, with a single-page application address added. Its ID comes from a repository variable; it isn't a secret, and the published page shows it.

## Consequences
- The site never holds or sees a photo. Anyone can open the page, but they can only sign in to their own OneDrive.
- Microsoft ends a web page's sign-in after 24 hours. The page then asks again by itself, which needs no typing while the browser is still signed in to Microsoft; otherwise it shows a sign-in button.
- `Files.Read` covers every file in OneDrive, not only photos. The page reads only folder lists and photos.
- The sign-in is kept in the browser's storage, which every page on `bearhenson.github.io` shares, so a hole in one of Scott's other sites there could expose it. It's read only and lasts at most a day. A web address of its own would close that gap.
- No place names in the caption: that would mean sending places to a geocoder.
