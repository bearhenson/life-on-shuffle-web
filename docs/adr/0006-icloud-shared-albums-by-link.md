# 0006. iCloud shared albums play from their link, read by the browser

Date: 2026-12-30 · Status: Accepted as a trial

## Context
Many of Scott's photos are only in Apple Photos, and Apple gives web pages no official way in. A shared album set to "Anyone with the link" is different: Apple's own web page shows it without a sign-in. Scott is comfortable trying that for albums he chooses.

## Decision
You paste the album's link in Settings, and the browser asks Apple's servers for the photo list and images itself, the way Apple's page does. No server or other service sits in between. The page's security policy now also allows requests to `*.icloud.com`. Captions name where a photo is from in words, because Apple and Microsoft license their logos.

## Consequences
- Anyone who has an album's link can see that album, with or without this page. Apple includes where each photo was taken, which the captions use and anyone with the link could read. Links are kept only in the browser, and in a ♥ Favorites file if one is exported. They never go in this repo.
- Only albums made or upgraded in iOS 27 or macOS 27 work. Apple's servers for older ones answer only to its own website; reading those would take a server of ours, which would see the links.
- Apple doesn't document any of this, so it could stop working without notice. Copying albums through OneDrive (0003) stays the sturdier way.
- Apple's image links run out within minutes, so the page asks for a new one for each photo.
- You still need to sign in with Microsoft first.
