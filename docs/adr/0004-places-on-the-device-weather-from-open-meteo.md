# 0004. Places are worked out on the device, and weather comes from Open-Meteo

Date: 2026-12-30 · Status: Accepted

## Context
Scott asked for the web version to match Pale Blue · Web as closely as OneDrive's photo details allow. Pale Blue shows the place, a map and the local time by asking outside services. These are private family photos, so their positions must not be sent anywhere.

## Decision
- **Places:** the page carries its own list of towns, a simple world map and the time zones (`site/data`, about 0.8 MB to download, made by `scripts/build-places.mjs`). Place names, the map, local times and searches by place are worked out in the browser.
- **Weather:** Open-Meteo, as in Pale Blue. Only the town typed in Settings is sent. The Content-Security-Policy now allows its two addresses, and nothing else new.

## Consequences
- No photo's position leaves the device unless someone taps the map, which opens Google Maps.
- The map is a drawing of coasts and borders, not a satellite picture, and places are named by the nearest town, not by street.
- OneDrive doesn't give the page tags, people or what's in the picture, so searches go by place, date, folder, file name, camera and description.
- `site/data` needs making again now and then if towns or time zones change.
