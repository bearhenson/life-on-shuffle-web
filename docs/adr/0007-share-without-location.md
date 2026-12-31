# 0007. Shared photos leave out their location

Date: 2026-12-31 · Status: Accepted

## Context
Scott asked for a way to send a photo to WhatsApp, iMessage or email when he sees one people would like. The page otherwise sends photos nowhere, and the originals carry the exact place they were taken, which email and iMessage pass on.

## Decision
A Share button opens the device's own share menu (the browser's Web Share). The page draws the photo again as a JPEG of at most 2400 pixels, which leaves out the place, date and camera kept inside the file. Scott chose this over asking about the location each time. The Mac app does the same.

## Consequences
- Nobody learns where a photo was taken from the file. They can still see what's in the picture.
- People don't get the full-size original. Download still gives that, with its details.
- The page has to be allowed to read the image, not only show it. If OneDrive or Apple refuses, Share says it couldn't get a copy. The Content-Security-Policy is unchanged.
- Browsers open the share menu only within seconds of a tap, so a slow download needs a second tap.
