# Life on Shuffle Web design

Notion is the master. Apply Scott's shared DESIGN-STANDARD.md in Project Docs under All projects; record product-specific decisions and evidence here.

## Users and purpose
Scott and family, on an iPad propped up as a photo frame or an iPhone in the hand. The goal is to see life's memories every day without choosing them one by one. The primary action is to tick some albums and let them play.

## Personality and delight
Quiet and warm. The photo fills the screen and everything else steps back. The delight is a forgotten photo and the words "9 years ago". The look follows Pale Blue · Web: a serif for dates, dark glass buttons, slow movement.

## Key flows and feedback
- **First use:** one sentence and one button (Sign in with Microsoft), then Settings opens so the first choice is what to show, then Start.
- **Choosing albums:** what's ticked shows at the top as chips with photo counts ("Shuffling 4 albums together"), each removable with a tap, wherever it sits in the lists. Search covers albums and the open folder. The albums sit in an Apple Photos and a OneDrive section (native disclosure, open at first, ticked count beside the name), matching the Mac app; a search opens both.
- **iCloud shared albums:** paste a link under Your albums. It's ticked at once, and a sentence says what's wrong with a link that can't play and opens the steps for sharing an album from iPhone, iPad or Mac. The guide has the same steps.
- **Learning it:** How to use Life on Shuffle opens once, after the first photos start, and from **?**. A short hint shows at the start.
- **Following a memory:** More from this day and More from around here say how many photos they have and where they are (Apple Photos or OneDrive) before you tap, play next, and return to the shuffle by themselves.
- **Opening the original:** only the first button under the caption does it, the same as on the Mac. A tap on the photo opening it was tried on 30 December 2026 and Scott didn't like leaving the slideshow that way, so a tap only shows or hides the buttons.
- **Settings** has four tabs: Photos, Zen & Sound, Screen, Favorites & Account.
- **Waiting and trouble:** "Finding your photos…" the first time. If OneDrive can't be reached, the photo on screen stays and it tries again. An empty choice says so and opens Settings.
- **Signed out by Microsoft:** it renews quietly if it can, or asks with one button. Choices are kept.

## Devices and adaptation
iPad and iPhone in both orientations, in Safari and from the Home Screen; also computer browsers. The caption sits above the clock on upright screens and beside it on wide ones. On an upright phone the app's buttons go in a row along the top, the photo's under them, then ‹ ❚❚ ›. On its side the buttons share one row and ‹ ❚❚ › move right. Everything keeps clear of the notch and home bar.

The layout goes by the room there is, not the device, as Apple advises: up to 700 px wide upright, or up to 640 px high on its side, is little room. The caption always stays between ‹ ❚❚ › and the clock, and scrolls if it doesn't fit. With little room it has one line of description, no camera, and one row of buttons that slides sideways.

## Accessibility and acceptance
- Every gesture has a button. Buttons are at least 44 px, and light up while pressed.
- On iPhone and iPad, text follows the device's text size. Nothing is set under 11 px.
- The shade behind the caption is as tall as the caption, so its words can be read on bright photos.
- Named controls, native radio buttons, checkboxes and dialog, visible focus, and Esc closes Settings.
- Reduced motion turns off the drift, fades and the popping heart.
- Accept when: several albums play mixed on a real iPad; a day later it's still playing or asks to sign in with one tap; the screen stays on.

## Review evidence and open issues
30 December 2026, before the first release. Checked in Chromium emulating an iPad Pro 11 on its side and an iPhone 13, with a stand-in for Microsoft and drawn photos: signing in, ticking three albums and a nested folder, all four playing with no repeats, back, swipe, double-tap, pause, choices kept after a reload, quiet renewal and its fallback, starting offline and recovering, a mix, and signing out.

30 December 2026, matching Pale Blue. Checked in Chromium at iPad Pro 11, iPhone 13 (upright and on its side) and 1280 × 800 computer sizes, with the same stand-ins: every Settings tab, searches, Edit list, place, map and local time, weather, more from this day, hiding a day, each transition, a filter with night mode, Zen mode and mute, moving Favorites, sleep and waking it, the guide, swiping with the next photo beside the finger, and the pointer over Settings. No page errors, and nothing contacted beyond Microsoft and Open-Meteo.

Microsoft's real sign-in works with Scott's OneDrive (30 December 2026).

30 December 2026, iCloud shared albums. Checked in Chromium at iPad Pro 11 (on its side) and iPhone 13 sizes, with a stand-in for Apple and drawn photos: an old link, a wrong link, an album that isn't open, adding one, playing it, hiding a photo, reloading, and taking the album off. Then Scott's real test album played at both sizes: all 7 photos, with places on the 5 that have one, and the browser could read their colour for night mode.

30 December 2026, photo size and felt mattes. Checked in Chromium at iPad (upright and on its side) and iPhone 13 sizes, with drawn photos: wide, upright and square photos whole in each of the four felts, the choice applying at once and kept after a reload, a filter leaving the matte alone, going back, turning the device, and filling the screen as before. No page errors.

Not checked yet: a big iCloud shared album, any real iPad or iPhone, keeping the screen awake in Safari, VoiceOver, how big albums perform, how the sounds seem on a real speaker, and whether browsers may read the colour of real OneDrive photos.

30 December 2026, opening originals and related photos. Checked in Chromium at iPhone 13, iPad Pro 11 and 1280 × 800 computer sizes, with stand-ins for Microsoft and Apple: taps on the photo show and hide the buttons and open nothing, the caption's button opens the right address, double-tap adds a ♥, and More from this day plays photos from both places. Not checked: Safari on a real iPhone or iPad.

30 December 2026, saying where related photos are. Checked in Chromium at iPhone 13 (upright and on its side) and 1280 × 800 computer sizes, with stand-in photos: both buttons give the counts for Apple Photos and OneDrive, long ones wrap onto two even lines, and More from this day plays as many as it says.

30 December 2026, filling the screen edge to edge. Checked in Chromium at an ultra-wide size (1720 × 720) and iPhone 13, with drawn photos: upright, square and wide ones all reach every edge, also after changing the window's shape, and the felt matte still works. No page errors. Not checked: real photos of people, which the browser can't crop around.

31 December 2026, 👎 hides at once. Checked in Chromium at iPhone 13 (upright), iPad Pro 11 (on its side) and 1280 × 800 computer sizes, with drawn photos: one tap hides the photo, says so and moves on; a double-click or a press while photos are changing hides only one; it works from the keyboard. No page errors. Not checked: Safari on a real iPhone or iPad.

31 December 2026, Share. Checked in Chromium at iPhone 13 (upright), iPad Pro 11 (on its side) and 1280 × 800 computer sizes, with drawn photos and a stand-in for the share menu: the copy is upright, at most 2400 pixels and without its location; it falls back to the original when the smaller copy can't be read; a late menu asks for a second tap; cancelling says nothing; and the button is hidden where sharing isn't possible. Not checked: the real share menu in Safari, and whether browsers may read real OneDrive photos.

31 December 2026, layout audit against Apple's Layout, Accessibility, Buttons and Typography guidance. Checked in Chromium, with drawn photos and the fullest caption, at 20 sizes, upright and on their sides: iPhone SE, 17 and Pro Max from the Home Screen, iPhone 17 in Safari, iPhone Duo in Safari (sizes from other people's measurements), iPad mini, 11 and 13 inch, and two iPad windows, with their safe areas. A script looked for controls and words that overlap, leave the safe area, are too small to tap or are cut off: 13 of the 20 had overlaps before, none after, except that a passing message can cover the top of the caption or the weather for a few seconds on the shortest screens. Also checked: turning each device while a photo, or Settings, is up; every tab of Settings and the guide; signing in, finding photos, paused, messages and asleep; a very bright photo; text at 135% and 235%; and 1280 × 800 and 1000 × 600 computer windows. No page errors. Not checked: Safari itself, a real iPhone or iPad, the device's own text size setting, the iPad's window buttons (which may sit over ✕ in a window), VoiceOver, and the Mac app.
